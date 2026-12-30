// Manifest PWA por barbearia: /api/manifest/<slug>
// Vercel Edge Function, no mesmo domínio do site (substitui o servidor Express da VPS).
export const config = { runtime: 'edge' };

const SLUG_REGEX = /^[a-z0-9_-]{1,80}$/i;

interface ShopBrand { name: string | null; logoUrl: string | null }

const LOGO_PATH_REGEX = /^[0-9a-f-]{36}[/][A-Za-z0-9._-]{1,80}$/;

async function fetchShopBrand(slug: string): Promise<ShopBrand> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  const empty = { name: null, logoUrl: null };
  if (!url || !key) return empty;

  try {
    const res = await fetch(
      `${url}/rest/v1/barbershops?select=name,logo_path&slug=eq.${encodeURIComponent(slug)}&limit=1`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(2500) },
    );
    if (!res.ok) return empty;
    const rows = (await res.json()) as { name?: string; logo_path?: string | null }[];
    const path = rows[0]?.logo_path;
    return {
      name: rows[0]?.name?.trim() || null,
      logoUrl: path && LOGO_PATH_REGEX.test(path) ? `${url}/storage/v1/object/public/shop-logos/${path}` : null,
    };
  } catch {
    return empty; // manifest continua válido sem nome e logo
  }
}

const DEFAULT_ICONS = [
  { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
  { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
];

// Com logo, o ícone instalado é a logo (512x512, ajustada no upload). Sai o ícone "maskable" padrão,
// senão o Android o preferiria à logo; os PNG padrão ficam depois, só como reserva.
function iconsFor(logoUrl: string | null) {
  if (!logoUrl) return DEFAULT_ICONS;
  const type = logoUrl.endsWith('.png') ? 'image/png' : 'image/webp';
  return [
    { src: logoUrl, sizes: '192x192 512x512', type, purpose: 'any' },
    ...DEFAULT_ICONS.filter((icon) => icon.purpose === 'any'),
  ];
}

export function buildManifest(slug: string, shopName: string | null, logoUrl: string | null = null) {
  const name = shopName ? `${shopName} • BarbersPro` : `BarbersPro - ${slug}`;
  return {
    id: `/${slug}`,
    name,
    short_name: (shopName ?? 'BarbersPro').slice(0, 24),
    description: 'Agende seu horário online.',
    start_url: `/${slug}`,
    scope: '/',
    display: 'standalone',
    background_color: '#09090b',
    theme_color: '#09090b',
    icons: iconsFor(logoUrl),
  };
}

export default async function handler(req: Request): Promise<Response> {
  const slug = decodeURIComponent(new URL(req.url).pathname.split('/').pop() ?? '');
  if (!SLUG_REGEX.test(slug)) {
    return new Response(JSON.stringify({ error: 'Invalid slug' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const brand = await fetchShopBrand(slug);
  const manifest = buildManifest(slug, brand.name, brand.logoUrl);
  return new Response(JSON.stringify(manifest), {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=3600',
    },
  });
}
