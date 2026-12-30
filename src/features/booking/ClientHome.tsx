import React, { useState, useEffect, useCallback } from 'react';
import ShopLogo from '@/components/ShopLogo';
import { setTouchIcon } from '@/lib/shopLogo';
import {
  Clock,
  Star,
  MapPin,
  ChevronRight,
  Loader2,
  CheckCircle2,
  X,
  Crown,
  CalendarCheck,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { Tables } from '@/lib/database.types';
import { brasiliaNow, timeToMinutes } from '@/lib/schedule';
import { APPOINTMENT_WHATSAPP_ENABLED } from '@/lib/features';
import { notify } from '@/lib/dialog';
import { Badge, Button } from '@/components/ui';

// Só as colunas que a tela inicial do cliente usa
const HOME_SERVICE_COLUMNS = 'id, name, price, duration';
const HOME_SETTINGS_COLUMNS = 'is_closed, opening_time, closing_time';
const HOME_PLAN_COLUMNS = 'id, name, price, limit_services, description, stripe_price_id';
type HomeBarber = Pick<Tables<'barbers'>, 'id' | 'name' | 'photo' | 'rating' | 'specialties'>;
type HomeService = Pick<Tables<'services'>, 'id' | 'name' | 'price' | 'duration'>;
type HomeSettings = Pick<Tables<'barbershop_settings'>, 'is_closed' | 'opening_time' | 'closing_time'>;
type HomePlan = Pick<Tables<'club_plans'>, 'id' | 'name' | 'price' | 'limit_services' | 'description' | 'stripe_price_id'>;

interface ClientHomeProps {
  onStartBooking: () => void;
}

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const hhmm = (t?: string | null) => (t ?? '').slice(0, 5);
const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map(p => p[0]?.toUpperCase() ?? '').join('');

// ─────────────────────────────────────────────
// MODAL DE PLANOS
// ─────────────────────────────────────────────
interface PlansModalProps {
  plans: HomePlan[];
  subscribingId: string | null;
  onSubscribe: (plan: HomePlan) => void;
  onClose: () => void;
  isSubscriber?: boolean;
  currentPlan?: any;
}

const PlansModal: React.FC<PlansModalProps> = ({ plans, subscribingId, onSubscribe, onClose, isSubscriber, currentPlan }) => {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[999] flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm p-0 md:p-6 animate-in fade-in duration-150"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="plans-title"
    >
      <div className="relative w-full md:max-w-4xl bg-zinc-950 border border-zinc-800 rounded-t-2xl md:rounded-2xl overflow-hidden animate-in slide-in-from-bottom-4 duration-200">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-zinc-800">
          <div>
            <h2 id="plans-title" className="text-lg font-semibold text-white">Clube de assinatura</h2>
            <p className="text-sm text-zinc-400 mt-0.5">
              {isSubscriber ? 'Você já é assinante. Veja os detalhes do seu plano.' : 'Pague um valor fixo por mês e use seus serviços inclusos.'}
            </p>
          </div>
          <button onClick={onClose} aria-label="Fechar" className="p-2 -m-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800">
            <X size={18} />
          </button>
        </div>

        <div className="overflow-y-auto max-h-[70vh] md:max-h-[60vh] p-6">
          <div className={`grid gap-4 ${plans.length === 1 ? 'grid-cols-1 max-w-sm mx-auto' : plans.length === 2 ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'}`}>
            {plans.map(plan => {
              const isCurrentPlan = isSubscriber && currentPlan?.id === plan.id;
              return (
                <div
                  key={plan.id}
                  className={`flex flex-col rounded-xl border p-5 ${isCurrentPlan ? 'border-amber-500/70 bg-amber-500/5' : 'border-zinc-800 bg-zinc-900/60'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-semibold text-white">{plan.name}</h3>
                    {isCurrentPlan && <Badge tone="amber">Seu plano</Badge>}
                  </div>
                  <p className="mt-3">
                    <span className="text-2xl font-semibold text-white tabular-nums">{brl(Number(plan.price))}</span>
                    <span className="text-sm text-zinc-500"> /mês</span>
                  </p>
                  {plan.description && <p className="mt-3 text-sm text-zinc-400 leading-relaxed">{plan.description}</p>}
                  <ul className="mt-4 space-y-2 flex-1">
                    <li className="flex items-start gap-2 text-sm text-zinc-300">
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500" />
                      {plan.limit_services} {plan.limit_services === 1 ? 'serviço incluso' : 'serviços inclusos'} por mês
                    </li>
                    <li className="flex items-start gap-2 text-sm text-zinc-300">
                      <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-amber-500" />
                      Cancele quando quiser
                    </li>
                  </ul>
                  <div className="mt-5">
                    {isCurrentPlan ? (
                      <div className="h-11 rounded-xl border border-amber-500/30 text-amber-400 text-sm font-medium flex items-center justify-center gap-2">
                        <CheckCircle2 size={16} /> Assinatura ativa
                      </div>
                    ) : (
                      <Button
                        block
                        variant={isSubscriber ? 'secondary' : 'primary'}
                        onClick={() => onSubscribe(plan)}
                        disabled={!!subscribingId || isSubscriber}
                        loading={subscribingId === plan.id}
                      >
                        {subscribingId === plan.id ? null : isSubscriber ? 'Indisponível' : 'Assinar'}
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="px-6 py-4 border-t border-zinc-800">
          <p className="text-xs text-zinc-500">Pagamento seguro via Stripe · Sem fidelidade</p>
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────
// COMPONENTE PRINCIPAL
// ─────────────────────────────────────────────
const ClientHome: React.FC<ClientHomeProps> = ({ onStartBooking }) => {
  const [realBarbers, setRealBarbers] = useState<HomeBarber[]>([]);
  const [realServices, setRealServices] = useState<HomeService[]>([]);
  const [clubPlans, setClubPlans] = useState<HomePlan[]>([]);
  const [shopSettings, setShopSettings] = useState<HomeSettings | null>(null);
  // Licença da barbearia (com 3 dias de tolerância): fora dela não dá para agendar online
  const [acceptsBookings, setAcceptsBookings] = useState(true);
  const [shopName, setShopName] = useState<string>('');
  const [shopLogoPath, setShopLogoPath] = useState<string | null>(null);
  const [shopAddress, setShopAddress] = useState<string>('');
  const [barbershopId, setBarbershopId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [subscribingId, setSubscribingId] = useState<string | null>(null);
  const [currentSlug, setCurrentSlug] = useState<string>('');
  const [showPlansModal, setShowPlansModal] = useState(false);

  // Assinatura do usuário na tabela club_subscriptions
  const [userSubscription, setUserSubscription] = useState<any>(null);
  const [isSubscriber, setIsSubscriber] = useState(false);

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const slug = window.location.pathname.split('/')[1];
        setCurrentSlug(slug);

        const { data: barbershop } = await supabase
          .from('barbershops')
          .select('id, name, address, logo_path')
          .eq('slug', slug)
          .single();

        if (barbershop) {
          setBarbershopId(barbershop.id);
          setShopName(barbershop.name || '');
          setShopAddress(barbershop.address || '');
          setShopLogoPath(barbershop.logo_path ?? null);
          setTouchIcon(barbershop.logo_path);

          const [barbersRes, servicesRes, settingsRes, plansRes, acceptsRes] = await Promise.all([
            // dados de vitrine dos barbeiros (sem comissão/despesas)
            supabase.rpc('get_shop_barbers', { p_barbershop_id: barbershop.id }),
            supabase.from('services').select(HOME_SERVICE_COLUMNS).eq('barbershop_id', barbershop.id).order('price'),
            supabase.from('barbershop_settings').select(HOME_SETTINGS_COLUMNS).eq('barbershop_id', barbershop.id).maybeSingle(),
            supabase.from('club_plans').select(HOME_PLAN_COLUMNS).eq('barbershop_id', barbershop.id).eq('is_active', true),
            supabase.rpc('shop_accepts_bookings', { p_barbershop: barbershop.id }),
          ]);
          setAcceptsBookings(acceptsRes.error ? true : acceptsRes.data !== false);

          setRealBarbers(barbersRes.data?.length ? barbersRes.data : []);
          setRealServices(servicesRes.data?.length ? servicesRes.data : []);
          setShopSettings(settingsRes.data);
          setClubPlans(plansRes.data || []);

          await checkUserSubscription(barbershop.id);
        }
      } catch (error) {
        console.error('Erro ao carregar dados:', error);
      } finally {
        setLoading(false);
      }
    }
    loadData();
  }, []);

  const checkUserSubscription = async (shopId: string) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.user) {
        setIsSubscriber(false);
        return;
      }

      const { data: subscription, error } = await supabase
        .from('club_subscriptions')
        .select('*, club_plans!inner (*)')
        .eq('customer_id', session.user.id)
        .eq('barbershop_id', shopId)
        .eq('status', 'active')
        .maybeSingle();

      if (error) {
        console.error('Erro ao buscar assinatura:', error);
        return;
      }

      setIsSubscriber(!!subscription);
      setUserSubscription(subscription ?? null);
    } catch (error) {
      console.error('Erro ao verificar assinatura:', error);
      setIsSubscriber(false);
    }
  };

  // Bloqueia scroll quando modal aberto
  useEffect(() => {
    document.body.style.overflow = showPlansModal ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [showPlansModal]);

  const handleSubscribe = useCallback(async (plan: HomePlan) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { notify('Por favor, faça login para assinar.'); return; }

    setSubscribingId(plan.id);
    try {
      const { data, error } = await supabase.functions.invoke('create-client-checkout', {
        body: {
          priceId: plan.stripe_price_id,
          customerId: session.user.id,
          planId: plan.id,
          barbershopId,
          successUrl: `${window.location.origin}/${currentSlug}`,
          cancelUrl: window.location.href,
        },
      });
      if (error) throw error;
      if (data?.url) window.location.href = data.url;
    } catch (err: any) {
      notify('Erro ao iniciar assinatura: ' + err.message);
    } finally {
      setSubscribingId(null);
    }
  }, [barbershopId, currentSlug]);

  // Status pelo horário de Brasília (o mesmo da agenda), não pelo relógio do aparelho
  const getStatus = (): { label: string; tone: 'green' | 'red' | 'neutral' } | null => {
    if (!shopSettings) return null;
    if (shopSettings.is_closed) return { label: 'Fechado temporariamente', tone: 'red' };
    if (!shopSettings.opening_time || !shopSettings.closing_time) return null;
    const cur = timeToMinutes(brasiliaNow().time);
    const open = cur >= timeToMinutes(shopSettings.opening_time) && cur < timeToMinutes(shopSettings.closing_time);
    return open ? { label: 'Aberto agora', tone: 'green' } : { label: 'Fechado agora', tone: 'neutral' };
  };

  const status = getStatus();

  if (loading) return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center gap-3">
      <Loader2 className="text-amber-500 animate-spin" size={32} />
      <p className="text-sm text-zinc-400">Carregando…</p>
    </div>
  );

  const isClosed = !!shopSettings?.is_closed || !acceptsBookings;
  const plan = userSubscription?.club_plans;

  return (
    <>
      {showPlansModal && clubPlans.length > 0 && (
        <PlansModal
          plans={clubPlans}
          subscribingId={subscribingId}
          onSubscribe={handleSubscribe}
          onClose={() => setShowPlansModal(false)}
          isSubscriber={isSubscriber}
          currentPlan={plan}
        />
      )}

      <div className="text-white overflow-x-hidden">
        {/* ─── Hero ─── */}
        <section className="relative isolate overflow-hidden border-b border-zinc-900">
          <img
            src="https://images.unsplash.com/photo-1585747860715-2ba37e788b70?q=80&w=2074&auto=format&fit=crop"
            className="absolute inset-0 -z-10 h-full w-full object-cover opacity-30"
            alt=""
          />
          <div className="absolute inset-0 -z-10 bg-gradient-to-b from-zinc-950/60 via-zinc-950/80 to-zinc-950" />

          <div className="max-w-5xl mx-auto px-5 py-14 md:py-24">
            <div className="max-w-2xl space-y-5 animate-in fade-in slide-in-from-bottom-2 duration-500">
              <div className="flex flex-wrap items-center gap-2">
                {status && (
                  <Badge tone={status.tone}>
                    <span className={`h-1.5 w-1.5 rounded-full ${status.tone === 'green' ? 'bg-emerald-400' : status.tone === 'red' ? 'bg-red-400' : 'bg-zinc-400'}`} />
                    {status.label}
                  </Badge>
                )}
                {shopSettings && !isClosed && shopSettings.opening_time && (
                  <span className="inline-flex items-center gap-1.5 text-sm text-zinc-400">
                    <Clock size={14} /> {hhmm(shopSettings.opening_time)} – {hhmm(shopSettings.closing_time)}
                  </span>
                )}
                {isSubscriber && <Badge tone="amber"><Crown size={12} /> Assinante</Badge>}
              </div>

              {shopLogoPath && (
                <ShopLogo path={shopLogoPath} name={shopName} className="h-20 w-20 md:h-24 md:w-24 rounded-2xl border border-zinc-800" iconSize={32} />
              )}

              <h1 className="text-4xl md:text-6xl font-semibold tracking-tight leading-[1.05]">
                {shopName || 'Agende seu horário'}
              </h1>

              {shopAddress && (
                <p className="flex items-start gap-2 text-zinc-300">
                  <MapPin size={18} className="mt-0.5 shrink-0 text-amber-500" />
                  <span>{shopAddress}</span>
                </p>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Button size="lg" onClick={onStartBooking} disabled={isClosed} className="sm:min-w-[200px]">
                  {isClosed ? (acceptsBookings ? 'Agenda fechada' : 'Agendamento online indisponível') : <>Agendar agora <ChevronRight size={18} /></>}
                </Button>
                {clubPlans.length > 0 && (
                  <Button size="lg" variant="secondary" onClick={() => setShowPlansModal(true)}>
                    <Crown size={18} className="text-amber-500" />
                    {isSubscriber ? 'Meu plano' : 'Clube de assinatura'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </section>

        <div className="max-w-5xl mx-auto px-5 py-10 md:py-14 space-y-12 md:space-y-16">
          {/* ─── Assinatura ─── */}
          {isSubscriber && plan && (
            <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 md:p-6 flex flex-col md:flex-row md:items-center gap-4">
              <span className="h-11 w-11 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                <Crown size={20} />
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-white">Plano {plan.name}</p>
                <p className="text-sm text-zinc-400">
                  {plan.limit_services} {plan.limit_services === 1 ? 'serviço incluso' : 'serviços inclusos'} por mês
                  {userSubscription?.current_period_end && <> · renova em {new Date(userSubscription.current_period_end).toLocaleDateString('pt-BR')}</>}
                </p>
              </div>
              <Button variant="secondary" onClick={() => setShowPlansModal(true)}>Ver detalhes</Button>
            </section>
          )}

          {!isSubscriber && clubPlans.length > 0 && (
            <button
              onClick={() => setShowPlansModal(true)}
              className="group w-full rounded-2xl border border-zinc-800 bg-zinc-900/60 hover:border-zinc-700 p-5 md:p-6 flex items-center gap-4 text-left transition-colors"
            >
              <span className="h-11 w-11 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                <Crown size={20} />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-semibold text-white">Clube de assinatura</span>
                <span className="block text-sm text-zinc-400">
                  {clubPlans.length === 1 ? '1 plano' : `${clubPlans.length} planos`} a partir de {brl(Math.min(...clubPlans.map(p => Number(p.price))))}/mês
                </span>
              </span>
              <ChevronRight size={18} className="text-zinc-500 group-hover:text-white transition-colors" />
            </button>
          )}

          {/* ─── Serviços ─── */}
          <section className="space-y-5">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-xl md:text-2xl font-semibold tracking-tight">Serviços</h2>
                <p className="text-sm text-zinc-400 mt-1">Preços e duração média de cada atendimento.</p>
              </div>
            </div>

            {realServices.length === 0 ? (
              <p className="text-sm text-zinc-500">Nenhum serviço cadastrado ainda.</p>
            ) : (
              <ul className="rounded-2xl border border-zinc-800 bg-zinc-900/40 divide-y divide-zinc-800">
                {realServices.map(service => (
                  <li key={service.id} className="flex items-center justify-between gap-4 px-5 py-4">
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">{service.name}</p>
                      <p className="flex items-center gap-1.5 text-sm text-zinc-500 mt-0.5">
                        <Clock size={13} /> {service.duration}
                      </p>
                    </div>
                    <p className="font-semibold text-white tabular-nums shrink-0">{brl(Number(service.price))}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* ─── Profissionais ─── */}
          {realBarbers.length > 0 && (
            <section className="space-y-5">
              <div>
                <h2 className="text-xl md:text-2xl font-semibold tracking-tight">Profissionais</h2>
                <p className="text-sm text-zinc-400 mt-1">Escolha com quem quer ser atendido na hora de agendar.</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {realBarbers.map(barber => (
                  <div key={barber.id} className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-5 flex flex-col items-center text-center">
                    {barber.photo ? (
                      <img src={barber.photo} alt={barber.name} className="h-20 w-20 rounded-full object-cover border border-zinc-700" />
                    ) : (
                      <span className="h-20 w-20 rounded-full bg-zinc-800 text-zinc-200 text-xl font-semibold flex items-center justify-center">
                        {initials(barber.name)}
                      </span>
                    )}
                    <p className="mt-3 font-medium text-white">{barber.name}</p>
                    {Array.isArray(barber.specialties) && barber.specialties[0] && (
                      <p className="text-sm text-zinc-500 truncate max-w-full">{String(barber.specialties[0])}</p>
                    )}
                    {Number(barber.rating) > 0 && (
                      <p className="mt-2 inline-flex items-center gap-1 text-sm text-zinc-300">
                        <Star size={13} className="text-amber-500 fill-amber-500" /> {Number(barber.rating).toFixed(1)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* ─── CTA final ─── */}
          {!isClosed && (
            <section className="rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <span className="h-11 w-11 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center shrink-0">
                  <CalendarCheck size={20} />
                </span>
                <div>
                  <p className="font-semibold text-white">Pronto para agendar?</p>
                  <p className="text-sm text-zinc-400">Leva menos de um minuto.{APPOINTMENT_WHATSAPP_ENABLED ? ' A confirmação chega no seu WhatsApp.' : ''}</p>
                </div>
              </div>
              <Button onClick={onStartBooking}>Escolher horário</Button>
            </section>
          )}
        </div>

        <footer className="border-t border-zinc-900 py-6 px-5 text-center">
          <p className="text-xs text-zinc-600">© {new Date().getFullYear()} {shopName}</p>
        </footer>
      </div>
    </>
  );
};

export default ClientHome;
