// PDV: lançamento de venda (serviços, produtos, gorjeta, plano/combo) no caixa aberto.
// Regras de preço/pagamento em lib/checkout.ts; dados em checkout/useCheckoutData.ts.
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '@/lib/supabase';
import { AlertTriangle, ShoppingCart } from 'lucide-react';
import {
  buildSaleSummary,
  cartTotal,
  computeNet,
  describePayment,
  effectiveMethod,
  emptySplit,
  findActivePackage,
  isItemInPackage,
  sumSplit,
  unitPrice,
  type CartItem,
  type PaymentMethod,
  type PriceContext,
  type SplitValues,
} from '@/lib/checkout';
import { useCheckoutData } from './checkout/useCheckoutData';
import CustomerTipPanel from './checkout/CustomerTipPanel';
import BarberPicker from './checkout/BarberPicker';
import CatalogPicker from './checkout/CatalogPicker';
import CartList from './checkout/CartList';
import PaymentPanel from './checkout/PaymentPanel';
import { notify, confirmDialog } from '@/lib/dialog';

interface CheckoutProps {
  barbershopId: string;
  barbers: any[];
  services: any[];
  inventory: any[];
  customers: any[];
  onSuccess: () => void;
  initialAppointment?: any | null;
}

const CheckoutModule: React.FC<CheckoutProps> = ({
  barbershopId, barbers, services, inventory, customers, onSuccess, initialAppointment
}) => {
  const {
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
  } = useCheckoutData(barbershopId, inventory, customers);

  const [pdvItems, setPdvItems] = useState<CartItem[]>([]);
  const [selectedBarber, setSelectedBarber] = useState('');
  const [isMisto, setIsMisto] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('pix');
  const [splitValues, setSplitValues] = useState<SplitValues>(emptySplit());
  const [tip, setTip] = useState<number>(0);
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState('');
  const [isInitialized, setIsInitialized] = useState(false);

  const addItem = useCallback((item: any, type: 'servico' | 'produto') => {
    setPdvItems(prev => {
      const existing = prev.find(i => i.originalId === item.id);
      if (existing) {
        return prev.map(i =>
          i.originalId === item.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, {
        id: Math.random().toString(),
        originalId: item.id,
        name: item.name,
        type,
        quantity: 1
      }];
    });
  }, []);

  useEffect(() => {
    if (initialAppointment && services.length > 0 && !isInitialized) {
      setPdvItems([]);
      if (initialAppointment.barber) setSelectedBarber(initialAppointment.barber);
      if (initialAppointment.customerPhone && initialAppointment.customerPhone !== 'Balcão') {
        checkIfSubscriber(undefined, initialAppointment.customerPhone);

        setSelectedCustomer({
          name: initialAppointment.customerName,
          phone: initialAppointment.customerPhone,
          id: 'temp-id'
        });
      }

      const serviceObj = services.find(s =>
        s.name.toLowerCase() === String(initialAppointment.service || '').toLowerCase()
      );

      if (serviceObj) {
        addItem(serviceObj, 'servico');
      } else {
        setPdvItems([{
          id: `temp-${Date.now()}`,
          originalId: initialAppointment.id,
          name: initialAppointment.service,
          type: 'servico',
          quantity: 1,
          price: Number(initialAppointment.price)
        }]);
      }

      setIsInitialized(true);
    }
  }, [initialAppointment, services, isInitialized, addItem]);

  useEffect(() => {
    if (barbers.length === 1 && !selectedBarber && barbers[0]?.name) {
      setSelectedBarber(barbers[0].name);
    }
  }, [barbers, selectedBarber]);

  // ---------- preços e totais ----------
  const activePkg = useMemo(() => findActivePackage(selectedCustomer), [selectedCustomer]);
  const isItemInActivePackage = useCallback((itemName: string) => isItemInPackage(activePkg, itemName), [activePkg]);

  const priceContext = useMemo<PriceContext>(() => ({
    services,
    inventory: localInventory,
    activePackage: activePkg,
    subscription: isSubscriber ? activeSubscription : null,
  }), [services, localInventory, activePkg, isSubscriber, activeSubscription]);

  const getItemPrice = useCallback((item: CartItem) => unitPrice(item, priceContext), [priceContext]);
  const totalFinal = useMemo(() => cartTotal(pdvItems, priceContext), [pdvItems, priceContext]);
  const valorTotalAbsoluto = totalFinal + tip;
  const totalPagoInput = isMisto ? sumSplit(splitValues) : valorTotalAbsoluto;
  const descontoNominal = isMisto && valorTotalAbsoluto > totalPagoInput ? valorTotalAbsoluto - totalPagoInput : 0;

  const hasComboInCart = useMemo(() => {
    if (!activePkg || pdvItems.length === 0) return false;

    return pdvItems.some(item => {
      const isService = item.type === 'servico';
      const match = isItemInActivePackage(item.name);
      return isService && match;
    });
  }, [pdvItems, activePkg, isItemInActivePackage]);

  const hasSubscriberService = useMemo(() => {
    if (!isSubscriber || !activeSubscription || pdvItems.length === 0) return false;

    const hasService = pdvItems.some(item => item.type === 'servico');
    const hasCredits = activeSubscription.remaining > 0;

    return isSubscriber && hasService && hasCredits;
  }, [isSubscriber, activeSubscription, pdvItems]);

  /** forma de pagamento efetiva no modo simples (plano/combo forçam "pacote") */
  const method = effectiveMethod(paymentMethod, hasComboInCart || hasSubscriberService);

  useEffect(() => {
    if (isInitialized && valorTotalAbsoluto >= 0 && !isMisto) {
      setSplitValues({ ...emptySplit(), [method]: valorTotalAbsoluto });
    }
  }, [valorTotalAbsoluto, isMisto, isInitialized, method]);


  const { netValue, fees: taxasCartao } = useMemo(
    () => computeNet({ isMisto, split: splitValues, total: valorTotalAbsoluto, method, fees }),
    [isMisto, splitValues, valorTotalAbsoluto, method, fees]
  );

  const handleMethodToggle = useCallback((method: PaymentMethod) => {
    if ((hasComboInCart || hasSubscriberService) && method !== 'pacote') return;
    if (!hasComboInCart && !hasSubscriberService && method === 'pacote') return;

    if (!isMisto) {
      setSplitValues({ ...emptySplit(), [method]: valorTotalAbsoluto });
      setPaymentMethod(method);
    }
  }, [hasComboInCart, hasSubscriberService, isMisto, valorTotalAbsoluto]);

  useEffect(() => {
    if (hasComboInCart || hasSubscriberService) {
      setPaymentMethod('pacote');
      setSplitValues({ ...emptySplit(), pacote: valorTotalAbsoluto });
    } else if (paymentMethod === 'pacote' && !hasComboInCart && !hasSubscriberService) {
      setPaymentMethod('pix');
    }
  }, [hasComboInCart, hasSubscriberService, valorTotalAbsoluto, paymentMethod]);

  const handleUpdateQuantity = useCallback((originalId: string, delta: number) => {
    setPdvItems(prev => prev.map(item => {
      if (item.originalId === originalId) {
        const newQty = Math.max(1, item.quantity + delta);
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  }, []);

  const handleRemoveItem = useCallback((originalId: string) => {
    setPdvItems(prev => prev.filter(i => i.originalId !== originalId));
  }, []);

  const handleFinalize = async () => {
    if (!activeCashSession) {
      return notify("❌ CAIXA FECHADO! Abra o movimento para continuar.");
    }

    if (!selectedBarber) {
      return notify("⚠️ Selecione o profissional antes de finalizar!");
    }

    const totalPago = totalPagoInput;
    const valorFaltante = valorTotalAbsoluto - totalPago;

    if (valorTotalAbsoluto < 0) {
      return notify("⚠️ Valor total inválido!");
    }

    if (isMisto && !hasComboInCart && !hasSubscriberService && valorTotalAbsoluto > 0 && valorFaltante > 0.01) {
      const confirmarDesconto = await confirmDialog(
        `⚠️ VALOR ABAIXO DO TOTAL!\n\n` +
        `Total: R$ ${valorTotalAbsoluto.toFixed(2)}\n` +
        `Recebido: R$ ${totalPago.toFixed(2)}\n\n` +
        `Deseja aplicar R$ ${valorFaltante.toFixed(2)} como DESCONTO e finalizar?`,
        { confirmLabel: 'Aplicar desconto', cancelLabel: 'Voltar' }
      );

      if (!confirmarDesconto) return;
    }

    const produtosNoCarrinho = pdvItems.filter(i => i.type === 'produto');
    for (const item of produtosNoCarrinho) {
      const produtoEstoque = localInventory.find(p => p.id === item.originalId);
      if (!produtoEstoque || Number(produtoEstoque.current_stock) < item.quantity) {
        return notify(`❌ Estoque insuficiente para: ${item.name}`);
      }
    }

    setLoading(true);
    setLoadingMessage('Iniciando venda...');

    const inventoryUpdates: any[] = [];
    const packageUpdates: any[] = [];

    try {
      const now = new Date();
      const today = initialAppointment?.date || now.toLocaleDateString('en-CA');
      const time = initialAppointment?.time || now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const vendaIdUnica = `VENDA-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

      const fallbackPhone = initialAppointment?.customerPhone || 'Balcão';
      const finalPhone = selectedCustomer?.phone || fallbackPhone;

      const methodsUsed = describePayment({
        subscriptionUsed: hasSubscriberService,
        packageUsed: hasComboInCart,
        split: splitValues,
        method: paymentMethod,
      });

      const barberObj = barbers.find(b => b.name === selectedBarber);

      const serviceResumo = buildSaleSummary(pdvItems, tip);

      for (const item of pdvItems) {
        const isPackageRedemption = !!(activePkg && item.type === 'servico' && isItemInActivePackage(item.name));
        const isSubscriptionRedemption = !!(isSubscriber && item.type === 'servico' && activeSubscription && activeSubscription.remaining > 0);

        if (item.type === 'produto') {
          const produtoAtual = localInventory.find(p => p.id === item.originalId);
          if (produtoAtual) {
            inventoryUpdates.push({
              id: item.originalId,
              newStock: Number(produtoAtual.current_stock) - item.quantity
            });
          }
        }

        if (isPackageRedemption && activePkg) {
          packageUpdates.push({
            id: activePkg.id,
            newCredits: Number(activePkg.used_credits) + item.quantity
          });
        }

        if (isSubscriptionRedemption && activeSubscription) {
          setLoadingMessage(`Registrando uso do plano ${activeSubscription.planName}...`);

          const { error: usageError } = await supabase
            .from('club_usage_history')
            .insert([{
              subscription_id: activeSubscription.id,
              appointment_id: initialAppointment?.id || null,
              used_at: new Date().toISOString()
            }]);

          if (usageError) {
            console.error('❌ Erro ao registrar uso da assinatura:', usageError);
            throw new Error('Erro ao registrar uso da assinatura');
          }
        }
      }

      const appointmentPayload: any = {
        venda_id: vendaIdUnica,
        barbershop_id: barbershopId,
        customer_name: selectedCustomer ? selectedCustomer.name : (initialAppointment?.customerName || "Venda Direta"),
        service: hasSubscriberService ? `${serviceResumo} (Plano Assinatura)` : (hasComboInCart ? `${serviceResumo} (Pacote)` : serviceResumo),
        barber: selectedBarber,
        barber_id: barberObj?.id || null,
        date: today,
        time: time,
        original_price: Number(valorTotalAbsoluto) || 0,
        price: Number(netValue) || 0,
        payment_method: methodsUsed,
        status: 'finalizado',
        customer_phone: finalPhone,
        is_package_redemption: !!(hasComboInCart || hasSubscriberService),
        tip_amount: tip || 0
      };

      setLoadingMessage('Salvando venda...');

      if (initialAppointment?.id) {
        const { error: updateErr } = await supabase
          .from('appointments')
          .update(appointmentPayload)
          .eq('id', initialAppointment.id);

        if (updateErr) throw updateErr;
      } else {
        const { error: insertErr } = await supabase
          .from('appointments')
          .insert(appointmentPayload);

        if (insertErr) throw insertErr;
      }

      if (inventoryUpdates.length > 0) {
        setLoadingMessage('Atualizando estoque...');
        for (const update of inventoryUpdates) {
          const { error: stockError } = await supabase
            .from('inventory')
            .update({ current_stock: update.newStock })
            .eq('id', update.id);

          if (stockError) throw new Error(`Erro ao atualizar estoque: ${stockError.message}`);
        }
      }

      if (packageUpdates.length > 0) {
        setLoadingMessage('Atualizando combo...');
        for (const update of packageUpdates) {
          const { error: pkgError } = await supabase
            .from('customer_packages')
            .update({ used_credits: update.newCredits })
            .eq('id', update.id);

          if (pkgError) throw new Error(`Erro ao atualizar combo: ${pkgError.message}`);
        }

        setLoadingMessage('Atualizando dados do cliente...');
        await reloadSelectedCustomer();
      }

      if (hasSubscriberService && selectedCustomer) {
        await checkIfSubscriber(selectedCustomer.id);
      }

      setLoadingMessage('Registrando entrada no caixa...');
      const { error: cashError } = await supabase
        .from('cash_transactions')
        .insert({
          cash_flow_id: activeCashSession.id,
          barbershop_id: barbershopId,
          type: 'venda',
          amount: netValue,
          description: `Venda - Ref: ${vendaIdUnica}`,
          payment_method: methodsUsed,
          created_at: new Date().toISOString()
        });

      if (cashError) {
        throw new Error(`Falha ao registrar no caixa: ${cashError.message}`);
      }

      setLoadingMessage('Concluído!');

      onSuccess();
      setPdvItems([]);
      setSplitValues(emptySplit());
      setTip(0);
      setIsMisto(false);

      const valorRecebido = totalPagoInput;
      const descontoAplicado = isMisto ? (valorTotalAbsoluto - valorRecebido) : 0;

      const mensagemSucesso = hasSubscriberService
        ? `✅ VENDA FINALIZADA COM SUCESSO (PLANO ASSINATURA)!\n\n` +
        `ID: ${vendaIdUnica}\n` +
        `Cliente: ${selectedCustomer?.name}\n` +
        `Plano: ${activeSubscription?.planName}\n` +
        `Usos restantes: ${activeSubscription ? activeSubscription.remaining - 1 : 0}\n\n` +
        `Profissional: ${selectedBarber}\n` +
        `Resumo: ${serviceResumo}`
        : `✅ VENDA FINALIZADA COM SUCESSO!\n\n` +
        `ID: ${vendaIdUnica}\n` +
        `Bruto (Tabela): R$ ${valorTotalAbsoluto.toFixed(2)}\n` +
        (descontoAplicado > 0.01 ? `🎁 Desconto: R$ ${descontoAplicado.toFixed(2)}\n` : '') +
        `Recebido (Bruto): R$ ${valorRecebido.toFixed(2)}\n` +
        `Líquido (Caixa): R$ ${netValue.toFixed(2)}\n\n` +
        `Profissional: ${selectedBarber}\n` +
        `Resumo: ${serviceResumo}`;

      notify(mensagemSucesso);

    } catch (err: any) {
      console.error("❌ Erro completo:", err);

      notify(
        `❌ ERRO AO PROCESSAR VENDA\n\n` +
        `${err.message || 'Erro desconhecido'}\n\n` +
        `Verifique o console para mais detalhes.`
      );
    } finally {
      setLoading(false);
      setLoadingMessage('');
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-8 p-6 bg-[#0a0b0e] min-h-screen text-slate-200 font-bold italic">
      {/* ====== COLUNA ESQUERDA: SELEÇÃO DE ITENS ====== */}
      <div className="flex-1 space-y-6 overflow-y-auto custom-scrollbar pr-2 pb-10">
        {!activeCashSession && !checkingCash && (
          <div className="bg-red-500/10 border border-red-500/20 p-6 rounded-[2rem] flex items-center gap-4 animate-pulse">
            <AlertTriangle className="text-red-500" size={32} />
            <div>
              <h5 className="text-white uppercase font-black text-xl">Caixa Fechado</h5>
              <p className="text-[10px] text-red-400 uppercase font-bold tracking-widest mt-1">
                Abra o movimento para lançar vendas
              </p>
            </div>
          </div>
        )}

        <CustomerTipPanel
          localCustomers={localCustomers}
          selectedCustomer={selectedCustomer}
          setSelectedCustomer={setSelectedCustomer}
          isVipMode={isVipMode}
          setIsVipMode={setIsVipMode}
          onClearCustomer={clearCustomer}
          isSubscriber={isSubscriber}
          activeSubscription={activeSubscription}
          checkingSubscriber={checkingSubscriber}
          activePkg={activePkg}
          tip={tip}
          setTip={setTip}
        />

        <BarberPicker barbers={barbers} selectedBarber={selectedBarber} setSelectedBarber={setSelectedBarber} />

        <CatalogPicker
          services={services}
          localInventory={localInventory}
          isSubscriber={isSubscriber}
          activeSubscription={activeSubscription}
          activePkg={activePkg}
          isItemInActivePackage={isItemInActivePackage}
          addItem={addItem}
        />
      </div>

      {/* ====== COLUNA DIREITA: RESUMO E CHECKOUT ====== */}
      <div className="w-full lg:w-[480px]">
        <div className="sticky top-6 bg-[#0f1115] border border-white/10 rounded-[2.5rem] p-8 space-y-6 shadow-2xl">
          <div className="flex items-center justify-between">
            <h4 className="text-xl font-black text-white italic uppercase flex items-center gap-3">
              <ShoppingCart className="text-amber-500" size={24} /> Resumo
            </h4>
            <span className="text-[9px] bg-white/5 px-3 py-1 rounded-full text-slate-500 uppercase font-black">
              {pdvItems.length} Itens
            </span>
          </div>


          <CartList
            pdvItems={pdvItems}
            getItemPrice={getItemPrice}
            isSubscriber={isSubscriber}
            activeSubscription={activeSubscription}
            activePkg={activePkg}
            handleUpdateQuantity={handleUpdateQuantity}
            handleRemoveItem={handleRemoveItem}
          />

          <PaymentPanel
            isMisto={isMisto}
            setIsMisto={setIsMisto}
            paymentMethod={paymentMethod}
            handleMethodToggle={handleMethodToggle}
            splitValues={splitValues}
            setSplitValues={setSplitValues}
            hasComboInCart={hasComboInCart}
            hasSubscriberService={hasSubscriberService}
            valorTotalAbsoluto={valorTotalAbsoluto}
            totalPagoInput={totalPagoInput}
            descontoNominal={descontoNominal}
            taxasCartao={taxasCartao}
            netValue={netValue}
            loading={loading}
            loadingMessage={loadingMessage}
            activeCashSession={activeCashSession}
            selectedBarber={selectedBarber}
            checkingSubscriber={checkingSubscriber}
            handleFinalize={handleFinalize}
          />
        </div>
      </div>
    </div>
  );
};

export default CheckoutModule;
