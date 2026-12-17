// Formas de pagamento (simples ou misto), totais e botão de finalizar.
import React from 'react';
import { Loader2, CheckCircle2, Banknote, QrCode, CreditCard, Layers, Zap, Package, Award } from 'lucide-react';
import type { PaymentMethod, SplitValues } from '@/lib/checkout';

interface PaymentPanelProps {
  isMisto: boolean;
  setIsMisto: (misto: boolean) => void;
  paymentMethod: PaymentMethod;
  handleMethodToggle: (method: PaymentMethod) => void;
  splitValues: SplitValues;
  setSplitValues: (split: SplitValues) => void;
  hasComboInCart: boolean;
  hasSubscriberService: boolean;
  valorTotalAbsoluto: number;
  totalPagoInput: number;
  descontoNominal: number;
  taxasCartao: number;
  netValue: number;
  loading: boolean;
  loadingMessage: string;
  activeCashSession: any;
  selectedBarber: string;
  checkingSubscriber: boolean;
  handleFinalize: () => void;
}

const PaymentPanel: React.FC<PaymentPanelProps> = ({
  isMisto,
  setIsMisto,
  paymentMethod,
  handleMethodToggle,
  splitValues,
  setSplitValues,
  hasComboInCart,
  hasSubscriberService,
  valorTotalAbsoluto,
  totalPagoInput,
  descontoNominal,
  taxasCartao,
  netValue,
  loading,
  loadingMessage,
  activeCashSession,
  selectedBarber,
  checkingSubscriber,
  handleFinalize,
}) => {
  return (
    <div className="pt-4 border-t border-white/5 space-y-4">
      <div
        onClick={() => !hasComboInCart && !hasSubscriberService && setIsMisto(!isMisto)}
        className={`flex items-center justify-between bg-white/5 p-3 rounded-xl border border-white/5 transition-all ${(hasComboInCart || hasSubscriberService)
          ? 'opacity-30 cursor-not-allowed'
          : 'cursor-pointer hover:bg-white/10'
          }`}
      >
        <div className="flex items-center gap-3">
          <Layers size={16} className={isMisto ? "text-amber-500" : "text-slate-500"} />
          <span className="text-[9px] uppercase font-black italic text-white">
            Pagamento Misto
          </span>
        </div>
        <div className={`w-7 h-3.5 rounded-full relative transition-all ${isMisto ? 'bg-amber-500' : 'bg-slate-700'
          }`}>
          <div className={`absolute top-0.5 w-2.5 h-2.5 bg-white rounded-full transition-all ${isMisto ? 'right-0.5' : 'left-0.5'
            }`} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {[
          { id: 'dinheiro', icon: <Banknote size={16} />, label: 'Dinheiro' },
          { id: 'pix', icon: <QrCode size={16} />, label: 'PIX' },
          { id: 'debito', icon: <CreditCard size={16} />, label: 'Débito' },
          { id: 'credito', icon: <CreditCard size={16} />, label: 'Crédito' },
          { id: 'pacote', icon: <Package size={16} />, label: 'Assinatura/Combo' }
        ].map(m => {
          const isSelected = paymentMethod === m.id;
          const isDisabled = (hasComboInCart || hasSubscriberService) ? (m.id !== 'pacote') : (m.id === 'pacote');
          const isGlowing = splitValues[m.id] > 0 || (isSelected && ((hasComboInCart || hasSubscriberService) || !isMisto));

          return (
            <div
              key={m.id}
              onClick={() => handleMethodToggle(m.id as any)}
              className={`flex items-center gap-3 bg-black/40 p-3 rounded-2xl border transition-all ${isDisabled
                ? 'opacity-20 cursor-not-allowed border-transparent'
                : 'cursor-pointer'
                } ${isGlowing
                  ? m.id === 'pacote' && (hasSubscriberService || hasComboInCart)
                    ? 'border-purple-500 bg-purple-500/5'
                    : 'border-amber-500 bg-amber-500/5'
                  : 'border-white/5'
                } ${!isMisto && !isSelected
                  ? 'opacity-40'
                  : 'opacity-100'
                }`}
            >
              <span className={isGlowing
                ? (m.id === 'pacote' && (hasSubscriberService || hasComboInCart) ? 'text-purple-500' : 'text-amber-500')
                : 'text-slate-600'
              }>
                {m.icon}
              </span>
              <div className="flex-1 text-[10px] uppercase font-black italic text-white">
                {m.label}
              </div>
              {isMisto && !isDisabled ? (
                <input
                  type="number"
                  value={splitValues[m.id] || ''}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setSplitValues({
                    ...splitValues,
                    [m.id]: Number(e.target.value)
                  })}
                  className="bg-transparent text-right w-20 outline-none font-black text-white text-sm"
                  placeholder="0.00"
                />
              ) : (
                <Zap size={12} className={isGlowing
                  ? (m.id === 'pacote' && (hasSubscriberService || hasComboInCart) ? 'text-purple-500' : 'text-amber-500')
                  : 'text-slate-800'
                } />
              )}
            </div>
          );
        })}
      </div>

      <div className="bg-black/60 p-6 rounded-[2rem] border border-white/5 space-y-2">
        <div className="flex justify-between text-[9px] text-slate-500 uppercase font-black">
          <span>Preço de Tabela: R$ {valorTotalAbsoluto.toFixed(2)}</span>
          {isMisto && descontoNominal > 0.01 && (
            <span className="text-amber-500">
              Desconto: - R$ {descontoNominal.toFixed(2)}
            </span>
          )}
        </div>

        <div className="flex justify-between text-[9px] text-slate-500 uppercase font-black border-t border-white/5 pt-2">
          <span>Recebido (Bruto): R$ {totalPagoInput.toFixed(2)}</span>
          <span className="text-red-400">
            Taxas Cartão: - R$ {taxasCartao.toFixed(2)}
          </span>
        </div>

        <div className="pt-2">
          <p className="text-[9px] font-black text-slate-500 uppercase mb-1">Valor Líquido (Caixa)</p>
          <h3 className="text-4xl font-black text-white italic tabular-nums leading-none">
            R$ {netValue.toFixed(2)}
          </h3>
        </div>
      </div>

      <button
        disabled={loading || !activeCashSession || !selectedBarber || checkingSubscriber}
        onClick={handleFinalize}
        className={`w-full py-6 rounded-[2rem] font-black uppercase text-[11px] tracking-[0.3em] transition-all flex items-center justify-center gap-3 ${loading || !activeCashSession || !selectedBarber || checkingSubscriber
          ? 'bg-white/5 text-slate-700 cursor-not-allowed'
          : hasSubscriberService
            ? 'bg-purple-500 text-white shadow-xl hover:bg-purple-600 active:scale-95'
            : 'bg-white text-black shadow-xl active:scale-95 hover:shadow-2xl'
          }`}
      >
        {loading ? (
          <>
            <Loader2 className="animate-spin" size={18} />
            {loadingMessage || 'Processando...'}
          </>
        ) : checkingSubscriber ? (
          <>
            <Loader2 className="animate-spin" size={18} />
            Verificando assinatura...
          </>
        ) : (
          <>
            {hasSubscriberService ? (
              <>
                <Award size={18} /> Finalizar com Plano
              </>
            ) : (
              <>
                <CheckCircle2 size={18} /> Finalizar
              </>
            )}
          </>
        )}
      </button>
    </div>
  );
};

export default PaymentPanel;
