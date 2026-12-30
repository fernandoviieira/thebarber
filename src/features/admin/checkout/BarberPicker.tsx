// Escolha do profissional da venda.
import React from 'react';

interface BarberPickerProps {
  barbers: Array<{ id: string; name: string }>;
  selectedBarber: string;
  setSelectedBarber: (name: string) => void;
}

const BarberPicker: React.FC<BarberPickerProps> = ({
  barbers,
  selectedBarber,
  setSelectedBarber,
}) => {
  return (
    <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
      {barbers.map(b => (
        <button
          key={b.id}
          onClick={() => setSelectedBarber(b.name)}
          className={`py-3 rounded-xl border text-xs font-semibold uppercase transition-all ${selectedBarber === b.name
            ? 'bg-amber-500 text-black border-amber-500 shadow-lg'
            : 'bg-white/5 border-white/10 text-slate-500'
            }`}
        >
          {b.name.split(' ')[0]}
        </button>
      ))}
    </div>
  );
};

export default BarberPicker;
