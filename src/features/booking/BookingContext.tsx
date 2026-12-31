import { createContext, useContext, useState, ReactNode, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { Tables, TablesUpdate } from '@/lib/database.types';
import { toLocalISODate } from '@/lib/schedule';

export interface Appointment {
  id: string;
  customerName: string;
  customerPhone: string;
  service: string;
  barber: string;
  date: string;
  time: string;
  price: number;
  status: 'pendente' | 'confirmado' | 'finalizado' | 'cancelado';
  payment_method?: string;
  barbershop_id: string;
  user_id?: string;
  duration?: number;
  venda_id?: string;
  created_by_admin?: boolean;
  original_price?: number;
  tip_amount?: number;
  barber_id?: string;
  /** valor pedido pelo Pix (sinal ou total); vazio quando não há Pix */
  pix_due?: number | null;
  pix_required?: boolean;
  /** o cliente avisou que fez o Pix */
  pix_reported_at?: string | null;
  /** a barbearia confirmou que o Pix caiu */
  pix_paid_at?: string | null;
}

// ✅ NOVO: Interface para assinatura ativa
export interface ActiveSubscription {
  id: string;
  customer_id: string;
  plan_id: string;
  plan_name: string;
  limit_services: number;
  used_services: number;
  remaining_services: number;
  current_period_end: string;
  status: string;
}

interface BookingContextType {
  appointments: Appointment[];
  addAppointment: (appointment: Omit<Appointment, 'id'>) => Promise<{ success: boolean; error?: string; appointment_id?: string }>;
  updateStatus: (id: string, updates: TablesUpdate<'appointments'>) => Promise<{ success: boolean; error?: string }>;
  deleteAppointment: (id: string) => Promise<{ success: boolean; error?: string }>;
  fetchAppointments: (barbershopId?: string) => Promise<void>;
  sendCancellationNotification: (appointment: Appointment) =>Promise<{ success: boolean; error?: string }>;
  reservingSlots: Set<string>;
  loading: boolean;
  /** assinatura ativa do clube para um telefone (cache em memória + banco) */
  checkCustomerSubscription: (customerPhone: string) => Promise<ActiveSubscription | null>;
}

type AppointmentRow = Tables<'appointments'>;

const formatAppointment = (app: AppointmentRow): Appointment => ({
  id: app.id,
  customerName: app.customer_name ?? '',
  customerPhone: app.customer_phone ?? '',
  service: app.service ?? '',
  barber: app.barber ?? '',
  date: app.date,
  time: app.time,
  price: Number(app.price) || 0,
  original_price: app.original_price ? Number(app.original_price) : Number(app.price) || 0,
  status: app.status as Appointment['status'],
  barbershop_id: app.barbershop_id ?? '',
  payment_method: app.payment_method ?? undefined,
  user_id: app.user_id ?? undefined,
  duration: app.duration ?? undefined,
  venda_id: app.venda_id ?? undefined,
  created_by_admin: app.created_by_admin ?? undefined,
  barber_id: app.barber_id ?? undefined,
  tip_amount: Number(app.tip_amount) || 0,
  pix_due: app.pix_due != null ? Number(app.pix_due) : null,
  pix_required: app.pix_required ?? false,
  pix_reported_at: app.pix_reported_at ?? null,
  pix_paid_at: app.pix_paid_at ?? null,
});

/** Mensagem e código de um erro qualquer (Error, PostgrestError ou valor solto) */
const errorInfo = (err: unknown): { message?: string; code?: string } => {
  if (err && typeof err === 'object') {
    const e = err as { message?: unknown; code?: unknown };
    return {
      message: typeof e.message === 'string' ? e.message : undefined,
      code: typeof e.code === 'string' ? e.code : undefined,
    };
  }
  return { message: typeof err === 'string' ? err : undefined };
};

// Dias de histórico de agendamentos carregados (calendário, caixa, histórico)
const HISTORY_DAYS = 60;

const BookingContext = createContext<BookingContextType | undefined>(undefined);

export const BookingProvider = ({ children }: { children: ReactNode }) => {
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [loading, setLoading] = useState(true);
  const [reservingSlots, setReservingSlots] = useState<Set<string>>(new Set());
  // Cache de assinantes ativos da barbearia (telefone -> assinatura), usado por checkCustomerSubscription
  const [activeSubscriptions, setActiveSubscriptions] = useState<Map<string, ActiveSubscription>>(new Map());

  const mountedRef = useRef(true);
  const channelsRef = useRef<RealtimeChannel[]>([]);
  /** quando o canal da agenda caiu (null = conectado) e o aviso de queda longa */
  const realtimeDownSinceRef = useRef<number | null>(null);
  const realtimeAlertRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** barbearia cuja agenda está em tempo real, para atualizar ao voltar do segundo plano */
  const liveShopRef = useRef<string | null>(null);
  const authUserIdRef = useRef<string | null | undefined>(undefined);
  const setupGenRef = useRef(0);
  const currentBarbershopIdRef = useRef<string | undefined>(undefined);

  // ✅ NOVO: Buscar todos os assinantes ativos da barbearia
  const fetchActiveSubscriptions = useCallback(async (barbershopId: string) => {
    try {
      const { data, error } = await supabase
        .from('club_subscriptions')
        .select(`
          id,
          customer_id,
          plan_id,
          status,
          current_period_end,
          profiles:customer_id (
            phone
          ),
          plan:plan_id (
            name,
            limit_services
          ),
          usage:club_usage_history (
            id
          )
        `)
        .eq('barbershop_id', barbershopId)
        .eq('status', 'active');

      if (error) throw error;

      const subscriptionMap = new Map<string, ActiveSubscription>();

      data?.forEach(sub => {
        const customerPhone = sub.profiles?.phone;
        if (!customerPhone) return;

        const usedCount = sub.usage?.length || 0;
        const limit = sub.plan?.limit_services || 0;

        subscriptionMap.set(customerPhone.replace(/\D/g, ''), {
          id: sub.id,
          customer_id: sub.customer_id,
          plan_id: sub.plan_id,
          plan_name: sub.plan?.name || 'Plano',
          limit_services: limit,
          used_services: usedCount,
          remaining_services: Math.max(0, limit - usedCount),
          current_period_end: sub.current_period_end,
          status: sub.status
        });
      });

      setActiveSubscriptions(subscriptionMap);
      return subscriptionMap;
    } catch (err) {
      console.error('❌ Erro ao buscar assinantes ativos:', err);
      return new Map();
    }
  }, []);

  // ✅ NOVO: Verificar se um telefone pertence a um assinante ativo
  const checkCustomerSubscription = useCallback(async (customerPhone: string): Promise<ActiveSubscription | null> => {
    if (!customerPhone || !currentBarbershopIdRef.current) return null;

    const cleanPhone = customerPhone.replace(/\D/g, '');

    // Primeiro tenta no mapa em memória
    const cached = activeSubscriptions.get(cleanPhone);
    if (cached) return cached;

    // Se não estiver em memória, busca no banco
    try {
      const { data, error } = await supabase
        .from('club_subscriptions')
        .select(`
          id,
          customer_id,
          plan_id,
          status,
          current_period_end,
          profiles:customer_id!inner (
            phone
          ),
          plan:plan_id (
            name,
            limit_services
          ),
          usage:club_usage_history (
            id
          )
        `)
        .eq('profiles.phone', cleanPhone)
        .eq('status', 'active')
        .eq('barbershop_id', currentBarbershopIdRef.current)
        .maybeSingle();

      if (error || !data) return null;

      const usedCount = data.usage?.length || 0;
      const limit = data.plan?.limit_services || 0;

      const subscription: ActiveSubscription = {
        id: data.id,
        customer_id: data.customer_id,
        plan_id: data.plan_id,
        plan_name: data.plan?.name || 'Plano',
        limit_services: limit,
        used_services: usedCount,
        remaining_services: Math.max(0, limit - usedCount),
        current_period_end: data.current_period_end,
        status: data.status
      };

      // Atualiza o mapa
      setActiveSubscriptions(prev => new Map(prev).set(cleanPhone, subscription));

      return subscription;
    } catch (err) {
      console.error('❌ Erro ao verificar assinatura:', err);
      return null;
    }
  }, [activeSubscriptions]);

  const fetchAppointments = useCallback(async (barbershopId?: string) => {
    try {
      setLoading(true);
      if (!barbershopId) {
        setAppointments([]);
        setLoading(false);
        return;
      }

      // Histórico carregado: últimos HISTORY_DAYS dias + todo o futuro
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - HISTORY_DAYS);
      const formattedStartDate = toLocalISODate(startDate);

      const { data, error } = await supabase
        .from('appointments')
        .select('*')
        .eq('barbershop_id', barbershopId)
        .gte('date', formattedStartDate)
        .order('date', { ascending: true })
        .order('time', { ascending: true });

      if (error) {
        console.error('❌ Erro do Supabase:', error);
        throw error;
      }

      if (!mountedRef.current) return;
      setAppointments(data?.map(formatAppointment) || []);
      currentBarbershopIdRef.current = barbershopId;

      // Quando carregar agendamentos, também carrega assinantes ativos
      await fetchActiveSubscriptions(barbershopId);

    } catch (caught: unknown) {
      const err = errorInfo(caught);
      console.error("❌ Erro ao carregar agendamentos:", caught instanceof Error ? caught : JSON.stringify({ message: err.message, code: err.code }));
      setAppointments([]);
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [fetchActiveSubscriptions]);

  const sendCancellationNotification = useCallback(async (
    appointment: Appointment
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      // A mensagem e os números são montados na edge function a partir do banco
      const { error } = await supabase.functions.invoke('send-whatsapp', {
        body: { appointmentId: appointment.id, type: 'cancelled' }
      });

      if (error) {
        console.error('❌ Erro da Edge Function:', error);
        return {
          success: false,
          error: error.message || 'Erro ao enviar notificação'
        };
      }

      return { success: true };

    } catch (caught: unknown) {
      const err = errorInfo(caught);
      console.error('❌ Erro ao enviar notificação de cancelamento:', err);
      return {
        success: false,
        error: err.message || 'Erro ao enviar notificação'
      };
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const teardownChannels = () => {
      channelsRef.current.forEach(ch => supabase.removeChannel(ch));
      channelsRef.current = [];
      if (realtimeAlertRef.current) clearTimeout(realtimeAlertRef.current);
      realtimeAlertRef.current = null;
      realtimeDownSinceRef.current = null;
      liveShopRef.current = null;
    };

    // Roda no carregamento e sempre que o usuário logado muda (login/logout dentro do SPA).
    const setupRealtime = async (user: { id: string } | null) => {
      const gen = ++setupGenRef.current;
      const isStale = () => gen !== setupGenRef.current || !mountedRef.current;
      teardownChannels();
      try {
        if (!user) {
          setAppointments([]);
          setLoading(false);
          return;
        }

        const { data: profile, error: profileError } = await supabase
          .from('profiles')
          .select('barbershop_id')
          .eq('id', user.id)
          .maybeSingle();

        if (isStale()) return;
        if (profileError) {
          console.error('❌ Erro ao buscar perfil:', profileError);
          setLoading(false);
          return;
        }

        const barbershopId = profile?.barbershop_id;

        if (!barbershopId) {
          setAppointments([]);
          setLoading(false);
          return;
        }

        await fetchAppointments(barbershopId);
        if (isStale()) return;

        const channelConfig = {
          event: '*',
          schema: 'public',
          table: 'appointments',
          filter: `barbershop_id=eq.${barbershopId}`
        } as const;

        const channel: RealtimeChannel = supabase
          .channel('appointments-changes')
          .on<AppointmentRow>('postgres_changes', channelConfig, (payload) => {
            if (!mountedRef.current) return;
            try {
              if (payload.eventType === 'INSERT') {
                const newApp = formatAppointment(payload.new);

                if (newApp.barbershop_id !== barbershopId) {
                  return;
                }

                const slotKey = `${newApp.barber_id}-${newApp.date}-${newApp.time}`;
                setReservingSlots(prev => new Set(prev).add(slotKey));

                setTimeout(() => {
                  setReservingSlots(prev => {
                    const next = new Set(prev);
                    next.delete(slotKey);
                    return next;
                  });
                }, 2000);

                setAppointments(prev => {
                  const exists = prev.some(app => app.id === newApp.id);
                  if (exists) return prev;

                  const newList = [...prev, newApp].sort((a, b) => {
                    if (a.date !== b.date) return a.date.localeCompare(b.date);
                    return a.time.localeCompare(b.time);
                  });

                  return newList;
                });
              }

              if (payload.eventType === 'UPDATE') {
                const updatedApp = formatAppointment(payload.new);

                if (updatedApp.barbershop_id !== barbershopId) {
                  return;
                }

                setAppointments(prev =>
                  prev.map(app => app.id === updatedApp.id ? updatedApp : app)
                );
              }

              if (payload.eventType === 'DELETE') {
                setAppointments(prev => prev.filter(app => app.id !== payload.old.id));
              }
            } catch (err) {
              console.error('❌ Erro ao processar evento realtime:', err, payload);
            }
          })
          .subscribe((status) => {
            if (isStale()) return;
            if (status === 'SUBSCRIBED') {
              // voltou depois de uma queda: busca de novo o que pode ter mudado enquanto estava fora
              if (realtimeDownSinceRef.current !== null) {
                realtimeDownSinceRef.current = null;
                if (realtimeAlertRef.current) clearTimeout(realtimeAlertRef.current);
                realtimeAlertRef.current = null;
                void fetchAppointments(barbershopId);
              }
              return;
            }
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              // Quedas curtas são normais (celular bloqueado, aba em segundo plano, troca de rede, token
              // renovado) e o supabase-js reconecta sozinho. Só registra como erro se não voltar em 2 minutos.
              console.warn(status === 'TIMED_OUT' ? '⏰ Timeout no canal realtime' : '❌ Erro no canal realtime');
              if (realtimeDownSinceRef.current === null) {
                realtimeDownSinceRef.current = Date.now();
                realtimeAlertRef.current = setTimeout(() => {
                  if (realtimeDownSinceRef.current !== null && !isStale()) {
                    console.error('Canal realtime da agenda sem reconectar há 2 minutos');
                  }
                }, 120_000);
              }
            }
          });


        // ✅ NOVO: Canal para atualizações de assinaturas
        const subsChannel = supabase
          .channel('subscriptions-changes')
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'club_subscriptions',
              filter: `barbershop_id=eq.${barbershopId}`
            },
            () => {
              // Recarrega assinantes quando houver mudanças
              fetchActiveSubscriptions(barbershopId);
            }
          )
          .subscribe();

        // ✅ NOVO: Canal para histórico de uso
        const usageChannel = supabase
          .channel('usage-changes')
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'club_usage_history'
            },
            () => {
              // Quando um novo uso é registrado, atualiza o mapa
              fetchActiveSubscriptions(barbershopId);
            }
          )
          .subscribe();

        channelsRef.current = [channel, subsChannel, usageChannel];
        liveShopRef.current = barbershopId;
      } catch (err) {
        console.error('❌ Erro ao configurar realtime:', err);
        setLoading(false);
      }
    };

    // INITIAL_SESSION é emitido logo na inscrição, então isso cobre também o primeiro carregamento.
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      const userId = session?.user?.id ?? null;
      if (userId === authUserIdRef.current) return; // refresh de token etc.
      authUserIdRef.current = userId;
      // fora do callback para não travar o lock interno do supabase-js
      setTimeout(() => setupRealtime(session?.user ?? null), 0);
    });

    // Celular bloqueado ou aba em segundo plano por mais de 1 minuto: a conexão pode ter caído
    // sem aviso, então recarrega a agenda ao voltar.
    let hiddenAt: number | null = null;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') { hiddenAt = Date.now(); return; }
      const away = hiddenAt === null ? 0 : Date.now() - hiddenAt;
      hiddenAt = null;
      if (away > 60_000 && liveShopRef.current) void fetchAppointments(liveShopRef.current);
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      mountedRef.current = false;
      setupGenRef.current++;
      authUserIdRef.current = undefined;
      subscription.unsubscribe();
      teardownChannels();
    };
  }, [fetchAppointments, fetchActiveSubscriptions]);

  const addAppointment = async (data: Omit<Appointment, 'id'>): Promise<{ success: boolean; error?: string; appointment_id?: string }> => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const rpcParams = {
        p_customer_name: data.customerName,
        p_customer_phone: data.customerPhone || 'Balcão',
        p_service: data.service,
        p_barber: data.barber,
        p_barber_id: data.barber_id,
        p_date: data.date,
        p_time: data.time,
        p_price: data.price,
        p_original_price: data.original_price || data.price,
        p_status: data.status,
        p_barbershop_id: data.barbershop_id,
        p_user_id: userData.user?.id || null,
        p_duration: data.duration || null,
        p_created_by_admin: data.created_by_admin ?? false,
        p_tip_amount: data.tip_amount || 0,
        p_payment_method: data.payment_method || null,
        p_venda_id: data.venda_id || null
      };

      const { data: rpcData, error } = await supabase.rpc('create_appointment_safe', rpcParams);
      const result = rpcData as { success?: boolean; error?: string; id?: string; appointment_id?: string } | null;

      if (error) {
        console.error('❌ Erro ao chamar função RPC:', error);
        throw error;
      }

      if (!result || !result.success) {
        return {
          success: false,
          error: result?.error || 'Erro desconhecido ao criar agendamento.'
        };
      }

      // A RPC devolvia só 'id'; a versão nova devolve também 'appointment_id'
      const appointmentId: string | undefined = result.appointment_id ?? result.id;

      if (appointmentId) {
        const { data: newAppointment } = await supabase
          .from('appointments')
          .select('*')
          .eq('id', appointmentId)
          .single();

        if (newAppointment) {
          const formatted = formatAppointment(newAppointment);
          setAppointments(prev => {
            const exists = prev.some(a => a.id === formatted.id);
            if (exists) return prev;
            return [...prev, formatted].sort((a, b) => {
              if (a.date !== b.date) return a.date.localeCompare(b.date);
              return a.time.localeCompare(b.time);
            });
          });
        }
      }

      return { success: true, appointment_id: appointmentId };

    } catch (caught: unknown) {
      const err = errorInfo(caught);
      console.error("❌ Erro ao adicionar agendamento:", err);

      if (err.code === '23505' || err.message?.includes('unique')) {
        return {
          success: false,
          error: 'Ops! Este horário acabou de ser reservado. Por favor, escolha outro horário.'
        };
      }

      return {
        success: false,
        error: err.message || 'Erro ao criar agendamento.'
      };
    }
  };

  const updateStatus = async (id: string, updates: TablesUpdate<'appointments'>): Promise<{ success: boolean; error?: string }> => {
    try {
      const { data, error } = await supabase
        .from('appointments')
        .update(updates)
        .eq('id', id)
        .select()
        .maybeSingle();

      if (error) throw error;

      // usa a linha que o banco devolveu (nomes do banco -> formato da tela)
      if (data) {
        const updated = formatAppointment(data);
        setAppointments(prev => prev.map(app => (app.id === id ? updated : app)));
      }

      return { success: true };

    } catch (caught: unknown) {
      const err = errorInfo(caught);
      console.error("❌ Erro ao atualizar agendamento:", err);
      return {
        success: false,
        error: err.message || 'Erro ao atualizar agendamento.'
      };
    }
  };

  const deleteAppointment = async (id: string): Promise<{ success: boolean; error?: string }> => {
    try {
      const { error } = await supabase
        .from('appointments')
        .delete()
        .eq('id', id);

      if (error) throw error;

      setAppointments(prev => prev.filter(app => app.id !== id));

      return { success: true };

    } catch (caught: unknown) {
      const err = errorInfo(caught);
      console.error("❌ Erro ao deletar agendamento:", err);
      return {
        success: false,
        error: err.message || 'Erro ao deletar agendamento.'
      };
    }
  };

  return (
    <BookingContext.Provider
      value={{
        appointments,
        addAppointment,
        updateStatus,
        deleteAppointment,
        fetchAppointments,
        sendCancellationNotification,
        reservingSlots,
        loading,
        checkCustomerSubscription,
      }}
    >
      {children}
    </BookingContext.Provider>
  );
};

export const useBooking = () => {
  const context = useContext(BookingContext);
  if (!context) {
    throw new Error('useBooking deve ser usado dentro de um BookingProvider');
  }
  return context;
};