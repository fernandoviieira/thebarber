// Rotas do app.
//   /                         landing (deslogado) ou redireciona para a "casa" do usuário
//   /login, /registrar        login / cadastro de dono (+ criação da barbearia)
//   /profile                  perfil de quem ainda não tem barbearia
//   /reset-password           redefinição de senha (link do e-mail)
//   /privacidade, /termos     Política de Privacidade e Termos de Uso
//   /plataforma               painel do dono do BarbersPro (platform_admins)
//   /:slug                    página da barbearia (cliente); dono vai para /:slug/admin
//   /:slug/agendar            fluxo de agendamento
//   /:slug/perfil             perfil
//   /:slug/agendamentos       meus agendamentos / agenda da unidade
//   /:slug/configuracoes      configurações (dono)
//   /:slug/admin/:tab         painel do dono
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useNavigate, useOutletContext, useParams,
} from 'react-router-dom';
import Header from '@/components/Header';
const ClientHome = lazy(() => import('@/features/booking/ClientHome'));
const BookingFlow = lazy(() => import('@/features/booking/BookingFlow'));
import { BookingProvider } from '@/features/booking/BookingContext';
const AdminArea = lazy(() => import('@/features/admin/AdminArea'));
const AdminSettings = lazy(() => import('@/features/admin/AdminSettings'));
const CreateBarbershop = lazy(() => import('@/features/account/CreateBarbershop'));
const MyAppointments = lazy(() => import('@/features/booking/MyAppointments'));
import InstallBanner from '@/components/InstallBanner';
const ResetPassword = lazy(() => import('@/features/auth/ResetPassword'));
const LandingPage = lazy(() => import('@/features/marketing/LandingPage'));
const ProfileView = lazy(() => import('@/features/account/ProfileView'));
const Login = lazy(() => import('@/features/auth/Login'));
const LegalPage = lazy(() => import('@/features/marketing/LegalPage'));
const PlatformAdmin = lazy(() => import('@/features/platform/PlatformAdmin'));
import { supabase } from '@/lib/supabase';
import { AuthProvider, homePathFor, useAuth, type ShopInfo } from '@/lib/auth';
import { SUPPORT_WHATSAPP_URL } from '@/lib/legal';
import { getLastVisitedSlug, isShopSlug, setLastVisitedSlug, shopPath } from '@/lib/routes';

/** carregamento de uma tela dentro do layout da loja (o cabeçalho continua visível) */
const SectionLoader: React.FC = () => (
  <div className="flex items-center justify-center py-24">
    <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
  </div>
);

const Spinner: React.FC = () => (
  <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center gap-4">
    <div className="w-12 h-12 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
    <p className="text-amber-500 font-semibold animate-pulse text-xs">
      Barber Pro • Sincronizando
    </p>
  </div>
);

const NotFound: React.FC<{ message: string }> = ({ message }) => {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center gap-6 p-6 text-center">
      <p className="text-white font-semibold tracking-tight text-2xl">{message}</p>
      <button
        onClick={() => navigate('/', { replace: true })}
        className="bg-amber-500 text-black font-semibold py-3 px-8 rounded-2xl text-xs"
      >
        Voltar ao início
      </button>
    </div>
  );
};

/** Sobe a página ao trocar de rota. */
const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo({ top: 0 }); }, [pathname]);
  return null;
};

const useLogout = () => {
  const { signOut } = useAuth();
  const navigate = useNavigate();
  return useCallback(async (slug: string | null) => {
    await signOut();
    navigate(slug ? shopPath.home(slug) : '/', { replace: true });
  }, [signOut, navigate]);
};

// ---------- rotas de topo ----------

/** Aberto como app instalado (tela inicial do celular), não numa aba do navegador */
const isInstalledApp = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

const HomeRoute: React.FC = () => {
  const { loading, session, profile } = useAuth();
  const navigate = useNavigate();
  if (loading) return <Spinner />;
  // Quem já tem barbearia vai direto para ela (painel do dono ou página do cliente)
  if (session && profile?.shop) return <Navigate to={homePathFor(profile)} replace />;

  // No app instalado, abrir pela raiz volta para a última barbearia visitada.
  // No navegador, a raiz é sempre a página de apresentação do BarbersPro.
  const lastSlug = getLastVisitedSlug();
  if (lastSlug && isInstalledApp()) return <Navigate to={shopPath.home(lastSlug)} replace />;

  return <LandingPage onLogin={() => navigate('/login')} supportWhatsAppUrl={SUPPORT_WHATSAPP_URL} />;
};

const LoginRoute: React.FC = () => {
  const { loading, session, profile } = useAuth();
  if (loading) return <Spinner />;
  if (!session) return <Login />;
  return <Navigate to={homePathFor(profile)} replace />;
};

