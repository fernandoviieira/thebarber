import React from 'react';
import { Scissors, User, Menu } from 'lucide-react';

interface HeaderProps {
  title: string;
  isAdmin: boolean;
  onLogoClick: () => void;
  onProfileClick: () => void;
  showMenuButton?: boolean;
  onMenuClick?: () => void;
}

const Header: React.FC<HeaderProps> = ({
  title,
  isAdmin,
  onLogoClick,
  onProfileClick,
  showMenuButton = false,
  onMenuClick
}) => {
  return (
    <header className="sticky top-0 z-50 bg-zinc-950/85 backdrop-blur-md border-b border-zinc-800/80">
      <div className={`${showMenuButton ? 'max-w-none' : 'max-w-6xl'} mx-auto h-16 px-4 md:px-6 flex items-center justify-between gap-3`}>
        {showMenuButton && onMenuClick && (
          <button
            onClick={onMenuClick}
            className="lg:hidden -ml-1 h-10 w-10 inline-flex items-center justify-center rounded-lg text-zinc-300 hover:bg-zinc-800 hover:text-white transition-colors flex-shrink-0"
            aria-label="Abrir menu"
          >
            <Menu size={22} />
          </button>
        )}

        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-3 min-w-0 flex-1 text-left rounded-lg"
          aria-label={`${title} — início`}
        >
          <span className="h-9 w-9 rounded-xl bg-amber-500 inline-flex items-center justify-center flex-shrink-0">
            <Scissors size={18} className="text-zinc-950" />
          </span>
          <span className="text-base md:text-lg font-semibold text-white tracking-tight truncate">{title}</span>
        </button>

        <button
          onClick={onProfileClick}
          className="h-10 inline-flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 pl-2.5 pr-2.5 sm:pr-4 text-sm font-medium text-zinc-300 hover:border-zinc-700 hover:text-white transition-colors flex-shrink-0"
        >
          <span className="h-6 w-6 rounded-full bg-zinc-800 inline-flex items-center justify-center">
            <User size={14} className="text-amber-500" />
          </span>
          <span className="hidden sm:inline">{isAdmin ? 'Admin' : 'Perfil'}</span>
        </button>
      </div>
    </header>
  );
};

export default Header;
