// Pix "copia e cola" (BR Code estático do Banco Central) com a chave da barbearia.
// O app só monta o código; o dinheiro vai direto do cliente para a conta da barbearia.

export type PixKeyType = 'cpf' | 'cnpj' | 'phone' | 'email' | 'random';

export const PIX_KEY_TYPES: { value: PixKeyType; label: string; placeholder: string }[] = [
  { value: 'phone', label: 'Celular', placeholder: '(41) 99999-9999' },
  { value: 'cpf', label: 'CPF', placeholder: '000.000.000-00' },
  { value: 'cnpj', label: 'CNPJ', placeholder: '00.000.000/0000-00' },
  { value: 'email', label: 'E-mail', placeholder: 'voce@email.com' },
  { value: 'random', label: 'Chave aleatória', placeholder: '123e4567-e89b-12d3-a456-426614174000' },
];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validCpf(d: string): boolean {
  if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
  const calc = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

function validCnpj(d: string): boolean {
  if (!/^\d{14}$/.test(d) || /^(\d)\1{13}$/.test(d)) return false;
  const calc = (len: number) => {
    const weights = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const sum = weights.reduce((acc, w, i) => acc + w * Number(d[i]), 0);
    const r = sum % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

/** Converte a chave digitada para o formato que o Pix aceita. */
export function normalizePixKey(type: PixKeyType, raw: string): { ok: true; key: string } | { ok: false; error: string } {
  const value = raw.trim();
  const digits = value.replace(/\D/g, '');
  switch (type) {
    case 'cpf':
      return validCpf(digits) ? { ok: true, key: digits } : { ok: false, error: 'CPF inválido.' };
    case 'cnpj':
      return validCnpj(digits) ? { ok: true, key: digits } : { ok: false, error: 'CNPJ inválido.' };
    case 'phone': {
      const local = digits.startsWith('55') && digits.length >= 12 ? digits.slice(2) : digits;
      return /^\d{10,11}$/.test(local)
        ? { ok: true, key: `+55${local}` }
        : { ok: false, error: 'Celular inválido. Use DDD + número.' };
    }
    case 'email':
      return EMAIL_RE.test(value) && value.length <= 77
        ? { ok: true, key: value.toLowerCase() }
        : { ok: false, error: 'E-mail inválido.' };
    case 'random':
      return UUID_RE.test(value) ? { ok: true, key: value.toLowerCase() } : { ok: false, error: 'Chave aleatória inválida.' };
  }
}

/** Descobre o tipo de uma chave já salva (para preencher o formulário). */
export function guessPixKeyType(key: string | null | undefined): PixKeyType {
  if (!key) return 'phone';
  if (key.startsWith('+55')) return 'phone';
  if (key.includes('@')) return 'email';
  if (UUID_RE.test(key)) return 'random';
  if (/^\d{14}$/.test(key)) return 'cnpj';
  if (/^\d{11}$/.test(key)) return 'cpf';
  return 'random';
}

/** Mostra a chave salva de um jeito legível. */
export function formatPixKey(key: string): string {
  if (key.startsWith('+55')) {
    const d = key.slice(3);
    return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  if (/^\d{11}$/.test(key)) return `${key.slice(0, 3)}.${key.slice(3, 6)}.${key.slice(6, 9)}-${key.slice(9)}`;
  if (/^\d{14}$/.test(key)) return `${key.slice(0, 2)}.${key.slice(2, 5)}.${key.slice(5, 8)}/${key.slice(8, 12)}-${key.slice(12)}`;
  return key;
}

/** Nome e cidade no BR Code: sem acento e só caracteres simples. */
export function pixText(value: string, max: number): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 .\-&]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

const field = (id: string, value: string) => `${id}${String(value.length).padStart(2, '0')}${value}`;

export function crc16(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface PixPayloadInput {
  key: string;
  name: string;
  city: string;
  /** valor em reais; sem valor, o cliente digita no banco */
  amount?: number | null;
  /** identificador do pagamento (até 25 letras/números); "***" quando não há */
  txid?: string;
}

/** Monta o Pix copia e cola. */
export function buildPixPayload({ key, name, city, amount, txid }: PixPayloadInput): string {
  const account = field('00', 'br.gov.bcb.pix') + field('01', key);
  const reference = (txid || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  let payload =
    field('00', '01') +
    field('26', account) +
    field('52', '0000') +
    field('53', '986') +
    (amount && amount > 0 ? field('54', amount.toFixed(2)) : '') +
    field('58', 'BR') +
    field('59', pixText(name, 25) || 'RECEBEDOR') +
    field('60', pixText(city, 15) || 'BRASIL') +
    field('62', field('05', reference));
  payload += '6304';
  return payload + crc16(payload);
}
