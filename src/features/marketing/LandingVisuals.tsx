import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, Scissors } from 'lucide-react';
import Tilt3D from './Tilt3D';

/**
 * Peças visuais da página inicial. Todas usam dados de exemplo da "Barbearia do Zé"
 * (os mesmos da demonstração animada) e mostram telas reais do app, simplificadas.
 */

const z = (px: number): React.CSSProperties => ({ transform: `translateZ(${px}px)` });

/* ---------- Celular do topo, com peças flutuando em profundidade ---------- */

const HERO_SLOTS = ['09:00', '10:30', '11:15', '13:00', '14:30', '16:00'];
const HERO_DAYS = [
  { d: 'Seg', n: '12' },
  { d: 'Ter', n: '13' },
  { d: 'Qua', n: '14' },
  { d: 'Qui', n: '15' },
];

export const HeroPhone: React.FC = () => (
  // A cena tem 420x600; a caixa de fora reserva só o espaço já encolhido, para não vazar a página no celular.
  <div className="relative mx-auto h-[468px] w-full max-w-[420px] sm:h-[540px] lg:h-[600px]" aria-hidden="true">
  <div className="absolute left-1/2 top-0 h-[600px] w-[420px] origin-top -translate-x-1/2 scale-[0.78] sm:scale-90 lg:scale-100">
    {/* sombra no chão */}
    <div className="absolute left-1/2 bottom-2 h-10 w-[300px] -translate-x-1/2 rounded-[50%] bg-black/70 blur-2xl" />

    <Tilt3D className="absolute inset-0 hero-rise" baseX={8} baseY={-20} max={7}>
      <div className="relative w-[420px] h-[600px]" style={{ transformStyle: 'preserve-3d' }}>
        {/* Agenda do dono, atrás do celular */}
        <div className="absolute -left-[70px] top-10 w-[230px] rounded-2xl border border-white/10 bg-[#161412] p-4 shadow-[0_30px_60px_rgba(0,0,0,0.55)]" style={z(-90)}>
          <div className="text-[11px] font-semibold text-zinc-400">Agenda de hoje</div>
          <div className="mt-3 space-y-2">
            {[
              ['09:00', 'Rafael', 'Beto'],
              ['11:15', 'Lucas', 'Dudu'],
              ['14:30', 'João', 'Beto'],
              ['16:00', 'Marcos', 'Dudu'],
            ].map(([t, c, b]) => (
              <div key={t} className="flex items-center gap-2 rounded-lg bg-white/[0.04] px-2.5 py-2">
                <span className="text-[11px] font-bold text-amber-400 tabular-nums">{t}</span>
                <span className="text-[11px] text-zinc-200 truncate">{c}</span>
                <span className="ml-auto text-[10px] text-zinc-400">{b}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Celular */}
        <div className="absolute left-[120px] top-0 w-[270px] h-[560px] rounded-[2.6rem] bg-[#0e0d0c] p-[7px] shadow-[0_50px_90px_rgba(0,0,0,0.6),inset_0_0_0_1px_rgba(255,255,255,0.12)]" style={z(0)}>
          <div className="relative h-full w-full overflow-hidden rounded-[2.2rem] bg-[#f6f3ee] text-zinc-900">
            <div className="absolute top-2 left-1/2 -translate-x-1/2 h-5 w-20 rounded-full bg-black z-10" />
            <div className="bg-zinc-950 text-white px-4 pt-10 pb-4">
              <div className="flex items-center gap-2 text-zinc-400 text-[11px]"><ChevronLeft size={14} /> Voltar</div>
              <div className="mt-3 flex items-center gap-2.5">
                <span className="h-9 w-9 rounded-xl bg-amber-500 text-black inline-flex items-center justify-center"><Scissors size={16} /></span>
                <div>
                  <div className="text-sm font-bold leading-tight">Barbearia do Zé</div>
                  <div className="text-[11px] text-zinc-400">Corte + barba · R$ 70,00</div>
                </div>
              </div>
            </div>
            <div className="px-4 pt-4">
              <div className="text-[11px] font-semibold text-zinc-400">Barbeiro</div>
              <div className="mt-2 flex gap-2">
                <span className="rounded-full bg-zinc-900 text-white text-[11px] font-semibold px-3 py-1.5">Beto</span>
                <span className="rounded-full border border-zinc-300 text-[11px] font-semibold px-3 py-1.5">Dudu</span>
              </div>
              <div className="mt-4 text-[11px] font-semibold text-zinc-400">Dia</div>
              <div className="mt-2 grid grid-cols-4 gap-1.5">
                {HERO_DAYS.map((day, i) => (
                  <div key={day.n} className={`rounded-xl py-2 text-center ${i === 1 ? 'bg-zinc-900 text-white' : 'bg-white border border-zinc-200'}`}>
                    <div className="text-[10px] opacity-70">{day.d}</div>
                    <div className="text-sm font-bold">{day.n}</div>
                  </div>
                ))}
              </div>
              <div className="mt-4 text-[11px] font-semibold text-zinc-400">Horários livres</div>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {HERO_SLOTS.map((s) => (
                  <div key={s} className={`rounded-lg py-2 text-center text-xs font-bold tabular-nums ${s === '14:30' ? 'bg-amber-500 text-black' : 'bg-white border border-zinc-200'}`}>{s}</div>
                ))}
              </div>
              <div className="mt-5 rounded-xl bg-zinc-900 text-white text-center text-xs font-bold py-3">Confirmar terça, 14:30</div>
            </div>
          </div>
        </div>

        {/* Lembrete no WhatsApp, na frente */}
        <div className="absolute right-[-6px] top-[110px] w-[220px] rounded-2xl bg-[#1f2c24] p-3 shadow-[0_30px_50px_rgba(0,0,0,0.5)] ring-1 ring-white/10" style={z(110)}>
          <div className="text-[10px] font-semibold text-emerald-300">WhatsApp · Barbearia do Zé</div>
          <p className="mt-1 text-[12px] leading-snug text-zinc-100">Oi, João! Lembrete: seu horário é amanhã às 14:30 com o Beto.</p>
        </div>

        {/* Comissão, na frente embaixo */}
        <div className="absolute left-[30px] bottom-[-10px] w-[210px] rounded-2xl border border-amber-500/30 bg-[#1a1610] p-3.5 shadow-[0_30px_50px_rgba(0,0,0,0.55)]" style={z(70)}>
          <div className="text-[10px] font-semibold text-zinc-400">Comissão de hoje · Beto</div>
          <div className="mt-1 font-display text-2xl font-bold text-amber-400 tabular-nums">R$ 162,00</div>
          <div className="text-[10px] text-zinc-400">7 atendimentos lançados no caixa</div>
        </div>
      </div>
    </Tilt3D>
  </div>
  </div>
);

/* ---------- Agenda (recursos) ---------- */

export const AgendaMock: React.FC = () => {
  const rows = [
    { t: '09:00', c: 'Rafael', s: 'Corte masculino', b: 'Beto', state: 'done' },
    { t: '10:30', c: 'Livre', s: '', b: '', state: 'free' },
    { t: '11:15', c: 'Lucas', s: 'Barba completa', b: 'Dudu', state: 'done' },
    { t: '14:30', c: 'João', s: 'Corte + barba', b: 'Beto', state: 'new' },
    { t: '16:00', c: 'Marcos', s: 'Corte masculino', b: 'Dudu', state: 'next' },
  ];
  return (
    <div className="rounded-2xl border border-white/10 bg-[#141210] p-5 shadow-[0_40px_80px_rgba(0,0,0,0.45)]" aria-hidden="true">
      <div className="flex items-baseline justify-between">
        <div className="font-display text-xl font-bold">Terça, 13</div>
        <div className="text-xs text-zinc-400">4 agendados</div>
      </div>
      <div className="mt-4 divide-y divide-white/5">
        {rows.map((r) => (
          <div key={r.t} className="flex items-center gap-4 py-3">
            <span className="w-12 text-sm font-bold tabular-nums text-zinc-300">{r.t}</span>
            {r.state === 'free' ? (
              <span className="text-sm text-zinc-600">Horário livre</span>
            ) : (
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white">{r.c} <span className="font-normal text-zinc-400">· {r.s}</span></div>
                <div className="text-xs text-zinc-400">com {r.b}</div>
              </div>
            )}
            {r.state === 'new' && <span className="ml-auto text-[11px] font-semibold text-amber-400">Agendou pelo link</span>}
          </div>
        ))}
      </div>
    </div>
  );
};

/* ---------- Caixa e comissões (recursos) ---------- */

export const CommissionMock: React.FC = () => (
  <div className="rounded-2xl border border-white/10 bg-[#141210] p-5 shadow-[0_40px_80px_rgba(0,0,0,0.45)]" aria-hidden="true">
    <div className="text-xs text-zinc-400">Fechamento do dia</div>
    <div className="mt-1 font-display text-4xl font-bold tabular-nums">R$ 640,00</div>
    <div className="text-xs text-zinc-400">faturamento de terça</div>
    <div className="mt-5 space-y-3">
      {[
        { b: 'Beto', n: 7, v: 'R$ 162,00', w: '58%' },
        { b: 'Dudu', n: 5, v: 'R$ 118,50', w: '42%' },
      ].map((r) => (
        <div key={r.b}>
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold">{r.b} <span className="font-normal text-zinc-400">· {r.n} atendimentos</span></span>
            <span className="font-bold tabular-nums text-amber-400">{r.v}</span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-white/5"><div className="h-full rounded-full bg-amber-500" style={{ width: r.w }} /></div>
        </div>
      ))}
    </div>
    <div className="mt-5 text-xs text-zinc-400">Comissão de cada barbeiro, calculada a cada atendimento lançado.</div>
  </div>
);

/* ---------- Cartão do clube, objeto em 3D ---------- */

export const ClubCard3D: React.FC = () => (
  <div className="relative py-10" aria-hidden="true">
    <div className="absolute left-1/2 bottom-4 h-8 w-[260px] -translate-x-1/2 rounded-[50%] bg-black/70 blur-2xl" />
    <Tilt3D baseX={14} baseY={-18} max={12} perspective={1100} className="mx-auto w-[300px] sm:w-[340px]">
      <div
        className="relative aspect-[1.586] w-full rounded-2xl p-5 text-amber-100 shadow-[0_40px_70px_rgba(0,0,0,0.6)] overflow-hidden"
        style={{
          background:
            'linear-gradient(135deg, rgba(255,255,255,0.10) 0%, rgba(255,255,255,0) 38%), linear-gradient(160deg, #3a2a1c 0%, #22180f 55%, #160f09 100%)',
          boxShadow: '0 40px 70px rgba(0,0,0,0.6), inset 0 0 0 1px rgba(245,190,110,0.25)',
        }}
      >
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[11px] text-amber-200/70">Clube</div>
            <div className="font-display text-xl font-bold uppercase tracking-wide">Barbearia do Zé</div>
          </div>
          <Scissors size={20} className="text-amber-300/80" />
        </div>
        <div className="absolute left-5 right-5 bottom-5 flex items-end justify-between">
          <div>
            <div className="text-[11px] text-amber-200/70">Assinante</div>
            <div className="text-base font-semibold text-amber-50">João Pereira</div>
            <div className="text-[11px] text-amber-200/70">Plano mensal · 4 cortes</div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
            <Check size={12} /> Ativo
          </span>
        </div>
      </div>
    </Tilt3D>
  </div>
);

/* ---------- Cartaz com QR Code no balcão + ícone do app ---------- */

export const QrPoster3D: React.FC = () => {
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    import('qrcode')
      .then((m) => m.default.toDataURL(window.location.origin, { margin: 0, width: 240, color: { dark: '#111111', light: '#ffffff' } }))
      .then((url) => { if (!cancelled) setQr(url); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="relative h-[380px] sm:h-[420px]" aria-hidden="true">
      {/* balcão */}
      <div className="absolute inset-x-0 bottom-0 h-24 rounded-2xl bg-gradient-to-b from-[#2a1f15] to-[#17110b] border-t border-amber-200/10" />

      <Tilt3D baseX={4} baseY={20} max={9} perspective={1200} className="absolute left-1/2 bottom-12 -translate-x-[70%] w-[200px] sm:w-[220px]">
        <div className="rounded-md bg-white p-4 text-zinc-900 shadow-[0_40px_60px_rgba(0,0,0,0.6)]">
          <div className="text-center font-display text-lg font-bold uppercase leading-none">Barbearia do Zé</div>
          <div className="mt-1 text-center text-[10px] text-zinc-400">Agende pelo celular</div>
          <div className="mt-3 aspect-square w-full bg-zinc-100 rounded">
            {qr ? <img src={qr} alt="" className="h-full w-full" /> : null}
          </div>
          <div className="mt-3 text-center text-[11px] font-semibold">Aponte a câmera</div>
        </div>
      </Tilt3D>

      {/* ícone do app com a logo */}
      <Tilt3D baseX={10} baseY={-24} max={10} perspective={900} className="absolute right-[8%] bottom-28 sm:bottom-32">
        <div className="flex flex-col items-center gap-2">
          <div className="h-20 w-20 rounded-[22px] bg-amber-500 text-black flex items-center justify-center shadow-[0_25px_40px_rgba(0,0,0,0.55)]">
            <span className="font-display text-3xl font-bold">Zé</span>
          </div>
          <span className="text-[11px] text-zinc-300">Barbearia do Zé</span>
        </div>
      </Tilt3D>
    </div>
  );
};
