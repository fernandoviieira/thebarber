-- Análise com IA (Gemini): uma por barbearia por dia (horário de Brasília).
-- A edge function get-ai-insights reserva a linha do dia antes de chamar o Gemini e guarda
-- o texto; quem pedir de novo no mesmo dia recebe a análise salva, sem gastar cota.
-- Só o backend (service_role) lê e grava: RLS ligado e sem policies.

create table if not exists public.ai_insights (
  barbershop_id uuid not null references public.barbershops (id) on delete cascade,
  day           date not null,
  insight       text,
  created_at    timestamptz not null default now(),
  primary key (barbershop_id, day)
);

alter table public.ai_insights enable row level security;

revoke all on table public.ai_insights from public, anon, authenticated;
grant all on table public.ai_insights to service_role;
