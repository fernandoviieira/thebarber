import { describe, expect, it } from 'vitest';
import { buildCommissionReport, computeSaleCommission, parseSaleItems } from './commissions';

const services = [
  { name: 'Corte', price: 50 },
  { name: 'Barba', price: 30 },
];
const products = [{ name: 'Pomada', price_sell: 40, commission_rate: 10 }];

describe('parseSaleItems', () => {
  it('lê serviços com quantidade, produtos e gorjeta', () => {
    const items = parseSaleItems('Corte x2 + (Produto) Pomada + Gorjeta R$ 10.00', 50, services, products);
    expect(items).toEqual([
      { name: 'Corte x2', price: 100, commission: 50, isProduct: false, isGorjeta: false },
      { name: '(Produto) Pomada', price: 40, commission: 4, isProduct: true, isGorjeta: false },
      { name: 'Gorjeta R$ 10.00', price: 10, commission: 10, isProduct: false, isGorjeta: true },
    ]);
  });

  it('encontra produto vendido em quantidade ("x2")', () => {
    const [item] = parseSaleItems('(Produto) Pomada x2', 50, services, products);
    expect(item.price).toBe(80);
    expect(item.commission).toBe(8);
  });

  it('serviço fora do catálogo vale zero', () => {
    const [item] = parseSaleItems('Luzes', 50, services, products);
    expect(item.price).toBe(0);
    expect(item.commission).toBe(0);
  });
});

describe('computeSaleCommission', () => {
  it('serviço simples: taxa sobre o valor pago', () => {
    const r = computeSaleCommission({ service: 'Corte', price: 50, original_price: 50 }, 50, services, products);
    expect(r.comissaoTotalVenda).toBe(25);
  });

  it('gorjeta não entra na base da comissão do serviço', () => {
    // Corte 50 + gorjeta 10, comissão 50%: comissão 25 (a gorjeta é paga à parte)
    const r = computeSaleCommission(
      { service: 'Corte + Gorjeta R$ 10.00', price: 60, original_price: 60, tip_amount: 10 },
      50, services, products,
    );
    expect(r.comissaoTotalVenda).toBe(25);
  });

  it('taxa de cartão reduz a comissão proporcionalmente nos itens', () => {
    // Bruto 80, líquido 76 (5% de taxa), comissão 50% => 38
    const r = computeSaleCommission(
      { service: 'Corte + Barba', price: 76, original_price: 80 },
      50, services, products,
    );
    expect(r.comissaoTotalVenda).toBe(38);
    const sum = r.detailedItems.reduce((a, i) => a + i.commission, 0);
    expect(sum).toBeCloseTo(38);
  });

  it('venda com produto: soma dos itens, sem a gorjeta', () => {
    // Corte 50 (50% = 25) + Pomada 40 (10% = 4) + gorjeta 10 => comissão 29
    const r = computeSaleCommission(
      { service: 'Corte + (Produto) Pomada + Gorjeta R$ 10.00', price: 100, original_price: 100, tip_amount: 10 },
      50, services, products,
    );
    expect(r.comissaoTotalVenda).toBe(29);
  });
});

describe('buildCommissionReport', () => {
  const barbers = [
    { id: 'b1', name: 'Zé', commission_rate: 50 },
    { id: 'b2', name: 'Léo', commission_rate: 40 },
  ];

  it('agrupa por barbeiro (barber_id ou, em vendas antigas, pelo nome)', () => {
    const sales = [
      { id: 's1', barber_id: 'b1', service: 'Corte', price: 50, original_price: 50 },
      { id: 's2', barber_id: null, barber: 'Zé', service: 'Barba', price: 30, original_price: 30 },
      { id: 's3', barber_id: 'b2', service: 'Corte', price: 50, original_price: 50 },
    ];
    const [ze, leo] = buildCommissionReport(barbers, sales, [], services, products);
    expect(ze.atendimentos).toBe(2);
    expect(ze.totalComissaoCalculada).toBe(40);
    expect(leo.totalComissaoCalculada).toBe(20);
  });

  it('gorjeta é paga uma única vez e vales são descontados à parte', () => {
    const sales = [
      { id: 's1', barber_id: 'b1', service: 'Corte + Gorjeta R$ 10.00', price: 60, original_price: 60, tip_amount: 10 },
    ];
    const advances = [{ barber_id: 'b1', amount: 15 }, { barber_id: 'b2', amount: 99 }];
    const [ze] = buildCommissionReport(barbers, sales, advances, services, products);

    expect(ze.totalComissaoCalculada).toBe(25);
    expect(ze.totalGorjetas).toBe(10);
    expect(ze.expenses).toBe(15);
    // A receber = comissão + gorjetas − vales (fórmula da tela)
    expect(ze.totalComissaoCalculada + ze.totalGorjetas - ze.expenses).toBe(20);
  });
});
