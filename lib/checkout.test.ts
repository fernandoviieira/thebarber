import { describe, expect, it } from 'vitest';
import {
  buildSaleSummary, cartTotal, computeNet, describePayment, emptySplit, findActivePackage,
  isItemInPackage, unitPrice, type CartItem, type PriceContext,
} from './checkout';
import { parseSaleItems } from './commissions';

const services = [{ id: 's1', name: 'Corte', price: 40 }, { id: 's2', name: 'Barba', price: 25 }];
const inventory = [{ id: 'p1', name: 'Pomada', price_sell: 30, commission_rate: 10 }];
const ctx = (over: Partial<PriceContext> = {}): PriceContext => ({
  services, inventory, activePackage: null, subscription: null, ...over,
});
const item = (originalId: string, type: CartItem['type'], name: string, quantity = 1, price?: number): CartItem =>
  ({ id: originalId, originalId, name, type, quantity, price });

describe('checkout: preços', () => {
  it('usa o preço de catálogo e o preço fixo como fallback', () => {
    expect(unitPrice(item('s1', 'servico', 'Corte'), ctx())).toBe(40);
    expect(unitPrice(item('p1', 'produto', 'Pomada'), ctx())).toBe(30);
    expect(unitPrice(item('apt-9', 'servico', 'Antigo', 1, 55), ctx())).toBe(55);
  });

  it('assinante com créditos não paga serviço, mas paga produto', () => {
    const subscription = { id: 'x', planName: 'Mensal', limit: 4, usedCount: 1, remaining: 3 };
    expect(unitPrice(item('s1', 'servico', 'Corte'), ctx({ subscription }))).toBe(0);
    expect(unitPrice(item('p1', 'produto', 'Pomada'), ctx({ subscription }))).toBe(30);
    expect(unitPrice(item('s1', 'servico', 'Corte'), ctx({ subscription: { ...subscription, remaining: 0 } }))).toBe(40);
  });

  it('pacote: primeiro uso cobra o valor do pacote, depois abate', () => {
    const pkg = { id: 'k', package_name: 'Corte', total_credits: 4, used_credits: 0, price_paid: 120 };
    expect(unitPrice(item('s1', 'servico', 'Corte'), ctx({ activePackage: pkg }))).toBe(120);
    expect(unitPrice(item('s1', 'servico', 'Corte'), ctx({ activePackage: { ...pkg, used_credits: 1 } }))).toBe(0);
    expect(unitPrice(item('s2', 'servico', 'Barba'), ctx({ activePackage: pkg }))).toBe(25); // fora do pacote
  });

  it('nomes genéricos de pacote cobrem qualquer serviço', () => {
    expect(isItemInPackage({ id: 'k', package_name: 'Combo', total_credits: 1, used_credits: 0 }, 'Barba')).toBe(true);
    expect(isItemInPackage(null, 'Barba')).toBe(false);
  });

  it('acha o pacote com crédito', () => {
    const c = { customer_packages: [
      { id: 'a', total_credits: 2, used_credits: 2 },
      { id: 'b', total_credits: 3, used_credits: 1 },
    ] };
    expect(findActivePackage(c)?.id).toBe('b');
    expect(findActivePackage({ customer_packages: [] })).toBeNull();
  });

  it('soma o carrinho com quantidades', () => {
    expect(cartTotal([item('s1', 'servico', 'Corte', 2), item('p1', 'produto', 'Pomada')], ctx())).toBe(110);
  });
});

describe('checkout: pagamento', () => {
  const fees = { fee_credito: 5, fee_debito: 2, fee_pix: 0, fee_dinheiro: 0 };

  it('pagamento simples aplica a taxa da forma escolhida sobre o total', () => {
    expect(computeNet({ isMisto: false, split: emptySplit(), total: 100, method: 'credito', fees }))
      .toEqual({ netValue: 95, fees: 5 });
  });

  it('pagamento misto aplica a taxa de cada parcela', () => {
    const split = { ...emptySplit(), credito: 60, pix: 40 };
    expect(computeNet({ isMisto: true, split, total: 100, method: 'pix', fees }))
      .toEqual({ netValue: 97, fees: 3 });
  });

  it('descreve as formas de pagamento', () => {
    expect(describePayment({ subscriptionUsed: false, packageUsed: false, split: { ...emptySplit(), pix: 50, dinheiro: 10 }, method: 'pix' }))
      .toBe('DINHEIRO(R$10.00) + PIX(R$50.00)');
    expect(describePayment({ subscriptionUsed: true, packageUsed: false, split: emptySplit(), method: 'pix' })).toBe('PLANO ASSINATURA');
    expect(describePayment({ subscriptionUsed: false, packageUsed: false, split: emptySplit(), method: 'debito' })).toBe('DEBITO');
  });
});

describe('checkout → comissões', () => {
  it('o resumo gravado é entendido pelo cálculo de comissão', () => {
    const summary = buildSaleSummary(
      [item('s1', 'servico', 'Corte', 2), item('p1', 'produto', 'Pomada', 3)],
      10,
    );
    expect(summary).toBe('Corte x2 + (Produto) Pomada x3 + Gorjeta R$ 10.00');

    const parsed = parseSaleItems(summary, 50, services, inventory);
    expect(parsed.map((p) => [p.isProduct, p.isGorjeta, p.price, p.commission])).toEqual([
      [false, false, 80, 40],
      [true, false, 90, 9],
      [false, true, 10, 10],
    ]);
  });

  it('venda vazia vira "Venda Direta"', () => {
    expect(buildSaleSummary([], 0)).toBe('Venda Direta');
  });
});
