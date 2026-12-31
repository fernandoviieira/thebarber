import React, { useEffect, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import { PIX_KEY_TYPES, formatPixKey, guessPixKeyType, normalizePixKey, pixText, type PixKeyType } from '@/lib/pix';

type PixMode = 'off' | 'optional' | 'deposit';

interface PixSettingsProps {
  barbershopId: string;
  shopName: string;
  /** chamado depois de salvar com sucesso */
  onSaved?: (mode: PixMode) => void;
}

const MODES: { value: PixMode; title: string; text: string }[] = [
  { value: 'off', title: 'Desligado', text: 'O cliente paga só na barbearia.' },
  { value: 'optional', title: 'Opcional', text: 'O cliente pode pagar o serviço adiantado pelo Pix, se quiser.' },
  { value: 'deposit', title: 'Sinal obrigatório', text: 'O cliente paga uma parte pelo Pix para garantir o horário.' },
];

const PERCENTS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

const field =
  'w-full h-11 rounded-xl bg-zinc-950 border border-zinc-800 px-3 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-500/70';

/**
 * Pix no agendamento com a chave da própria barbearia. O dinheiro vai direto para a conta do dono:
 * o app só gera o código com o valor, e o dono confirma o recebimento na agenda.
 */
const PixSettings: React.FC<PixSettingsProps> = ({ barbershopId, shopName, onSaved }) => {
  const { reloadProfile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [mode, setMode] = useState<PixMode>('off');
  const [percent, setPercent] = useState(30);
  const [keyType, setKeyType] = useState<PixKeyType>('phone');
  const [keyValue, setKeyValue] = useState('');
  const [name, setName] = useState(pixText(shopName, 25));
  const [city, setCity] = useState('');

  useEffect(() => {
    let cancelled = false;
    supabase
      .from('barbershops')
      .select('pix_mode, pix_deposit_percent, pix_key, pix_name, pix_city')
      .eq('id', barbershopId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        if (data) {
          setMode((data.pix_mode as PixMode) ?? 'off');
          setPercent(data.pix_deposit_percent ?? 30);
          if (data.pix_key) {
            setKeyType(guessPixKeyType(data.pix_key));
            setKeyValue(formatPixKey(data.pix_key));
          }
          if (data.pix_name) setName(data.pix_name);
          if (data.pix_city) setCity(data.pix_city);
        }
        setLoading(false);
      });
    return () => { cancelled = true; };
  }, [barbershopId]);

  const save = async () => {
    setError(null);
    setSaved(false);
    let key: string | null = null;
    const cleanName = pixText(name, 25);
    const cleanCity = pixText(city, 15);

    if (mode !== 'off' || keyValue.trim()) {
      const normalized = normalizePixKey(keyType, keyValue);
      if ('error' in normalized) { setError(normalized.error); return; }
      key = normalized.key;
      if (cleanName.length < 2) { setError('Informe o nome de quem recebe o Pix.'); return; }
      if (cleanCity.length < 2) { setError('Informe a cidade.'); return; }
    }

    setSaving(true);
    const { error: err } = await supabase
      .from('barbershops')
      .update({
        pix_mode: mode,
        pix_deposit_percent: percent,
        pix_key: key,
        pix_name: key ? cleanName : null,
        pix_city: key ? cleanCity : null,
        pix_prompt_dismissed_at: new Date().toISOString(),
      })
      .eq('id', barbershopId);
    setSaving(false);

    if (err) {
      setError('Não foi possível salvar agora. Confira os dados e tente de novo.');
      return;
    }
    setName(cleanName);
    setCity(cleanCity);
    setSaved(true);
    await reloadProfile();
    onSaved?.(mode);
  };

  if (loading) {
    return <div className="flex justify-center py-6 text-zinc-400"><Loader2 className="animate-spin" /></div>;
  }

  const placeholder = PIX_KEY_TYPES.find((t) => t.value === keyType)?.placeholder;

  return (
    <div className="space-y-5 text-left">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-zinc-300 mb-2">Como o cliente paga</legend>
        {MODES.map((m) => (
          <label
            key={m.value}
            className={`flex cursor-pointer gap-3 rounded-xl border p-3 transition-colors ${mode === m.value ? 'border-amber-500/60 bg-amber-500/10' : 'border-zinc-800 hover:border-zinc-700'}`}
          >
            <input
              type="radio"
              name={`pix-mode-${barbershopId}`}
              value={m.value}
              checked={mode === m.value}
              onChange={() => setMode(m.value)}
              className="mt-1 accent-amber-500"
            />
            <span>
              <span className="block text-sm font-semibold text-white">{m.title}</span>
              <span className="block text-sm text-zinc-400">{m.text}</span>
            </span>
          </label>
        ))}
      </fieldset>

      {mode === 'deposit' && (
        <div className="space-y-1.5">
          <label htmlFor={`pix-percent-${barbershopId}`} className="text-sm font-medium text-zinc-300">Valor do sinal</label>
          <select
            id={`pix-percent-${barbershopId}`}
            value={percent}
            onChange={(e) => setPercent(Number(e.target.value))}
            className={field}
          >
            {PERCENTS.map((p) => <option key={p} value={p}>{p}% do valor do serviço</option>)}
          </select>
          <p className="text-xs text-zinc-400">
            Exemplo: num corte de R$ 50,00, o sinal fica em {(50 * percent / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.
          </p>
        </div>
      )}

      {mode !== 'off' && (
        <div className="space-y-4">
          <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.4fr)] gap-2">
            <div className="space-y-1.5">
              <label htmlFor={`pix-type-${barbershopId}`} className="text-sm font-medium text-zinc-300">Tipo de chave</label>
              <select
                id={`pix-type-${barbershopId}`}
                value={keyType}
                onChange={(e) => { setKeyType(e.target.value as PixKeyType); setKeyValue(''); }}
                className={field}
              >
                {PIX_KEY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`pix-key-${barbershopId}`} className="text-sm font-medium text-zinc-300">Chave Pix</label>
              <input
                id={`pix-key-${barbershopId}`}
                value={keyValue}
                onChange={(e) => setKeyValue(e.target.value)}
                placeholder={placeholder}
                inputMode={keyType === 'email' || keyType === 'random' ? 'text' : 'numeric'}
                autoComplete="off"
                className={field}
              />
            </div>
          </div>
          <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-2">
            <div className="space-y-1.5">
              <label htmlFor={`pix-name-${barbershopId}`} className="text-sm font-medium text-zinc-300">Nome de quem recebe</label>
              <input id={`pix-name-${barbershopId}`} value={name} maxLength={25} onChange={(e) => setName(e.target.value)} className={field} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={`pix-city-${barbershopId}`} className="text-sm font-medium text-zinc-300">Cidade</label>
              <input id={`pix-city-${barbershopId}`} value={city} maxLength={15} onChange={(e) => setCity(e.target.value)} placeholder="Curitiba" className={field} />
            </div>
          </div>
          <p className="text-xs text-zinc-400">
            O dinheiro cai direto na sua conta, sem taxa do BarbersPro. Quando o Pix cair, marque como recebido no agendamento.
          </p>
        </div>
      )}

      {error && <p className="text-sm text-red-300" role="alert">{error}</p>}

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="h-11 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-black hover:bg-amber-400 transition-colors disabled:opacity-60 inline-flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          Salvar Pix
        </button>
        {saved && <span className="inline-flex items-center gap-1.5 text-sm text-emerald-300" role="status"><Check size={16} /> Salvo</span>}
      </div>
    </div>
  );
};

export default PixSettings;
