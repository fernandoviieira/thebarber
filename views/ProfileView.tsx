import React from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Settings, Plus, ShieldCheck, LogOut, LayoutDashboard } from 'lucide-react';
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

const itemClass = 'w-full flex items-center justify-between p-7 hover:bg-zinc-800 transition-all border-b border-zinc-800 group';

const ProfileView: React.FC<ProfileViewProps> = ({ userName, email, avatarUrl, isAdmin, slug, onLogout }) => (
  <div className="max-w-xl mx-auto px-4 py-12 animate-in fade-in slide-in-from-bottom duration-700 pb-32 text-center">
    <div className="flex flex-col items-center space-y-6 mb-12">
      <div className="relative group">
        <div className="absolute -inset-1.5 bg-gradient-to-r from-amber-500 to-yellow-600 rounded-full blur opacity-25 group-hover:opacity-60 transition duration-1000" />
        <img
          src={avatarUrl || `https://ui-avatars.com/api/?name=${encodeURIComponent(userName || 'U')}&background=f59e0b&color=000&bold=true&size=128`}
          className="relative w-32 h-32 rounded-full border-4 border-black object-cover shadow-2xl"
          alt="Avatar"
        />
        {isAdmin && (
          <div className="absolute bottom-1 right-1 bg-amber-500 p-2.5 rounded-full border-4 border-black shadow-xl">
            <ShieldCheck size={24} className="text-black" />
          </div>
        )}
      </div>
      <div className="space-y-2">
        <h2 className="text-4xl font-black uppercase tracking-tighter italic">{userName}</h2>
        <p className="text-zinc-500 font-mono text-xs tracking-widest">{email}</p>
      </div>
    </div>

    <div className="space-y-6 max-w-md mx-auto">
      <div className="bg-zinc-900/80 backdrop-blur-md border border-zinc-800 rounded-[3rem] overflow-hidden shadow-2xl text-left">
        {isAdmin && slug && (
          <Link to={shopPath.admin(slug)} className={`${itemClass} text-amber-500`}>
            <div className="flex items-center gap-5">
              <LayoutDashboard size={24} className="group-hover:rotate-6 transition-transform" />
              <span className="font-black uppercase text-xs tracking-[0.2em]">Painel do Gestor</span>
            </div>
            <Plus size={18} className="text-zinc-700" />
          </Link>
        )}
        {slug && (
          <Link to={shopPath.appointments(slug)} className={itemClass}>
            <div className="flex items-center gap-5">
              <Calendar size={24} className="text-amber-500 group-hover:scale-110 transition-transform" />
              <span className="font-black uppercase text-xs tracking-[0.2em]">{isAdmin ? 'Agenda da Unidade' : 'Meus Agendamentos'}</span>
            </div>
            <Plus size={18} className="text-zinc-700" />
          </Link>
        )}
        {isAdmin && slug && (
          <Link to={shopPath.settings(slug)} className={`${itemClass} text-zinc-300`}>
            <div className="flex items-center gap-5">
              <Settings size={24} className="group-hover:rotate-90 transition-transform duration-500" />
              <span className="font-black uppercase text-xs tracking-[0.2em]">Configurações de Trabalho</span>
            </div>
            <Plus size={18} className="text-zinc-700" />
          </Link>
        )}
        <button onClick={onLogout} className="w-full flex items-center gap-5 p-7 hover:bg-red-500/10 transition-all text-red-500 group">
          <LogOut size={24} className="group-hover:-translate-x-1 transition-transform" />
          <span className="font-black uppercase text-xs tracking-[0.2em]">Sair da Plataforma</span>
        </button>
      </div>
    </div>
  </div>
);

export default ProfileView;
