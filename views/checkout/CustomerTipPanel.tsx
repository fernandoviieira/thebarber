// Cliente (balcão ou VIP com plano/combo) e gorjeta da venda.
import React from 'react';
import { Crown, User, Trash2, UserPlus, Coins, Award } from 'lucide-react';
import type { ActiveSubscription, CustomerPackage } from '@/lib/checkout';

interface CustomerTipPanelProps {
  localCustomers: any[];
  selectedCustomer: any | null;
  setSelectedCustomer: (customer: any | null) => void;
  isVipMode: boolean;
  setIsVipMode: (vip: boolean) => void;
  onClearCustomer: () => void;
  isSubscriber: boolean;
  activeSubscription: ActiveSubscription | null;
  checkingSubscriber: boolean;
  activePkg: CustomerPackage | null;
  tip: number;
  setTip: React.Dispatch<React.SetStateAction<number>>;
}

const CustomerTipPanel: React.FC<CustomerTipPanelProps> = ({
  localCustomers,
  selectedCustomer,
  setSelectedCustomer,
  isVipMode,
  setIsVipMode,
  onClearCustomer,
  isSubscriber,
  activeSubscription,
  checkingSubscriber,
  activePkg,
  tip,
  setTip,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="bg-white/[0.03] border border-white/10 p-3 rounded-[2rem] flex flex-col justify-center">
        <div className="flex p-1 gap-1 mb-2">
          <button
            onClick={() => {
              setIsVipMode(false);
                  onClearCustomer();
            }}
            className={`flex-1 py-3 rounded-xl text-[9px] uppercase font-black transition-all ${!isVipMode
              ? 'bg-white text-black'
              : 'text-slate-500 hover:text-white'
              }`}
          >
            <UserPlus size={12} className="inline mr-1" /> Balcão
          </button>
          <button
            onClick={() => setIsVipMode(true)}
            className={`flex-1 py-3 rounded-xl text-[9px] uppercase font-black transition-all ${isVipMode
              ? 'bg-amber-500 text-black'
              : 'text-slate-500 hover:text-white'
              }`}
          >
            <Crown size={12} className="inline mr-1" /> Cliente VIP
          </button>
        </div>

        {isVipMode && (
          <div className="px-2">
            {!selectedCustomer ? (
              <select
                className="w-full bg-black/40 border border-white/10 rounded-xl py-3 px-4 text-xs font-bold outline-none italic text-white"
                onChange={(e) => {
                  const customer = localCustomers.find(c => c.id === e.target.value);
                  setSelectedCustomer(customer || null);
                }}
                value={''}
              >
                <option value="">Localizar Cliente...</option>
                {localCustomers.map(c => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            ) : (
              <div className="flex items-center justify-between bg-amber-500/10 p-3 rounded-xl border border-amber-500/20">
                <div className="flex items-center gap-3 truncate">
                  <div className={`p-1.5 rounded-lg shrink-0 ${isSubscriber ? 'bg-purple-500' : 'bg-amber-500'
                    }`}>
                    {isSubscriber ? (
                      <Award size={16} className="text-white" />
                    ) : (
                      <User size={16} className="text-black" />
                    )}
                  </div>
                  <div className="truncate leading-none">
                    <p className="text-[10px] font-black uppercase italic text-white truncate">
                      {selectedCustomer.name}
                    </p>
                    {checkingSubscriber && (
                      <p className="text-[7px] text-blue-400 font-black uppercase mt-1">
                        Verificando assinatura...
                      </p>
                    )}
                    {isSubscriber && activeSubscription && !checkingSubscriber && (
                      <p className="text-[7px] text-purple-400 font-black uppercase mt-1">
                        {activeSubscription.planName}: {activeSubscription.remaining} restantes
                      </p>
                    )}
                    {activePkg && !isSubscriber && (
                      <p className="text-[7px] text-amber-500 font-black uppercase mt-1">
                        Combo: {Number(activePkg.total_credits) - Number(activePkg.used_credits)} restantes
                      </p>
                    )}
                  </div>
                </div>
                <button
                  onClick={onClearCustomer}
                  className="p-1.5 text-slate-500 hover:text-red-500"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="bg-white/[0.03] border border-white/10 p-4 rounded-[2rem]">
        <div className="flex items-center justify-between mb-2">
          <label className="text-[9px] font-black text-green-500 uppercase italic flex items-center gap-2">
            <Coins size={14} /> Gorjeta (Caixinha)
          </label>
          <div className="flex gap-1">
            <button
              onClick={() => setTip(prev => prev + 5)}
              className="bg-green-500/10 text-green-500 text-[8px] px-2 py-1 rounded-md border border-green-500/20 hover:bg-green-500 hover:text-white"
            >
              +R$5
            </button>
            <button
              onClick={() => setTip(prev => prev + 10)}
              className="bg-green-500/10 text-green-500 text-[8px] px-2 py-1 rounded-md border border-green-500/20 hover:bg-green-500 hover:text-white"
            >
              +R$10
            </button>
            <button
              onClick={() => setTip(0)}
              className="bg-red-500/10 text-red-500 text-[8px] px-2 py-1 rounded-md border border-red-500/20 hover:bg-red-500 hover:text-white"
            >
              Limpar
            </button>
          </div>
        </div>
        <div className="flex items-center gap-3 bg-black/20 p-3 rounded-2xl border border-white/5">
          <input
            type="number"
            value={tip || ''}
            onChange={e => setTip(Number(e.target.value))}
            className="bg-transparent text-right w-full outline-none font-black text-white text-xl"
            placeholder="0.00"
          />
        </div>
      </div>
    </div>
  );
};

export default CustomerTipPanel;
