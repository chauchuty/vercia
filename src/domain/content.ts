export const NOTICE_TITLE_MIN = 3;
export const NOTICE_TITLE_MAX = 160;
export const NOTICE_BODY_MAX = 5000;
export const NOTICE_MESSAGE_MAX = 2000;
export const SCHEDULE_MAX_AHEAD_DAYS = 366;
export const CATEGORY_NAME_MIN = 2;
export const CATEGORY_NAME_MAX = 80;
export const INSTITUTION_ADDRESS_MAX = 200;

function singleLine(value: string) {
  return value.trim().replace(/\s+/g, ' ');
}

function multiline(value: string) {
  return value.replace(/\r\n?/g, '\n').trim();
}

/** Valida e normaliza o conteúdo de uma notificação. */
export function assertNoticeContent(title: string, body: string) {
  const cleanTitle = singleLine(title);
  const cleanBody = multiline(body);
  if (!cleanTitle) throw Error('Informe o título da notificação.');
  if (cleanTitle.length < NOTICE_TITLE_MIN || cleanTitle.length > NOTICE_TITLE_MAX)
    throw Error(
      `O título da notificação deve ter entre ${NOTICE_TITLE_MIN} e ${NOTICE_TITLE_MAX} caracteres.`,
    );
  if (!cleanBody) throw Error('Escreva a mensagem da notificação.');
  if (cleanBody.length > NOTICE_BODY_MAX)
    throw Error('A mensagem da notificação pode ter no máximo 5.000 caracteres.');
  return { title: cleanTitle, body: cleanBody };
}

/** Valida e normaliza o corpo de uma mensagem da conversa. */
export function assertNoticeMessage(body: string) {
  const cleanBody = multiline(body);
  if (!cleanBody || cleanBody.length > NOTICE_MESSAGE_MAX)
    throw Error('Escreva uma mensagem de até 2.000 caracteres.');
  return cleanBody;
}

/** Valida uma data de agendamento e devolve o instante em ISO. */
export function assertScheduledAt(value: string, now = new Date()) {
  const clean = value.trim();
  if (!clean) throw Error('Informe a data e a hora do agendamento.');
  const when = new Date(clean);
  if (Number.isNaN(when.getTime()))
    throw Error('Informe uma data e uma hora válidas para o agendamento.');
  if (when.getTime() <= now.getTime())
    throw Error('A data do agendamento precisa estar no futuro.');
  if (when.getTime() > now.getTime() + SCHEDULE_MAX_AHEAD_DAYS * 24 * 60 * 60 * 1000)
    throw Error('O agendamento pode ser feito com no máximo um ano de antecedência.');
  return when.toISOString();
}

/** Valida e normaliza o nome de uma categoria. */
export function assertCategoryName(name: string) {
  const cleanName = singleLine(name);
  if (!cleanName) throw Error('Informe o nome da categoria.');
  if (cleanName.length < CATEGORY_NAME_MIN || cleanName.length > CATEGORY_NAME_MAX)
    throw Error(
      `O nome da categoria deve ter entre ${CATEGORY_NAME_MIN} e ${CATEGORY_NAME_MAX} caracteres.`,
    );
  return cleanName;
}

/** Valida e normaliza o endereço opcional de uma instituição. */
export function assertInstitutionAddress(address: string) {
  const cleanAddress = singleLine(address);
  if (cleanAddress.length > INSTITUTION_ADDRESS_MAX)
    throw Error(`O endereço pode ter no máximo ${INSTITUTION_ADDRESS_MAX} caracteres.`);
  return cleanAddress;
}
