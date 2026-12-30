// Logo da barbearia: fica no bucket público shop-logos, na pasta <barbershop_id>/.
// O banco guarda só o caminho (barbershops.logo_path); a URL pública é montada aqui.
import { supabase } from './supabase';

const BUCKET = 'shop-logos';
const OUTPUT_SIZE = 512;
const MAX_INPUT_BYTES = 10 * 1024 * 1024;

export function shopLogoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

/**
 * Deixa qualquer imagem num quadrado de 512px com fundo transparente, sem cortar a logo,
 * e converte para WebP (ou PNG, se o navegador não gerar WebP). O arquivo final fica pequeno.
 */
export async function prepareLogo(file: File): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('Escolha um arquivo de imagem (PNG, JPG ou WebP).');
  if (file.size > MAX_INPUT_BYTES) throw new Error('A imagem passa de 10 MB. Escolha uma menor.');

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Não foi possível abrir essa imagem. Tente outro arquivo.'));
      el.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Seu navegador não conseguiu preparar a imagem.');

    const scale = Math.min(OUTPUT_SIZE / img.naturalWidth, OUTPUT_SIZE / img.naturalHeight);
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (OUTPUT_SIZE - w) / 2, (OUTPUT_SIZE - h) / 2, w, h);

    const toBlob = (type: string) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));
    const webp = await toBlob('image/webp');
    if (webp && webp.type === 'image/webp') return webp;
    const png = await toBlob('image/png');
    if (!png) throw new Error('Seu navegador não conseguiu preparar a imagem.');
    return png;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Envia a logo, grava o caminho na barbearia e apaga a anterior. */
export async function uploadShopLogo(barbershopId: string, blob: Blob, oldPath: string | null): Promise<string> {
  const ext = blob.type === 'image/webp' ? 'webp' : 'png';
  const path = `${barbershopId}/logo-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, { contentType: blob.type, cacheControl: '31536000', upsert: false });
  if (uploadError) throw new Error('Não foi possível enviar a logo. Tente de novo.');

  const { error: updateError } = await supabase
    .from('barbershops')
    .update({ logo_path: path, logo_prompt_dismissed_at: new Date().toISOString() })
    .eq('id', barbershopId);
  if (updateError) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw new Error('A logo foi enviada, mas não foi possível salvá-la na barbearia. Tente de novo.');
  }

  if (oldPath && oldPath !== path) await supabase.storage.from(BUCKET).remove([oldPath]);
  return path;
}

export async function removeShopLogo(barbershopId: string, oldPath: string | null): Promise<void> {
  const { error } = await supabase.from('barbershops').update({ logo_path: null }).eq('id', barbershopId);
  if (error) throw new Error('Não foi possível remover a logo. Tente de novo.');
  if (oldPath) await supabase.storage.from(BUCKET).remove([oldPath]);
}

/** Ícone de "Adicionar à Tela de Início" do iPhone: a logo da barbearia, ou o padrão se não houver. */
export function setTouchIcon(path: string | null | undefined): void {
  const link = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (!link) return;
  const href = shopLogoUrl(path) ?? '/apple-touch-icon.png';
  if (link.getAttribute('href') !== href) link.setAttribute('href', href);
}

/** "Agora não" no aviso da logo: não pergunta de novo. */
export async function dismissLogoPrompt(barbershopId: string): Promise<void> {
  await supabase
    .from('barbershops')
    .update({ logo_prompt_dismissed_at: new Date().toISOString() })
    .eq('id', barbershopId);
}
