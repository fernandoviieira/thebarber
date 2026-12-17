import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Settings, ShieldCheck, LogOut, LayoutDashboard, ChevronRight } from 'lucide-react';
import { shopPath } from '@/lib/routes';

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

const ProfileView: React.FC<ProfileViewProps> = ({ userName, email, avatarUrl, isAdmin, slug, onLogout }) => (
  <div className="max-w-md mx-auto px-4 pt-10 pb-24">
    <div className="flex flex-col items-center text-center mb-8">
      <div className="relative">
        <img
          src={avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(userName || 'U')}&background=27272a&color=fafafa&bold=true&size=128`}
          className="w-20 h-20 rounded-full object-cover border border-zinc-800"
          alt=""
        />
        {isAdmin && (
          <span className="absolute -bottom-1 -right-1 bg-amber-500 p-1.5 rounded-full border-2 border-zinc-950" title="Administrador">
            <ShieldCheck size={14} className="text-zinc-950" />
          </span>
        )}
      </div>
      <h1 className="mt-4 text-xl font-semibold tracking-tight text-white">{userName}</h1>
      {email && <p className="text-sm text-zinc-500">{email}</p>}
    </div>

    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 overflow-hidden divide-y divide-zinc-800">
      {isAdmin && slug && <Row to={shopPath.admin(slug)} icon={<LayoutDashboard size={18} />} label="Painel do gestor" />}
      {slug && <Row to={shopPath.appointments(slug)} icon={<Calendar size={18} />} label={isAdmin ? 'Agenda da unidade' : 'Meus agendamentos'} />}
      {isAdmin && slug && <Row to={shopPath.settings(slug)} icon={<Settings size={18} />} label="Configurações de trabalho" />}
    </div>

    <button
      onClick={onLogout}
      className="mt-4 w-full flex items-center justify-center gap-2 h-12 rounded-2xl border border-zinc-800 text-sm font-medium text-red-400 hover:bg-red-500/10 transition-colors"
    >
      <LogOut size={16} /> Sair da plataforma
    </button>
  </div>
);

export default ProfileView;
