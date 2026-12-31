import { describe, expect, it } from 'vitest';
import { buildPixPayload, crc16, formatPixKey, guessPixKeyType, normalizePixKey, pixText } from './pix';

describe('buildPixPayload', () => {
  it('reproduz o exemplo do manual do BR Code do Banco Central', () => {
    expect(
      buildPixPayload({ key: '123e4567-e12b-12d1-a456-426655440000', name: 'Fulano de Tal', city: 'BRASILIA' }),
    ).toBe(
      '00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D',
    );
  });

  it('inclui o valor com duas casas e o identificador do pagamento', () => {
    const p = buildPixPayload({ key: '+5541999990000', name: 'Barbearia do Zé', city: 'São José dos Pinhais', amount: 22.5, txid: 'ab12-cd34' });
    expect(p).toContain('540522.50');
    expect(p).toContain('5915Barbearia do Ze');
    expect(p).toContain('6015Sao Jose dos Pi');
    expect(p).toContain('62120508ab12cd34');
    expect(p.slice(-4)).toBe(crc16(p.slice(0, -4)));
  });

  it('não coloca valor quando ele é zero ou vazio', () => {
    expect(buildPixPayload({ key: 'a@b.com', name: 'X', city: 'Y', amount: 0 })).not.toContain('5404');
  });
});

describe('normalizePixKey', () => {
  it('aceita celular com ou sem 55 e devolve no formato +55', () => {
    expect(normalizePixKey('phone', '(41) 99999-0000')).toEqual({ ok: true, key: '+5541999990000' });
    expect(normalizePixKey('phone', '+55 41 99999-0000')).toEqual({ ok: true, key: '+5541999990000' });
    expect(normalizePixKey('phone', '9999')).toMatchObject({ ok: false });
  });

  it('valida os dígitos de CPF e CNPJ', () => {
    expect(normalizePixKey('cpf', '529.982.247-25')).toEqual({ ok: true, key: '52998224725' });
    expect(normalizePixKey('cpf', '111.111.111-11')).toMatchObject({ ok: false });
    expect(normalizePixKey('cnpj', '11.222.333/0001-81')).toEqual({ ok: true, key: '11222333000181' });
    expect(normalizePixKey('cnpj', '11.222.333/0001-80')).toMatchObject({ ok: false });
  });

  it('valida e-mail e chave aleatória', () => {
    expect(normalizePixKey('email', ' Ze@Barbearia.com ')).toEqual({ ok: true, key: 'ze@barbearia.com' });
    expect(normalizePixKey('email', 'ze@')).toMatchObject({ ok: false });
    expect(normalizePixKey('random', '123E4567-E89B-12D3-A456-426614174000')).toEqual({ ok: true, key: '123e4567-e89b-12d3-a456-426614174000' });
  });
});

describe('ajudantes', () => {
  it('reconhece e formata chaves salvas', () => {
    expect(guessPixKeyType('+5541999990000')).toBe('phone');
    expect(guessPixKeyType('52998224725')).toBe('cpf');
    expect(guessPixKeyType('11222333000181')).toBe('cnpj');
    expect(formatPixKey('+5541999990000')).toBe('(41) 99999-0000');
    expect(formatPixKey('52998224725')).toBe('529.982.247-25');
  });

  it('tira acentos e símbolos do nome', () => {
    expect(pixText('Barbearia São João!', 25)).toBe('Barbearia Sao Joao');
  });
});
