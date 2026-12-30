# BarbersPro

Sistema de gestão para barbearias, multi-tenant: cada barbearia tem sua página
pública de agendamento (`/<slug>`) e um painel de gestão.

**Produção:** https://thebarber-delta.vercel.app

## Funcionalidades

- **Cliente:** agendamento online 24h com horários livres em tempo real, histórico e
  cancelamento (com antecedência mínima configurável pela barbearia), lembrete
  automático por WhatsApp antes do horário, lista de espera ("avise-me se vagar"),
  clube de assinatura (planos mensais com créditos de serviço) e instalação como app
  (PWA com nome e atalho da barbearia).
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
src/main.tsx                   ponto de entrada (monta o App, registra erros)
src/App.tsx                    rotas (React Router): /, /login, /registrar, /:slug, /:slug/agendar,
                               /:slug/perfil, /:slug/agendamentos, /:slug/admin/:tab, /plataforma
src/features/                  telas, agrupadas por área:
  auth/                        login e redefinição de senha
  account/                     perfil do usuário e criação da barbearia
  booking/                     área do cliente: início, agendamento, meus horários, lista de espera
  admin/                       painel da barbearia (agenda em calendar/, caixa em checkout/)
  marketing/                   página inicial e páginas legais (privacidade, termos)
  platform/                    painel privado da plataforma
src/components/                peças compartilhadas (ui, Header, Turnstile, ErrorBoundary...)
src/lib/                       client Supabase tipado, sessão (auth.tsx), tipos do banco, regras puras
                               (+ testes), diálogos (dialog.tsx) e registro de erros (errorReporter.ts)
api/manifest/[slug].ts         Vercel Edge Function: manifest PWA por barbearia
supabase/functions/            Edge Functions: checkout, portal, clube, webhook, WhatsApp,
                               lembretes/lista de espera (send-reminders, via pg_cron), IA
supabase/migrations/           schema versionado (fonte de verdade do banco)
supabase/tests/                recria o banco do zero e testa as regras de RLS
.github/workflows/ci.yml       CI: tipos, lint, testes, build e testes do banco a cada push
```

As telas são carregadas sob demanda (`React.lazy`): o cliente que só agenda não
baixa o painel de gestão.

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
`GEMINI_API_KEY`, `EVOLUTION_URL`, `EVOLUTION_INSTANCE`, `EVOLUTION_API_KEY` e
`CRON_SECRET` (segredo do job de lembretes; ver Deploy).

## Scripts

| Comando | O que faz |
|---|---|
| `npm run dev` / `build` / `preview` | desenvolvimento, build de produção, servir o build |
| `npm run typecheck` | TypeScript do frontend |
| `npm run typecheck:functions` | TypeScript das Edge Functions (requer [Deno](https://deno.com)) |
| `npm run lint` | ESLint |
| `npm test` | testes unitários (Vitest) |
| `npm run test:db` | aplica todas as migrations num Postgres local descartável e compara a saída dos testes de RLS com `supabase/tests/rls_tests.expected` (requer binários do Postgres no PATH; não precisa de Docker). Ao mudar um teste de propósito: `bash supabase/tests/run.sh --update` e revise o diff |

## Banco de dados

Toda mudança de schema é uma migration nova em `supabase/migrations/`:

```bash
# 1. crie supabase/migrations/<timestamp>_<descricao>.sql
npm run test:db                   # 2. valide do zero
supabase db push                  # 3. aplique no projeto linkado
supabase gen types typescript --linked --schema public > src/lib/database.types.ts
```

Não altere o schema pelo Dashboard: o repositório deixaria de refletir o banco.

## Erros em produção

Erros do navegador (telas quebradas, promessas rejeitadas e `console.error` dos
`catch`) são gravados na tabela `client_errors`, com página, usuário e commit do
deploy. Só o backend lê a tabela:

```sql
select created_at, release, url, message from client_errors order by created_at desc limit 50;
```

## Deploy

- **Site:** a Vercel publica automaticamente a cada push na `main`. As variáveis
  `VITE_SUPABASE_*` precisam estar configuradas no projeto da Vercel; a função do
  manifest também as usa.
- **Edge Functions:** `supabase functions deploy` (`send-reminders` e `stripe-webhook`
  sem JWT, conforme `supabase/config.toml`).
- **Lembretes e lista de espera:** o `pg_cron` chama `send-reminders` a cada 10 minutos.
  É preciso o mesmo segredo nos dois lados: `supabase secrets set CRON_SECRET=...` e, no
  Vault do banco, os segredos `cron_secret` (mesmo valor) e `project_url`
  (`https://<project-ref>.supabase.co`).
- **CI:** o GitHub Actions roda tipos, lint, testes unitários, build e testes do banco
  em cada push e pull request.
- **Stripe:** o endpoint do webhook (`/functions/v1/stripe-webhook`) precisa dos eventos
  `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
  `invoice.payment_succeeded`, `customer.subscription.updated` e
  `customer.subscription.deleted`.

## App Android (Play Store)

O app Android é uma TWA (Trusted Web Activity) em [`android/`](android/): abre o site em tela cheia, então toda mudança publicada na Vercel já chega no app sem nova versão na loja.

- Pacote: `com.barberspro.app`. O domínio é provado por [`public/.well-known/assetlinks.json`](public/.well-known/assetlinks.json); sem ele o app mostra a barra do navegador.
- A chave de upload e as senhas ficam **fora do repositório** (`signing.env` + `.jks`). Perder a chave impede publicar atualizações.
- Gerar uma versão (JDK 17 e Android SDK):

  ```bash
  JAVA_HOME=... ANDROID_HOME=... SIGNING_ENV=.../signing.env ./android/build-release.sh
  ```

  Antes de cada envio, aumente `versionCode`/`versionName` em `android/app/build.gradle`.
- Com a assinatura de apps do Google Play ativada, a Play Console mostra a impressão digital SHA-256 da **chave de assinatura do app**. Ela precisa ser adicionada também ao `assetlinks.json`, ao lado da chave de upload.
- Trocar o domínio exige atualizar `hostName` em `android/app/build.gradle` e publicar uma nova versão.
