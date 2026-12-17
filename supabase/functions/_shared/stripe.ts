import Stripe from 'https://esm.sh/stripe@14.25.0?target=deno';

export const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
});

/**
 * Preços da licença BarberPro (assinatura da barbearia).
 * Única fonte de verdade: create-checkout só aceita estes IDs e o
 * stripe-webhook usa o nome amigável salvo em barbershops.current_plan.
 */
export const LICENSE_PLANS: Record<string, string> = {
  'price_1SwUNyCTbvM1pa7EeHFfabwj': 'Mensal PRO', // usado hoje no SubscriptionPage
  'price_1T9qnnCTbvM1pa7EwJFD7WhI': 'Mensal PRO',
  'price_1SwTpoCTbvM1pa7Er9JCBnPA': 'Semestral ELITE',
  'price_1SwTqVCTbvM1pa7EKBjA66GO': 'Anual BLACK',
};
