import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';

interface WaitlistPromptProps {
  barbershopId: string;
  barberId: string | null;
  barberName?: string;
  /** YYYY-MM-DD */
  date: string;
}

const formatPhone = (value: string) => {
  const digits = value.replace(/\D/g, '').slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 7) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
};

const formatDay = (date: string) => {
  const [, m, d] = date.split('-');
  return `${d}/${m}`;
};

/**
 * "Avise-me se abrir horário": entra na lista de espera do dia (RPC join_waitlist).
 * Quando alguém cancela naquele dia, o cliente recebe um WhatsApp (edge function send-reminders).
 */
const WaitlistPrompt: React.FC<WaitlistPromptProps> = ({ barbershopId, barberId, barberName, date }) => {
  const [open, setOpen] = useState(false);
  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  // Pré-preenche com o telefone do perfil
  useEffect(() => {
    if (!open || phone) return;
    let cancelled = false;
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase.from('profiles').select('phone').eq('id', user.id).maybeSingle();
      if (!cancelled && data?.phone) setPhone(formatPhone(data.phone));
    })();
    return () => { cancelled = true; };
  }, [open, phone]);

  const submit = async () => {
    setStatus('saving');
    setError(null);
    const { data, error: rpcError } = await supabase.rpc('join_waitlist', {
      p_barbershop_id: barbershopId,
      p_date: date,
      p_barber_id: barberId ?? undefined,
      p_phone: phone || undefined,
    });
    const result = data as { success?: boolean; error?: string } | null;
    if (rpcError || !result?.success) {
      setError(result?.error || 'Não foi possível entrar na lista de espera. Tente novamente.');
      setStatus('idle');
      return;
    }
    setStatus('done');
  };

  if (status === 'done') {
    return (
      <div role="status" className="flex items-start gap-3 bg-green-500/10 border border-green-500/30 text-green-300 rounded-2xl p-4 text-xs font-bold">
        <CheckCircle2 size={16} className="flex-shrink-0 mt-0.5" />
        <span>
          Pronto! Se vagar um horário em {formatDay(date)}{barberName ? ` com ${barberName}` : ''}, avisamos você pelo WhatsApp.
        </span>
      </div>
    );
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="w-full flex items-center justify-center gap-2 border border-dashed border-zinc-700 hover:border-amber-500/60 text-zinc-400 hover:text-amber-500 rounded-2xl py-3 text-[10px] font-black uppercase italic tracking-widest transition-all"
      >
        <BellRing size={14} />
        Nenhum horário bom? Avise-me se vagar em {formatDay(date)}
      </button>
    );
  }

  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-4 space-y-3">
      <p className="text-[10px] font-black uppercase italic tracking-widest text-amber-500 flex items-center gap-2">
        <BellRing size={14} /> Lista de espera de {formatDay(date)}
      </p>
      <p className="text-xs text-zinc-400">
        Se alguém cancelar neste dia{barberName ? ` com ${barberName}` : ''}, mandamos uma mensagem no seu WhatsApp.
      </p>
      <input
        type="tel"
        inputMode="numeric"
        aria-label="WhatsApp para o aviso"
        placeholder="WhatsApp"
        value={phone}
        onChange={(e) => setPhone(formatPhone(e.target.value))}
        className="w-full bg-black border border-zinc-800 rounded-xl p-3 text-white text-sm font-bold outline-none focus:border-amber-500"
      />
      {error && <p role="alert" className="text-red-400 text-xs font-bold">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="flex-1 bg-zinc-800 text-white font-black py-3 rounded-xl uppercase italic text-[10px]"
        >
          Agora não
        </button>
        <button
          type="button"
          disabled={status === 'saving' || phone.replace(/\D/g, '').length < 10}
          onClick={submit}
          className="flex-1 bg-amber-500 text-black font-black py-3 rounded-xl uppercase italic text-[10px] disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {status === 'saving' && <Loader2 size={12} className="animate-spin" />}
          Avise-me
        </button>
      </div>
    </div>
  );
};

export default WaitlistPrompt;
