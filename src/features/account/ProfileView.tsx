import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Settings, ShieldCheck, LogOut, LayoutDashboard, ChevronRight, Download, Trash2, FileText, Loader2 } from 'lucide-react';
import { shopPath } from '@/lib/routes';
import { supabase } from '@/lib/supabase';
import { confirmDialog, notify } from '@/lib/dialog';
import { LEGAL } from '@/lib/legal';

interface ProfileViewProps {
  userName: string;
  email?: string;
  avatarUrl?: string;
  isAdmin: boolean;
  /** slug da barbearia vinculada (null para usuário sem barbearia) */
  slug: string | null;
  onLogout: () => void;
}

const itemClass = 'flex items-center gap-3 px-4 h-14 text-sm font-medium text-zinc-200 hover:bg-zinc-800/60 transition-colors';

const Row: React.FC<{ to: string; icon: React.ReactNode; label: string }> = ({ to, icon, label }) => (
  <Link to={to} className={itemClass}>
    <span className="text-zinc-400">{icon}</span>
    <span className="flex-1">{label}</span>
    <ChevronRight size={16} className="text-zinc-600" />
  </Link>
);

const ActionRow: React.FC<{ onClick: () => void; icon: React.ReactNode; label: string; busy?: boolean; danger?: boolean }> = ({
  onClick, icon, label, busy, danger,
}) => (
  <button type="button" onClick={onClick} disabled={busy} className={`${itemClass} w-full text-left disabled:opacity-60 ${danger ? 'text-red-400' : ''}`}>
    <span className={danger ? 'text-red-400' : 'text-zinc-400'}>{busy ? <Loader2 size={18} className="animate-spin" /> : icon}</span>
    <span className="flex-1">{label}</span>
  </button>
);

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || 'U';

/** Cópia dos dados da própria conta em JSON (LGPD, art. 18: acesso e portabilidade). */
async function downloadMyData() {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Sessão expirada. Entre de novo.');

  const [profile, appointments, club, waitlist] = await Promise.all([
    supabase.from('profiles').select('full_name, phone, role, updated_at').eq('id', user.id).maybeSingle(),
    supabase.from('appointments')
      .select('date, time, service, barber, price, payment_method, status, customer_name, customer_phone, created_at')
      .eq('user_id', user.id).order('date', { ascending: false }),
    supabase.from('club_subscriptions').select('status, current_period_start, current_period_end, cancel_at_period_end, created_at').eq('customer_id', user.id),
    supabase.from('waitlist').select('date, customer_name, customer_phone, created_at').eq('user_id', user.id),
  ]);
  const failed = [profile, appointments, club, waitlist].find((r) => r.error);
  if (failed?.error) throw failed.error;

  const exported = {
    exportado_em: new Date().toISOString(),
    plataforma: LEGAL.brand,
    conta: {
      email: user.email,
      criada_em: user.created_at,
      login_com: user.app_metadata?.provider ?? 'email',
    },
    perfil: profile.data,
    agendamentos: appointments.data,
    clube_de_assinatura: club.data,
    lista_de_espera: waitlist.data,
  };

  const url = URL.createObjectURL(new Blob([JSON.stringify(exported, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `meus-dados-${LEGAL.brand.toLowerCase()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const ProfileView: React.FC<ProfileViewProps> = ({ userName, email, avatarUrl, isAdmin, slug, onLogout }) => {
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.rpc('is_platform_admin').then(({ data }) => { if (active) setIsPlatformAdmin(data === true); });
    return () => { active = false; };
  }, []);

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadMyData();
    } catch (err) {
      notify(`Não foi possível gerar a cópia dos seus dados. ${err instanceof Error ? err.message : ''}`, { tone: 'error' });
    } finally {
      setExporting(false);
    }
  };

  const handleDelete = async () => {
    // Dono de barbearia é barrado pelo servidor, com a orientação de falar com o suporte
    const ok = await confirmDialog(
      'Excluir sua conta? Seus agendamentos futuros serão cancelados, uma assinatura de clube ativa será cancelada e seus dados serão apagados. Isso não pode ser desfeito.',
      { tone: 'error', confirmLabel: 'Sim, excluir minha conta', cancelLabel: 'Voltar' },
    );
    if (!ok) return;

    setDeleting(true);
    try {
      const { error } = await supabase.functions.invoke('delete-account', { body: { confirm: 'EXCLUIR' } });
      if (error) {
        let message = 'Não foi possível excluir a conta agora. Tente de novo.';
        const response = (error as { context?: Response }).context;
        try {
          const body = await response?.json();
          if (body?.error) message = body.error;
        } catch {
          // resposta sem JSON
        }
        if (response?.status === 409) message = message.replace(/\.?$/, `: ${LEGAL.contactEmail}.`);
        notify(message, { tone: response?.status === 409 ? 'warning' : 'error' });
        return;
      }
      await notify('Sua conta foi excluída.');
      onLogout();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 pt-10 pb-24">
      <div className="flex flex-col items-center text-center mb-8">
        <div className="relative">
          {avatarUrl ? (
            <img src={avatarUrl} className="w-20 h-20 rounded-full object-cover border border-zinc-800" alt="" />
          ) : (
            <span className="w-20 h-20 rounded-full border border-zinc-800 bg-zinc-800 flex items-center justify-center text-2xl font-semibold text-zinc-100">
              {initials(userName)}
            </span>
          )}
          {isAdmin && (
            <span className="absolute -bottom-1 -right-1 bg-amber-500 p-1.5 rounded-full border-2 border-zinc-950" title="Administrador">
              <ShieldCheck size={14} className="text-zinc-950" />
            </span>
          )}
        </div>
        <h1 className="mt-4 text-xl font-semibold tracking-tight text-white">{userName}</h1>
        {email && <p className="text-sm text-zinc-500">{email}</p>}
      </div>

      {slug && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 overflow-hidden divide-y divide-zinc-800">
          {isAdmin && <Row to={shopPath.admin(slug)} icon={<LayoutDashboard size={18} />} label="Painel do gestor" />}
          <Row to={shopPath.appointments(slug)} icon={<Calendar size={18} />} label={isAdmin ? 'Agenda da unidade' : 'Meus agendamentos'} />
          {isAdmin && <Row to={shopPath.settings(slug)} icon={<Settings size={18} />} label="Configurações de trabalho" />}
        </div>
      )}

      {isPlatformAdmin && (
        <div className="mt-4 rounded-2xl border border-amber-500/30 bg-amber-500/5 overflow-hidden">
          <Row to="/plataforma" icon={<ShieldCheck size={18} />} label="Painel da plataforma" />
        </div>
      )}

      <h2 className="mt-8 mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">Privacidade e dados</h2>
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 overflow-hidden divide-y divide-zinc-800">
        <ActionRow onClick={handleExport} busy={exporting} icon={<Download size={18} />} label="Baixar meus dados" />
        <Row to="/privacidade" icon={<FileText size={18} />} label="Política de Privacidade" />
        <Row to="/termos" icon={<FileText size={18} />} label="Termos de Uso" />
        <ActionRow onClick={handleDelete} busy={deleting} icon={<Trash2 size={18} />} label="Excluir minha conta" danger />
      </div>

      <button
        onClick={onLogout}
        className="mt-6 w-full flex items-center justify-center gap-2 h-12 rounded-2xl border border-zinc-800 text-sm font-medium text-red-400 hover:bg-red-500/10 transition-colors"
      >
        <LogOut size={16} /> Sair da plataforma
      </button>
    </div>
  );
};

export default ProfileView;
