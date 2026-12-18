// Manifest PWA por barbearia: /api/manifest/<slug>
// Vercel Edge Function, no mesmo domínio do site (substitui o servidor Express da VPS).
export const config = { runtime: 'edge' };

const SLUG_REGEX = /^[a-z0-9_-]{1,80}$/i;

async function fetchShopName(slug: string): Promise<string | null> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  try {
    const res = await fetch(
      `${url}/rest/v1/barbershops?select=name&slug=eq.${encodeURIComponent(slug)}&limit=1`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(2500) },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as { name?: string }[];
    return rows[0]?.name?.trim() || null;
  } catch {
    return null; // manifest continua válido sem o nome
  }
}

export function buildManifest(slug: string, shopName: string | null) {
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
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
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

  const manifest = buildManifest(slug, await fetchShopName(slug));
  return new Response(JSON.stringify(manifest), {
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=3600',
    },
  });
}
