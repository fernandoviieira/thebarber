// Painel administrativo: /:slug/admin/:tab (a aba vive na URL).
import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { AdminTab, isAdminTab, shopPath } from '@/lib/routes';
import type { ShopInfo } from '@/lib/auth';
import { useBooking } from '@/features/booking/BookingContext';
import Sidebar from './Sidebar';
import LogoPrompt from './LogoPrompt';
import PixPrompt from './PixPrompt';
import { confirmDialog } from '@/lib/dialog';
const AdminDashboard = lazy(() => import('./AdminDashboard'));
const AdminSettings = lazy(() => import('./AdminSettings'));
const SubscriptionPage = lazy(() => import('./SubscriptionPage'));
const CustomersModule = lazy(() => import('./CustomersModule'));
const CommissionsModule = lazy(() => import('./CommissionsModule'));
const ClubManagement = lazy(() => import('./ClubManagement'));
const InventoryModule = lazy(() => import('./InventoryModule'));
const AdminCalendarView = lazy(() => import('@/features/admin/calendar/AdminCalendarView'));
const CashFlowModule = lazy(() => import('./CashFlowModule'));
const CheckoutModule = lazy(() => import('@/features/admin/checkout/CheckoutModule'));
const SalesHistoryModule = lazy(() => import('./SalesHistoryModule'));
const ExpensesModule = lazy(() => import('./ExpensesModule'));

interface AdminAreaProps {
  barbershopId: string;
  shop: ShopInfo;
  isBlocked: boolean;
  userEmail?: string;
  sidebarOpen: boolean;
  onSidebarClose: () => void;
}

/** Com a licença vencida só ficam acessíveis o dashboard e a tela de assinatura. */
const ALLOWED_WHEN_BLOCKED: AdminTab[] = ['billing', 'dashboard'];

const TabLoader: React.FC = () => (
  <div className="flex items-center justify-center py-24">
    <div className="w-8 h-8 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
  </div>
);

const AdminArea: React.FC<AdminAreaProps> = ({ barbershopId, shop, isBlocked, userEmail, sidebarOpen, onSidebarClose }) => {
  const { tab } = useParams();
  const navigate = useNavigate();
  const { appointments, fetchAppointments, deleteAppointment, addAppointment, updateStatus } = useBooking();

  const [barbers, setBarbers] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [inventory, setInventory] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [pendingCheckoutApp, setPendingCheckoutApp] = useState<any | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        await fetchAppointments(barbershopId);
        const [barbersRes, servicesRes, inventoryRes, customersRes] = await Promise.all([
          supabase.from('barbers').select('*').eq('barbershop_id', barbershopId),
          supabase.from('services').select('*').eq('barbershop_id', barbershopId),
          supabase.from('inventory').select('*').eq('barbershop_id', barbershopId).gt('current_stock', 0),
          supabase.from('customers').select('*, customer_packages(*)').eq('barbershop_id', barbershopId).order('name'),
        ]);
        if (cancelled) return;
        if (barbersRes.data) setBarbers(barbersRes.data);
        if (servicesRes.data) setServices(servicesRes.data);
        if (inventoryRes.data) setInventory(inventoryRes.data);
        if (customersRes.data) setCustomers(customersRes.data);
      } catch (err) {
        console.error('Erro ao carregar dados administrativos:', err);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [barbershopId, fetchAppointments]);

  const goToTab = useCallback((next: AdminTab) => {
    onSidebarClose();
    navigate(shopPath.admin(shop.slug, next));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [navigate, onSidebarClose, shop.slug]);

  if (!isAdminTab(tab)) return <Navigate to={shopPath.admin(shop.slug)} replace />;
  if (isBlocked && !ALLOWED_WHEN_BLOCKED.includes(tab)) {
    return <Navigate to={shopPath.admin(shop.slug, 'billing')} replace />;
  }

  const subscriptionPage = (
    <SubscriptionPage
      barbershopId={barbershopId}
      barbershopName={shop.name}
      userEmail={userEmail}
      subscriptionStatus={shop.subscription_status}
      expiresAt={shop.expires_at}
      currentPlan={shop.current_plan}
    />
  );

  return (
    <div className="flex min-h-[calc(100vh-4rem)] bg-zinc-950">
      {!isBlocked && !shop.logo_path && !shop.logo_prompt_dismissed_at ? (
        <LogoPrompt barbershopId={barbershopId} shopName={shop.name} />
      ) : !isBlocked && (shop.pix_mode ?? 'off') === 'off' && !shop.pix_prompt_dismissed_at ? (
        // Novidade do Pix: depois do aviso da logo, nunca os dois juntos
        <PixPrompt barbershopId={barbershopId} shopName={shop.name} />
      ) : null}
      <Sidebar
        activeTab={tab}
        onTabChange={goToTab}
        isBlocked={isBlocked}
        barbershopName={shop.name}
        isOpen={sidebarOpen}
        onClose={onSidebarClose}
      />

      <div className="flex-1 min-w-0 px-4 py-6 md:px-8 md:py-8">
        <Suspense fallback={<TabLoader />}>
        {tab === 'dashboard' && (
          <AdminDashboard
            barbershopId={barbershopId}
            expiresAt={shop.expires_at}
            subscriptionStatus={shop.subscription_status}
            currentPlan={shop.current_plan}
          />
        )}
        {tab === 'caixa' && <CashFlowModule barbershopId={barbershopId} appointments={appointments} />}
        {tab === 'agendamentos' && (
          <AdminCalendarView
            barbershopId={barbershopId}
            barbers={barbers}
            services={services}
            onSave={addAppointment}
            onUpdate={updateStatus}
            onDelete={deleteAppointment}
            onFinalize={(appointment: any) => {
              setPendingCheckoutApp(appointment);
              goToTab('lancamento');
            }}
            appointments={appointments?.filter((app: any) => app.status !== 'cancelado')}
          />
        )}
        {tab === 'lancamento' && (
          <CheckoutModule
            barbershopId={barbershopId}
            barbers={barbers}
            services={services}
            inventory={inventory}
            customers={customers}
            initialAppointment={pendingCheckoutApp}
            onSuccess={() => {
              setPendingCheckoutApp(null);
              fetchAppointments(barbershopId);
              goToTab('dashboard');
            }}
          />
        )}
        {tab === 'comissoes' && <CommissionsModule barbershopId={barbershopId} />}
        {tab === 'clientes' && <CustomersModule barbershopId={barbershopId} />}
        {tab === 'club' && <ClubManagement barbershopId={barbershopId} />}
        {tab === 'estoque' && <InventoryModule barbershopId={barbershopId} />}
        {tab === 'despesas' && <ExpensesModule barbershopId={barbershopId} />}
        {tab === 'historico' && (
          <SalesHistoryModule
            barbershopId={barbershopId}
            appointments={appointments}
            servicesList={services}
            productsList={inventory}
            barbers={barbers}
            onDelete={async (id: string) => {
              if (await confirmDialog('Deseja estornar esta venda?', { tone: 'error', confirmLabel: 'Sim, estornar', cancelLabel: 'Voltar' })) {
                await deleteAppointment(id);
                fetchAppointments(barbershopId);
              }
            }}
          />
        )}
        {tab === 'billing' && subscriptionPage}
        {tab === 'config' && <AdminSettings barbershopId={barbershopId} />}
        </Suspense>
      </div>
    </div>
  );
};

export default AdminArea;
