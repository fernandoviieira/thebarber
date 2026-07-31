// supabase/functions/create-portal-session/index.ts

import Stripe from "https://esm.sh/stripe@14.14.0?target=deno"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') || '', {
  apiVersion: '2023-10-16',
  httpClient: Stripe.createFetchHttpClient(),
})

const ALLOWED_ORIGIN = Deno.env.get('FRONTEND_URL') ?? 'https://thebarber-delta.vercel.app';

function buildCorsHeaders(req: Request) {
  const origin = req.headers.get('origin') ?? '';
  const allowedOrigin = origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN;
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-client-platform',
    'Vary': 'Origin',
  };
}

Deno.serve(async (req) => {
  // Resposta para o preflight do CORS
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: buildCorsHeaders(req) })
  }

  try {
    const { barbershopId } = await req.json()

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    )

    // Busca o customer_id salvo no banco
    const { data: barbershop, error: dbError } = await supabaseAdmin
      .from('barbershops')
      .select('stripe_customer_id')
      .eq('id', barbershopId)
      .single()

    if (dbError || !barbershop?.stripe_customer_id) {
      throw new Error('Cliente Stripe não encontrado para esta barbearia.')
    }

    // Cria a sessão do portal (onde ele gerencia cartão/cancelamento)
    const session = await stripe.billingPortal.sessions.create({
      customer: barbershop.stripe_customer_id,
      return_url: `${req.headers.get('origin')}/billing`,
    })

    return new Response(
      JSON.stringify({ url: session.url }),
      { headers: { ...buildCorsHeaders(req), 'Content-Type': 'application/json' }, status: 200 }
    )

  } catch (error) {
    console.error("Erro create-portal-session:", error.message)
    return new Response(
      JSON.stringify({ error: 'Erro ao criar sessão do portal' }),
      { headers: { ...buildCorsHeaders(req), 'Content-Type': 'application/json' }, status: 400 }
    )
  }
})