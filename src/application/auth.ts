import type { User } from '../domain/models';
import {
  assertValidEmail,
  assertValidName,
  assertValidPassword,
  assertValidPhone,
  normalizeEmail,
} from '../domain/validation';
export { normalizeEmail };

export interface Credentials {
  salt: string;
  hash: string;
}

export async function createCredentials(password: string): Promise<Credentials> {
  if (!password) throw Error('A senha é obrigatória.');
  assertValidPassword(password);
  if (!globalThis.crypto?.subtle || !globalThis.crypto?.randomUUID) {
    throw Error('Para usar o aplicativo, abra-o por HTTPS ou acesse localhost neste computador.');
  }
  const salt = crypto.randomUUID();
  return { salt, hash: await hashPassword(password, salt) };
}

export function cleanPhone(value?: string) {
  return value?.trim() ? assertValidPhone(value) : undefined;
}

/** Atualiza nome, e-mail e telefone preservando senha e permissões da conta. */
export function updateUserProfile(
  users: User[],
  userId: string,
  name: string,
  email: string,
  phone?: string,
): User[] {
  if (!users.some((user) => user.id === userId)) throw Error('Conta não encontrada.');
  const cleanName = assertValidName(name);
  const cleanEmail = assertValidEmail(email);
  const cleanPhoneValue = cleanPhone(phone);
  if (users.some((user) => user.id !== userId && normalizeEmail(user.email) === cleanEmail))
    throw Error('Já existe uma conta com este e-mail.');
  return users.map((user) =>
    user.id === userId
      ? { ...user, name: cleanName, email: cleanEmail, phone: cleanPhoneValue }
      : user,
  );
}
/** Marca o tutorial inicial como visto sem alterar credenciais ou permissões. */
export function markTutorialSeen(users: User[], userId: string): User[] {
  if (!users.some((user) => user.id === userId)) throw Error('Conta não encontrada.');
  return users.map((user) => (user.id === userId ? { ...user, tutorialSeen: true } : user));
}
export async function hashPassword(password: string, salt: string) {
  if (!globalThis.crypto?.subtle) {
    throw Error('Para entrar, abra o aplicativo por HTTPS ou acesse localhost neste computador.');
  }
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 210000, hash: 'SHA-256' },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
}
export async function createUser(
  name: string,
  email: string,
  password: string,
  phone?: string,
): Promise<User> {
  const cleanName = assertValidName(name);
  const cleanEmail = assertValidEmail(email);
  const cleanPhoneValue = cleanPhone(phone);
  const credentials = await createCredentials(password);
  return {
    id: crypto.randomUUID(),
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhoneValue,
    ...credentials,
  };
}
export async function verifyPassword(user: User, password: string) {
  return user.hash === (await hashPassword(password, user.salt));
}
