import React from 'react';
import {
  Users,
  DollarSign,
  Package,
  LayoutDashboard,
  Settings,
  ReceiptText,
  CalendarDays,
  Banknote,
  History,
  MinusCircle,
  Lock,
  X,
  Crown,
  CreditCard,
} from 'lucide-react';

type ActiveTab =
  | 'dashboard'
  | 'agendamentos'
  | 'lancamento'
  | 'clientes'
  | 'estoque'
  | 'config'
  | 'comissoes'
  | 'historico'
  | 'caixa'
  | 'despesas'
  | 'club'
  | 'billing';

interface SidebarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  isBlocked: boolean;
  barbershopName: string;
  isOpen: boolean;
  onClose: () => void;
}

const SidebarItem = ({
  icon,
  label,
  active,
  onClick,
  disabled = false,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
}) => (
  <button
    onClick={onClick}
    disabled={disabled}
    aria-current={active ? 'page' : undefined}
    className={`w-full flex items-center gap-3 h-9 px-3 rounded-lg text-sm transition-colors ${disabled
      ? 'text-zinc-600 cursor-not-allowed'
      : active
        ? 'bg-zinc-800/80 text-white font-medium'
        : 'text-zinc-400 hover:text-white hover:bg-zinc-800/50'}`}
  >
    <span className={`flex-shrink-0 ${active && !disabled ? 'text-amber-500' : ''}`}>{icon}</span>
    <span className="flex-1 text-left truncate">{label}</span>
    {disabled && <Lock size={12} className="flex-shrink-0" />}
  </button>
);

const Section = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="space-y-0.5">
    <p className="px-3 pt-4 pb-1.5 text-xs font-medium text-zinc-500">{label}</p>
    {children}
  </div>
);

const Sidebar: React.FC<SidebarProps> = ({ activeTab, onTabChange, isBlocked, barbershopName, isOpen, onClose }) => {
  const item = (tab: ActiveTab, label: string, icon: React.ReactNode, lockable = true) => (
    <SidebarItem
      icon={icon}
      label={label}
      active={activeTab === tab}
      onClick={() => onTabChange(tab)}
      disabled={lockable && isBlocked}
    />
  );

  return (
    <>
      {/* Overlay mobile */}
      {isOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[55] lg:hidden" onClick={onClose} aria-hidden="true" />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-[60] w-64 lg:w-60 flex flex-col bg-zinc-950 border-r border-zinc-800/80
          lg:sticky lg:top-16 lg:z-auto lg:h-[calc(100vh-4rem)] lg:translate-x-0
          transition-transform duration-200 ease-out ${isOpen ? 'translate-x-0' : '-translate-x-full'}`}
        aria-label="Menu do painel"
      >
        {/* Cabeçalho só no menu mobile (no desktop o nome já está na barra superior) */}
        <div className="lg:hidden flex items-center justify-between gap-2 h-16 px-4 border-b border-zinc-800/80">
          <p className="font-semibold text-white truncate">{barbershopName || 'Menu'}</p>
          <button onClick={onClose} aria-label="Fechar menu" className="p-2 -mr-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800">
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 scrollbar-hide" aria-label="Menu principal">
          <Section label="Geral">
            {item('dashboard', 'Visão geral', <LayoutDashboard size={16} />, false)}
            {item('agendamentos', 'Agenda', <CalendarDays size={16} />)}
            {item('lancamento', 'Lançar venda', <ReceiptText size={16} />)}
          </Section>

          <Section label="Financeiro">
            {item('caixa', 'Fluxo de caixa', <Banknote size={16} />)}
            {item('comissoes', 'Comissões', <DollarSign size={16} />)}
            {item('despesas', 'Despesas', <MinusCircle size={16} />)}
            {item('historico', 'Histórico de vendas', <History size={16} />)}
          </Section>

          <Section label="Gestão">
            {item('clientes', 'Clientes', <Users size={16} />)}
            {item('club', 'Clube de assinatura', <Crown size={16} />)}
            {item('estoque', 'Estoque', <Package size={16} />)}
            {item('config', 'Configurações', <Settings size={16} />)}
          </Section>
        </nav>

        {/* Plano do SaaS */}
        <div className="p-3 border-t border-zinc-800/80">
          <button
            onClick={() => onTabChange('billing')}
            className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${isBlocked
              ? 'bg-red-500/10 border border-red-500/30 hover:bg-red-500/15'
              : activeTab === 'billing'
                ? 'bg-zinc-800/80'
                : 'hover:bg-zinc-800/50'}`}
          >
            <CreditCard size={16} className={isBlocked ? 'text-red-400' : 'text-zinc-400'} />
            <span className="min-w-0 flex-1">
              <span className={`block text-sm font-medium ${isBlocked ? 'text-red-300' : 'text-zinc-200'}`}>
                {isBlocked ? 'Renovar assinatura' : 'Assinatura'}
              </span>
              <span className="block text-xs text-zinc-500">{isBlocked ? 'Acesso bloqueado' : 'Plano e pagamento'}</span>
            </span>
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
