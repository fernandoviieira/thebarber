import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui';
import ShopLogo from '@/components/ShopLogo';
import { useAuth } from '@/lib/auth';
import { confirmDialog } from '@/lib/dialog';
import { prepareLogo, removeShopLogo, uploadShopLogo } from '@/lib/shopLogo';

interface LogoUploaderProps {
  barbershopId: string;
  shopName: string;
  logoPath: string | null;
  /** chamado depois que uma logo nova foi salva */
  onSaved?: () => void;
}

/** Escolher, trocar ou remover a logo. Salva na hora, sem precisar do botão "Salvar" da página. */
const LogoUploader: React.FC<LogoUploaderProps> = ({ barbershopId, shopName, logoPath, onSaved }) => {
  const { reloadProfile } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'upload' | 'remove' | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const handleFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy('upload');
    setMessage(null);
    try {
      const blob = await prepareLogo(file);
      await uploadShopLogo(barbershopId, blob, logoPath);
      await reloadProfile();
      setMessage({ tone: 'ok', text: 'Logo salva. Ela já aparece no app para você e seus clientes.' });
      onSaved?.();
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Não foi possível salvar a logo.' });
    } finally {
      setBusy(null);
    }
  };

  const handleRemove = async () => {
    const ok = await confirmDialog('Remover a logo? No lugar dela volta a aparecer a tesoura padrão.', {
      confirmLabel: 'Remover',
    });
    if (!ok) return;
    setBusy('remove');
    setMessage(null);
    try {
      await removeShopLogo(barbershopId, logoPath);
      await reloadProfile();
      setMessage({ tone: 'ok', text: 'Logo removida.' });
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Não foi possível remover a logo.' });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-4">
      <ShopLogo path={logoPath} name={shopName} className="h-24 w-24 rounded-2xl border border-zinc-800" iconSize={36} />
      <div className="flex-1 space-y-3">
        <p className="text-sm text-zinc-400">
          PNG, JPG ou WebP. Logos quadradas ou com fundo transparente ficam melhores.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handleFile}
          />
          <Button onClick={() => inputRef.current?.click()} loading={busy === 'upload'} disabled={busy !== null}>
            {busy !== 'upload' && <ImagePlus size={16} />}
            {logoPath ? 'Trocar logo' : 'Enviar logo'}
          </Button>
          {logoPath && (
            <Button variant="ghost" onClick={handleRemove} loading={busy === 'remove'} disabled={busy !== null}>
              {busy !== 'remove' && <Trash2 size={16} />}
              Remover
            </Button>
          )}
        </div>
        {message && (
          <p role="status" className={`text-sm ${message.tone === 'ok' ? 'text-emerald-400' : 'text-red-400'}`}>
            {message.text}
          </p>
        )}
      </div>
    </div>
  );
};

export default LogoUploader;
