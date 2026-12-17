// Autenticação/autorização compartilhada pelas edge functions.
import { createClient, type User } from 'https://esm.sh/@supabase/supabase-js@2';
import { HttpError } from './http.ts';

export const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  { auth: { persistSession: false, autoRefreshToken: false } },
);

/** Valida o JWT do header Authorization e devolve o usuário logado. */
export async function requireUser(req: Request): Promise<User> {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new HttpError(401, 'Não autenticado');

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) throw new HttpError(401, 'Sessão inválida ou expirada');
  return data.user;
}

/**
 * O usuário administra a barbearia?
 * Critério principal: barbershops.owner_id (definido na criação da barbearia).
 * Fallback para barbearias antigas sem owner_id: profile admin vinculado à barbearia.
 * (O fallback só fica 100% seguro quando o client não puder mais alterar
 * profiles.role / profiles.barbershop_id via RLS.)
 */
export async function isShopAdmin(userId: string, barbershopId: string): Promise<boolean> {
  const { data: shop, error } = await supabaseAdmin
    .from('barbershops')
    .select('owner_id')
    .eq('id', barbershopId)
    .maybeSingle();

  if (error || !shop) return false;
  if (shop.owner_id) return shop.owner_id === userId;

  const { data: profile } = await supabaseAdmin
    .from('profiles')
    .select('role, barbershop_id')
    .eq('id', userId)
    .maybeSingle();

  return profile?.role === 'admin' && profile?.barbershop_id === barbershopId;
}

/** Exige usuário logado e dono/admin da barbearia informada. */
export async function requireShopAdmin(req: Request, barbershopId: unknown): Promise<User> {
  if (typeof barbershopId !== 'string' || !barbershopId) {
    throw new HttpError(400, 'barbershopId é obrigatório');
  }
  const user = await requireUser(req);
  if (!(await isShopAdmin(user.id, barbershopId))) {
    throw new HttpError(403, 'Sem permissão para esta barbearia');
  }
  return user;
}
