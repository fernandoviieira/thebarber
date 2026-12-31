import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Loader2, QrCode } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { buildPixPayload, formatPixKey } from '@/lib/pix';

export interface ShopPix {
  pix_key: string;
  pix_name: string;
  pix_city: string;
}

interface PixPaymentProps {
  shop: ShopPix;
  appointmentId: string;
  amount: number;
  required: boolean;
  reportedAt: string | null;
  paidAt: string | null;
  onReported?: (at: string) => void;
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

/**
 * Pagamento por Pix com a chave da própria barbearia: QR Code e copia e cola já com o valor.
 * O app não recebe nem confirma o dinheiro; o cliente avisa que pagou e a barbearia confere no banco.
 */
const PixPayment: React.FC<PixPaymentProps> = ({ shop, appointmentId, amount, required, reportedAt, paidAt, onReported }) => {
  const payload = useMemo(
    () => buildPixPayload({
      key: shop.pix_key,
      name: shop.pix_name,
      city: shop.pix_city,
      amount,
      txid: appointmentId.replace(/-/g, '').slice(0, 20),
    }),
    [shop, amount, appointmentId],
  );
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reported, setReported] = useState<string | null>(reportedAt);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    import('qrcode')
      .then((m) => m.default.toDataURL(payload, { margin: 1, width: 440, errorCorrectionLevel: 'M' }))
      .then((url) => { if (!cancelled) setQr(url); })
      .catch(() => { if (!cancelled) setQr(null); });
    return () => { cancelled = true; };
  }, [payload]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(payload);
    } catch {
      // navegador sem permissão de área de transferência: seleciona o texto para copiar à mão
      const el = document.getElementById(`pix-code-${appointmentId}`) as HTMLTextAreaElement | null;
      el?.select();
      document.execCommand?.('copy');
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const report = async () => {
    setReporting(true);
    setError(null);
    const { data, error: err } = await supabase
      .from('appointments')
      .update({ pix_reported_at: new Date().toISOString() })
      .eq('id', appointmentId)
      .select('pix_reported_at')
      .maybeSingle();
    setReporting(false);
    if (err || !data?.pix_reported_at) {
      setError('Não foi possível avisar a barbearia agora. Tente de novo em instantes.');
      return;
    }
    setReported(data.pix_reported_at);
    onReported?.(data.pix_reported_at);
  };

  if (paidAt) {
    return (
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex items-center gap-3">
        <Check size={20} className="text-emerald-400 shrink-0" />
        <p className="text-sm text-emerald-200">A barbearia confirmou o seu Pix de {brl(amount)}.</p>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4" aria-labelledby={`pix-title-${appointmentId}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id={`pix-title-${appointmentId}`} className="text-base font-semibold text-white flex items-center gap-2">
            <QrCode size={18} className="text-amber-400" />
            {required ? 'Pague o sinal pelo Pix' : 'Pagar adiantado pelo Pix'}
          </h3>
          <p className="mt-1 text-sm text-zinc-400">
            {required
              ? 'A barbearia pede este sinal para garantir o seu horário.'
              : 'Opcional. Se preferir, pague na barbearia.'}
          </p>
        </div>
        <p className="text-xl font-semibold text-white tabular-nums whitespace-nowrap">{brl(amount)}</p>
      </div>

      <div className="mx-auto w-full max-w-[220px] aspect-square rounded-xl bg-white p-2">
        {qr ? (
          <img src={qr} alt={`QR Code do Pix de ${brl(amount)} para ${shop.pix_name}`} className="h-full w-full" />
        ) : (
          <div className="h-full w-full flex items-center justify-center text-zinc-400"><Loader2 className="animate-spin" /></div>
        )}
      </div>

      <div className="space-y-2">
        <label htmlFor={`pix-code-${appointmentId}`} className="text-xs font-medium text-zinc-400">Pix copia e cola</label>
        <textarea
          id={`pix-code-${appointmentId}`}
          readOnly
          rows={2}
          value={payload}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full resize-none rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-zinc-300 font-mono break-all focus:outline-none focus:border-amber-500/60"
        />
        <button
          type="button"
          onClick={copy}
          className="w-full h-12 rounded-xl bg-amber-500 text-black text-sm font-semibold flex items-center justify-center gap-2 hover:bg-amber-400 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          {copied ? <><Check size={16} /> Código copiado</> : <><Copy size={16} /> Copiar código Pix</>}
        </button>
      </div>

      <p className="text-xs text-zinc-400">
        Recebedor: <span className="text-zinc-200">{shop.pix_name}</span> · Chave {formatPixKey(shop.pix_key)}
      </p>

      {reported ? (
        <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200" role="status">
          Avisamos a barbearia que você fez o Pix. Ela confirma assim que o valor cair na conta.
        </p>
      ) : (
        <button
          type="button"
          onClick={report}
          disabled={reporting}
          className="w-full h-12 rounded-xl border border-zinc-700 text-sm font-semibold text-white flex items-center justify-center gap-2 hover:bg-zinc-800 transition-colors disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
        >
          {reporting ? <Loader2 size={16} className="animate-spin" /> : null}
          Já fiz o Pix
        </button>
      )}
      {error && <p className="text-sm text-red-300" role="alert">{error}</p>}
    </section>
  );
};

export default PixPayment;
