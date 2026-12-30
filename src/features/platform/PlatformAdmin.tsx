// /plataforma: painel do dono do BarbersPro (só quem está em public.platform_admins).
// Barbearias e situação da licença, inadimplentes, liberação manual de licença,
// erros do app e falhas das edge functions (pagamento, WhatsApp, exclusão de conta).
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bug, ChevronDown, ExternalLink, Loader2, MessageCircle, RefreshCw, Search, ServerCrash, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { confirmDialog, notify } from '@/lib/dialog';
import { Badge, Button, Card, inputClass } from '@/components/ui';
import type { Database } from '@/lib/database.types';

type Fn = Database['public']['Functions'];
type Shop = Fn['platform_shops']['Returns'][number];
type ClientError = Fn['platform_client_errors']['Returns'][number];
type OpsEvent = Fn['platform_ops_events']['Returns'][number];
type Overview = {
  users_total: number; users_7d: number; users_30d: number; shops_7d: number;
  appointments_7d: number; appointments_30d: number; client_errors_24h: number; ops_errors_24h: number;
};

const STATE: Record<string, { label: string; tone: 'green' | 'amber' | 'red' | 'neutral' | 'blue' }> = {
  em_dia: { label: 'Em dia', tone: 'green' },
  teste: { label: 'Em teste', tone: 'blue' },
  inadimplente: { label: 'Inadimplente', tone: 'red' },
  teste_vencido: { label: 'Teste vencido', tone: 'neutral' },
  cancelado: { label: 'Cancelado', tone: 'neutral' },
};

type Filter = 'todas' | 'inadimplente' | 'vencendo' | 'teste' | 'teste_vencido' | 'em_dia';
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'todas', label: 'Todas' },
  { id: 'inadimplente', label: 'Inadimplentes' },
  { id: 'vencendo', label: 'Vencendo em 7 dias' },
  { id: 'teste', label: 'Em teste' },
  { id: 'teste_vencido', label: 'Teste vencido' },
  { id: 'em_dia', label: 'Em dia' },
];

const LICENSE_OPTIONS = [
  { label: 'Mensal PRO (1 mês)', plan: 'Mensal PRO', months: 1 },
  { label: 'Semestral ELITE (6 meses)', plan: 'Semestral ELITE', months: 6 },
  { label: 'Anual BLACK (12 meses)', plan: 'Anual BLACK', months: 12 },
];

const DAY = 24 * 3600 * 1000;

/** Data em que a licença (ou o teste) termina. */
const endOf = (s: Shop) =>
  s.license_state === 'teste' || (!s.expires_at && s.trial_ends_at) ? s.trial_ends_at : s.expires_at;

const daysUntil = (iso: string | null) => (iso ? Math.ceil((new Date(iso).getTime() - Date.now()) / DAY) : null);

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '—');
const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function dueLabel(s: Shop): string {
  const d = daysUntil(endOf(s));
  if (d === null) return 'sem data';
  if (d < 0) return `venceu há ${-d} dia${d === -1 ? '' : 's'}`;
  if (d === 0) return 'vence hoje';
  return `vence em ${d} dia${d === 1 ? '' : 's'}`;
}

