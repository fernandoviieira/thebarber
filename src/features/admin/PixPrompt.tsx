import React, { useEffect, useState } from 'react';
import { QrCode } from 'lucide-react';
import { Button } from '@/components/ui';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import PixSettings from './PixSettings';

interface PixPromptProps {
  barbershopId: string;
  shopName: string;
}

/**
 * Novidade: aparece uma vez para as barbearias que ainda não configuraram o Pix no agendamento.
 * "Agora não" grava a resposta no banco; dá para configurar depois em Configurações > Unidade.
 */
const PixPrompt: React.FC<PixPromptProps> = ({ barbershopId, shopName }) => {
  const { reloadProfile } = useAuth();
  const [hidden, setHidden] = useState(false);
  const [closing, setClosing] = useState(false);
  const [configuring, setConfiguring] = useState(false);

  const dismiss = async () => {
    setClosing(true);
    setHidden(true);
    try {
      await supabase.from('barbershops').update({ pix_prompt_dismissed_at: new Date().toISOString() }).eq('id', barbershopId);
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
        aria-labelledby="pix-prompt-title"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-3xl p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-150"
      >
        <div className="space-y-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
            <QrCode size={22} />
          </span>
          <h2 id="pix-prompt-title" className="text-2xl font-semibold text-white">Novidade: Pix no agendamento</h2>
          <p className="text-sm text-zinc-400">
            Agora o cliente pode pagar pelo Pix na hora de agendar, direto na sua chave Pix. Você escolhe:
          </p>
          <ul className="space-y-1.5 text-sm text-zinc-300">
            <li>• <span className="text-white font-medium">Sinal obrigatório</span> para segurar o horário (você define a porcentagem)</li>
            <li>• <span className="text-white font-medium">Pix opcional</span> para quem quer pagar adiantado</li>
            <li>• O dinheiro cai na sua conta, sem taxa do BarbersPro</li>
          </ul>
        </div>

        {configuring ? (
          <PixSettings barbershopId={barbershopId} shopName={shopName} onSaved={() => setHidden(true)} />
        ) : (
          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
            <Button variant="ghost" onClick={dismiss} loading={closing}>Agora não</Button>
            <Button onClick={() => setConfiguring(true)}>Configurar o Pix</Button>
          </div>
        )}

        {configuring && (
          <div className="flex justify-end">
            <Button variant="ghost" onClick={dismiss} loading={closing}>Agora não</Button>
          </div>
        )}
      </div>
    </div>
  );
};

export default PixPrompt;
