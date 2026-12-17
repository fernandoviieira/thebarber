// Dados do PDV: estoque, clientes, taxas, caixa aberto e assinatura/combo do cliente
// selecionado, com atualização em tempo real.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import type { ActiveSubscription, Fees } from '@/lib/checkout';

export function useCheckoutData(barbershopId: string, inventory: any[], customers: any[]) {
  const [localInventory, setLocalInventory] = useState<any[]>(inventory);
  const [localCustomers, setLocalCustomers] = useState<any[]>(customers);
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [isVipMode, setIsVipMode] = useState(false);
  const [isSubscriber, setIsSubscriber] = useState(false);
  const [activeSubscription, setActiveSubscription] = useState<ActiveSubscription | null>(null);
  const [checkingSubscriber, setCheckingSubscriber] = useState(false);
  const [fees, setFees] = useState<Fees>({ fee_dinheiro: 0, fee_pix: 0, fee_debito: 0, fee_credito: 0 });
  const [, setLoadingData] = useState(true);
  const [activeCashSession, setActiveCashSession] = useState<any>(null);
  const [checkingCash, setCheckingCash] = useState(true);

  useEffect(() => {
    setLocalCustomers(customers || []);
  }, [customers]);

  useEffect(() => {
    setLocalInventory(inventory || []);
  }, [inventory]);

  const checkIfSubscriber = useCallback(async (customerId?: string, forcedPhone?: string) => {
    if ((!customerId && !forcedPhone) || !barbershopId) return;
    setCheckingSubscriber(true);

    try {
      let targetPhone = forcedPhone;
      if (customerId && customerId !== 'temp-id' && !targetPhone) {
        const { data: customerData } = await supabase
          .from('customers')
          .select('phone')
          .eq('id', customerId)
          .single();
        targetPhone = customerData?.phone;
      }

      if (!targetPhone || targetPhone === 'Balcão') {
        setIsSubscriber(false);
        setCheckingSubscriber(false);
        return;
      }

      const cleanPhone = targetPhone.replace(/\D/g, '');

      const { data, error: subError } = await supabase
        .from('club_subscriptions')
        .select(`
        id,
        status,
        plan:plan_id ( id, name, limit_services ),
        profile:customer_id ( phone ) 
      `)
        .eq('status', 'active')
        .eq('barbershop_id', barbershopId)
        .filter('profile.phone', 'ilike', `%${cleanPhone}%`)
        .maybeSingle();

      if (subError) throw subError;

      if (data) {
        const { data: usageData, error: usageError } = await supabase
          .from('club_usage_history')
          .select('id, used_at')
          .eq('subscription_id', data.id)
          .gte('used_at', new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString());

        const usedCount = usageData?.length || 0;
        const limit = data.plan?.limit_services || 999;

        setIsSubscriber(true);
        setActiveSubscription({
          id: data.id,
          planId: data.plan?.id,
          planName: data.plan?.name || 'Plano',
          limit: limit,
          usedCount: usedCount,
          remaining: Math.max(0, limit - usedCount)
        });
      } else {
        setIsSubscriber(false);
        setActiveSubscription(null);
      }
    } catch (error) {
      console.error('❌ Erro na verificação:', error);
      setIsSubscriber(false);
    } finally {
      setCheckingSubscriber(false);
    }
  }, [barbershopId]);

  useEffect(() => {
    if (selectedCustomer?.id) {
      checkIfSubscriber(selectedCustomer.id);
    } else {
      setIsSubscriber(false);
      setActiveSubscription(null);
    }
  }, [selectedCustomer, checkIfSubscriber]);

  const reloadSelectedCustomer = useCallback(async () => {
    if (!selectedCustomer?.id) return;

    try {
      const { data, error } = await supabase
        .from('customers')
        .select(`*, customer_packages (*)`)
        .eq('id', selectedCustomer.id)
        .single();

      if (error) throw error;

      if (data) {
        setSelectedCustomer(data);
        setLocalCustomers(prev => {
          const exists = prev.some(c => c.id === data.id);
          if (!exists) return [data, ...prev];
          return prev.map(c => (c.id === data.id ? data : c));
        });

        await checkIfSubscriber(data.id);
      }
    } catch (error) {
      console.error('❌ Erro ao recarregar cliente:', error);
    }
  }, [selectedCustomer?.id, checkIfSubscriber]);

  const fetchInventory = useCallback(async () => {
    if (!barbershopId) return;
    setLoadingData(true);
    try {
      const { data, error } = await supabase
        .from('inventory')
        .select('*')
        .eq('barbershop_id', barbershopId);

      if (error) throw error;
      if (data) setLocalInventory(data);
    } catch (error) {
      console.error('Erro ao carregar inventário:', error);
    } finally {
      setLoadingData(false);
    }
  }, [barbershopId]);

  const fetchCustomers = useCallback(async () => {
    if (!barbershopId) return;
    try {
      const { data, error } = await supabase
        .from('customers')
        .select(`*, customer_packages (*)`)
        .eq('barbershop_id', barbershopId)
        .order('name', { ascending: true });

      if (error) throw error;
      if (data) setLocalCustomers(data);
    } catch (error) {
      console.error('Erro ao carregar clientes:', error);
    }
  }, [barbershopId]);

  useEffect(() => {
    const fetchSettings = async () => {
      const { data } = await supabase
        .from('barbershop_settings')
        .select('*')
        .eq('barbershop_id', barbershopId)
        .maybeSingle();
      if (data) setFees(data);
    };
    if (barbershopId) fetchSettings();
  }, [barbershopId]);

  useEffect(() => {
    const checkCash = async () => {
      const { data } = await supabase
        .from('cash_flow')
        .select('*')
        .eq('barbershop_id', barbershopId)
        .eq('status', 'open')
        .maybeSingle();

      setActiveCashSession(data);
      setCheckingCash(false);
    };
    if (barbershopId) checkCash();
  }, [barbershopId]);

  useEffect(() => {
    if (!barbershopId) return;
    fetchInventory();
    fetchCustomers();

    const inventoryChannel = supabase
      .channel(`rt_inventory_${barbershopId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'inventory',
          filter: `barbershop_id=eq.${barbershopId}`
        },
        (payload) => {
          setLocalInventory((current) => {
            if (payload.eventType === 'INSERT') {
              const exists = current.find(i => i.id === payload.new.id);
              if (exists) return current;
              return [...current, payload.new];
            }
            if (payload.eventType === 'UPDATE') {
              return current.map(item => item.id === payload.new.id ? payload.new : item);
            }
            if (payload.eventType === 'DELETE') {
              return current.filter(item => item.id !== payload.old.id);
            }
            return current;
          });
        }
      )
      .subscribe();

    const customersChannel = supabase
      .channel(`rt_customers_${barbershopId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'customers',
          filter: `barbershop_id=eq.${barbershopId}`
        },
        (payload) => {
          setLocalCustomers((current) => {
            if (payload.eventType === 'INSERT') {
              const exists = current.some(c => c.id === payload.new.id);
              if (exists) return current;
              return [payload.new, ...current].sort((a, b) =>
                String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR')
              );
            }

            if (payload.eventType === 'UPDATE') {
              const updated = current.map(c => (c.id === payload.new.id ? payload.new : c));
              return updated.sort((a, b) =>
                String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR')
              );
            }

            if (payload.eventType === 'DELETE') {
              if (selectedCustomer?.id === payload.old.id) {
                setSelectedCustomer(null);
                setIsVipMode(false);
                setIsSubscriber(false);
                setActiveSubscription(null);
              }
              return current.filter(c => c.id !== payload.old.id);
            }

            return current;
          });

          if (payload.eventType === 'UPDATE' && selectedCustomer?.id === payload.new.id) {
            reloadSelectedCustomer();
          }
        }
      )
      .subscribe();

    const packagesChannel = supabase
      .channel(`rt_customer_packages_${barbershopId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'customer_packages',
          filter: `barbershop_id=eq.${barbershopId}`
        },
        (payload) => {
          const affectedCustomerId =
            payload.eventType === 'DELETE' ? payload.old?.customer_id : payload.new?.customer_id;

          if (selectedCustomer?.id && affectedCustomerId === selectedCustomer.id) {
            reloadSelectedCustomer();
          }
        }
      )
      .subscribe();

    const subscriptionsChannel = supabase
      .channel(`rt_subscriptions_${barbershopId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'club_subscriptions',
          filter: `barbershop_id=eq.${barbershopId}`
        },
        (payload) => {
          if (selectedCustomer?.id) {
            checkIfSubscriber(selectedCustomer.id);
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(inventoryChannel);
      supabase.removeChannel(customersChannel);
      supabase.removeChannel(packagesChannel);
      supabase.removeChannel(subscriptionsChannel);
    };
  }, [barbershopId, fetchInventory, fetchCustomers, selectedCustomer?.id, reloadSelectedCustomer, checkIfSubscriber]);

  useEffect(() => {
    if (!selectedCustomer?.id) return;

    const channel = supabase
      .channel(`rt_customer_packages_customer_${selectedCustomer.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'customer_packages',
          filter: `customer_id=eq.${selectedCustomer.id}`
        },
        (payload) => {
          reloadSelectedCustomer();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedCustomer?.id, reloadSelectedCustomer]);

  const clearCustomer = useCallback(() => {
    setSelectedCustomer(null);
    setIsSubscriber(false);
    setActiveSubscription(null);
  }, []);

  return {
    localInventory,
    localCustomers,
    selectedCustomer,
    setSelectedCustomer,
    clearCustomer,
    isVipMode,
    setIsVipMode,
    isSubscriber,
    activeSubscription,
    checkingSubscriber,
    checkIfSubscriber,
    reloadSelectedCustomer,
    fees,
    activeCashSession,
    checkingCash,
  };
}
