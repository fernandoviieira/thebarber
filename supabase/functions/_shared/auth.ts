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
 * O usuário administra a barbearia? Mesma regra de public.is_admin_of no banco:
 * dono (barbershops.owner_id) ou membro de barbershop_admins.
 */
export async function isShopAdmin(userId: string, barbershopId: string): Promise<boolean> {
  const { data: shop, error } = await supabaseAdmin
    .from('barbershops')
    .select('owner_id')
    .eq('id', barbershopId)
    .maybeSingle();

  if (error || !shop) return false;
  if (shop.owner_id === userId) return true;

  const { data: extraAdmin } = await supabaseAdmin
    .from('barbershop_admins')
    .select('user_id')
    .eq('barbershop_id', barbershopId)
    .eq('user_id', userId)
    .maybeSingle();

  return !!extraAdmin;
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
