// Dados de quem opera a plataforma, usados na Política de Privacidade e nos Termos de Uso.
// Preencha antes de publicar: enquanto houver campo entre colchetes, LEGAL_PENDING é true.

export const LEGAL = {
  brand: 'BarbersPro',
  /** Nome completo (pessoa física/MEI) ou razão social de quem opera a plataforma */
  operatorName: 'Fernando Leite Vieira',
  /** CNPJ (ou CPF, se ainda não houver empresa) */
  operatorDocument: 'CPF 073.374.179-77',
  /** E-mail para pedidos de privacidade (encarregado/DPO) e suporte */
  contactEmail: 'blindvendas@gmail.com',
  /** Cidade/UF do foro */
  forumCity: 'Piraquara/PR',
  updatedAt: '30 de dezembro de 2026',
  /** Gravado no cadastro (terms_version) para saber qual versão a pessoa aceitou */
  version: '2026-12-30',
} as const;

export const LEGAL_PENDING = Object.values(LEGAL).some((v) => v.startsWith('['));

/** WhatsApp do responsável pelo BarbersPro (botão da página inicial) */
export const SUPPORT_WHATSAPP_NUMBER = '5541984872862';
export const SUPPORT_WHATSAPP_URL =
  `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent('Olá, Fernando! Vi o site do BarbersPro e quero saber mais.')}`;
