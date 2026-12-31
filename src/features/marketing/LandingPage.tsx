import React, { useEffect, useMemo, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Calendar,
  TrendingUp,
  Users,
  ShieldCheck,
  Zap,
  ChevronRight,
  PlayCircle,
  QrCode,
  Smartphone,
  BellRing,
  Crown,
  Scissors,
  CheckCircle2,
  BarChart3,
  MessageCircle,
  CreditCard,
  Timer,
  BadgeCheck,
  X,
} from "lucide-react";
import { LEGAL } from "@/lib/legal";
import DemoAnimation from "./DemoAnimation";

interface LandingPageProps {
  onLogin: () => void;
  demoUrl?: string; // ex.: https://www.youtube.com/embed/SEU_VIDEO_ID
  supportWhatsAppUrl?: string; // ex.: https://wa.me/55DDDNUMERO
}

type Feature = {
  icon: React.ReactNode;
  title: string;
  description: string;
  bullets: string[];
};

type Highlight = {
  icon: React.ReactNode;
  title: string;
  text: string;
};

const LandingPage: React.FC<LandingPageProps> = ({
  onLogin,
  demoUrl,
  supportWhatsAppUrl,
}) => {
  const [isDemoOpen, setIsDemoOpen] = useState(false);
  const [founderSlots, setFounderSlots] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    supabase.rpc("founder_slots_left").then(({ data }) => {
      if (!cancelled && typeof data === "number") setFounderSlots(data);
    });
    return () => { cancelled = true; };
  }, []);

  const features: Feature[] = useMemo(
    () => [
      {
        icon: <Calendar size={28} />,
        title: "Agenda online 24h",
        description:
          "O cliente escolhe serviço, barbeiro e horário pelo link da sua barbearia, a qualquer hora.",
        bullets: [
          "Lembrete automático no WhatsApp antes do horário",
          "Lista de espera: o cliente pede aviso se abrir um horário",
          "Encaixes lançados por você direto na agenda",
        ],
      },
      {
        icon: <TrendingUp size={28} />,
        title: "Caixa e comissões",
        description:
          "Cada atendimento lançado entra no caixa e na comissão do barbeiro. No fim do dia, a conta já está feita.",
        bullets: [
          "Comissão calculada por barbeiro",
          "Fluxo de caixa, despesas e estoque",
          "Faturamento e lucro por período",
        ],
      },
      {
        icon: <Users size={28} />,
        title: "Clube de assinatura",
        description:
          "Crie planos mensais para seus clientes e tenha uma receita que se repete todo mês.",
        bullets: [
          "Preço e limite de serviços por plano",
          "Pagamento do cliente pelo cartão, todo mês",
          "Lista de assinantes ativos",
        ],
      },
    ],
    []
  );

  const highlights: Highlight[] = useMemo(
    () => [
      {
        icon: <Smartphone size={18} />,
        title: "App com a sua logo",
        text: "O cliente instala o app da sua barbearia no celular, com a sua logo no ícone, e agenda por ali.",
      },
      {
        icon: <QrCode size={18} />,
        title: "QR Code para o balcão",
        text: "Baixe um cartaz pronto com o QR Code da sua barbearia. O cliente aponta a câmera e já cai na sua agenda.",
      },
      {
        icon: <BellRing size={18} />,
        title: "Lembrete no WhatsApp",
        text: "Antes do horário, o cliente recebe um lembrete automático. Você escolhe com quantas horas de antecedência.",
      },
      {
        icon: <Crown size={18} />,
        title: "Clube de assinatura",
        text: "Venda planos mensais para os clientes fiéis e acompanhe quem está ativo.",
      },
    ],
    []
  );

  return (
    <div className="min-h-screen bg-zinc-950 text-white font-sans selection:bg-amber-500/30 overflow-x-hidden">
      {/* FUNDO / LUZ */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 opacity-40"
        style={{
          background:
            "radial-gradient(900px 500px at 50% 0%, rgba(245,158,11,0.18), transparent 60%), radial-gradient(700px 420px at 20% 30%, rgba(244,63,94,0.10), transparent 55%), radial-gradient(700px 420px at 80% 35%, rgba(59,130,246,0.08), transparent 55%)",
        }}
      />

      {/* NAV */}
      <header className="sticky top-0 z-[100] backdrop-blur-md border-b border-white/5 bg-black/60">
        <nav className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <a href="#top" className="flex items-center gap-2 group">
            <span className="bg-amber-500 p-1.5 rounded-lg transition-transform group-hover:rotate-6">
              <Scissors size={20} className="text-black" />
            </span>
            <span className="text-xl font-semibold tracking-tight">
              BarbersPro
            </span>
          </a>

          <div className="hidden md:flex items-center gap-6 text-xs font-semibold uppercase tracking-wide text-zinc-400">
            <a className="hover:text-white transition-colors" href="#recursos">
              Recursos
            </a>
            <a className="hover:text-white transition-colors" href="#provas">
              No app
            </a>
            <a className="hover:text-white transition-colors" href="#preco">
              Preço
            </a>
            <a className="hover:text-white transition-colors" href="#faq">
              FAQ
            </a>
          </div>

          <div className="flex items-center gap-3">
            {supportWhatsAppUrl ? (
              <a
                href={supportWhatsAppUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-xs font-semibold border border-emerald-500/40 text-emerald-300 px-3 sm:px-4 py-2.5 rounded-full hover:bg-emerald-500/10 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50"
                aria-label="Falar no WhatsApp"
              >
                <MessageCircle size={14} />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            ) : null}

            <button
              onClick={() => window.location.href = '/login'}
              className="text-xs font-semibold border border-amber-500/50 px-6 py-2.5 rounded-full hover:bg-amber-500 hover:text-black transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70"
              aria-label="Acessar o sistema"
            >
              Acessar Sistema
            </button>
          </div>
        </nav>
      </header>

      {/* HERO */}
      <main id="top">
        <section className="relative pt-16 md:pt-24 pb-14 md:pb-20 px-6">
          <div className="max-w-6xl mx-auto text-center relative z-10">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 text-xs font-semibold mb-8 animate-pulse">
              <Zap size={12} className="text-amber-400" />
              Agenda online e gestão para barbearias
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-7xl font-semibold tracking-tight leading-[0.95] mb-6">
              Saia do WhatsApp.
              <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-300 to-amber-600">
                Entre no modo profissional.
              </span>
            </h1>

            <p className="text-zinc-300/90 text-base md:text-xl max-w-3xl mx-auto mb-10 font-medium leading-relaxed">
              O cliente agenda pelo link da sua barbearia e recebe lembrete no WhatsApp.
              Você fecha o dia com a comissão de cada barbeiro calculada. Teste{" "}
              <span className="text-amber-400 font-semibold">20 dias grátis</span>, sem cartão.
            </p>

            <div className="flex flex-col sm:flex-row justify-center gap-4">
              <button
                onClick={() => window.location.href = '/registrar'}
                className="bg-amber-500 text-black px-10 py-5 rounded-2xl font-semibold text-sm hover:bg-amber-400 transition-all hover:scale-[1.02] shadow-[0_20px_60px_rgba(245,158,11,0.18)] flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                aria-label="Começar agora"
              >
                Começar agora <ChevronRight size={18} strokeWidth={3} />
              </button>

              <button
                onClick={() => {
                  if (demoUrl) setIsDemoOpen(true);
                  else document.getElementById("demonstracao")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="bg-zinc-900 border border-zinc-800 text-white px-10 py-5 rounded-2xl font-semibold text-sm hover:bg-zinc-800 transition-all flex items-center justify-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
                aria-label="Ver demonstração"
              >
                <PlayCircle size={18} />
                Ver demonstração
              </button>
            </div>

            <div className="mt-10 flex flex-wrap items-center justify-center gap-x-10 gap-y-3 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              <span className="inline-flex items-center gap-2">
                <Timer size={14} className="text-amber-500" />
                20 dias grátis, sem cartão
              </span>
              <span className="inline-flex items-center gap-2">
                <MessageCircle size={14} className="text-amber-500" />
                Lembrete no WhatsApp
              </span>
              <span className="inline-flex items-center gap-2">
                <CreditCard size={14} className="text-amber-500" />
                A partir de R$ 69,90/mês
              </span>
            </div>

            <div className="mt-6 text-xs text-zinc-400">
              Você corta. O sistema organiza. Você cresce com controle.
            </div>
          </div>
        </section>

        {/* DEMONSTRAÇÃO */}
        <section id="demonstracao" className="px-6 pb-16 md:pb-24 scroll-mt-24">
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-8 md:mb-10">
              <h2 className="text-3xl md:text-5xl font-semibold tracking-tight">
                Veja <span className="text-amber-500">funcionando</span>
              </h2>
              <p className="mt-4 text-zinc-400 max-w-2xl mx-auto">
                Do cliente marcando pelo celular até a comissão calculada no fim do dia.
              </p>
            </div>
            <DemoAnimation />
          </div>
        </section>

        {/* PROVAS / RESULTADOS */}
        <section id="provas" className="px-6 pb-10">
          <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 rounded-3xl border border-white/5 bg-zinc-950/60 p-8 md:p-10 relative overflow-hidden">
              <div className="absolute -top-24 -right-24 w-64 h-64 bg-amber-500/10 rounded-full blur-3xl" />

              <h2 className="text-2xl md:text-3xl font-semibold tracking-tight mb-3">
                Menos mensagem. <span className="text-amber-500">Mais controle.</span>
              </h2>

              <p className="text-zinc-400 leading-relaxed mb-6">
                Responder "tem horário hoje?" o dia inteiro, anotar no caderno e fazer a conta da comissão
                na calculadora. O BarbersPro junta agenda, caixa e comissões num lugar só.
              </p>

              <div className="grid grid-cols-2 gap-4">
                <StatCard
                  icon={<CheckCircle2 size={18} />}
                  label="Teste grátis"
                  value="20 dias, sem cartão"
                />
                <StatCard
                  icon={<MessageCircle size={18} />}
                  label="Lembrete"
                  value="WhatsApp automático"
                />
                <StatCard
                  icon={<CreditCard size={18} />}
                  label="Mensal"
                  value="R$ 89,90"
                />
                <StatCard
                  icon={<Timer size={18} />}
                  label="Anual"
                  value="R$ 69,90 por mês"
                />
              </div>

              <button
                onClick={onLogin}
                className="mt-8 w-full bg-amber-500 text-black px-8 py-4 rounded-2xl font-semibold text-sm hover:bg-amber-400 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                Quero profissionalizar agora
              </button>

              <p className="mt-3 text-xs text-zinc-500">
                Você testa tudo por 20 dias e só escolhe o plano depois.
              </p>
            </div>

            <div className="lg:col-span-7 grid md:grid-cols-2 gap-6">
              {highlights.map((h) => (
                <HighlightCard key={h.title} {...h} />
              ))}
            </div>
          </div>
        </section>

        {/* RECURSOS */}
        <section
          id="recursos"
          className="py-16 md:py-24 bg-zinc-950 border-y border-white/5 px-6"
        >
          <div className="max-w-7xl mx-auto">
            <div className="text-center mb-12 md:mb-16">
              <h2 className="text-3xl md:text-5xl font-semibold tracking-tight mb-4">
                Tudo para{" "}
                <span className="text-amber-500">lotar agenda e dominar caixa</span>
              </h2>
              <div className="h-1 w-20 bg-amber-500 mx-auto rounded-full" />
              <p className="mt-5 text-zinc-400 max-w-2xl mx-auto">
                Sistema feito para barbearia de verdade: rápido na operação, forte na gestão e claro no dinheiro.
              </p>
            </div>

            <div className="grid md:grid-cols-3 gap-8">
              {features.map((f) => (
                <FeatureCard key={f.title} {...f} />
              ))}
            </div>
          </div>
        </section>

        {/* COMO FUNCIONA */}
        <section className="py-16 md:py-24 px-6">
          <div className="max-w-7xl mx-auto grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5">
              <h2 className="text-3xl md:text-5xl font-semibold tracking-tight">
                Começa hoje.
                <br />
                <span className="text-amber-500">Sem complicação.</span>
              </h2>

              <p className="mt-5 text-zinc-400 leading-relaxed">
                Em poucos passos você sai do improviso e entra no controle. A meta é simples:
                reduzir buracos na agenda e enxergar o dinheiro com clareza.
              </p>

              <div className="mt-8 rounded-2xl border border-white/5 bg-zinc-950/60 p-6">
                <div className="flex items-center gap-2 text-amber-500 font-semibold text-xs">
                  <ShieldCheck size={16} />
                  Seus dados protegidos
                </div>
                <p className="mt-3 text-zinc-400 text-sm leading-relaxed">
                  Só você vê o caixa, as comissões e os dados dos clientes da sua barbearia. O cliente vê só os próprios horários.
                </p>
              </div>

              <div className="mt-4 rounded-2xl border border-white/5 bg-zinc-950/60 p-6">
                <div className="flex items-center gap-2 text-amber-500 font-semibold text-xs">
                  <BadgeCheck size={16} />
                  Ajuda para começar
                </div>
                <p className="mt-3 text-zinc-400 text-sm leading-relaxed">
                  Precisa de ajuda para cadastrar serviços e barbeiros? Chame no{" "}
                  {supportWhatsAppUrl ? (
                    <a href={supportWhatsAppUrl} target="_blank" rel="noreferrer" className="text-amber-400 hover:text-amber-300">WhatsApp</a>
                  ) : "WhatsApp"}{" "}
                  ou escreva para{" "}
                  <a href={`mailto:${LEGAL.contactEmail}`} className="text-amber-400 hover:text-amber-300">{LEGAL.contactEmail}</a>{" "}
                  que configuramos com você.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 grid gap-4">
              <StepCard
                step="01"
                title="Cadastre serviços e equipe"
                desc="Defina preços, horários, barbeiros e regras em minutos."
              />
              <StepCard
                step="02"
                title="Ative agendamento online 24h"
                desc="Mande o link ou deixe o QR Code no balcão. O cliente agenda sozinho e você atende sem parar para responder mensagem."
              />
              <StepCard
                step="03"
                title="Lembrete automático no WhatsApp"
                desc="Antes do horário, o cliente recebe um lembrete. Você escolhe com quantas horas de antecedência."
              />
              <StepCard
                step="04"
                title="Controle comissões e lucro"
                desc="Fechamento do dia e relatórios para você enxergar o caixa com clareza."
              />
            </div>
          </div>
        </section>

        {/* PREÇO */}
        <section id="preco" className="py-16 md:py-24 px-6">
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-10">
              <h2 className="text-3xl md:text-5xl font-semibold tracking-tight">
                Planos <span className="text-amber-500">BarbersPro</span>
              </h2>
              <p className="mt-4 text-zinc-400">
                Todos os planos têm os mesmos recursos. Teste 20 dias grátis antes de escolher.
              </p>
            </div>

            {founderSlots !== null && founderSlots > 0 && (
              <div className="mb-6 rounded-3xl border-2 border-amber-500 bg-gradient-to-br from-amber-500/15 to-transparent p-6 md:p-8 flex flex-col md:flex-row md:items-center gap-5">
                <div className="flex-1">
                  <div className="text-xs font-semibold text-amber-400">
                    Preço de fundador · restam {founderSlots} de 10 vagas
                  </div>
                  <div className="mt-2 text-3xl md:text-4xl font-semibold tracking-tight">R$ 69,90 por mês</div>
                  <p className="mt-2 text-zinc-300 text-sm leading-relaxed max-w-xl">
                    Para as 10 primeiras barbearias. O valor fica fixo enquanto a assinatura estiver ativa.
                    Você testa 20 dias grátis e escolhe esse plano na tela de assinatura.
                  </p>
                </div>
                <button
                  onClick={() => window.location.href = '/registrar'}
                  className="md:w-56 bg-amber-500 text-black px-6 py-4 rounded-2xl font-semibold text-sm hover:bg-amber-400 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  Garantir minha vaga
                </button>
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-6">
              <div className="rounded-3xl border border-white/5 bg-zinc-950/60 p-8 relative overflow-hidden">
                <div className="absolute -top-16 -right-16 w-56 h-56 bg-amber-500/10 rounded-full blur-3xl" />

                <div className="text-xs font-semibold text-amber-400">
                  Mensal
                </div>

                <div className="mt-3 flex items-end gap-2">
                  <div className="text-5xl font-semibold tracking-tight">R$ 89,90</div>
                  <div className="text-zinc-400 font-semibold text-sm mb-1">
                    /mês
                  </div>
                </div>

                <ul className="mt-6 space-y-3 text-zinc-200">
                  <li className="flex gap-2">
                    <CheckCircle2 size={18} className="text-amber-500 mt-0.5" />
                    <span>Agendamento online 24h</span>
                  </li>
                  <li className="flex gap-2">
                    <CheckCircle2 size={18} className="text-amber-500 mt-0.5" />
                    <span>Lembrete automático no WhatsApp</span>
                  </li>
                  <li className="flex gap-2">
                    <CheckCircle2 size={18} className="text-amber-500 mt-0.5" />
                    <span>Caixa, comissões, estoque e clube de assinatura</span>
                  </li>
                </ul>

                <button
                  onClick={() => window.location.href = '/registrar'}
                  className="mt-8 w-full bg-amber-500 text-black px-8 py-4 rounded-2xl font-semibold text-sm hover:bg-amber-400 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
                >
                  Começar agora
                </button>

                <p className="mt-3 text-xs text-zinc-500">
                  20 dias grátis, sem cartão. Cancele quando quiser.
                </p>
              </div>

              <div className="rounded-3xl border border-white/5 bg-zinc-900/40 p-8">
                <div className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                  Pague menos por mês
                </div>

                <h3 className="mt-3 text-2xl font-semibold tracking-tight">
                  Semestral e anual
                </h3>

                <p className="mt-3 text-zinc-400 leading-relaxed">
                  Os mesmos recursos do mensal, com pagamento a cada 6 ou 12 meses.
                </p>

                <div className="mt-6 grid gap-3">
                  <MiniProof
                    icon={<CheckCircle2 size={18} />}
                    title="Semestral: R$ 79,90 por mês"
                    desc="R$ 479,40 a cada 6 meses."
                  />
                  <MiniProof
                    icon={<Users size={18} />}
                    title="Anual: R$ 69,90 por mês"
                    desc="R$ 838,80 por ano."
                  />
                  <MiniProof
                    icon={<BarChart3 size={18} />}
                    title="Mensal: R$ 89,90"
                    desc="Cobrado todo mês no cartão."
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CTA FINAL */}
        <section className="py-16 md:py-24 px-6">
          <div className="max-w-5xl mx-auto bg-gradient-to-br from-amber-500 to-amber-600 rounded-3xl p-10 md:p-14 text-center relative overflow-hidden shadow-[0_40px_120px_rgba(245,158,11,0.22)]">
            <div className="absolute top-0 right-0 p-8 opacity-20 rotate-12">
              <Scissors size={120} className="text-black" />
            </div>

            <h2 className="text-3xl md:text-6xl font-semibold text-black tracking-tight mb-4 md:mb-6 leading-none">
              Chega de <br className="hidden sm:block" />
              amadorismo.
            </h2>

            <p className="text-black/85 font-bold text-base md:text-lg mb-8 md:mb-10 max-w-2xl mx-auto">
              Agenda online, lembrete no WhatsApp, caixa e comissões. Teste 20 dias grátis e escolha o plano depois.
            </p>

            <div className="flex flex-col sm:flex-row gap-4 justify-center">
              <button
                onClick={() => window.location.href = '/registrar'}
                className="bg-zinc-950 text-white px-10 py-5 rounded-2xl font-semibold text-sm hover:scale-[1.02] transition-all shadow-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-black/50"
              >
                Começar agora
              </button>

              <button
                onClick={() => {
                  if (demoUrl) setIsDemoOpen(true);
                  else document.getElementById("demonstracao")?.scrollIntoView({ behavior: "smooth", block: "start" });
                }}
                className="bg-white/10 border border-black/20 text-black px-10 py-5 rounded-2xl font-semibold text-sm hover:bg-white/20 transition-all"
              >
                Ver demo
              </button>
            </div>

            <div className="mt-8 flex flex-wrap justify-center gap-4 text-xs font-semibold text-black/70">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 size={14} />
                20 dias grátis
              </span>
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 size={14} />
                Sem cartão para testar
              </span>
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 size={14} />
                A partir de R$ 69,90/mês
              </span>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="pb-20 px-6">
          <div className="max-w-5xl mx-auto">
            <div className="text-center mb-10">
              <h2 className="text-3xl md:text-5xl font-semibold tracking-tight">
                Perguntas <span className="text-amber-500">frequentes</span>
              </h2>
              <p className="mt-4 text-zinc-400">
                Respostas diretas para acelerar sua decisão.
              </p>
            </div>

            <div className="grid gap-3">
              <FAQItem
                q="Qual é o valor para começar?"
                a="Você testa 20 dias grátis, sem cartão. Depois escolhe entre o Mensal (R$ 89,90), o Semestral (R$ 479,40 a cada 6 meses) ou o Anual (R$ 838,80 por ano). Todos têm os mesmos recursos."
              />
              <FAQItem
                q="Isso substitui o WhatsApp?"
                a="Você pode continuar no WhatsApp para relacionamento. O que sai é a bagunça de “agenda por mensagem”: o cliente agenda online e você ganha tempo."
              />
              <FAQItem
                q="Consigo controlar comissões por barbeiro?"
                a="Sim. Você define a porcentagem de cada barbeiro e o app calcula a comissão de cada atendimento lançado no caixa."
              />
              <FAQItem
                q="Funciona com mais de um barbeiro?"
                a="Sim. Cada barbeiro tem os próprios dias e horários de trabalho, e o cliente escolhe com quem quer cortar."
              />
              <FAQItem
                q="Como o cliente chega até a minha agenda?"
                a="Pelo link da sua barbearia, que você manda no WhatsApp ou no Instagram, ou pelo QR Code que o app gera para você imprimir e deixar no balcão."
              />
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER */}
      <footer className="py-12 px-6 border-t border-white/5 text-center">
        <div className="flex items-center justify-center gap-2 mb-6">
          <div className="bg-zinc-800 p-1.5 rounded-lg">
            <Scissors size={16} className="text-amber-500" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-zinc-500">
            BarbersPro
          </span>
        </div>
        <p className="text-xs text-zinc-600 font-semibold uppercase tracking-wide">
          © 2026 BarbersPro · Agenda e gestão para barbearias
        </p>
        <nav className="mt-4 flex items-center justify-center gap-5 text-xs text-zinc-500">
          <a href="/privacidade" className="hover:text-zinc-300 transition-colors">Política de Privacidade</a>
          <a href="/termos" className="hover:text-zinc-300 transition-colors">Termos de Uso</a>
        </nav>
      </footer>

      {/* Sticky CTA (mobile) */}
      <div className="md:hidden fixed bottom-0 left-0 right-0 z-[120] border-t border-white/10 bg-black/75 backdrop-blur-md px-4 py-3">
        <button
          onClick={() => window.location.href = '/registrar'}
          className="w-full bg-amber-500 text-black py-4 rounded-2xl font-semibold text-sm flex items-center justify-center gap-2"
          aria-label="Começar agora (CTA fixo)"
        >
          Começar agora <ChevronRight size={18} strokeWidth={3} />
        </button>
      </div>

      {/* Demo Modal (opcional) */}
      {demoUrl && isDemoOpen ? (
        <div
          className="fixed inset-0 z-[200] bg-black/70 backdrop-blur-sm px-4 flex items-center justify-center"
          role="dialog"
          aria-modal="true"
          aria-label="Demonstração do sistema"
          onClick={() => setIsDemoOpen(false)}
        >
          <div
            className="w-full max-w-4xl rounded-3xl overflow-hidden border border-white/10 bg-zinc-950 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
                Demonstração
              </div>
              <button
                className="inline-flex items-center gap-2 text-zinc-400 hover:text-white text-xs font-semibold uppercase tracking-wide focus:outline-none focus-visible:ring-2 focus-visible:ring-white/30 rounded-lg px-2 py-1"
                onClick={() => setIsDemoOpen(false)}
                aria-label="Fechar demonstração"
              >
                <X size={16} />
                Fechar
              </button>
            </div>

            <div className="aspect-video bg-zinc-950">
              <iframe
                className="w-full h-full"
                src={demoUrl}
                title="Demonstração BarbersPro"
                allow="autoplay; encrypted-media"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="rounded-2xl border border-white/5 bg-black/30 p-4">
      <div className="flex items-center gap-2 text-amber-500">
        {icon}
        <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">
          {label}
        </span>
      </div>
      <div className="mt-2 text-sm font-semibold tracking-tight">
        {value}
      </div>
    </div>
  );
}

const FeatureCard: React.FC<Feature> = ({ icon, title, description, bullets }) => {
  return (
    <div className="group p-8 md:p-10 rounded-3xl bg-zinc-900/50 border border-white/5 hover:border-amber-500/30 transition-all duration-500 relative overflow-hidden">
      <div className="absolute -top-10 -right-10 w-40 h-40 bg-amber-500/5 rounded-full blur-3xl group-hover:bg-amber-500/10 transition-all" />
      <div className="text-amber-500 mb-6 group-hover:scale-110 group-hover:rotate-6 transition-transform duration-500">
        {icon}
      </div>

      <h3 className="text-xl font-semibold mb-3">{title}</h3>
      <p className="text-zinc-400 text-sm leading-relaxed font-medium mb-5">
        {description}
      </p>

      <ul className="space-y-2 text-sm text-zinc-300">
        {bullets.map((b) => (
          <li key={b} className="flex gap-2 items-start">
            <CheckCircle2 size={16} className="text-amber-500 mt-0.5" />
            <span className="leading-relaxed">{b}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const HighlightCard: React.FC<Highlight> = ({ icon, title, text }) => {
  return (
    <div className="p-8 rounded-2xl bg-zinc-900 border border-zinc-800 relative shadow-2xl">
      <div className="h-10 w-10 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-500 inline-flex items-center justify-center mb-5">
        {icon}
      </div>
      <h3 className="font-semibold text-lg">{title}</h3>
      <p className="mt-2 text-zinc-400 leading-relaxed">{text}</p>
    </div>
  );
}

function StepCard({
  step,
  title,
  desc,
}: {
  step: string;
  title: string;
  desc: string;
}) {
  return (
    <div className="rounded-2xl border border-white/5 bg-zinc-950/60 p-6 md:p-7 flex gap-4">
      <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 font-semibold">
        {step}
      </div>
      <div>
        <div className="text-lg font-semibold">{title}</div>
        <div className="mt-1 text-zinc-400 leading-relaxed">{desc}</div>
      </div>
    </div>
  );
}

function MiniProof({
  icon,
  title,
  desc,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
}) {
  return (
    <div className="rounded-2xl border border-white/5 bg-black/30 p-5">
      <div className="flex items-center gap-2 text-amber-500">
        {icon}
        <div className="text-sm font-semibold tracking-tight text-white">
          {title}
        </div>
      </div>
      <p className="mt-2 text-zinc-400 leading-relaxed">{desc}</p>
    </div>
  );
}

function FAQItem({ q, a }: { q: string; a: string }) {
  return (
    <details className="group rounded-2xl border border-white/5 bg-zinc-950/60 p-5 md:p-6">
      <summary className="cursor-pointer list-none flex items-center justify-between gap-4">
        <span className="font-semibold tracking-tight">{q}</span>
        <span className="text-amber-500 font-semibold group-open:rotate-90 transition-transform">
          <ChevronRight size={18} strokeWidth={3} />
        </span>
      </summary>
      <div className="mt-3 text-zinc-400 leading-relaxed">{a}</div>
    </details>
  );
}

export default LandingPage;
