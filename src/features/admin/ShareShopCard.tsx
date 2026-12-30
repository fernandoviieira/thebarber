import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, MessageCircle, QrCode, X } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { shopLogoUrl } from '@/lib/shopLogo';

const shopUrl = (slug: string) => `${window.location.origin}/${slug}`;

/** Link da barbearia para o cliente: copiar, enviar pelo WhatsApp e QR Code para imprimir. */
const ShareShopCard: React.FC = () => {
  const { profile } = useAuth();
  const shop = profile?.shop;
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  if (!shop) return null;
  const url = shopUrl(shop.slug);
  const displayUrl = url.replace(/^https?:\/\//, '');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt('Copie o link:', url);
      return;
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const whatsappText = `Agora você agenda seu horário na ${shop.name} por aqui: ${url}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;

  return (
    <Card>
      <div className="flex flex-col lg:flex-row lg:items-center gap-4">
        <div className="flex-1 min-w-0 space-y-1">
          <h3 className="text-lg font-semibold text-white">Divulgue sua barbearia</h3>
          <p className="text-sm text-zinc-400">Mande este link para os clientes agendarem e instalarem o app.</p>
          <p className="text-sm font-medium text-amber-400 break-all">{displayUrl}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={copy} aria-live="polite">
            {copied ? <Check size={16} className="text-emerald-400" /> : <Copy size={16} />}
            {copied ? 'Copiado' : 'Copiar link'}
          </Button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center h-11 px-4 gap-2 rounded-xl text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-500 transition-colors"
          >
            <MessageCircle size={16} /> Enviar no WhatsApp
          </a>
          <Button onClick={() => setQrOpen(true)}>
            <QrCode size={16} /> QR Code
          </Button>
        </div>
      </div>
      {qrOpen && <QrModal url={url} displayUrl={displayUrl} shopName={shop.name} logoPath={shop.logo_path} onClose={() => setQrOpen(false)} />}
    </Card>
  );
};

/* ───────────── QR Code para imprimir ───────────── */

const CARD_W = 1240; // ~A6 em 300 dpi, proporção de cartaz
const CARD_H = 1748;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, startSize: number, weight: string, family: string) {
  let size = startSize;
  do {
    ctx.font = `${weight} ${size}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) break;
    size -= 4;
  } while (size > 28);
}

/** Cartaz branco: logo, nome, chamada, QR grande e o link escrito. Bom para imprimir em qualquer impressora. */
async function drawPoster(url: string, displayUrl: string, shopName: string, logoPath: string | null): Promise<string> {
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W;
  canvas.height = CARD_H;
  const ctx = canvas.getContext('2d')!;
  const display = "'Barlow Condensed', 'Barlow', sans-serif";
  const body = "'Barlow', sans-serif";

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  let y = 120;
  const logoUrl = shopLogoUrl(logoPath);
  // parâmetro extra evita reaproveitar do cache a cópia sem CORS usada no topo do app
  const logo = logoUrl ? await loadImage(`${logoUrl}?poster=1`) : null;
  if (logo) {
    const size = 220;
    ctx.drawImage(logo, (CARD_W - size) / 2, y, size, size);
    y += size + 90;
  } else {
    y += 60;
  }

  ctx.fillStyle = '#09090b';
  fitText(ctx, shopName.toUpperCase(), CARD_W - 160, 96, '700', display);
  ctx.fillText(shopName.toUpperCase(), CARD_W / 2, y);
  y += 80;

  ctx.fillStyle = '#52525b';
  ctx.font = `500 44px ${body}`;
  ctx.fillText('Aponte a câmera do celular para agendar', CARD_W / 2, y);
  y += 60;

  const qrSize = 760;
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, url, { width: qrSize, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#09090b', light: '#ffffff' } });
  ctx.drawImage(qrCanvas, (CARD_W - qrSize) / 2, y, qrSize, qrSize);
  y += qrSize + 80;

  ctx.fillStyle = '#09090b';
  fitText(ctx, displayUrl, CARD_W - 160, 48, '600', body);
  ctx.fillText(displayUrl, CARD_W / 2, y);

  ctx.fillStyle = '#d97706';
  ctx.fillRect(0, CARD_H - 24, CARD_W, 24);

  try {
    return canvas.toDataURL('image/png');
  } catch {
    // logo sem permissão de leitura (CORS): refaz sem ela
    return logoPath ? drawPoster(url, displayUrl, shopName, null) : Promise.reject(new Error('canvas'));
  }
}

const QrModal: React.FC<{ url: string; displayUrl: string; shopName: string; logoPath: string | null; onClose: () => void }> = ({
  url, displayUrl, shopName, logoPath, onClose,
}) => {
  const [poster, setPoster] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    drawPoster(url, displayUrl, shopName, logoPath)
      .then((data) => { if (!cancelled) setPoster(data); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [url, displayUrl, shopName, logoPath]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const fileName = `qrcode-${url.split('/').pop() || 'barbearia'}.png`;

  return (
    <div
      className="fixed inset-0 z-[900] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="qr-title"
        className="w-full max-w-sm max-h-[calc(100vh-2rem)] overflow-y-auto bg-zinc-950 border border-zinc-800 rounded-3xl p-5 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <h2 id="qr-title" className="text-xl font-semibold text-white">QR Code para o balcão</h2>
          <button onClick={onClose} aria-label="Fechar" className="p-2 -mr-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800">
            <X size={18} />
          </button>
        </div>
        <p className="text-sm text-zinc-400">Imprima e deixe no balcão ou no espelho. O cliente aponta a câmera e já cai na sua página.</p>
        <div className="rounded-2xl overflow-hidden bg-white aspect-[1240/1748] flex items-center justify-center">
          {poster
            ? <img src={poster} alt={`Cartaz com QR Code da ${shopName}`} className="w-full h-full object-contain" />
            : <p className="text-sm text-zinc-500 px-4 text-center">{failed ? 'Não foi possível gerar o QR Code.' : 'Gerando…'}</p>}
        </div>
        <a
          href={poster ?? undefined}
          download={fileName}
          aria-disabled={!poster}
          className={`w-full inline-flex items-center justify-center h-12 px-5 gap-2 rounded-xl text-base font-semibold transition-colors ${poster ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400' : 'bg-amber-500/40 text-zinc-950/60 pointer-events-none'}`}
        >
          <Download size={18} /> Baixar para imprimir
        </a>
      </div>
    </div>
  );
};

export default ShareShopCard;
