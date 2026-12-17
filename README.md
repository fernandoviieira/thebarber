# BarbersPro

Sistema de gestão para barbearias, multi-tenant: cada barbearia tem sua página
pública de agendamento (`/<slug>`) e um painel de gestão.

**Produção:** https://thebarber-delta.vercel.app

## Funcionalidades

- **Cliente:** agendamento online 24h com horários livres em tempo real, histórico e
  cancelamento, clube de assinatura (planos mensais com créditos de serviço) e
  instalação como app (PWA com nome e atalho da barbearia).
- **Gestão:** agenda, PDV/checkout (serviços, produtos, pacotes, pagamento misto com
  taxas por método), caixa, despesas, estoque, clientes, comissões com vales e
  gorjetas, histórico de vendas e insights com IA (Gemini).
- **Plataforma:** licença por barbearia via Stripe (trial de 20 dias, planos mensal,
  semestral e anual) e notificações de agendamento por WhatsApp.

## Stack

| Camada | Tecnologia |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 3, PWA (vite-plugin-pwa) |
| Backend | Supabase: Postgres com RLS, Auth, Realtime, Edge Functions (Deno) |
| Pagamentos | Stripe Checkout, Billing Portal e Webhooks |
| Integrações | Evolution API (WhatsApp), Google Gemini |
| Hospedagem | Vercel (site + função do manifest PWA) |

## Arquitetura

```
App.tsx                        rotas (React Router): /, /login, /registrar, /:slug, /:slug/agendar,
                               /:slug/perfil, /:slug/agendamentos, /:slug/admin/:tab
lib/auth.tsx                   sessão + perfil (papel, barbearia) via contexto
views/, components/            telas
lib/                           client Supabase tipado, tipos do banco, regras puras (+ testes)
api/manifest/[slug].ts         Vercel Edge Function: manifest PWA por barbearia
supabase/functions/            Edge Functions: checkout, portal, clube, webhook, WhatsApp, IA
supabase/migrations/           schema versionado (fonte de verdade do banco)
supabase/tests/                recria o banco do zero e testa as regras de RLS
```

### Modelo de segurança

Toda a autorização fica no banco; o frontend é tratado como não confiável.

- **Admin de uma barbearia** = dono (`barbershops.owner_id`) ou membro de
  `barbershop_admins`, conferido por `is_shop_admin()` em todas as policies.
- **Triggers** impedem que alguém se dê permissão de admin, que o próprio
  dono altere a licença (só o webhook do Stripe) e que o cliente altere um
  agendamento além de cancelá-lo.
- **Agendamento do cliente** passa pela RPC `create_appointment_safe`: preço,
  duração e status vêm do banco, o crédito do plano é debitado na mesma
  transação e uma trava impede dois agendamentos no mesmo horário.
- **Edge Functions** validam o JWT e se o usuário é dono da barbearia; o
  webhook valida a assinatura do Stripe.

## Rodando localmente

Requisitos: Node 20+.

```bash
npm install
cp .env.example .env   # preencha as variáveis abaixo
npm run dev            # http://localhost:3000
```

| Variável | Descrição |
|---|---|
| `VITE_SUPABASE_URL` | URL do projeto Supabase |
| `VITE_SUPABASE_ANON_KEY` | chave pública (anon) do Supabase |

Secrets das Edge Functions (`supabase secrets set`): `STRIPE_SECRET_KEY`,
`STRIPE_WEBHOOK_SECRET`, `FRONTEND_URL` (origens permitidas, separadas por vírgula),
`GEMINI_API_KEY`, `EVOLUTION_URL`, `EVOLUTION_INSTANCE` e `EVOLUTION_API_KEY`.

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` / `build` / `preview` | desenvolvimento, build de produção, servir o build |
| `npm run typecheck` | TypeScript do frontend |
| `npm run typecheck:functions` | TypeScript das Edge Functions (requer [Deno](https://deno.com)) |
| `npm test` | testes unitários (Vitest) |
| `npm run test:db` | aplica todas as migrations num Postgres local descartável e roda os testes de RLS (requer binários do Postgres no PATH; não precisa de Docker) |

## Banco de dados

Toda mudança de schema é uma migration nova em `supabase/migrations/`:

```bash
# 1. crie supabase/migrations/<timestamp>_<descricao>.sql
npm run test:db                   # 2. valide do zero
supabase db push                  # 3. aplique no projeto linkado
supabase gen types typescript --linked --schema public > lib/database.types.ts
```

Não altere o schema pelo Dashboard: o repositório deixaria de refletir o banco.

## Deploy

- **Site:** a Vercel publica automaticamente a cada push na `main`. As variáveis
  `VITE_SUPABASE_*` precisam estar configuradas no projeto da Vercel; a função do
  manifest também as usa.
- **Edge Functions:** `supabase functions deploy`.
- **Stripe:** o endpoint do webhook (`/functions/v1/stripe-webhook`) precisa dos eventos
  `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
  `invoice.payment_succeeded`, `customer.subscription.updated` e
  `customer.subscription.deleted`.
