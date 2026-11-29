const EMAIL_LOCAL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i;
const EMAIL_DOMAIN =
  /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z]{2,}$/i;
const NAME_ALLOWED = /^[\p{L}\p{M}][\p{L}\p{M}'’.-]*(?: [\p{L}\p{M}][\p{L}\p{M}'’.-]*)*$/u;
const LETTERS = /\p{L}/gu;

/** Padrão para o atributo HTML `pattern` de campos de e-mail. */
export const EMAIL_PATTERN = '[A-Za-z0-9._%+\\x2D]+@[A-Za-z0-9.\\x2D]+\\.[A-Za-z]{2,}';

/** Padrão para o atributo HTML `pattern` de telefones brasileiros com DDD. */
export const PHONE_PATTERN = '\\(?[1-9]{2}\\)?\\s?(?:9[0-9]{4}|[2-5][0-9]{3})-?[0-9]{4}';

/** Padrão para o atributo HTML `pattern` de nomes. */
export const NAME_PATTERN = "[A-Za-zÀ-ÖØ-öø-ÿ'’.\\x2D ]{2,120}";

const VALID_DDDS = new Set([
  11, 12, 13, 14, 15, 16, 17, 18, 19, 21, 22, 24, 27, 28, 31, 32, 33, 34, 35, 37, 38, 41, 42, 43,
  44, 45, 46, 47, 48, 49, 51, 53, 54, 55, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 77,
  79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 91, 92, 93, 94, 95, 96, 97, 98, 99,
]);

export const normalizeEmail = (value: string) => value.trim().toLowerCase();

/**
 * Valida um e-mail de forma estrita: exige parte local, domínio e extensão
 * com pelo menos duas letras. Rejeita espaços, pontos duplicados e "a@b".
 */
export function isValidEmail(value: string) {
  const email = value.trim();
  if (!email || email.length > 254) return false;
  const at = email.lastIndexOf('@');
  if (at <= 0 || at !== email.indexOf('@')) return false;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (local.length > 64 || !EMAIL_LOCAL.test(local)) return false;
  return EMAIL_DOMAIN.test(domain);
}

/** Remove tudo que não for dígito e descarta o código do país (+55). */
export function phoneDigits(value: string) {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13))
    digits = digits.slice(2);
  return digits;
}

/**
 * Valida telefone brasileiro com DDD: fixo (10 dígitos, começando por 2–5)
 * ou celular (11 dígitos, começando por 9), com DDD existente.
 */
export function isValidPhone(value: string) {
  const digits = phoneDigits(value);
  if (digits.length !== 10 && digits.length !== 11) return false;
  if (!VALID_DDDS.has(Number(digits.slice(0, 2)))) return false;
  const subscriber = digits.slice(2);
  if (digits.length === 11) return /^9\d{8}$/.test(subscriber);
  return /^[2-5]\d{7}$/.test(subscriber);
}

/** Formata progressivamente um telefone brasileiro: (11) 91234-5678. */
export function formatPhone(value: string) {
  const digits = phoneDigits(value).slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  const ddd = digits.slice(0, 2);
  const rest = digits.slice(2);
  if (rest.length <= 4) return `(${ddd}) ${rest}`;
  if (rest.length <= 8) return `(${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`;
  return `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
}

/** Valida nomes com ao menos duas letras, permitindo acentos, espaços e hífens. */
export function isValidName(value: string) {
  const name = value.trim().replace(/\s+/g, ' ');
  if (name.length < 2 || name.length > 120) return false;
  if (!NAME_ALLOWED.test(name)) return false;
  return (name.match(LETTERS) || []).length >= 2;
}

export function assertValidEmail(value: string) {
  if (!isValidEmail(value)) throw Error('Informe um e-mail válido, como pessoa@exemplo.com.');
  return normalizeEmail(value);
}

export function assertValidPhone(value: string) {
  if (!isValidPhone(value))
    throw Error('Informe um telefone válido com DDD, como (11) 91234-5678.');
  return formatPhone(value);
}

export function assertValidName(value: string) {
  if (!isValidName(value))
    throw Error('Informe um nome válido com ao menos duas letras, sem números ou símbolos.');
  return value.trim().replace(/\s+/g, ' ');
}

const PASSWORD_REQUIRES_UPPER = /[A-Z]/;
const PASSWORD_REQUIRES_LOWER = /[a-z]/;
const PASSWORD_REQUIRES_DIGIT = /\d/;
const PASSWORD_REQUIRES_SPECIAL = /[^A-Za-z0-9]/;

/** Valida que a senha tem pelo menos 8 caracteres, maiúscula, minúscula, número e caractere especial. */
export function isValidPassword(value: string) {
  const hasUpper = PASSWORD_REQUIRES_UPPER.test(value);
  const hasLower = PASSWORD_REQUIRES_LOWER.test(value);
  const hasDigit = PASSWORD_REQUIRES_DIGIT.test(value);
  const hasSpecial = PASSWORD_REQUIRES_SPECIAL.test(value);
  return hasUpper && hasLower && hasDigit && hasSpecial;
}

export function assertValidPassword(value: string) {
  if (!isValidPassword(value))
    throw Error(
      'A senha deve ter pelo menos 8 caracteres, incluindo letras maiúsculas, minúsculas, números e um caractere especial (como !@#$%).',
    );
  return value;
}