/** Cadastro de dono: quem chega aqui sem barbearia vira admin e cria a sua. */
const RegistrarRoute: React.FC = () => {
  const { loading, session, profile, isAdmin, reloadProfile } = useAuth();
  const [promoting, setPromoting] = useState(false);
  const needsPromotion = !!session && !!profile && !profile.shop && !isAdmin;

  useEffect(() => {
    if (!needsPromotion || promoting) return;
    setPromoting(true);
    (async () => {
      const { error } = await supabase.from('profiles').update({ role: 'admin' }).eq('id', session!.user.id);
      if (error) console.error('Erro ao definir perfil de dono:', error);
      await reloadProfile();
      setPromoting(false);
    })();
  }, [needsPromotion, promoting, session, reloadProfile]);

  if (loading) return <Spinner />;
  if (!session) return <Login initialRegister />;
  if (profile?.shop) return <Navigate to={homePathFor(profile)} replace />;
  if (!isAdmin) return <Spinner />;
  return <CreateBarbershop />;
};

const PlatformRoute: React.FC = () => {
  const { loading, session } = useAuth();
  if (loading) return <Spinner />;
  if (!session) return <Login />;
  return <PlatformAdmin />;
};

const ProfileRoute: React.FC = () => {
  const { loading, session, profile, isAdmin, userName } = useAuth();
  const logout = useLogout();
  if (loading) return <Spinner />;
  if (!session) return <Login />;
  if (profile?.shop) return <Navigate to={shopPath.profile(profile.shop.slug)} replace />;
  return (
    <div className="min-h-screen bg-zinc-950 text-white">
      <ProfileView
        userName={userName}
        email={session.user.email}
        avatarUrl={session.user.user_metadata?.avatar_url}
        isAdmin={isAdmin}
        slug={null}
        onLogout={() => logout(null)}
      />
    </div>
  );
};

/** URLs antigas (/admin/..., /billing, /settings...) e retornos do Stripe. */
const LegacyRedirect: React.FC<{ to: (slug: string) => string }> = ({ to }) => {
  const { loading, session, profile } = useAuth();
  if (loading) return <Spinner />;
  if (!session) return <Navigate to="/login" replace />;
  if (profile?.shop) return <Navigate to={to(profile.shop.slug)} replace />;
  return <Navigate to={homePathFor(profile)} replace />;
};

// ---------- barbearia (/:slug/...) ----------

interface ShopContext {
  slug: string;
  shop: ShopInfo;
  barbershopId: string;
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
}
const useShop = () => useOutletContext<ShopContext>();

const ShopLayout: React.FC = () => {
  const { slug: rawSlug = '' } = useParams();
  const slug = rawSlug.trim().toLowerCase();
  const location = useLocation();
  const navigate = useNavigate();
  const { loading, session, profile, isAdmin, reloadProfile } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [linkState, setLinkState] = useState<'idle' | 'linking' | 'not_found'>('idle');
  const validSlug = isShopSlug(slug);

  // Lembra a última barbearia e aponta o manifest PWA para ela (api/manifest/[slug].ts).
  useEffect(() => {
    if (!validSlug) return;
    setLastVisitedSlug(slug);
    const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
    const href = `/api/manifest/${encodeURIComponent(slug)}`;
    if (link && link.getAttribute('href') !== href) link.setAttribute('href', href);
  }, [slug, validSlug]);

  // Cliente logado sem barbearia que abre o link de uma: vincula a ela.
  const needsLink = validSlug && !loading && !!session && !!profile && !profile.shop && !isAdmin;
  useEffect(() => {
    if (!needsLink || linkState !== 'idle') return;
    setLinkState('linking');
    (async () => {
      const { data: shop } = await supabase.from('barbershops').select('id').eq('slug', slug).maybeSingle();
      if (!shop) {
        setLinkState('not_found');
        return;
      }
      const { error } = await supabase
        .from('profiles')
        .update({ barbershop_id: shop.id, role: 'client' })
        .eq('id', session!.user.id);
      if (error) console.error('Erro ao vincular à barbearia:', error);
      await reloadProfile();
      setLinkState('idle');
    })();
  }, [needsLink, linkState, slug, session, reloadProfile]);

  if (!validSlug) return <Navigate to="/" replace />;
  if (loading) return <Spinner />;
  if (!session) return <Login />;
  if (linkState === 'not_found') return <NotFound message="Barbearia não encontrada" />;
  if (!profile) return <Spinner />;

  const shop = profile.shop;
  if (!shop || !profile.barbershop_id) {
    if (isAdmin) return <Navigate to="/registrar" replace />;
    return <Spinner />; // vinculando
  }

  // Cada usuário pertence a uma barbearia: outro slug leva para a sua (mantendo a subpágina).
  if (shop.slug !== slug) {
    const rest = location.pathname.split('/').slice(2).join('/');
    return <Navigate to={`/${shop.slug}${rest ? `/${rest}` : ''}`} replace />;
  }

  const isAdminRoute = location.pathname.startsWith(`/${slug}/admin`);
  const ctx: ShopContext = { slug, shop, barbershopId: profile.barbershop_id, sidebarOpen, setSidebarOpen };

  return (
    <div className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100">
      <InstallBanner />
      <Header
        title={shop.name}
        logoPath={shop.logo_path}
        isAdmin={isAdmin}
        onLogoClick={() => navigate(isAdmin ? shopPath.admin(slug) : shopPath.home(slug))}
        onProfileClick={() => navigate(shopPath.profile(slug))}
        showMenuButton={isAdminRoute}
        onMenuClick={() => setSidebarOpen(true)}
      />
      <main className="flex-1">
        <Suspense fallback={<SectionLoader />}>
          <Outlet context={ctx} />
        </Suspense>
      </main>
    </div>
  );
};

