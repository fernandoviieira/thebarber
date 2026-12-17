// Busca e lista de serviços/produtos para adicionar ao carrinho.
import React, { useState } from 'react';
import { Search } from 'lucide-react';
import type { ActiveSubscription, CustomerPackage } from '@/lib/checkout';

interface CatalogPickerProps {
  services: any[];
  localInventory: any[];
  isSubscriber: boolean;
  activeSubscription: ActiveSubscription | null;
  activePkg: CustomerPackage | null;
  isItemInActivePackage: (name: string) => boolean;
  addItem: (item: any, type: 'servico' | 'produto') => void;
}

const CatalogPicker: React.FC<CatalogPickerProps> = ({
  services,
  localInventory,
  isSubscriber,
  activeSubscription,
  activePkg,
  isItemInActivePackage,
  addItem,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <div className="space-y-4 text-white italic">
      <div className="relative">
        <Search className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
        <input
          type="text"
          placeholder="Pesquisar..."
          className="w-full bg-white/[0.03] border border-white/10 rounded-2xl py-4 pl-14 text-sm text-white outline-none focus:border-amber-500/50"
          onChange={e => setSearchQuery(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Serviços */}
        <div className="space-y-2">
          <h4 className="text-[9px] font-black uppercase tracking-widest pl-2 text-amber-500/50">
            Serviços
          </h4>
          <div className="space-y-1.5 max-h-[300px] overflow-y-auto custom-scrollbar">
            {services
              .filter(s => s.name.toLowerCase().includes(searchQuery.toLowerCase()))
              .map(s => {
                const price = s.price || 0;
                const isCombo = activePkg && isItemInActivePackage(s.name);
                const isSubscriberService = isSubscriber && activeSubscription && activeSubscription.remaining > 0;

                return (
                  <button
                    key={s.id}
                    onClick={() => addItem(s, 'servico')}
                    className={`w-full flex justify-between p-4 border border-white/5 rounded-2xl transition-all group text-left
                      ${isSubscriberService
                        ? 'bg-purple-500/10 hover:bg-purple-500 hover:text-white'
                        : 'bg-amber-500/5 hover:bg-amber-500 hover:text-black'
                      }`}
                  >
                    <div>
                      <p className="text-[10px] uppercase font-black italic">{s.name}</p>
                      {isSubscriberService && (
                        <span className="text-[7px] font-black uppercase bg-purple-500/30 px-1 rounded mt-1 inline-block text-purple-300">
                          GRÁTIS - ASSINANTE ({activeSubscription.remaining} restantes)
                        </span>
                      )}
                      {isCombo && !isSubscriberService && (
                        <span className="text-[7px] font-black uppercase bg-black/20 px-1 rounded mt-1 inline-block">
                          {Number(activePkg.used_credits) === 0
                            ? "1º Uso do Combo"
                            : "Abatendo do Combo"}
                        </span>
                      )}
                    </div>
                    <span className={`font-black italic text-[10px] ${isSubscriberService ? 'text-purple-400 line-through' : ''
                      }`}>
                      {isSubscriberService ? 'R$ 0,00' : `R$ ${Number(price).toFixed(2)}`}
                    </span>
                  </button>
                );
              })}
          </div>
        </div>

        {/* Produtos */}
        <div className="space-y-2">
          <h4 className="text-[9px] font-black uppercase tracking-widest pl-2 text-blue-400/50">
            Produtos
          </h4>
          <div className="space-y-1.5 max-h-[300px] overflow-y-auto custom-scrollbar">
            {localInventory
              .filter(p => p.name.toLowerCase().includes(searchQuery.toLowerCase()))
              .map(p => (
                <button
                  key={p.id}
                  onClick={() => addItem(p, 'produto')}
                  className="w-full flex justify-between p-4 bg-blue-500/5 border border-white/5 rounded-2xl hover:bg-blue-600 hover:text-white transition-all text-left"
                >
                  <div className="flex-1">
                    <p className="text-[14px] uppercase font-black italic">{p.name}</p>
                    <p className="text-[10px] uppercase font-black italic">
                      Estoque: {p.current_stock}
                    </p>
                  </div>
                  <span className="font-black italic text-[10px]">
                    R$ {Number(p.price_sell).toFixed(2)}
                  </span>
                </button>
              ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CatalogPicker;
