import React, { useState } from 'react';
import { Bell, CalendarCheck, Check, ChevronRight, Pause, Play, Scissors, Wallet } from 'lucide-react';

/**
 * Demonstração animada da página inicial: o fluxo real do app em 5 cenas, com dados de exemplo.
 * Cada cena avança quando a barra de progresso dela termina (animação CSS "demo-progress" em index.css),
 * então pausar a animação pausa a demonstração. Com "reduzir movimento" ligado, nada avança sozinho:
 * a pessoa navega pelos passos.
 */

const SCENES = [
  { title: 'O cliente abre o link da barbearia', text: 'Pelo WhatsApp, pelo Instagram ou pelo QR Code do balcão.' },
  { title: 'Escolhe o barbeiro e o horário', text: 'Só aparecem horários livres, dentro do expediente de cada barbeiro.' },
  { title: 'Cai na sua agenda na hora', text: 'Sem mensagem para responder. Você vê o agendamento assim que ele é feito.' },
  { title: 'Lembrete no WhatsApp antes do horário', text: 'Automático, com a antecedência que você escolher.' },
  { title: 'Comissão calculada no fim do dia', text: 'Cada atendimento lançado no caixa entra na comissão do barbeiro.' },
];

const SCENE_MS = 3800;

const SERVICES = [
  { name: 'Corte masculino', info: '40 min', price: 'R$ 45,00' },
  { name: 'Barba completa', info: '30 min', price: 'R$ 35,00' },
  { name: 'Corte + barba', info: '1h 10min', price: 'R$ 70,00' },
];

const SLOTS = ['09:00', '10:30', '11:15', '13:00', '14:30', '16:00', '17:30', '18:15'];

const AGENDA = [
  { time: '09:00', client: 'Rafael', service: 'Corte masculino', barber: 'Beto' },
  { time: '11:15', client: 'Lucas', service: 'Barba completa', barber: 'Dudu' },
];

const NEW_APPOINTMENT = { time: '14:30', client: 'João', service: 'Corte + barba', barber: 'Beto' };

const COMMISSIONS = [
  { barber: 'Beto', jobs: 7, total: 'R$ 162,00' },
  { barber: 'Dudu', jobs: 5, total: 'R$ 118,50' },
];

const fade = (visible: boolean) =>
  `transition-all duration-500 ease-out ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3 pointer-events-none'}`;

