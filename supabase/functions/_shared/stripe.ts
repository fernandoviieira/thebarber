import Stripe from 'https://esm.sh/stripe@14.25.0?target=deno';

export { Stripe };

export const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
});

/**
 * Preços da licença BarbersPro: assinaturas recorrentes no Stripe (modo live).
 * - O stripe-webhook reconhece todos os preços daqui (inclusive os antigos) e grava o nome em
 *   barbershops.current_plan.
 * - create-checkout só vende os marcados com sellable.
 */
export const LICENSE_PLANS: Record<string, { name: string; months: number; sellable: boolean; founder?: boolean }> = {
  'price_1SwUNyCTbvM1pa7EeHFfabwj': { name: 'Mensal PRO', months: 1, sellable: true },      // R$ 89,90 todo mês
  'price_1UsS7MCTbvM1pa7EPQA9kBeQ': { name: 'Semestral ELITE', months: 6, sellable: true }, // R$ 479,40 a cada 6 meses
  'price_1SwTqVCTbvM1pa7EKBjA66GO': { name: 'Anual BLACK', months: 12, sellable: true },    // R$ 838,80 todo ano
  // R$ 69,90 todo mês, só enquanto houver vaga (public.founder_slots_left: 10 primeiras barbearias)
  'price_1UsW4SCTbvM1pa7Ex99KYket': { name: 'Mensal Fundador', months: 1, sellable: true, founder: true },
  // Arquivados no Stripe (30/12/2026): o Semestral antigo cobrava todo mês; o de R$ 1 era teste
  'price_1SwTpoCTbvM1pa7Er9JCBnPA': { name: 'Semestral ELITE', months: 6, sellable: false },
  'price_1T9qnnCTbvM1pa7EwJFD7WhI': { name: 'Mensal PRO', months: 1, sellable: false },
};

/** Status do Stripe em que a assinatura ainda vale (past_due: o Stripe está tentando cobrar). */
export const ACTIVE_SUBSCRIPTION_STATUSES = new Set<Stripe.Subscription.Status>(['active', 'trialing', 'past_due']);
