// Itens do carrinho (quantidade/remover) e aviso de assinante.
import React from 'react';
import { Plus, Minus, Trash2, Award } from 'lucide-react';
import type { ActiveSubscription, CartItem, CustomerPackage } from '@/lib/checkout';

interface CartListProps {
  pdvItems: CartItem[];
  getItemPrice: (item: CartItem) => number;
  isSubscriber: boolean;
  activeSubscription: ActiveSubscription | null;
  activePkg: CustomerPackage | null;
  handleUpdateQuantity: (originalId: string, delta: number) => void;
  handleRemoveItem: (originalId: string) => void;
}

const CartList: React.FC<CartListProps> = ({
  pdvItems,
  getItemPrice,
  isSubscriber,
  activeSubscription,
  activePkg,
  handleUpdateQuantity,
  handleRemoveItem,
}) => {
  return (
    <>
      <div className="space-y-2 max-h-[200px] overflow-y-auto custom-scrollbar pr-1">
        {pdvItems.map(item => {
          const currentPrice = getItemPrice(item);
          const showComboTag = item.type === 'servico' && currentPrice === 0 && activePkg;
          const showSubscriberTag = item.type === 'servico' && currentPrice === 0 && isSubscriber;
  
          return (
            <div
              key={item.id}
              className={`flex items-center justify-between p-4 bg-white/[0.02] rounded-2xl border font-bold italic
                ${showSubscriberTag ? 'border-purple-500/30' : 'border-white/5'}`}
            >
              <div className="flex-1 mr-2 truncate">
                <p className="text-[10px] font-black uppercase text-white truncate italic">
                  {item.name}
                </p>
                <p className={`text-[9px] font-black ${showSubscriberTag ? 'text-purple-400' : (showComboTag ? 'text-green-500' : 'text-amber-500')
                  }`}>
                  {showSubscriberTag
                    ? 'GRÁTIS - ASSINANTE'
                    : showComboTag
                      ? 'DESCONTO COMBO'
                      : `R$ ${currentPrice.toFixed(2)}`}
                </p>
              </div>
  
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 bg-black/40 p-1.5 px-2 rounded-xl border border-white/5">
                  <button
                    onClick={() => handleUpdateQuantity(item.originalId, -1)}
                    className="text-slate-500 hover:text-amber-500"
                  >
                    <Minus size={12} />
                  </button>
                  <span className="text-xs font-black text-white">{item.quantity}</span>
                  <button
                    onClick={() => handleUpdateQuantity(item.originalId, 1)}
                    className="text-slate-500 hover:text-amber-500"
                  >
                    <Plus size={12} />
                  </button>
                </div>
  
                <button
                  onClick={() => handleRemoveItem(item.originalId)}
                  className="text-red-500/20 hover:text-red-500 transition-colors"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
          );
        })}
      </div>
  
      {/* Card informativo de assinante */}
      {isSubscriber && activeSubscription && (
        <div className="bg-purple-500/10 border border-purple-500/30 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Award size={16} className="text-purple-400" />
            <span className="text-[9px] font-black text-purple-400 uppercase">
              Assinante Ativo - {activeSubscription.planName}
            </span>
          </div>
          <div className="flex justify-between text-[8px] text-slate-400">
            <span>Usos no mês: {activeSubscription.usedCount}</span>
            <span>Restantes: {activeSubscription.remaining}</span>
          </div>
          {activeSubscription.remaining === 0 && (
            <p className="text-[8px] text-red-400 mt-2 text-center">
              ⚠️ Limite de usos atingido! Serviços serão cobrados normalmente.
            </p>
          )}
        </div>
      )}
    </>
  );
};

export default CartList;
