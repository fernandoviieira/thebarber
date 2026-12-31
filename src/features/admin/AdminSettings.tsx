import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth';
import LogoUploader from './LogoUploader';
import {
  Plus,
  Trash2,
  Clock,
  X,
  UserPlus,
  DollarSign,
  Tag,
  Briefcase,
  Edit3,
  Power,
  AlertTriangle,
  Save,
  Loader2,
  ChevronDown,
  BellRing,
  CalendarX,
  Image as ImageIcon,
  QrCode
} from 'lucide-react';
import PixSettings from './PixSettings';

interface AdminSettingsProps {
  barbershopId: string | null;
}

const AdminSettings: React.FC<AdminSettingsProps> = ({ barbershopId }) => {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<'equipe' | 'servicos' | 'unidade'>('equipe');
  const [barbers, setBarbers] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [isAddingBarber, setIsAddingBarber] = useState(false);
  const [isAddingService, setIsAddingService] = useState(false);
  const [editingBarber, setEditingBarber] = useState<any>(null);
  const [editingService, setEditingService] = useState<any>(null);
  const [isMobile, setIsMobile] = useState(false);
  const [expandedBarber, setExpandedBarber] = useState<string | null>(null);
  const [expandedService, setExpandedService] = useState<string | null>(null);

  const initialWorkDays = {
    "1": { active: true, start: '09:00', end: '19:00' },
    "2": { active: true, start: '09:00', end: '19:00' },
    "3": { active: true, start: '09:00', end: '19:00' },
    "4": { active: true, start: '09:00', end: '19:00' },
    "5": { active: true, start: '09:00', end: '19:00' },
    "6": { active: true, start: '09:00', end: '19:00' },
    "0": { active: false, start: '09:00', end: '19:00' },
  };

  const [newBarber, setNewBarber] = useState({ name: '', specialties: '', commission_rate: 0, work_days: initialWorkDays });
  const [newService, setNewService] = useState({ name: '', price: '', duration: '30' });

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  useEffect(() => {
    if (barbershopId) fetchData();
  }, [barbershopId]);

  async function fetchData() {
    setLoading(true);
    const [barbersRes, servicesRes, settingsRes] = await Promise.all([
      supabase.from('barbers').select('*').eq('barbershop_id', barbershopId).order('name'),
      supabase.from('services').select('*').eq('barbershop_id', barbershopId).order('name'),
      supabase.from('barbershop_settings').select('*').eq('barbershop_id', barbershopId).maybeSingle()
    ]);

    if (barbersRes.data) setBarbers(barbersRes.data);
    if (servicesRes.data) setServices(servicesRes.data);

    if (settingsRes.data) {
      setSettings(settingsRes.data);
    } else {
      setSettings({
        is_closed: false,
        opening_time: '08:00',
        closing_time: '20:00',
        fee_dinheiro: 0,
        fee_pix: 0,
        fee_debito: 1.99,
        fee_credito: 4.99,
        reminder_hours: 2,
        min_cancel_hours: 0
      });
    }
    setLoading(false);
  }

  async function saveGlobalSettings() {
    setIsSaving(true);
    setSaveMsg(null);
    const { error } = await supabase
      .from('barbershop_settings')
      .upsert({
        barbershop_id: barbershopId,
        is_closed: settings.is_closed,
        opening_time: settings.opening_time,
        closing_time: settings.closing_time,
        fee_dinheiro: parseFloat(settings.fee_dinheiro) || 0,
        fee_pix: parseFloat(settings.fee_pix) || 0,
        fee_debito: parseFloat(settings.fee_debito) || 0,
        fee_credito: parseFloat(settings.fee_credito) || 0,
        reminder_hours: Number(settings.reminder_hours ?? 2),
        min_cancel_hours: Number(settings.min_cancel_hours ?? 0)
      });

    setSaveMsg(error ? 'Erro ao salvar configurações.' : 'Configurações atualizadas com sucesso!');
    setIsSaving(false);
    setTimeout(() => setSaveMsg(null), 3000);
  }

  async function fetchBarbers() {
    const { data } = await supabase.from('barbers').select('*').eq('barbershop_id', barbershopId);
    if (data) setBarbers(data);
  }

  async function fetchServices() {
    const { data } = await supabase.from('services').select('*').eq('barbershop_id', barbershopId);
    if (data) setServices(data);
  }

  async function handleAddBarber() {
    const payload = { ...newBarber, barbershop_id: barbershopId, specialties: [], rating: 5, photo: `https://ui-avatars.com/api/?name=${newBarber.name}&background=f59e0b` };
    await supabase.from('barbers').insert([payload]);
    setIsAddingBarber(false);
    fetchBarbers();
  }

  async function handleUpdateBarber() {
    await supabase.from('barbers').update(editingBarber).eq('id', editingBarber.id);
    setEditingBarber(null);
    fetchBarbers();
  }

  async function handleAddService() {
    const { error } = await supabase.from('services').insert([{ name: newService.name, price: parseFloat(newService.price), duration: `${newService.duration} min`, barbershop_id: barbershopId }]);
    if (!error) { setIsAddingService(false); setNewService({ name: '', price: '', duration: '30' }); fetchServices(); }
  }

  async function handleUpdateService() {
    const payload = {
      name: editingService.name,
      price: parseFloat(editingService.price),
      duration: editingService.duration.toString().includes('min') ? editingService.duration : `${editingService.duration} min`
    };
    await supabase.from('services').update(payload).eq('id', editingService.id);
    setEditingService(null);
    fetchServices();
  }

  async function deleteBarber(id: string) {
    await supabase.from('barbers').delete().eq('id', id);
    fetchBarbers();
  }

  async function deleteService(id: string) {
    await supabase.from('services').delete().eq('id', id);
    fetchServices();
  }

  if (loading) return <div className="h-screen flex items-center justify-center bg-zinc-950 text-amber-500 font-semibold animate-pulse text-xs md:text-base">Carregando...</div>;

  return (
    <div className="text-zinc-400 pb-20 relative">
      <div className="max-w-5xl mx-auto">

        {/* TABS - Mobile: Dropdown, Desktop: Buttons */}
        {isMobile ? (
          <div className="mb-6">
            <select
              value={activeTab}
              onChange={(e) => setActiveTab(e.target.value as any)}
              className="w-full bg-zinc-900 border border-zinc-800 rounded-2xl px-4 py-3 text-white font-semibold text-xs outline-none"
            >
              <option value="equipe">👥 Equipe</option>
              <option value="servicos">💼 Serviços</option>
              <option value="unidade">⚙️ Unidade</option>
            </select>
          </div>
        ) : (
          <div className="flex gap-2 mb-12 bg-zinc-900/50 p-1.5 rounded-2xl border border-zinc-800 w-full md:w-fit mx-auto md:mx-0 backdrop-blur-md">
            <TabBtn active={activeTab === 'equipe'} label="Equipe" onClick={() => setActiveTab('equipe')} />
            <TabBtn active={activeTab === 'servicos'} label="Serviços" onClick={() => setActiveTab('servicos')} />
            <TabBtn active={activeTab === 'unidade'} label="Unidade" onClick={() => setActiveTab('unidade')} />
          </div>
        )}

        {/* EQUIPE */}
        {activeTab === 'equipe' && (
          <section className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <HeaderSection
              title="Gestão de Equipe"
              subtitle="Membros e Comissões"
              actionLabel={isMobile ? "Novo" : "Novo Barbeiro"}
              onAction={() => setIsAddingBarber(true)}
              icon={<UserPlus size={isMobile ? 16 : 18} />}
              isMobile={isMobile}
            />

            {isMobile ? (
              <div className="space-y-3">
                {barbers.map(b => (
                  <div key={b.id} className="bg-zinc-900/40 border border-zinc-800 rounded-2xl overflow-hidden">
                    <button
                      onClick={() => setExpandedBarber(expandedBarber === b.id ? null : b.id)}
                      className="w-full p-4 flex items-center justify-between text-left"
                    >
                      <div className="flex-1">
                        <h4 className="text-white font-semibold text-sm">{b.name}</h4>
                        <p className="text-amber-500 text-xs font-bold mt-1">Comissão: {b.commission_rate}%</p>
                      </div>
                      <ChevronDown
                        size={18}
                        className={`text-zinc-500 transition-transform ${expandedBarber === b.id ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {expandedBarber === b.id && (
                      <div className="px-4 pb-4 pt-2 border-t border-zinc-800 space-y-2">
                        <button
                          onClick={() => setEditingBarber(b)}
                          className="w-full bg-amber-500/10 text-amber-500 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
                        >
                          <Edit3 size={14} /> Editar
                        </button>
                        <button
                          onClick={() => deleteBarber(b.id)}
                          className="w-full bg-red-500/10 text-red-500 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
                        >
                          <Trash2 size={14} /> Remover
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-zinc-900/40 border border-zinc-800 rounded-3xl overflow-hidden">
                <table className="w-full text-left text-xs font-semibold">
                  <thead className="bg-zinc-950/50 text-zinc-600">
                    <tr><th className="p-6">Nome</th><th className="p-6 text-center">Comissão</th><th className="p-6 text-right">Ações</th></tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/50">
                    {barbers.map(b => (
                      <tr key={b.id} className="text-white hover:bg-white/5 transition-colors">
                        <td className="p-6 font-semibold">{b.name}</td>
                        <td className="p-6 text-center text-amber-500">{b.commission_rate}%</td>
                        <td className="p-6 text-right">
                          <div className="flex justify-end gap-4">
                            <button onClick={() => setEditingBarber(b)} className="hover:text-amber-500 transition-colors"><Edit3 size={18} /></button>
                            <button onClick={() => deleteBarber(b.id)} className="hover:text-red-500 transition-colors"><Trash2 size={18} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* SERVIÇOS */}
        {activeTab === 'servicos' && (
          <section className="animate-in fade-in slide-in-from-bottom-4 duration-500">
            <HeaderSection
              title="Catálogo de Serviços"
              subtitle="Menu e Valores"
              actionLabel={isMobile ? "Novo" : "Novo Serviço"}
              onAction={() => setIsAddingService(true)}
              icon={<Plus size={isMobile ? 16 : 18} />}
              isMobile={isMobile}
            />

            {isMobile ? (
              <div className="space-y-3">
                {services.map(s => (
                  <div key={s.id} className="bg-zinc-900/40 border border-zinc-800 rounded-2xl overflow-hidden">
                    <button
                      onClick={() => setExpandedService(expandedService === s.id ? null : s.id)}
                      className="w-full p-4 flex items-center justify-between text-left"
                    >
                      <div className="flex-1">
                        <h4 className="text-white font-semibold text-sm">{s.name}</h4>
                        <div className="flex items-center gap-3 mt-2">
                          <span className="text-emerald-500 text-xs font-bold">R$ {s.price?.toFixed(2)}</span>
                          <span className="text-zinc-500 text-xs">•</span>
                          <span className="text-zinc-500 text-xs">{s.duration}</span>
                        </div>
                      </div>
                      <ChevronDown
                        size={18}
                        className={`text-zinc-500 transition-transform ${expandedService === s.id ? 'rotate-180' : ''}`}
                      />
                    </button>

                    {expandedService === s.id && (
                      <div className="px-4 pb-4 pt-2 border-t border-zinc-800 space-y-2">
                        <button
                          onClick={() => setEditingService(s)}
                          className="w-full bg-amber-500/10 text-amber-500 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
                        >
                          <Edit3 size={14} /> Editar
                        </button>
                        <button
                          onClick={() => deleteService(s.id)}
                          className="w-full bg-red-500/10 text-red-500 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-2"
                        >
                          <Trash2 size={14} /> Remover
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="bg-zinc-900/40 border border-zinc-800 rounded-3xl overflow-hidden">
                <table className="w-full text-left text-xs font-semibold">
                  <thead className="bg-zinc-950/50 text-zinc-600">
                    <tr><th className="p-6">Serviço</th><th className="p-6">Duração</th><th className="p-6">Preço</th><th className="p-6 text-right">Ações</th></tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/50">
                    {services.map(s => (
                      <tr key={s.id} className="text-white hover:bg-white/5 transition-colors">
                        <td className="p-6 font-semibold">{s.name}</td>
                        <td className="p-6 text-zinc-500">{s.duration}</td>
                        <td className="p-6 text-emerald-500">R$ {s.price?.toFixed(2)}</td>
                        <td className="p-6 text-right">
                          <div className="flex justify-end gap-4">
                            <button onClick={() => setEditingService(s)} className="hover:text-amber-500 transition-colors"><Edit3 size={18} /></button>
                            <button onClick={() => deleteService(s.id)} className="hover:text-red-500 transition-colors"><Trash2 size={18} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* UNIDADE */}
        {activeTab === 'unidade' && settings && (
          <section className="animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-2xl mx-auto">
            <div className="text-center mb-8 md:mb-12">
              <h2 className="text-2xl md:text-4xl font-semibold text-white tracking-tight">
                Configuração <span className="text-amber-500">Global</span>
              </h2>
              <p className="text-zinc-500 text-xs md:text-xs font-semibold uppercase tracking-wide mt-2">
                Controle total do estabelecimento
              </p>
            </div>

            <div className="space-y-4 md:space-y-6">
              {/* LOGO */}
              {barbershopId && (
                <div className="bg-zinc-900 border border-zinc-800 rounded-2xl md:rounded-3xl p-4 md:p-8">
                  <div className="flex items-center gap-2 md:gap-3 mb-4 md:mb-6 text-amber-500">
                    <ImageIcon size={isMobile ? 16 : 20} />
                    <h4 className="text-xs md:text-xs font-semibold text-white">
                      Logo da barbearia
                    </h4>
                  </div>
                  <LogoUploader
                    barbershopId={barbershopId}
                    shopName={profile?.shop?.name ?? ''}
                    logoPath={profile?.shop?.logo_path ?? null}
                  />
                </div>
              )}

              {/* PIX NO AGENDAMENTO */}
              {barbershopId && (
                <div id="pix" className="bg-zinc-900 border border-zinc-800 rounded-2xl md:rounded-3xl p-4 md:p-8">
                  <div className="flex items-center gap-2 md:gap-3 mb-4 md:mb-6 text-amber-500">
                    <QrCode size={isMobile ? 16 : 20} />
                    <h4 className="text-xs md:text-xs font-semibold text-white">
                      Pix no agendamento
                    </h4>
                  </div>
                  <PixSettings barbershopId={barbershopId} shopName={profile?.shop?.name ?? ''} />
                </div>
              )}

              {/* HORÁRIOS */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl md:rounded-3xl p-4 md:p-8">
                <div className="flex items-center gap-2 md:gap-3 mb-4 md:mb-8 text-amber-500">
                  <Clock size={isMobile ? 16 : 20} />
                  <h4 className="text-xs md:text-xs font-semibold text-white">
                    Horário de Funcionamento
                  </h4>
                </div>
                <div className="grid grid-cols-2 gap-3 md:gap-6">
                  <TimeInput label="Abertura" value={settings.opening_time} onChange={val => setSettings({ ...settings, opening_time: val })} isMobile={isMobile} />
                  <TimeInput label="Fechamento" value={settings.closing_time} onChange={val => setSettings({ ...settings, closing_time: val })} isMobile={isMobile} />
                </div>
              </div>

              {/* AVISOS E CANCELAMENTO */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl md:rounded-3xl p-4 md:p-8">
                <div className="flex items-center gap-2 md:gap-3 mb-4 md:mb-8 text-amber-500">
                  <BellRing size={isMobile ? 16 : 20} />
                  <h4 className="text-xs md:text-xs font-semibold text-white">
                    Lembrete e Cancelamento
                  </h4>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-6">
                  <SelectInput
                    icon={<BellRing size={isMobile ? 14 : 16} className="text-amber-500" />}
                    label="Lembrete no WhatsApp"
                    value={settings.reminder_hours ?? 2}
                    onChange={val => setSettings({ ...settings, reminder_hours: val })}
                    options={REMINDER_OPTIONS}
                  />
                  <SelectInput
                    icon={<CalendarX size={isMobile ? 14 : 16} className="text-amber-500" />}
                    label="Cliente pode cancelar até"
                    value={settings.min_cancel_hours ?? 0}
                    onChange={val => setSettings({ ...settings, min_cancel_hours: val })}
                    options={CANCEL_OPTIONS}
                  />
                </div>
                <p className="text-xs md:text-xs font-bold uppercase tracking-wide text-zinc-500 mt-4">
                  Depois do prazo, o cliente só consegue cancelar falando com a barbearia.
                </p>
              </div>

              {/* TAXAS DE MÁQUINA */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-2xl md:rounded-3xl p-4 md:p-8">
                <div className="flex items-center gap-2 md:gap-3 mb-4 md:mb-8 text-amber-500">
                  <DollarSign size={isMobile ? 16 : 20} />
                  <h4 className="text-xs md:text-xs font-semibold text-white">
                    Taxas Operacionais (%)
                  </h4>
                </div>
                <div className="grid grid-cols-2 gap-3 md:gap-4">
                  <FeeInput label="Pix" value={settings.fee_pix} onChange={val => setSettings({ ...settings, fee_pix: val })} isMobile={isMobile} />
                  <FeeInput label="Débito" value={settings.fee_debito} onChange={val => setSettings({ ...settings, fee_debito: val })} isMobile={isMobile} />
                  <FeeInput label="Crédito" value={settings.fee_credito} onChange={val => setSettings({ ...settings, fee_credito: val })} isMobile={isMobile} />
                  <FeeInput label="Dinheiro" value={settings.fee_dinheiro} onChange={val => setSettings({ ...settings, fee_dinheiro: val })} isMobile={isMobile} />
                </div>
              </div>

              {/* FECHAMENTO DE EMERGÊNCIA */}
              <div className={`p-4 md:p-8 rounded-2xl md:rounded-3xl border transition-all duration-500 ${settings.is_closed ? 'bg-red-500 border-red-400' : 'bg-zinc-900 border-zinc-800'}`}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 md:gap-4 flex-1">
                    <div className={`p-3 md:p-4 rounded-xl md:rounded-2xl ${settings.is_closed ? 'bg-black/20 text-white' : 'bg-red-500/10 text-red-500'}`}>
                      <Power size={isMobile ? 18 : 24} />
                    </div>
                    <div className="flex-1">
                      <h4 className={`text-xs md:text-sm font-semibold tracking-tight ${settings.is_closed ? 'text-white' : 'text-zinc-200'}`}>
                        {settings.is_closed ? 'LOJA FECHADA' : 'EMERGÊNCIA'}
                      </h4>
                      <p className={`text-xs md:text-xs font-bold uppercase tracking-wide mt-1 ${settings.is_closed ? 'text-white/60' : 'text-zinc-500'} hidden md:block`}>
                        Travar agendamentos online
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => setSettings({ ...settings, is_closed: !settings.is_closed })}
                    className={`w-12 md:w-14 h-7 md:h-8 rounded-full relative transition-all flex-shrink-0 ${settings.is_closed ? 'bg-white' : 'bg-zinc-700'}`}
                  >
                    <div className={`absolute top-1 w-5 md:w-6 h-5 md:h-6 rounded-full transition-all ${settings.is_closed ? 'left-6 md:left-7 bg-red-500 shadow-lg' : 'left-1 bg-zinc-400'}`} />
                  </button>
                </div>

                {settings.is_closed && (
                  <div className="mt-4 md:mt-6 p-3 md:p-4 bg-black/20 rounded-xl md:rounded-2xl flex items-center gap-2 md:gap-3 text-white border border-white/10 animate-pulse">
                    <AlertTriangle size={isMobile ? 14 : 18} />
                    <span className="text-xs md:text-xs font-semibold">
                      Agendamentos bloqueados
                    </span>
                  </div>
                )}
              </div>

              {saveMsg && (
                <p className={`text-xs text-center font-bold py-2 ${saveMsg.includes('Erro') ? 'text-red-400' : 'text-green-400'}`}>
                  {saveMsg}
                </p>
              )}
              <button
                onClick={saveGlobalSettings}
                disabled={isSaving}
                className="w-full bg-amber-500 text-black font-semibold py-4 md:py-6 rounded-2xl md:rounded-3xl mt-4 flex items-center justify-center gap-2 md:gap-3 shadow-xl shadow-amber-500/20 hover:scale-[1.02] active:scale-95 transition-all text-xs md:text-xs"
              >
                {isSaving ? <Loader2 className="animate-spin" size={isMobile ? 16 : 20} /> : <><Save size={isMobile ? 16 : 20} /> Salvar Configurações</>}
              </button>
            </div>
          </section>
        )}

        {/* MODAIS */}
        {isAddingBarber && <BarberModal title="Novo Talento" data={newBarber} setData={setNewBarber} onSave={handleAddBarber} onClose={() => setIsAddingBarber(false)} isMobile={isMobile} />}
        {editingBarber && <BarberModal title="Editar Perfil" data={editingBarber} setData={setEditingBarber} onSave={handleUpdateBarber} onClose={() => setEditingBarber(null)} isMobile={isMobile} />}
        {isAddingService && <ServiceModal title="Novo Serviço" data={newService} setData={setNewService} onSave={handleAddService} onClose={() => setIsAddingService(false)} isMobile={isMobile} />}
        {editingService && <ServiceModal title="Editar Serviço" data={editingService} setData={setEditingService} onSave={handleUpdateService} onClose={() => setEditingService(null)} isMobile={isMobile} />}
      </div>
    </div>
  );
};

const TabBtn = ({ active, label, onClick }: any) => (
  <button onClick={onClick} className={`px-6 md:px-10 py-3 md:py-4 rounded-xl font-semibold uppercase tracking-wide text-xs md:text-xs transition-all duration-300 ${active ? 'bg-amber-500 text-black shadow-lg shadow-amber-500/30' : 'text-zinc-600 hover:text-white'}`}>
    {label}
  </button>
);

const HeaderSection = ({ title, subtitle, actionLabel, onAction, icon }: any) => (
  <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 md:gap-4 mb-6 md:mb-10">
    <div className="space-y-1">
      <h2 className="text-2xl md:text-4xl font-semibold text-white tracking-tight">{title}</h2>
      <p className="text-zinc-600 text-xs md:text-xs font-bold uppercase tracking-wide">{subtitle}</p>
    </div>
    <button onClick={onAction} className="w-full md:w-auto group bg-amber-500 hover:bg-amber-400 text-black px-6 md:px-8 py-3 md:py-4 rounded-xl md:rounded-2xl font-semibold flex items-center justify-center gap-2 md:gap-3 transition-all shadow-xl shadow-amber-500/10 text-xs md:text-xs">
      {icon} {actionLabel}
    </button>
  </div>
);

const TimeInput = ({ label, value, onChange, isMobile }: any) => (
  <div className="space-y-2">
    <label className="text-xs md:text-xs font-semibold text-zinc-600 uppercase tracking-wide ml-2">{label}</label>
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl md:rounded-2xl p-3 md:p-4 flex items-center gap-2 md:gap-3">
      <Clock size={isMobile ? 14 : 16} className="text-amber-500" />
      <input type="time" className="bg-transparent text-white text-xs md:text-sm font-semibold outline-none w-full" value={value} onChange={e => onChange(e.target.value)} />
    </div>
  </div>
);

const REMINDER_OPTIONS = [
  { value: 0, label: 'Desligado' },
  { value: 1, label: '1 hora antes' },
  { value: 2, label: '2 horas antes' },
  { value: 3, label: '3 horas antes' },
  { value: 6, label: '6 horas antes' },
  { value: 12, label: '12 horas antes' },
  { value: 24, label: '24 horas antes' },
];

const CANCEL_OPTIONS = [
  { value: 0, label: 'A qualquer momento' },
  { value: 1, label: '1 hora antes' },
  { value: 2, label: '2 horas antes' },
  { value: 3, label: '3 horas antes' },
  { value: 6, label: '6 horas antes' },
  { value: 12, label: '12 horas antes' },
  { value: 24, label: '24 horas antes' },
  { value: 48, label: '48 horas antes' },
];

const SelectInput = ({ icon, label, value, onChange, options }: {
  icon: React.ReactNode;
  label: string;
  value: number;
  onChange: (value: number) => void;
  options: { value: number; label: string }[];
}) => (
  <div className="space-y-2">
    <label className="text-xs md:text-xs font-semibold text-zinc-600 uppercase tracking-wide ml-2">{label}</label>
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl md:rounded-2xl p-3 md:p-4 flex items-center gap-2 md:gap-3">
      {icon}
      <select
        aria-label={label}
        className="bg-transparent text-white text-xs md:text-sm font-semibold outline-none w-full"
        value={value}
        onChange={e => onChange(Number(e.target.value))}
      >
        {options.map(o => <option key={o.value} value={o.value} className="bg-zinc-900">{o.label}</option>)}
      </select>
    </div>
  </div>
);

const FeeInput = ({ label, value, onChange }: any) => (
  <div className="space-y-2">
    <label className="text-xs md:text-xs font-semibold text-zinc-600 uppercase tracking-wide ml-2">{label}</label>
    <div className="bg-zinc-950 border border-zinc-800 rounded-xl md:rounded-2xl p-2 md:p-3 flex items-center gap-2">
      <span className="text-amber-500 font-semibold text-xs md:text-xs">%</span>
      <input type="number" step="0.01" className="bg-transparent text-white font-semibold outline-none w-full text-xs md:text-xs" value={value} onChange={e => onChange(e.target.value)} />
    </div>
  </div>
);

const BarberModal = ({ title, data, setData, onSave, onClose, isMobile }: any) => {
  const daysOfWeek = [
    { id: "1", label: 'Segunda' }, { id: "2", label: 'Terça' }, { id: "3", label: 'Quarta' },
    { id: "4", label: 'Quinta' }, { id: "5", label: 'Sexta' }, { id: "6", label: 'Sábado' }, { id: "0", label: 'Domingo' },
  ];

  const updateDayConfig = (dayId: string, key: string, value: any) => {
    const updatedWorkDays = {
      ...data.work_days,
      [dayId]: { ...data.work_days[dayId], [key]: value }
    };
    setData({ ...data, work_days: updatedWorkDays });
  };

  return (
    <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 md:p-4">
      <div className="bg-zinc-950 border border-white/10 p-5 md:p-8 rounded-2xl md:rounded-3xl w-full max-w-2xl relative shadow-3xl overflow-y-auto max-h-[90vh] custom-scrollbar">
        <button onClick={onClose} className="absolute top-5 md:top-8 right-5 md:right-8 text-zinc-500 hover:text-white transition-colors">
          <X size={isMobile ? 20 : 24} />
        </button>
        <h3 className="text-xl md:text-2xl font-semibold mb-6 md:mb-8 flex items-center gap-2 md:gap-3 text-white tracking-tight">
          <Briefcase size={isMobile ? 18 : 24} className="text-amber-500" /> {title}
        </h3>
        <div className="space-y-4 md:space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-6">
            <div className="space-y-2">
              <label className="text-xs md:text-xs font-semibold text-zinc-500 uppercase tracking-wide ml-2">Nome</label>
              <input type="text" className="w-full bg-zinc-950 border border-zinc-800 rounded-xl md:rounded-2xl p-3 md:p-4 text-white text-sm outline-none focus:border-amber-500 font-bold" value={data.name} onChange={e => setData({ ...data, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <label className="text-xs md:text-xs font-semibold text-zinc-500 uppercase tracking-wide ml-2">Comissão (%)</label>
              <input type="number" className="w-full bg-zinc-950 border border-zinc-800 rounded-xl md:rounded-2xl p-3 md:p-4 text-amber-500 text-sm font-semibold outline-none focus:border-amber-500" value={data.commission_rate} onChange={e => setData({ ...data, commission_rate: e.target.value })} />
            </div>
          </div>
          <div className="space-y-3 md:space-y-4">
            <h4 className="text-amber-500 text-xs md:text-xs font-semibold mb-3 md:mb-4">Escala Semanal</h4>
            <div className="space-y-2 md:space-y-3">
              {daysOfWeek.map((day) => {
                const config = data.work_days?.[day.id] || { active: false, start: '09:00', end: '19:00' };
                return (
                  <div key={day.id} className={`flex flex-col gap-3 p-3 md:p-4 rounded-xl md:rounded-2xl border transition-all ${config.active ? 'bg-zinc-800/50 border-amber-500/20 shadow-lg' : 'bg-black/20 border-zinc-800 opacity-40'}`}>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 md:gap-3">
                        <button onClick={() => updateDayConfig(day.id, 'active', !config.active)} className={`w-10 h-6 rounded-full relative transition-colors ${config.active ? 'bg-amber-500' : 'bg-zinc-700'}`}>
                          <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${config.active ? 'left-5' : 'left-1'}`} />
                        </button>
                        <span className={`text-xs md:text-xs font-semibold uppercase ${config.active ? 'text-white' : 'text-zinc-600'}`}>{day.label}</span>
                      </div>
                    </div>
                    {config.active && (
                      <div className="flex items-center gap-2 md:gap-4">
                        <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-lg md:rounded-xl px-2 md:px-3 py-2 flex-1">
                          <Clock size={isMobile ? 12 : 14} className="text-amber-500" />
                          <input type="time" className="bg-transparent text-white text-xs md:text-xs font-semibold outline-none w-full" value={config.start} onChange={(e) => updateDayConfig(day.id, 'start', e.target.value)} />
                        </div>
                        <span className="text-zinc-600 font-semibold text-xs md:text-xs uppercase">até</span>
                        <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-lg md:rounded-xl px-2 md:px-3 py-2 flex-1">
                          <Clock size={isMobile ? 12 : 14} className="text-amber-500" />
                          <input type="time" className="bg-transparent text-white text-xs md:text-xs font-semibold outline-none w-full" value={config.end} onChange={(e) => updateDayConfig(day.id, 'end', e.target.value)} />
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
          <button onClick={onSave} className="w-full bg-amber-500 text-black font-semibold py-4 md:py-5 rounded-2xl md:rounded-3xl mt-4 hover:bg-amber-400 transition-all text-xs md:text-xs">Confirmar</button>
        </div>
      </div>
    </div>
  );
};

const ServiceModal = ({ title, data, setData, onSave, onClose, isMobile }: any) => (
  <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 md:p-4">
    <div className="bg-zinc-950 border border-white/10 p-6 md:p-10 rounded-2xl md:rounded-3xl w-full max-w-md relative shadow-3xl">
      <button onClick={onClose} className="absolute top-6 md:top-8 right-6 md:right-8 text-zinc-500 hover:text-white transition-colors">
        <X size={isMobile ? 20 : 24} />
      </button>
      <h3 className="text-xl md:text-2xl font-semibold mb-6 md:mb-8 flex items-center gap-2 md:gap-3 text-white tracking-tight">
        <Tag size={isMobile ? 18 : 24} className="text-amber-500" /> {title}
      </h3>
      <div className="space-y-4 md:space-y-6">
        <div className="space-y-2">
          <label className="text-xs md:text-xs font-semibold text-zinc-500 uppercase tracking-wide ml-2">Serviço</label>
          <input type="text" className="w-full bg-zinc-950 border border-zinc-800 rounded-xl md:rounded-2xl p-3 md:p-4 text-white text-sm font-bold outline-none focus:border-amber-500" value={data.name} onChange={e => setData({ ...data, name: e.target.value })} />
        </div>
        <div className="grid grid-cols-2 gap-3 md:gap-4">
          <div className="space-y-2">
            <label className="text-xs md:text-xs font-semibold text-zinc-500 uppercase tracking-wide ml-2">Valor</label>
            <input type="number" className="w-full bg-zinc-950 border border-zinc-800 rounded-xl md:rounded-2xl p-3 md:p-4 text-emerald-500 text-sm font-semibold outline-none focus:border-amber-500" value={data.price} onChange={e => setData({ ...data, price: e.target.value })} />
          </div>
          <div className="space-y-2">
            <label className="text-xs md:text-xs font-semibold text-zinc-500 uppercase tracking-wide ml-2">Minutos</label>
            <input type="number" className="w-full bg-zinc-950 border border-zinc-800 rounded-xl md:rounded-2xl p-3 md:p-4 text-white text-sm font-bold outline-none focus:border-amber-500" value={data.duration?.toString().replace(/\D/g, '')} onChange={e => setData({ ...data, duration: e.target.value })} />
          </div>
        </div>
        <button onClick={onSave} className="w-full bg-amber-500 text-black font-semibold py-4 md:py-5 rounded-2xl md:rounded-3xl mt-4 hover:bg-amber-400 transition-all text-xs md:text-xs">Salvar</button>
      </div>
    </div>
  </div>
);

export default AdminSettings;
