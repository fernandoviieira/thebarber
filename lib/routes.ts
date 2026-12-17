// Primeiro segmento da URL que NÃO é slug de barbearia.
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
] as const;

export const isReservedRoute = (segment: string) =>
  (RESERVED_ROUTES as readonly string[]).includes(segment.trim().toLowerCase());

/** Primeiro segmento do path atual ("/minha-barbearia/x" -> "minha-barbearia"). */
export const currentPathSegment = () => window.location.pathname.split('/')[1] ?? '';
