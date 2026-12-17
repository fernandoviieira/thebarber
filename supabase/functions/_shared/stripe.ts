import Stripe from 'https://esm.sh/stripe@14.25.0?target=deno';

export { Stripe };

export const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
});

/**
 * Preços da licença BarberPro (assinatura da barbearia).
 * Única fonte de verdade: create-checkout só aceita estes IDs e o
 * stripe-webhook usa o nome (barbershops.current_plan) e a duração
 * (pagamento único, sem assinatura recorrente).
 */
export const LICENSE_PLANS: Record<string, { name: string; months: number }> = {
  'price_1SwUNyCTbvM1pa7EeHFfabwj': { name: 'Mensal PRO', months: 1 }, // usado hoje no SubscriptionPage
  'price_1T9qnnCTbvM1pa7EwJFD7WhI': { name: 'Mensal PRO', months: 1 },
  'price_1SwTpoCTbvM1pa7Er9JCBnPA': { name: 'Semestral ELITE', months: 6 },
  'price_1SwTqVCTbvM1pa7EKBjA66GO': { name: 'Anual BLACK', months: 12 },
};
