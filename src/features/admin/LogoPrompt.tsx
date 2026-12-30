import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { dismissLogoPrompt } from '@/lib/shopLogo';
import LogoUploader from './LogoUploader';

interface LogoPromptProps {
  barbershopId: string;
  shopName: string;
}

/**
 * Aparece uma vez para barbearias sem logo. "Agora não" grava a resposta no banco,
 * então o aviso não volta em outro aparelho. A logo pode ser trocada depois em Configurações > Unidade.
 */
const LogoPrompt: React.FC<LogoPromptProps> = ({ barbershopId, shopName }) => {
  const { reloadProfile } = useAuth();
  const [closing, setClosing] = useState(false);
  const [hidden, setHidden] = useState(false);

  const dismiss = async () => {
    setClosing(true);
    setHidden(true);
    try {
      await dismissLogoPrompt(barbershopId);
      await reloadProfile();
    } finally {
      setClosing(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') void dismiss(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (hidden) return null;

  return (
    <div className="fixed inset-0 z-[900] flex items-end sm:items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="logo-prompt-title"
        className="w-full max-w-md bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-150"
      >
        <div className="space-y-2">
          <h2 id="logo-prompt-title" className="text-2xl font-semibold text-white">Coloque a logo da sua barbearia</h2>
          <p className="text-sm text-zinc-400">
            Ela aparece no topo do app e na página onde seus clientes agendam. Você pode trocar quando quiser
            em Configurações, na aba Unidade.
          </p>
        </div>

        <LogoUploader barbershopId={barbershopId} shopName={shopName} logoPath={null} />

        <div className="flex justify-end">
          <Button variant="ghost" onClick={dismiss} loading={closing}>Agora não</Button>
        </div>
      </div>
    </div>
  );
};

export default LogoPrompt;