const ShopIndex: React.FC = () => {
  const { slug } = useShop();
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  if (isAdmin) return <Navigate to={shopPath.admin(slug)} replace />;
  return <ClientHome onStartBooking={() => navigate(shopPath.booking(slug))} />;
};

const BookingRoute: React.FC = () => {
  const { slug } = useShop();
  const navigate = useNavigate();
  return <BookingFlow onComplete={() => navigate(shopPath.home(slug))} />;
};

const ShopProfileRoute: React.FC = () => {
  const { slug } = useShop();
  const { session, isAdmin, userName } = useAuth();
  const logout = useLogout();
  return (
    <ProfileView
      userName={userName}
      email={session?.user?.email}
      avatarUrl={session?.user?.user_metadata?.avatar_url}
      isAdmin={isAdmin}
      slug={slug}
      onLogout={() => logout(slug)}
    />
  );
};

const AppointmentsRoute: React.FC = () => {
  const { slug, barbershopId } = useShop();
  const { session, isAdmin } = useAuth();
  const navigate = useNavigate();
  return (
    <MyAppointments
      onBack={() => navigate(shopPath.profile(slug))}
      customerPhone={session?.user?.phone || ''}
      userId={session?.user?.id || ''}
      isAdmin={isAdmin}
      barbershopId={barbershopId}
    />
  );
};

const ShopRedirect: React.FC<{ to: (slug: string) => string }> = ({ to }) => {
  const { slug } = useShop();
  return <Navigate to={to(slug)} replace />;
};

const AdminOnly: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { slug } = useShop();
  const { isAdmin } = useAuth();
  return isAdmin ? <>{children}</> : <Navigate to={shopPath.home(slug)} replace />;
};

const SettingsRoute: React.FC = () => {
  const { barbershopId } = useShop();
  return <AdminOnly><AdminSettings barbershopId={barbershopId} /></AdminOnly>;
};

const AdminRoute: React.FC = () => {
  const { shop, barbershopId, sidebarOpen, setSidebarOpen } = useShop();
  const { isBlocked, session } = useAuth();
  const closeSidebar = useCallback(() => setSidebarOpen(false), [setSidebarOpen]);
  return (
    <AdminOnly>
      <AdminArea
        barbershopId={barbershopId}
        shop={shop}
        isBlocked={isBlocked}
        userEmail={session?.user?.email}
        sidebarOpen={sidebarOpen}
        onSidebarClose={closeSidebar}
      />
    </AdminOnly>
  );
};

const AppRoutes: React.FC = () => (
  <Routes>
    <Route path="/" element={<HomeRoute />} />
    <Route path="/login" element={<LoginRoute />} />
    <Route path="/registrar" element={<RegistrarRoute />} />
    <Route path="/profile" element={<ProfileRoute />} />
    <Route path="/reset-password" element={<ResetPassword />} />
    <Route path="/privacidade" element={<LegalPage kind="privacidade" />} />
    <Route path="/termos" element={<LegalPage kind="termos" />} />
    <Route path="/plataforma" element={<PlatformRoute />} />

    {/* compatibilidade: rotas antigas e URLs de retorno do Stripe */}
    <Route path="/admin/*" element={<LegacyRedirect to={(s) => shopPath.admin(s)} />} />
    <Route path="/billing" element={<LegacyRedirect to={(s) => shopPath.admin(s, 'billing')} />} />
    <Route path="/settings" element={<LegacyRedirect to={shopPath.settings} />} />
    <Route path="/my_appointments" element={<LegacyRedirect to={shopPath.appointments} />} />
    <Route path="/create_barbershop" element={<Navigate to="/registrar" replace />} />

    <Route path="/:slug" element={<ShopLayout />}>
      <Route index element={<ShopIndex />} />
      <Route path="agendar" element={<BookingRoute />} />
      <Route path="perfil" element={<ShopProfileRoute />} />
      <Route path="agendamentos" element={<AppointmentsRoute />} />
      <Route path="configuracoes" element={<SettingsRoute />} />
      <Route path="admin" element={<ShopRedirect to={(s) => shopPath.admin(s)} />} />
      <Route path="admin/:tab" element={<AdminRoute />} />
      <Route path="*" element={<ShopRedirect to={shopPath.home} />} />
    </Route>

    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

const App: React.FC = () => (
  <BrowserRouter>
    <AuthProvider>
      <BookingProvider>
        <ScrollToTop />
        <Suspense fallback={<Spinner />}>
          <AppRoutes />
        </Suspense>
      </BookingProvider>
    </AuthProvider>
  </BrowserRouter>
);

export default App;
