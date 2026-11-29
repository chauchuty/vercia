export const NOTICE_TITLE_MIN = 3;
export const NOTICE_TITLE_MAX = 160;
export const NOTICE_BODY_MAX = 5000;
export const NOTICE_MESSAGE_MAX = 2000;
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
