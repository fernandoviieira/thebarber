// Primeiro segmento da URL que NÃO é slug de barbearia.
// Manter em sincronia com a constraint barbershops_slug_not_reserved (migrations).
export const RESERVED_ROUTES = [
  '',
  'admin',
  'login',
  'profile',
  'settings',
  'create_barbershop',
  'my_appointments',
  'registrar',
  'reset-password',
  'clube',
  'api',
  'billing',
  'privacidade',
  'termos',
  'plataforma',
] as const;

export const isReservedRoute = (segment: string) =>
  (RESERVED_ROUTES as readonly string[]).includes(segment.trim().toLowerCase());

export const SLUG_REGEX = /^[a-z0-9_-]{1,80}$/;

export const isShopSlug = (segment: string) => {
  const s = segment.trim().toLowerCase();
  return SLUG_REGEX.test(s) && !isReservedRoute(s);
};

/** Primeiro segmento do path atual ("/minha-barbearia/x" -> "minha-barbearia"). */
export const currentPathSegment = () => window.location.pathname.split('/')[1] ?? '';

/** Abas do painel administrativo: /:slug/admin/:tab */
export const ADMIN_TABS = [
  'dashboard',
  'agendamentos',
  'lancamento',
  'clientes',
  'estoque',
  'config',
  'comissoes',
  'historico',
  'caixa',
  'despesas',
  'club',
  'billing',
] as const;
export type AdminTab = (typeof ADMIN_TABS)[number];
export const isAdminTab = (t: string | undefined): t is AdminTab =>
  !!t && (ADMIN_TABS as readonly string[]).includes(t);

/** Caminhos dentro da barbearia. */
export const shopPath = {
  home: (slug: string) => `/${slug}`,
  booking: (slug: string) => `/${slug}/agendar`,
  profile: (slug: string) => `/${slug}/perfil`,
  appointments: (slug: string) => `/${slug}/agendamentos`,
  settings: (slug: string) => `/${slug}/configuracoes`,
  admin: (slug: string, tab: AdminTab = 'dashboard') => `/${slug}/admin/${tab}`,
};

const LAST_SLUG_KEY = 'last_visited_slug';
export const getLastVisitedSlug = (): string | null => {
  try {
    const s = localStorage.getItem(LAST_SLUG_KEY);
    return s && isShopSlug(s) ? s.toLowerCase() : null;
  } catch {
    return null;
  }
};
export const setLastVisitedSlug = (slug: string) => {
  try { localStorage.setItem(LAST_SLUG_KEY, slug); } catch { /* ignore */ }
};