const DemoAnimation: React.FC = () => {
  const [scene, setScene] = useState(0);
  const [paused, setPaused] = useState(false);

  const next = () => setScene((s) => (s + 1) % SCENES.length);

  return (
    <div className="rounded-3xl border border-white/10 bg-zinc-950/80 p-4 sm:p-6 md:p-8 shadow-[0_40px_120px_rgba(0,0,0,0.5)]">
      {/* Palco */}
      <div className="grid md:grid-cols-[260px_1fr] gap-6 md:gap-8 items-center">
        {/* Celular do cliente */}
        <div className="mx-auto w-[240px] sm:w-[260px]" aria-hidden="true">
          <div className="relative h-[480px] sm:h-[520px] rounded-[2.5rem] border-[6px] border-zinc-800 bg-zinc-900 overflow-hidden shadow-2xl">
            <div className="absolute top-2 left-1/2 -translate-x-1/2 h-5 w-24 rounded-full bg-zinc-950 z-20" />

            {/* Cena 0: serviços */}
            <div className={`absolute inset-0 px-4 pt-10 pb-4 flex flex-col gap-3 ${fade(scene === 0)}`}>
              <ShopHeader />
              <p className="font-display uppercase text-lg tracking-wide text-white">Escolha o serviço</p>
              {SERVICES.map((s, i) => (
                <div
                  key={s.name}
                  className={`flex items-center justify-between rounded-2xl border px-3 py-3 transition-colors duration-500 ${
                    i === 2 && scene === 0 ? 'border-amber-500 bg-zinc-800 demo-tap' : 'border-zinc-800 bg-zinc-950/60'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-white">{s.name}</p>
                    <p className="text-xs text-zinc-400">{s.info}</p>
                  </div>
                  <span className={`text-sm font-semibold ${i === 2 ? 'text-amber-400' : 'text-zinc-200'}`}>{s.price}</span>
                </div>
              ))}
              <span className="mt-auto rounded-2xl bg-amber-500 text-zinc-950 text-sm font-semibold text-center py-3">
                Continuar
              </span>
            </div>

            {/* Cena 1: barbeiro e horário */}
            <div className={`absolute inset-0 px-4 pt-10 pb-4 flex flex-col gap-3 ${fade(scene === 1)}`}>
              <ShopHeader />
              <p className="font-display uppercase text-lg tracking-wide text-white">Com quem e quando?</p>
              <div className="flex gap-2">
                {['Beto', 'Dudu'].map((b, i) => (
                  <span key={b} className={`flex-1 text-center rounded-xl py-2 text-sm font-semibold ${i === 0 ? 'bg-amber-500 text-zinc-950' : 'bg-zinc-800 text-zinc-300'}`}>
                    {b}
                  </span>
                ))}
              </div>
              <p className="text-xs text-zinc-400 mt-1">Hoje</p>
              <div className="grid grid-cols-4 gap-1.5">
                {SLOTS.map((t) => (
                  <span
                    key={t}
                    className={`text-center rounded-lg py-2 text-xs font-medium ${
                      t === '14:30' ? 'bg-amber-500 text-zinc-950 demo-tap' : t === '11:15' ? 'bg-zinc-900 text-zinc-600 line-through' : 'bg-zinc-800 text-zinc-200'
                    }`}
                  >
                    {t}
                  </span>
                ))}
              </div>
              <span className="mt-auto rounded-2xl bg-amber-500 text-zinc-950 text-sm font-semibold text-center py-3">
                Confirmar agendamento
              </span>
            </div>

            {/* Cena 2: confirmado */}
            <div className={`absolute inset-0 px-5 pt-10 pb-4 flex flex-col items-center justify-center text-center gap-3 ${fade(scene === 2)}`}>
              <span className="h-16 w-16 rounded-full bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                <Check size={30} className="text-emerald-400" />
              </span>
              <p className="font-display uppercase text-xl tracking-wide text-white">Horário marcado</p>
              <p className="text-sm text-zinc-300">Hoje, 14:30 com Beto</p>
              <p className="text-xs text-zinc-500">Corte + barba · R$ 70,00</p>
            </div>

            {/* Cenas 3 e 4: tela bloqueada com o lembrete */}
            <div className={`absolute inset-0 px-3 pt-16 pb-4 flex flex-col items-center bg-gradient-to-b from-zinc-800 to-zinc-950 ${fade(scene >= 3)}`}>
              <p className="font-display text-5xl text-white/90 tabular-nums">12:30</p>
              <p className="text-xs text-zinc-400 mb-6">hoje</p>
              <div className={`w-full rounded-2xl bg-zinc-100/95 p-3 text-left shadow-xl ${scene === 3 ? 'demo-drop' : ''}`}>
                <div className="flex items-center gap-2 mb-1">
                  <span className="h-5 w-5 rounded-md bg-emerald-500 flex items-center justify-center">
                    <Bell size={11} className="text-white" />
                  </span>
                  <span className="text-[11px] font-semibold text-zinc-600">WhatsApp · agora</span>
                </div>
                <p className="text-[13px] font-semibold text-zinc-900">Barbearia do Zé</p>
                <p className="text-[13px] text-zinc-700 leading-snug">
                  Lembrete: seu horário é hoje às 14:30 com Beto. Até já!
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Painel do barbeiro */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 overflow-hidden" aria-hidden="true">
          <div className="flex items-center justify-between gap-3 px-4 sm:px-5 h-12 border-b border-zinc-800">
            <div className="flex items-center gap-2 min-w-0">
              <span className="h-7 w-7 rounded-lg bg-amber-500 flex items-center justify-center flex-shrink-0">
                <Scissors size={14} className="text-zinc-950" />
              </span>
              <span className="text-sm font-semibold text-white truncate">Painel · Barbearia do Zé</span>
            </div>
            <span className="text-xs text-zinc-500 hidden sm:inline">{scene === 4 ? 'Comissões' : 'Agenda de hoje'}</span>
          </div>

          <div className="relative min-h-[300px] p-4 sm:p-5">
            {/* Agenda */}
            <div className={`space-y-2.5 ${fade(scene < 4)}`}>
              <div className="flex items-center gap-2 text-amber-500 mb-1">
                <CalendarCheck size={16} />
                <span className="text-xs font-semibold text-zinc-300">Agenda de hoje</span>
              </div>
              {AGENDA.map((a) => (
                <AgendaRow key={a.time} {...a} />
              ))}
              <div className={`transition-all duration-500 ease-out ${scene >= 2 ? 'opacity-100 max-h-24' : 'opacity-0 max-h-0'} overflow-hidden`}>
                <AgendaRow {...NEW_APPOINTMENT} highlight={scene === 2} />
              </div>
              <div className="rounded-xl border border-dashed border-zinc-800 px-4 py-3 text-xs text-zinc-600">16:00 · livre</div>
            </div>

            {/* Aviso de novo agendamento */}
            <div
              className={`absolute top-3 right-3 rounded-xl border border-amber-500/40 bg-zinc-950 px-3 py-2 text-xs font-semibold text-amber-300 shadow-lg transition-all duration-500 ${
                scene === 2 ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2'
              }`}
            >
              Novo agendamento: 14:30
            </div>

            {/* Comissões */}
            <div className={`absolute inset-0 p-4 sm:p-5 space-y-2.5 ${fade(scene === 4)}`}>
              <div className="flex items-center gap-2 text-amber-500 mb-1">
                <Wallet size={16} />
                <span className="text-xs font-semibold text-zinc-300">Comissões de hoje</span>
              </div>
              {COMMISSIONS.map((c) => (
                <div key={c.barber} className="flex items-center justify-between rounded-xl bg-zinc-950/70 border border-zinc-800 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-white">{c.barber}</p>
                    <p className="text-xs text-zinc-500">{c.jobs} atendimentos</p>
                  </div>
                  <span className="text-base font-semibold text-emerald-400 tabular-nums">{c.total}</span>
                </div>
              ))}
              <div className="flex items-center justify-between rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3">
                <span className="text-sm font-semibold text-amber-300">Faturamento do dia</span>
                <span className="text-base font-semibold text-white tabular-nums">R$ 640,00</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Legenda e controles */}
      <div className="mt-6 md:mt-8 grid md:grid-cols-[1fr_auto] gap-4 items-start">
        <div aria-live="polite">
          <p className="text-xs font-semibold text-amber-400">Passo {scene + 1} de {SCENES.length}</p>
          <p className="mt-1 font-display uppercase tracking-wide text-2xl text-white">{SCENES[scene].title}</p>
          <p className="mt-1 text-sm text-zinc-400">{SCENES[scene].text}</p>
        </div>
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          className="justify-self-start md:justify-self-end inline-flex items-center gap-2 h-11 px-4 rounded-xl border border-zinc-800 bg-zinc-900 text-sm font-semibold text-zinc-200 hover:bg-zinc-800"
        >
          {paused ? <Play size={16} /> : <Pause size={16} />}
          {paused ? 'Continuar' : 'Pausar'}
        </button>
      </div>

      <div className="mt-4 grid grid-cols-5 gap-2" role="group" aria-label="Passos da demonstração">
        {SCENES.map((s, i) => (
          <button
            key={s.title}
            type="button"
            onClick={() => setScene(i)}
            aria-label={`Passo ${i + 1}: ${s.title}`}
            aria-current={i === scene ? 'step' : undefined}
            className="group py-3"
          >
            <span className="block h-1.5 rounded-full bg-zinc-800 overflow-hidden">
              <span
                key={i === scene ? `on-${scene}` : `off-${i}`}
                className={`block h-full rounded-full bg-amber-500 ${i < scene ? 'w-full' : i === scene ? 'demo-progress' : 'w-0'}`}
                style={i === scene ? { animationDuration: `${SCENE_MS}ms`, animationPlayState: paused ? 'paused' : 'running' } : undefined}
                onAnimationEnd={i === scene ? next : undefined}
              />
            </span>
          </button>
        ))}
      </div>

      <p className="mt-2 flex items-center gap-1 text-xs text-zinc-500">
        Demonstração com dados de exemplo <ChevronRight size={12} /> no app, tudo isso acontece com os seus dados.
      </p>
    </div>
  );
};

const ShopHeader: React.FC = () => (
  <div className="flex items-center gap-2">
    <span className="h-8 w-8 rounded-lg bg-amber-500 flex items-center justify-center">
      <Scissors size={15} className="text-zinc-950" />
    </span>
    <div>
      <p className="text-[11px] font-semibold text-amber-400 uppercase tracking-wide">Barbearia do Zé</p>
      <p className="text-[11px] text-zinc-500">Aberto · 09:00 às 19:00</p>
    </div>
  </div>
);

const AgendaRow: React.FC<{ time: string; client: string; service: string; barber: string; highlight?: boolean }> = ({
  time, client, service, barber, highlight,
}) => (
  <div
    className={`flex items-center gap-3 rounded-xl border px-4 py-3 transition-colors duration-700 ${
      highlight ? 'border-amber-500 bg-amber-500/10' : 'border-zinc-800 bg-zinc-950/70'
    }`}
  >
    <span className="text-sm font-semibold text-amber-400 tabular-nums w-12">{time}</span>
    <div className="min-w-0 flex-1">
      <p className="text-sm font-semibold text-white truncate">{client}</p>
      <p className="text-xs text-zinc-500 truncate">{service}</p>
    </div>
    <span className="text-xs font-medium text-zinc-300 rounded-full bg-zinc-800 px-2.5 py-1">{barber}</span>
  </div>
);

export default DemoAnimation;
