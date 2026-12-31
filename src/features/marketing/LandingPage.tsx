import React, { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";
import { ArrowRight, Check, ChevronDown, MessageCircle, Minus, Scissors, ShieldCheck, X } from "lucide-react";
import { LEGAL } from "@/lib/legal";
import DemoAnimation from "./DemoAnimation";
import LandingNav from "./LandingNav";
import { AgendaMock, ClubCard3D, CommissionMock, HeroPhone, QrPoster3D } from "./LandingVisuals";

interface LandingPageProps {
  onLogin: () => void;
  demoUrl?: string; // ex.: https://www.youtube.com/embed/SEU_VIDEO_ID
  supportWhatsAppUrl?: string; // ex.: https://wa.me/55DDDNUMERO
}

const goRegister = () => { window.location.href = "/registrar"; };

const primaryBtn =
  "inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-7 py-4 text-[15px] font-semibold text-black transition-colors hover:bg-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c0b0a]";
const secondaryBtn =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 px-7 py-4 text-[15px] font-semibold text-white transition-colors hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40";

const BEFORE = [
  "Responder “tem horário hoje?” o dia inteiro, entre um corte e outro",
  "Agenda no caderno, horário marcado duas vezes",
  "Cliente esquece o horário e a cadeira fica vazia",
  "Comissão de cada barbeiro somada na calculadora",
];

const AFTER = [
  "O cliente marca pelo link da barbearia, só em horário livre",
  "Tudo na agenda do app, separado por barbeiro",
  "Lembrete automático no WhatsApp antes do horário",
  "Comissão calculada a cada atendimento lançado no caixa",
];

const PLANS = [
  { name: "Mensal", perMonth: "R$ 89,90", note: "cobrado todo mês" },
  { name: "Semestral", perMonth: "R$ 79,90", note: "R$ 479,40 a cada 6 meses" },
  { name: "Anual", perMonth: "R$ 69,90", note: "R$ 838,80 por ano" },
];

const INCLUDED = [
  "Agenda online 24h pelo link da barbearia",
  "Lembrete automático no WhatsApp",
  "Lista de espera para horários que abrirem",
  "Pix no agendamento, direto na sua chave",
  "Caixa, despesas e estoque",
  "Comissão por barbeiro",
  "Clube de assinatura para seus clientes",
  "App com a sua logo e cartaz com QR Code",
];

const FAQ = [
  {
    q: "Preciso de cartão para testar?",
    a: "Não. Você usa por 20 dias sem cadastrar cartão e só escolhe o plano depois.",
  },
  {
    q: "Qual é o valor depois do teste?",
    a: "Mensal R$ 89,90, Semestral R$ 479,40 a cada 6 meses ou Anual R$ 838,80 por ano. Todos têm os mesmos recursos. As 10 primeiras barbearias podem assinar o preço de fundador, R$ 69,90 por mês.",
  },
  {
    q: "Isso substitui o WhatsApp?",
    a: "Você continua usando o WhatsApp para conversar com o cliente. O que sai é a agenda por mensagem: o cliente marca sozinho pelo link e recebe o lembrete automático.",
  },
  {
    q: "O cliente consegue pagar pelo Pix?",
    a: "Sim. Você cadastra a sua chave Pix e escolhe: Pix opcional para quem quer pagar adiantado, ou sinal obrigatório com a porcentagem que você definir para segurar o horário. O app gera o QR Code com o valor e o dinheiro cai direto na sua conta, sem taxa do BarbersPro.",
  },
  {
    q: "Funciona com mais de um barbeiro?",
    a: "Sim. Cada barbeiro tem os próprios dias e horários, o cliente escolhe com quem quer cortar e a comissão de cada um é calculada separada.",
  },
  {
    q: "Como o cliente chega até a minha agenda?",
    a: "Pelo link da sua barbearia, que você manda no WhatsApp ou coloca no Instagram, ou pelo cartaz com QR Code que o app gera para você imprimir.",
  },
  {
    q: "O preço de fundador muda depois?",
    a: "Não. O valor de R$ 69,90 fica fixo enquanto a assinatura estiver ativa.",
  },
];

const LandingPage: React.FC<LandingPageProps> = ({ onLogin, demoUrl, supportWhatsAppUrl }) => {
  const [isDemoOpen, setIsDemoOpen] = useState(false);
  const [founderSlots, setFounderSlots] = useState<number | null>(null);
  // No celular, a chamada fixa só aparece depois que os botões do topo saem da tela.
  const heroCtaRef = useRef<HTMLDivElement>(null);
  const [showStickyCta, setShowStickyCta] = useState(false);

  useEffect(() => {
    const el = heroCtaRef.current;
    if (!el || !("IntersectionObserver" in window)) { setShowStickyCta(true); return; }
    const io = new IntersectionObserver(([e]) => setShowStickyCta(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    supabase.rpc("founder_slots_left").then(({ data }) => {
      if (!cancelled && typeof data === "number") setFounderSlots(data);
    });
    return () => { cancelled = true; };
  }, []);

  const openDemo = () => {
    if (demoUrl) setIsDemoOpen(true);
    else document.getElementById("demonstracao")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const founderOpen = founderSlots !== null && founderSlots > 0;

  return (
    <div className="min-h-screen bg-[#0c0b0a] text-zinc-100 font-sans selection:bg-amber-500/30 overflow-x-clip">
      <LandingNav onLogin={onLogin} onRegister={goRegister} supportWhatsAppUrl={supportWhatsAppUrl} />

      <main id="top">
        {/* 1. ABERTURA */}
        <section className="relative px-5 pt-12 sm:px-6 md:pt-20 lg:pb-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[700px]"
            style={{ background: "radial-gradient(60% 55% at 72% 38%, rgba(180,120,50,0.16), transparent 70%)" }}
          />
          <div className="relative mx-auto grid max-w-6xl items-center gap-6 lg:grid-cols-[1.05fr_1fr] lg:gap-4">
            <div className="min-w-0 text-center lg:text-left">
              <h1 className="text-[2.9rem] font-bold leading-[0.92] sm:text-6xl md:text-7xl xl:text-[5.4rem]">
                O cliente marca sozinho.
                <span className="block text-amber-400">A comissão sai pronta.</span>
              </h1>
              <p className="mx-auto mt-6 max-w-xl text-lg leading-relaxed text-zinc-300 lg:mx-0">
                Agenda online pelo link da sua barbearia, lembrete automático no WhatsApp, caixa e comissão de cada barbeiro no mesmo app.
              </p>
              <div ref={heroCtaRef} className="mt-8 flex flex-col justify-center gap-3 sm:flex-row lg:justify-start">
                <button onClick={goRegister} className={primaryBtn}>
                  Testar 20 dias grátis <ArrowRight size={18} />
                </button>
                <button onClick={openDemo} className={secondaryBtn}>
                  Ver funcionando
                </button>
              </div>
              <p className="mt-4 text-sm text-zinc-400">Sem cartão para testar. Você escolhe o plano depois.</p>
            </div>

            <HeroPhone />
          </div>
        </section>

        {/* 2. DEMONSTRAÇÃO */}
        <section id="demonstracao" className="scroll-mt-20 px-5 py-20 sm:px-6 md:py-28">
          <div className="mx-auto max-w-5xl">
            <div className="mb-10 max-w-2xl">
              <h2 className="text-4xl font-bold leading-none md:text-5xl">Do agendamento à comissão</h2>
              <p className="mt-4 text-lg text-zinc-400">
                Veja o caminho completo: o cliente marca pelo celular, o horário cai na sua agenda, o lembrete sai no WhatsApp e a comissão fecha no fim do dia.
              </p>
            </div>
            <DemoAnimation />
          </div>
        </section>

        {/* 3. ANTES E DEPOIS */}
        <section className="border-y border-white/[0.06] bg-[#100f0d] px-5 py-20 sm:px-6 md:py-28">
          <div className="mx-auto max-w-6xl">
            <h2 className="max-w-3xl text-4xl font-bold leading-none md:text-6xl">
              Menos tempo no celular.
              <span className="block text-zinc-500">Mais tempo na cadeira.</span>
            </h2>
            <div className="mt-12 grid gap-10 md:grid-cols-2 md:gap-16">
              <div>
                <div className="text-sm font-semibold text-zinc-400">Do jeito que é hoje</div>
                <ul className="mt-5 space-y-4">
                  {BEFORE.map((t) => (
                    <li key={t} className="flex gap-3 text-lg text-zinc-400">
                      <Minus size={20} className="mt-1 shrink-0 text-zinc-600" />
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="text-sm font-semibold text-amber-400">Com o BarbersPro</div>
                <ul className="mt-5 space-y-4">
                  {AFTER.map((t) => (
                    <li key={t} className="flex gap-3 text-lg text-zinc-100">
                      <Check size={20} className="mt-1 shrink-0 text-amber-400" />
                      <span>{t}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* 4. RECURSOS */}
        <section id="recursos" className="scroll-mt-20 px-5 py-20 sm:px-6 md:py-28">
          <div className="mx-auto max-w-6xl space-y-24 md:space-y-32">
            <FeatureRow
              title="A agenda que se preenche pelo link"
              text="O cliente escolhe serviço, barbeiro e horário a qualquer hora, até de madrugada. Só aparecem horários livres dentro do expediente de cada barbeiro, e você ainda lança encaixes direto na agenda."
              points={["Lembrete no WhatsApp com a antecedência que você escolher", "Sinal pelo Pix para segurar o horário, com o dinheiro direto na sua conta", "Lista de espera: o cliente pede aviso se abrir um horário"]}
              visual={<AgendaMock />}
            />
            <FeatureRow
              reverse
              title="O fim do dia já vem com a conta feita"
              text="Cada atendimento lançado entra no caixa e na comissão do barbeiro. Você vê o faturamento do dia, as despesas, o estoque e o lucro do período sem abrir a calculadora."
              points={["Porcentagem de comissão definida por barbeiro", "Faturamento e lucro por período"]}
              visual={<CommissionMock />}
            />
            <FeatureRow
              title="Clube de assinatura para os clientes fiéis"
              text="Crie planos mensais com preço e limite de serviços. O cliente paga no cartão todo mês e você acompanha quem está ativo."
              points={["Receita que se repete todo mês", "Lista de assinantes ativos"]}
              visual={<ClubCard3D />}
            />
          </div>
        </section>

        {/* 5. DIVULGAÇÃO */}
        <section className="px-5 pb-20 sm:px-6 md:pb-28">
          <div className="mx-auto grid max-w-6xl items-center gap-10 overflow-hidden rounded-3xl border border-white/[0.07] bg-[#121110] p-6 sm:p-10 md:grid-cols-2 md:p-14">
            <div>
              <h2 className="text-4xl font-bold leading-none md:text-5xl">Sua barbearia no celular do cliente</h2>
              <p className="mt-5 text-lg leading-relaxed text-zinc-400">
                O app gera um cartaz com o QR Code da sua barbearia para deixar no balcão. O cliente aponta a câmera, cai na sua agenda e pode instalar o app com a sua logo no ícone.
              </p>
              <ul className="mt-6 space-y-3 text-zinc-200">
                {["Link próprio para mandar no WhatsApp e no Instagram", "Cartaz pronto para baixar e imprimir", "Sua logo no ícone do app instalado"].map((t) => (
                  <li key={t} className="flex gap-3"><Check size={18} className="mt-0.5 shrink-0 text-amber-400" />{t}</li>
                ))}
              </ul>
            </div>
            <QrPoster3D />
          </div>
        </section>

        {/* 6. COMO COMEÇA */}
        <section className="border-y border-white/[0.06] bg-[#100f0d] px-5 py-20 sm:px-6 md:py-28">
          <div className="mx-auto max-w-6xl">
            <h2 className="text-4xl font-bold leading-none md:text-6xl">Pronto para usar no mesmo dia</h2>
            <ol className="mt-12 grid gap-px overflow-hidden rounded-2xl bg-white/[0.07] md:grid-cols-3">
              {[
                { t: "Cadastre serviços e barbeiros", d: "Preços, duração, dias e horários de cada barbeiro." },
                { t: "Mande o link para os clientes", d: "No WhatsApp, no Instagram ou no cartaz do balcão." },
                { t: "Atenda e lance no caixa", d: "A comissão de cada barbeiro vai sendo calculada." },
              ].map((s, i) => (
                <li key={s.t} className="bg-[#100f0d] p-7 md:p-9">
                  <div className="font-display text-5xl font-bold text-amber-500/80">{i + 1}</div>
                  <div className="mt-4 text-xl font-semibold">{s.t}</div>
                  <p className="mt-2 text-zinc-400">{s.d}</p>
                </li>
              ))}
            </ol>
            <p className="mt-8 max-w-2xl text-lg text-zinc-300">
              Prefere que alguém configure com você? Chame no{" "}
              {supportWhatsAppUrl ? (
                <a href={supportWhatsAppUrl} target="_blank" rel="noreferrer" className="font-semibold text-emerald-300 underline-offset-4 hover:underline">WhatsApp</a>
              ) : "WhatsApp"}{" "}
              ou escreva para{" "}
              <a href={`mailto:${LEGAL.contactEmail}`} className="font-semibold text-amber-400 underline-offset-4 hover:underline">{LEGAL.contactEmail}</a>.
            </p>
          </div>
        </section>

        {/* 7. PREÇO */}
        <section id="preco" className="scroll-mt-20 px-5 py-20 sm:px-6 md:py-28">
          <div className="mx-auto max-w-6xl">
            <div className="max-w-2xl">
              <h2 className="text-4xl font-bold leading-none md:text-6xl">Um plano, tudo incluído</h2>
              <p className="mt-4 text-lg text-zinc-400">
                Todos os planos têm os mesmos recursos. Teste 20 dias grátis e escolha como prefere pagar.
              </p>
            </div>

            {founderOpen && (
              <div className="mt-10 grid items-center gap-6 rounded-3xl border border-amber-500/50 bg-[#17130d] p-7 md:grid-cols-[1fr_auto] md:p-10">
                <div>
                  <div className="text-sm font-semibold text-amber-400">
                    Preço de fundador · restam {founderSlots} de 10 vagas
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="font-display text-6xl font-bold tabular-nums">R$ 69,90</span>
                    <span className="text-zinc-400">por mês</span>
                  </div>
                  <p className="mt-2 max-w-xl text-zinc-300">
                    Para as 10 primeiras barbearias, no plano mensal. O valor fica fixo enquanto a assinatura estiver ativa.
                  </p>
                </div>
                <button onClick={goRegister} className={primaryBtn}>Garantir minha vaga</button>
              </div>
            )}

            <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
              <div className="grid gap-px overflow-hidden rounded-3xl bg-white/[0.07] sm:grid-cols-3">
                {PLANS.map((p) => (
                  <div key={p.name} className="bg-[#121110] p-7">
                    <div className="text-sm font-semibold text-zinc-400">{p.name}</div>
                    <div className="mt-3 font-display text-4xl font-bold tabular-nums">{p.perMonth}</div>
                    <div className="text-sm text-zinc-400">por mês</div>
                    <div className="mt-3 text-sm text-zinc-400">{p.note}</div>
                  </div>
                ))}
              </div>
              <div className="rounded-3xl border border-white/[0.07] bg-[#121110] p-7">
                <div className="text-sm font-semibold text-zinc-400">Em todos os planos</div>
                <ul className="mt-4 space-y-2.5">
                  {INCLUDED.map((t) => (
                    <li key={t} className="flex gap-3 text-zinc-200"><Check size={18} className="mt-0.5 shrink-0 text-amber-400" />{t}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row">
              <button onClick={goRegister} className={primaryBtn}>Testar 20 dias grátis <ArrowRight size={18} /></button>
              <span className="text-sm text-zinc-400">Sem cartão para testar. Cancele quando quiser.</span>
            </div>
          </div>
        </section>

        {/* 8. DADOS */}
        <section className="px-5 pb-20 sm:px-6 md:pb-28">
          <div className="mx-auto flex max-w-6xl flex-col gap-5 rounded-3xl border border-white/[0.07] p-7 sm:flex-row sm:items-center md:p-10">
            <ShieldCheck size={36} className="shrink-0 text-amber-400" />
            <div>
              <h2 className="text-2xl font-bold leading-none md:text-3xl">Os números da barbearia são só seus</h2>
              <p className="mt-2 max-w-3xl text-zinc-400">
                Só você vê o caixa, as comissões e os dados dos clientes. O cliente vê apenas os próprios horários. Você pode exportar ou apagar os dados da conta quando quiser.
              </p>
            </div>
          </div>
        </section>

        {/* 9. DÚVIDAS */}
        <section id="faq" className="scroll-mt-20 px-5 pb-20 sm:px-6 md:pb-28">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1fr_1.6fr]">
            <h2 className="text-4xl font-bold leading-none md:text-6xl">Dúvidas</h2>
            <div className="divide-y divide-white/[0.07] border-y border-white/[0.07]">
              {FAQ.map((f) => (
                <details key={f.q} className="group py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold">
                    {f.q}
                    <ChevronDown size={20} className="shrink-0 text-zinc-400 transition-transform group-open:rotate-180" />
                  </summary>
                  <p className="mt-3 leading-relaxed text-zinc-400">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* 10. CHAMADA FINAL */}
        <section className="px-5 pb-28 sm:px-6 md:pb-32">
          <div className="mx-auto max-w-6xl border-t border-white/[0.07] pt-16 text-center md:pt-24">
            <h2 className="mx-auto max-w-4xl text-5xl font-bold leading-[0.92] md:text-7xl">
              Teste com a sua barbearia por 20 dias
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-lg text-zinc-400">
              Cadastre seus serviços, mande o link para alguns clientes e veja a agenda encher pelo celular.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <button onClick={goRegister} className={primaryBtn}>Começar meu teste grátis <ArrowRight size={18} /></button>
              {supportWhatsAppUrl ? (
                <a href={supportWhatsAppUrl} target="_blank" rel="noreferrer" className={secondaryBtn}>
                  <MessageCircle size={18} className="text-emerald-300" /> Tirar dúvida no WhatsApp
                </a>
              ) : null}
            </div>
          </div>
        </section>
      </main>

      {/* RODAPÉ */}
      <footer className="border-t border-white/[0.06] px-5 py-10 pb-28 sm:px-6 md:pb-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-sm text-zinc-400 sm:flex-row">
          <div className="flex items-center gap-2">
            <Scissors size={15} className="text-amber-500" />
            <span>© 2026 BarbersPro · Agenda e gestão para barbearias</span>
          </div>
          <nav className="flex items-center gap-5">
            <a href="/privacidade" className="hover:text-zinc-300 transition-colors">Privacidade</a>
            <a href="/termos" className="hover:text-zinc-300 transition-colors">Termos de uso</a>
          </nav>
        </div>
      </footer>

      {/* Chamada fixa (celular) */}
      <div
        className={`fixed inset-x-0 bottom-0 z-[120] border-t border-white/10 bg-[#0c0b0a]/90 px-4 py-3 backdrop-blur-md transition-transform duration-300 ease-out md:hidden ${showStickyCta ? "translate-y-0" : "translate-y-full"}`}
        aria-hidden={!showStickyCta}
      >
        <button onClick={goRegister} tabIndex={showStickyCta ? 0 : -1} className={`${primaryBtn} w-full`}>
          Testar 20 dias grátis <ArrowRight size={18} />
        </button>
      </div>

      {/* Vídeo (opcional) */}
      {demoUrl && isDemoOpen ? (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Demonstração do sistema"
          onClick={() => setIsDemoOpen(false)}
        >
          <div className="w-full max-w-4xl overflow-hidden rounded-2xl border border-white/10 bg-[#0c0b0a]" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
              <span className="text-sm text-zinc-400">Demonstração</span>
              <button
                className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-zinc-400 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                onClick={() => setIsDemoOpen(false)}
                aria-label="Fechar demonstração"
              >
                <X size={16} /> Fechar
              </button>
            </div>
            <div className="aspect-video">
              <iframe className="h-full w-full" src={demoUrl} title="Demonstração BarbersPro" allow="autoplay; encrypted-media" allowFullScreen />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

type FeatureRowProps = {
  title: string;
  text: string;
  points: string[];
  visual: React.ReactNode;
  reverse?: boolean;
};

const FeatureRow: React.FC<FeatureRowProps> = ({ title, text, points, visual, reverse }) => (
  <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
    <div className={reverse ? "md:order-2" : undefined}>
      <h2 className="text-4xl font-bold leading-none md:text-5xl">{title}</h2>
      <p className="mt-5 text-lg leading-relaxed text-zinc-400">{text}</p>
      <ul className="mt-6 space-y-3">
        {points.map((p) => (
          <li key={p} className="flex gap-3 text-zinc-200"><Check size={18} className="mt-0.5 shrink-0 text-amber-400" />{p}</li>
        ))}
      </ul>
    </div>
    <div className={reverse ? "md:order-1" : undefined}>{visual}</div>
  </div>
);

export default LandingPage;
