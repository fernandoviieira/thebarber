// Regras puras do PDV (CheckoutModule): preço de cada item, pacotes/combos,
// taxas por forma de pagamento e o texto-resumo gravado em appointments.service
// (lido depois por lib/commissions.ts — mantenha os dois formatos em sincronia).

export type PaymentMethod = 'dinheiro' | 'pix' | 'debito' | 'credito' | 'pacote';
export const PAYMENT_METHODS: PaymentMethod[] = ['dinheiro', 'pix', 'debito', 'credito', 'pacote'];
export type SplitValues = Record<PaymentMethod, number>;
export const emptySplit = (): SplitValues => ({ dinheiro: 0, pix: 0, debito: 0, credito: 0, pacote: 0 });

export interface CartItem {
  /** id local da linha do carrinho */
  id: string;
  /** id do serviço/produto (ou do agendamento, para serviço fora do catálogo) */
  originalId: string;
  name: string;
  type: 'servico' | 'produto';
  quantity: number;
  /** preço fixo (serviço do agendamento que não existe mais no catálogo) */
  price?: number;
}

export interface CustomerPackage {
  id: string;
  package_name?: string | null;
  name?: string | null;
  total_credits: number | string;
  used_credits: number | string;
  price_paid?: number | string | null;
}

export interface ActiveSubscription {
  id: string;
  planId?: string;
  planName: string;
  limit: number;
  usedCount: number;
  remaining: number;
}

export type Fees = Partial<Record<`fee_${PaymentMethod}`, number | null>>;

/** Primeiro pacote do cliente que ainda tem créditos. */
export function findActivePackage(customer: { customer_packages?: CustomerPackage[] | null } | null): CustomerPackage | null {
  if (!customer?.customer_packages) return null;
  return customer.customer_packages.find((p) => Number(p.used_credits) < Number(p.total_credits)) ?? null;
}

/** O serviço entra no pacote? (nomes genéricos "combo/pacote/plano" cobrem qualquer serviço) */
export function isItemInPackage(pkg: CustomerPackage | null, itemName: string): boolean {
  if (!pkg) return false;
  const pkgName = String(pkg.package_name || pkg.name || '').toLowerCase().trim();
  const serviceName = String(itemName || '').toLowerCase().trim();
  return pkgName === 'combo' || pkgName === 'pacote' || pkgName === 'plano' ||
    pkgName.includes(serviceName) || serviceName.includes(pkgName);
}

export interface PriceContext {
  services: Array<{ id: string; price?: number | string | null }>;
  inventory: Array<{ id: string; price_sell?: number | string | null }>;
  activePackage: CustomerPackage | null;
  /** assinatura do clube com créditos restantes (serviço sai grátis) */
  subscription: ActiveSubscription | null;
}

/** Preço unitário de uma linha do carrinho. */
export function unitPrice(item: CartItem, ctx: PriceContext): number {
  const baseService = ctx.services.find((s) => s.id === item.originalId);
  const baseProduct = ctx.inventory.find((p) => p.id === item.originalId);
  const fallback = item.price !== undefined ? item.price : 0;
  const basePrice = Number(baseService?.price || baseProduct?.price_sell || fallback);

  if (item.type === 'produto') return basePrice;
  if (ctx.subscription && ctx.subscription.remaining > 0) return 0;
  if (ctx.activePackage && isItemInPackage(ctx.activePackage, item.name)) {
    // o primeiro uso cobra o valor do pacote; os seguintes abatem do crédito
    if ((Number(ctx.activePackage.used_credits) || 0) > 0) return 0;
    return Number(ctx.activePackage.price_paid) || 0;
  }
  return basePrice;
}

export const cartTotal = (items: CartItem[], ctx: PriceContext) =>
  items.reduce((acc, item) => acc + unitPrice(item, ctx) * Number(item.quantity), 0);

/** Forma de pagamento efetiva quando não é pagamento misto. */
export const effectiveMethod = (selected: PaymentMethod, usesPackage: boolean): PaymentMethod =>
  usesPackage ? 'pacote' : selected;

const feePercent = (fees: Fees, method: string) => Number(fees[`fee_${method}` as keyof Fees]) || 0;

/** Líquido após taxas da maquininha. Misto: taxa por parcela; simples: taxa da forma efetiva sobre o total. */
export function computeNet(args: {
  isMisto: boolean;
  split: SplitValues;
  total: number;
  method: PaymentMethod;
  fees: Fees;
}): { netValue: number; fees: number } {
  let net = 0;
  let totalFees = 0;
  if (args.isMisto) {
    for (const [method, value] of Object.entries(args.split)) {
      if (value <= 0) continue;
      const fee = value * (feePercent(args.fees, method) / 100);
      totalFees += fee;
      net += value - fee;
    }
  } else {
    totalFees = args.total * (feePercent(args.fees, args.method) / 100);
    net = args.total - totalFees;
  }
  return { netValue: net, fees: totalFees };
}

export const sumSplit = (split: SplitValues) => Object.values(split).reduce((acc, v) => acc + Number(v), 0);

/** "Corte + Barba x2 + (Produto) Pomada + Gorjeta R$ 5.00" */
export function buildSaleSummary(items: CartItem[], tip: number): string {
  const parts: string[] = [];
  for (const s of items.filter((i) => i.type === 'servico')) {
    const qty = Number(s.quantity) || 1;
    parts.push(qty > 1 ? `${s.name} x${qty}` : s.name);
  }
  for (const p of items.filter((i) => i.type === 'produto')) {
    const qty = Number(p.quantity) || 1;
    parts.push(qty > 1 ? `(Produto) ${p.name} x${qty}` : `(Produto) ${p.name}`);
  }
  if (tip > 0) parts.push(`Gorjeta R$ ${Number(tip).toFixed(2)}`);
  return parts.length > 0 ? parts.join(' + ') : 'Venda Direta';
}

/** Texto de appointments.payment_method: "PIX(R$50.00) + DINHEIRO(R$10.00)". */
export function describePayment(args: {
  subscriptionUsed: boolean;
  packageUsed: boolean;
  split: SplitValues;
  method: PaymentMethod;
}): string {
  if (args.subscriptionUsed) return 'PLANO ASSINATURA';
  if (args.packageUsed) return 'PACOTE';
  return (
    Object.entries(args.split)
      .filter(([, v]) => v > 0)
      .map(([k, v]) => `${k.toUpperCase()}(R$${v.toFixed(2)})`)
      .join(' + ') || args.method.toUpperCase()
  );
}
