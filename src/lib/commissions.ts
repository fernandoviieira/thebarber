// Cálculo do relatório de comissões (extraído de CommissionsModule para ser testável).
//
// Formato das vendas gravadas pelo CheckoutModule:
//   service:        "Corte x2 + (Produto) Pomada + Gorjeta R$ 10.00"
//   price:          valor líquido recebido (após taxas de cartão) INCLUINDO a gorjeta
//   original_price: valor bruto (itens + gorjeta)
//   tip_amount:     gorjeta
//
// Regras:
//   - Venda só de serviços: comissão = taxa do barbeiro × (valor líquido − gorjeta).
//   - Venda com produto: soma da comissão de cada item (serviço pela taxa do
//     barbeiro, produto pela taxa do produto); havendo desconto/taxa, os itens
//     são ajustados proporcionalmente ao valor pago.
//   - Gorjeta é 100% do barbeiro e é somada uma única vez (totalGorjetas).

export interface CatalogService { name: string; price: number | string | null }
export interface CatalogProduct { name: string; price_sell: number | string | null; commission_rate: number | string | null }
export interface BarberInput { id: string; name: string; commission_rate: number | string | null }
export interface SaleInput {
  id?: string;
  barber_id?: string | null;
  barber?: string | null;
  service?: string | null;
  price?: number | string | null;
  original_price?: number | string | null;
  tip_amount?: number | string | null;
}
export interface AdvanceInput { barber_id: string | null; amount: number | string | null }

export interface SaleItem {
  name: string;
  price: number;
  commission: number;
  isProduct: boolean;
  isGorjeta: boolean;
}

const num = (v: unknown) => Number(v) || 0;
const round2 = (v: number) => Math.round(v * 100) / 100;

export function parseSaleItems(
  service: string,
  barberRate: number,
  services: CatalogService[],
  products: CatalogProduct[],
): SaleItem[] {
  return service
    .split(' + ')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((part) => {
      const lower = part.toLowerCase();

      if (lower.includes('gorjeta')) {
        const match = part.match(/\d+\.?\d*/);
        const tip = match ? parseFloat(match[0]) : 0;
        return { name: part, price: tip, commission: tip, isProduct: false, isGorjeta: true };
      }

      if (lower.includes('(produto)')) {
        const productName = part.replace(/\(Produto\)\s+/i, '').split(' x')[0].trim();
        const qty = Number(part.match(/ x(\d+)$/)?.[1] ?? 1);
        const product = products.find((p) => p.name.trim() === productName);
        const price = num(product?.price_sell) * qty;
        return { name: part, price, commission: price * (num(product?.commission_rate) / 100), isProduct: true, isGorjeta: false };
      }

      const serviceName = part.split(' x')[0].trim().toLowerCase();
      const qty = Number(part.match(/x(\d+)/)?.[1] ?? 1);
      const found = services.find((s) => s.name.trim().toLowerCase() === serviceName);
      const price = num(found?.price) * qty;
      return { name: part, price, commission: price * (barberRate / 100), isProduct: false, isGorjeta: false };
    });
}

export function computeSaleCommission(
  sale: SaleInput,
  barberRate: number,
  services: CatalogService[],
  products: CatalogProduct[],
) {
  const serviceStr = sale.service || 'Serviço';
  const tip = num(sale.tip_amount);
  let items = parseSaleItems(serviceStr, barberRate, services, products);

  // Comissão dos itens, sem a gorjeta (ela é paga à parte, uma única vez)
  const itemsCommission = items.filter((i) => !i.isGorjeta).reduce((acc, i) => acc + i.commission, 0);
  const hasProduct = serviceStr.includes('(Produto)');

  const commission = hasProduct
    ? itemsCommission
    : Math.max(0, num(sale.price) - tip) * (barberRate / 100);

  // Desconto/taxas em venda de serviço: distribui a comissão real entre os itens
  const hasDiscount = num(sale.original_price) > num(sale.price);
  if (hasDiscount && !hasProduct && itemsCommission > 0) {
    const ratio = commission / itemsCommission;
    items = items.map((i) => (i.isGorjeta ? i : { ...i, commission: i.commission * ratio }));
  }

  return { detailedItems: items, comissaoTotalVenda: round2(commission), tip };
}

export function buildCommissionReport<B extends BarberInput, S extends SaleInput, A extends AdvanceInput>(
  barbers: B[],
  sales: S[],
  advances: A[],
  services: CatalogService[],
  products: CatalogProduct[],
) {
  return barbers.map((barber) => {
    const rate = num(barber.commission_rate);
    const mySales = sales.filter(
      (s) => s.barber_id === barber.id || (!s.barber_id && s.barber === barber.name),
    );
    const myAdvances = advances.filter((a) => a.barber_id === barber.id);

    const detalhes = mySales.map((sale) => {
      const { detailedItems, comissaoTotalVenda } = computeSaleCommission(sale, rate, services, products);
      return { ...sale, detailedItems, comissaoTotalVenda };
    });

    return {
      ...barber,
      atendimentos: detalhes.length,
      totalBruto: round2(detalhes.reduce((acc, s) => acc + num(s.price), 0)),
      currentRate: rate,
      expenses: round2(myAdvances.reduce((acc, a) => acc + num(a.amount), 0)),
      advancesList: myAdvances,
      totalComissaoCalculada: round2(detalhes.reduce((acc, s) => acc + s.comissaoTotalVenda, 0)),
      totalGorjetas: round2(detalhes.reduce((acc, s) => acc + num(s.tip_amount), 0)),
      detalhes,
    };
  });
}