function whatsappLink(s: Shop): string | null {
  const digits = (s.phone ?? '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  const number = digits.startsWith('55') ? digits : `55${digits}`;
  const first = (s.owner_name ?? '').trim().split(/\s+/)[0] || 'tudo bem';
  const text = s.license_state === 'inadimplente' || s.license_state === 'teste_vencido'
    ? `Olá, ${first}! Aqui é do BarbersPro. Vi que a licença da ${s.name} venceu. Posso te ajudar a renovar?`
    : `Olá, ${first}! Aqui é do BarbersPro. Como está sendo usar o sistema na ${s.name}?`;
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}

const Stat: React.FC<{ label: string; value: React.ReactNode; hint?: string; tone?: string }> = ({ label, value, hint, tone }) => (
  <Card className="!p-4">
    <p className="text-xs text-zinc-500">{label}</p>
    <p className={`mt-1 text-2xl font-semibold tracking-tight ${tone ?? 'text-white'}`}>{value}</p>
    {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
  </Card>
);

const LicenseForm: React.FC<{ shop: Shop; onDone: () => void }> = ({ shop, onDone }) => {
  const [option, setOption] = useState(0);
  const [saving, setSaving] = useState(false);

  // Soma a partir do vencimento atual, se ainda estiver no futuro (como o pagamento pelo Stripe)
  const newExpiry = useMemo(() => {
    const current = shop.expires_at ? new Date(shop.expires_at) : null;
    const base = current && current.getTime() > Date.now() ? current : new Date();
    const d = new Date(base);
    d.setMonth(d.getMonth() + LICENSE_OPTIONS[option].months);
    return d;
  }, [shop.expires_at, option]);

  const save = async () => {
    const opt = LICENSE_OPTIONS[option];
    const ok = await confirmDialog(
      `Liberar ${opt.plan} para ${shop.name} até ${newExpiry.toLocaleDateString('pt-BR')}? Use isto para pagamentos recebidos fora do Stripe (Pix, dinheiro).`,
      { confirmLabel: 'Liberar licença', cancelLabel: 'Voltar' },
    );
    if (!ok) return;
    setSaving(true);
    const { error } = await supabase.rpc('platform_set_license', {
      p_barbershop: shop.id, p_expires_at: newExpiry.toISOString(), p_plan: opt.plan,
    });
    setSaving(false);
    if (error) {
      notify(`Não foi possível liberar: ${error.message}`, { tone: 'error' });
      return;
    }
    notify(`Licença da ${shop.name} liberada até ${newExpiry.toLocaleDateString('pt-BR')}.`);
    onDone();
  };

  return (
    <div className="mt-3 flex flex-col sm:flex-row gap-2 sm:items-center rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
      <select value={option} onChange={(e) => setOption(Number(e.target.value))} className={`${inputClass} sm:max-w-xs`} aria-label="Plano">
        {LICENSE_OPTIONS.map((o, i) => <option key={o.plan} value={i}>{o.label}</option>)}
      </select>
      <span className="text-xs text-zinc-400 flex-1">Novo vencimento: {newExpiry.toLocaleDateString('pt-BR')}</span>
      <Button size="sm" onClick={save} loading={saving}>Liberar</Button>
    </div>
  );
};

const ShopRow: React.FC<{ shop: Shop; onChanged: () => void }> = ({ shop, onChanged }) => {
  const [open, setOpen] = useState(false);
  const state = STATE[shop.license_state] ?? { label: shop.license_state, tone: 'neutral' as const };
  const wa = whatsappLink(shop);
  const d = daysUntil(endOf(shop));
  const urgent = d !== null && d <= 7;

  return (
    <li className="px-4 py-3">
      <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-medium text-white truncate">{shop.name}</span>
            <Badge tone={state.tone}>{state.label}</Badge>
            {!shop.accepts_bookings && <Badge tone="red">agenda bloqueada</Badge>}
          </div>
          <p className="text-xs text-zinc-500 truncate">
            {shop.owner_name || 'sem nome'} · {shop.owner_email || 'sem e-mail'}{shop.phone ? ` · ${shop.phone}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-zinc-400 shrink-0">
          <span title="Plano atual">{shop.current_plan || '—'}</span>
          <span className={urgent ? 'text-amber-400' : ''} title={fmtDate(endOf(shop))}>{dueLabel(shop)}</span>
          <span title="Agendamentos criados nos últimos 30 dias">{shop.appointments_30d} agend./30d</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {wa && (
            <a href={wa} target="_blank" rel="noopener noreferrer" className="h-9 w-9 rounded-lg flex items-center justify-center text-emerald-400 hover:bg-emerald-500/10" title="Chamar no WhatsApp">
              <MessageCircle size={16} />
            </a>
          )}
          <a href={`/${shop.slug}`} target="_blank" rel="noopener noreferrer" className="h-9 w-9 rounded-lg flex items-center justify-center text-zinc-400 hover:bg-zinc-800" title="Abrir página da barbearia">
            <ExternalLink size={16} />
          </a>
          <Button size="sm" variant="ghost" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            Detalhes <ChevronDown size={14} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
          </Button>
        </div>
      </div>
      {open && (
        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div><p className="text-zinc-500">Cadastro</p><p className="text-zinc-200">{fmtDate(shop.created_at)}</p></div>
          <div><p className="text-zinc-500">Fim do teste</p><p className="text-zinc-200">{fmtDate(shop.trial_ends_at)}</p></div>
          <div><p className="text-zinc-500">Vencimento da licença</p><p className="text-zinc-200">{fmtDate(shop.expires_at)}</p></div>
          <div><p className="text-zinc-500">Último atendimento</p><p className="text-zinc-200">{shop.last_appointment ? fmtDate(`${shop.last_appointment}T12:00:00`) : '—'}</p></div>
          <div><p className="text-zinc-500">Barbeiros</p><p className="text-zinc-200">{shop.barbers}</p></div>
          <div><p className="text-zinc-500">Clientes cadastrados</p><p className="text-zinc-200">{shop.customers}</p></div>
          <div><p className="text-zinc-500">Status no Stripe</p><p className="text-zinc-200">{shop.subscription_status || '—'}</p></div>
          <div><p className="text-zinc-500">Link</p><p className="text-zinc-200">/{shop.slug}</p></div>
          <div className="col-span-2 sm:col-span-4">
            <LicenseForm shop={shop} onDone={() => { setOpen(false); onChanged(); }} />
          </div>
        </div>
      )}
    </li>
  );
};

const PlatformAdmin: React.FC = () => {
  const [status, setStatus] = useState<'loading' | 'denied' | 'ready'>('loading');
  const [refreshing, setRefreshing] = useState(false);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [shops, setShops] = useState<Shop[]>([]);
  const [errors, setErrors] = useState<ClientError[]>([]);
  const [events, setEvents] = useState<OpsEvent[]>([]);
  const [filter, setFilter] = useState<Filter>('todas');
  const [query, setQuery] = useState('');

  const load = useCallback(async () => {
    setRefreshing(true);
    const [ov, sh, er, ev] = await Promise.all([
      supabase.rpc('platform_overview'),
      supabase.rpc('platform_shops'),
      supabase.rpc('platform_client_errors', { p_days: 7 }),
      supabase.rpc('platform_ops_events', { p_days: 14 }),
    ]);
    setRefreshing(false);
    if (ov.error) {
      setStatus('denied');
      return;
    }
    setOverview(ov.data as unknown as Overview);
    setShops(sh.data ?? []);
    setErrors(er.data ?? []);
    setEvents(ev.data ?? []);
    setStatus('ready');
  }, []);

  useEffect(() => {
    document.title = 'Plataforma · BarbersPro';
    load();
  }, [load]);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const s of shops) c[s.license_state] = (c[s.license_state] ?? 0) + 1;
    c.vencendo = shops.filter((s) => {
      const d = daysUntil(endOf(s));
      return (s.license_state === 'em_dia' || s.license_state === 'teste') && d !== null && d <= 7;
    }).length;
    return c;
  }, [shops]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return shops.filter((s) => {
      if (filter === 'vencendo') {
        const d = daysUntil(endOf(s));
        if (!((s.license_state === 'em_dia' || s.license_state === 'teste') && d !== null && d <= 7)) return false;
      } else if (filter !== 'todas' && s.license_state !== filter) return false;
      if (!q) return true;
      return [s.name, s.slug, s.owner_email, s.owner_name, s.phone].some((v) => v?.toLowerCase().includes(q));
    });
  }, [shops, filter, query]);

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <Loader2 className="animate-spin text-amber-500" size={32} />
      </div>
    );
  }

  if (status === 'denied') {
    return (
      <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center gap-3 text-center px-6">
        <p className="text-lg font-semibold text-white">Página não encontrada</p>
        <Link to="/" className="text-sm text-amber-400 hover:text-amber-300">Voltar para o início</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      <div className="max-w-6xl mx-auto px-4 md:px-6 py-8 space-y-8">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="h-10 w-10 rounded-xl bg-amber-500 text-zinc-950 flex items-center justify-center"><ShieldCheck size={20} /></span>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">Plataforma</h1>
              <p className="text-sm text-zinc-500">Visível só para você</p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={load} loading={refreshing}>
            {!refreshing && <RefreshCw size={14} />} Atualizar
          </Button>
        </div>

        {overview && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat label="Barbearias" value={shops.length} hint={`+${overview.shops_7d} nos últimos 7 dias`} />
            <Stat label="Em dia (pagantes)" value={counts.em_dia ?? 0} tone="text-emerald-400" />
            <Stat label="Em teste" value={counts.teste ?? 0} hint={`${counts.vencendo ?? 0} vencendo em 7 dias`} tone="text-sky-400" />
            <Stat label="Inadimplentes" value={counts.inadimplente ?? 0} hint={`${counts.teste_vencido ?? 0} testes vencidos`} tone={(counts.inadimplente ?? 0) > 0 ? 'text-red-400' : 'text-white'} />
            <Stat label="Usuários" value={overview.users_total} hint={`+${overview.users_7d} em 7 dias · +${overview.users_30d} em 30`} />
            <Stat label="Agendamentos (7 dias)" value={overview.appointments_7d} hint={`${overview.appointments_30d} em 30 dias`} />
            <Stat label="Erros do app (24h)" value={overview.client_errors_24h} tone={overview.client_errors_24h > 0 ? 'text-amber-400' : 'text-white'} />
            <Stat label="Falhas do servidor (24h)" value={overview.ops_errors_24h} tone={overview.ops_errors_24h > 0 ? 'text-red-400' : 'text-white'} />
          </div>
        )}

        <section className="space-y-3">
          <div className="flex flex-col md:flex-row md:items-center gap-3 justify-between">
            <h2 className="text-lg font-semibold tracking-tight">Barbearias</h2>
            <div className="relative md:w-72">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar nome, e-mail, telefone" className={`${inputClass} pl-9`} />
            </div>
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {FILTERS.map((f) => {
              const n = f.id === 'todas' ? shops.length : counts[f.id] ?? 0;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`shrink-0 rounded-full border px-3 h-8 text-xs font-medium transition-colors ${filter === f.id ? 'border-amber-500 bg-amber-500/10 text-amber-300' : 'border-zinc-800 text-zinc-400 hover:text-white'}`}
                >
                  {f.label} <span className="text-zinc-500">{n}</span>
                </button>
              );
            })}
          </div>
          <Card padded={false}>
            {visible.length === 0
              ? <p className="px-4 py-8 text-center text-sm text-zinc-500">Nenhuma barbearia neste filtro.</p>
              : <ul className="divide-y divide-zinc-800">{visible.map((s) => <ShopRow key={s.id} shop={s} onChanged={load} />)}</ul>}
          </Card>
          <p className="text-xs text-zinc-500">
            "Agenda bloqueada": licença vencida há mais de 3 dias. Os clientes não conseguem agendar online até a renovação.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight flex items-center gap-2"><ServerCrash size={18} className="text-red-400" /> Falhas do servidor (14 dias)</h2>
          <p className="text-xs text-zinc-500">Pagamentos que não foram aplicados, cobranças recusadas, WhatsApp que não saiu e exclusões de conta com erro.</p>
          <Card padded={false}>
            {events.length === 0
              ? <p className="px-4 py-8 text-center text-sm text-zinc-500">Nenhuma falha registrada.</p>
              : (
                <ul className="divide-y divide-zinc-800">
                  {events.map((e, i) => (
                    <li key={i} className="px-4 py-3">
                      <div className="flex items-start gap-3">
                        <Badge tone={e.level === 'error' ? 'red' : e.level === 'warning' ? 'amber' : 'neutral'}>{e.source}</Badge>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm text-zinc-200 break-words">{e.message}</p>
                          {e.context && (
                            <details className="mt-1">
                              <summary className="cursor-pointer text-xs text-zinc-500">detalhes</summary>
                              <pre className="mt-1 text-xs text-zinc-400 whitespace-pre-wrap break-all">{JSON.stringify(e.context, null, 2)}</pre>
                            </details>
                          )}
                        </div>
                        <span className="text-xs text-zinc-500 shrink-0">{fmtDateTime(e.created_at)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
          </Card>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight flex items-center gap-2"><Bug size={18} className="text-amber-400" /> Erros do app (7 dias)</h2>
          <Card padded={false}>
            {errors.length === 0
              ? <p className="px-4 py-8 text-center text-sm text-zinc-500">Nenhum erro registrado.</p>
              : (
                <ul className="divide-y divide-zinc-800">
                  {errors.map((e, i) => (
                    <li key={i} className="px-4 py-3 flex items-start gap-3">
                      <AlertTriangle size={16} className="text-amber-400 mt-0.5 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm text-zinc-200 break-words">{e.message}</p>
                        <p className="text-xs text-zinc-500 truncate">{e.url || '—'}{e.release ? ` · versão ${e.release.slice(0, 7)}` : ''}</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-sm font-medium text-white">{e.occurrences}×</p>
                        <p className="text-xs text-zinc-500">{e.users} usuário{e.users === 1 ? '' : 's'} · {fmtDateTime(e.last_seen)}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
          </Card>
        </section>
      </div>
    </div>
  );
};

export default PlatformAdmin;
