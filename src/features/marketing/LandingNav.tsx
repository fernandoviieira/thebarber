import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Menu, MessageCircle, Scissors, X } from 'lucide-react';

const LINKS = [
  { id: 'demonstracao', label: 'Como funciona' },
  { id: 'recursos', label: 'Recursos' },
  { id: 'preco', label: 'Preço' },
  { id: 'faq', label: 'Dúvidas' },
];

interface LandingNavProps {
  onLogin: () => void;
  onRegister: () => void;
  supportWhatsAppUrl?: string;
}

/** Menu do topo da página inicial: destaca a seção visível e, no celular, abre um painel com os links. */
const LandingNav: React.FC<LandingNavProps> = ({ onLogin, onRegister, supportWhatsAppUrl }) => {
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Fundo da barra só depois de rolar.
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Seção visível no meio da tela.
  useEffect(() => {
    const sections = LINKS.map((l) => document.getElementById(l.id)).filter((el): el is HTMLElement => !!el);
    if (!sections.length || !('IntersectionObserver' in window)) return;
    const visible = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => visible.set(e.target.id, e.isIntersecting));
        const current = LINKS.find((l) => visible.get(l.id));
        setActive(current ? current.id : null);
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    sections.forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, []);

  // Painel do celular: Esc fecha, foco entra no painel e volta para o botão, a página não rola por trás.
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.querySelector<HTMLElement>('a, button')?.focus();
    const toggle = toggleRef.current;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onResize = () => { if (window.innerWidth >= 768) setOpen(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onResize);
      toggle?.focus();
    };
  }, [open]);

  return (
    <header
      // Com o painel aberto: sem blur (o blur prenderia o painel fixo dentro da barra) e acima da chamada fixa do rodapé.
      className={`sticky top-0 px-5 sm:px-6 transition-[background-color,border-color] duration-300 ${
        open
          ? 'z-[130] border-b border-white/[0.08] bg-[#0c0b0a]'
          : scrolled
            ? 'z-[100] border-b border-white/[0.08] bg-[#0c0b0a]/90 backdrop-blur-md'
            : 'z-[100] border-b border-transparent bg-transparent'
      }`}
    >
      <nav className="relative mx-auto flex h-16 max-w-6xl items-center justify-between gap-4" aria-label="Principal">
        <a href="#top" className="flex items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60" onClick={() => setOpen(false)}>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500">
            <Scissors size={17} className="text-black" />
          </span>
          <span className="text-lg font-bold tracking-tight">BarbersPro</span>
        </a>

        {/* Links no centro (computador) */}
        <div className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.03] p-1 md:flex">
          {LINKS.map((l) => (
            <a
              key={l.id}
              href={`#${l.id}`}
              aria-current={active === l.id ? 'true' : undefined}
              className={`rounded-full px-4 py-1.5 text-[15px] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/60 ${
                active === l.id ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {l.label}
            </a>
          ))}
        </div>

        <div className="flex items-center gap-1 sm:gap-2">
          {supportWhatsAppUrl ? (
            <a
              href={supportWhatsAppUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden h-10 w-10 items-center justify-center rounded-xl text-emerald-300 transition-colors hover:bg-emerald-500/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/50 md:inline-flex"
              aria-label="Falar no WhatsApp"
              title="Falar no WhatsApp"
            >
              <MessageCircle size={19} />
            </a>
          ) : null}
          <button
            onClick={onLogin}
            className="hidden h-10 rounded-xl px-3 text-[15px] text-zinc-300 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 sm:inline-flex sm:items-center"
          >
            Entrar
          </button>
          <button
            onClick={onRegister}
            className="hidden h-10 items-center rounded-xl bg-amber-500 px-4 text-[15px] font-semibold text-black transition-colors hover:bg-amber-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 md:inline-flex"
          >
            Testar grátis
          </button>

          {/* Botão do menu (celular) */}
          <button
            ref={toggleRef}
            onClick={() => setOpen((o) => !o)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-zinc-200 transition-colors hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40 md:hidden"
            aria-expanded={open}
            aria-controls="menu-celular"
            aria-label={open ? 'Fechar menu' : 'Abrir menu'}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </nav>

      {/* Painel do celular */}
      {open && (
        <div
          id="menu-celular"
          ref={panelRef}
          className="fixed inset-x-0 top-16 bottom-0 z-[130] flex flex-col overflow-y-auto border-t border-white/[0.08] bg-[#0c0b0a] px-5 pb-8 pt-4 md:hidden"
        >
          <div className="flex flex-col">
            {LINKS.map((l) => (
              <a
                key={l.id}
                href={`#${l.id}`}
                onClick={() => setOpen(false)}
                className="border-b border-white/[0.06] py-4 font-display text-3xl font-bold uppercase tracking-wide text-zinc-100 focus:outline-none focus-visible:text-amber-400"
              >
                {l.label}
              </a>
            ))}
          </div>
          <div className="mt-auto flex flex-col gap-3 pt-8">
            <button
              onClick={() => { setOpen(false); onRegister(); }}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-6 py-4 text-[15px] font-semibold text-black"
            >
              Testar 20 dias grátis <ArrowRight size={18} />
            </button>
            <button
              onClick={() => { setOpen(false); onLogin(); }}
              className="rounded-xl border border-white/15 px-6 py-4 text-[15px] font-semibold text-white"
            >
              Entrar na minha conta
            </button>
            {supportWhatsAppUrl ? (
              <a
                href={supportWhatsAppUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 py-3 text-[15px] text-emerald-300"
              >
                <MessageCircle size={18} /> Falar no WhatsApp
              </a>
            ) : null}
          </div>
        </div>
      )}
    </header>
  );
};

export default LandingNav;
