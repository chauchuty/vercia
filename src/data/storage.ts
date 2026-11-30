import { DEFAULT_INSTITUTION_COLOR, defaultAcronym } from '../domain/institution';
import type { Database } from '../domain/models';
import { normalizeEmail } from '../domain/validation';
import { initialDatabase } from './initialDatabase';
export const DATABASE_KEY = 'vercia.database.v2';
const TABLES = [
  'users',
  'institutions',
  'memberships',
  'categories',
  'invites',
  'notices',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

const ROLES = new Set(['manager', 'member']);
const PRIORITIES = new Set(['low', 'medium', 'high', 'urgent']);
const AUDIENCES = new Set(['all', 'categories', 'individuals']);
const NOTICE_STATUSES = new Set(['draft', 'scheduled', 'published', 'archived']);

function optionalString(value: unknown) {
  return value === undefined || typeof value === 'string';
}

function isStringArray(value: unknown) {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function assertUniqueIds(records: { id: string }[]) {
  const ids = new Set<string>();
  for (const record of records) {
    if (ids.has(record.id))
      throw Error('O backup contém registros duplicados e não pode ser restaurado.');
    ids.add(record.id);
  }
}

function normalizeInstitutions(db: Database) {
  let changed = false;
  const institutions = db.institutions.map((institution) => {
    if (institution.acronym && institution.color) return institution;
    changed = true;
    return {
      ...institution,
      acronym: institution.acronym || defaultAcronym(institution.name),
      color: institution.color || DEFAULT_INSTITUTION_COLOR,
    };
  });
  return { db: changed ? { ...db, institutions } : db, changed };
}

function readDatabase(raw: string): { db: Database; changed: boolean } {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    throw Error('O arquivo selecionado não é um JSON válido.');
  }
  if (!isRecord(value) || value.version !== 2)
    throw Error('Backup inválido ou de versão incompatível com esta versão do Vercia.');
  for (const table of TABLES)
    if (!Array.isArray(value[table]))
      throw Error('O backup está incompleto e não pode ser restaurado.');
  for (const table of TABLES) {
    const records = value[table] as unknown[];
    if (records.some((record) => !isRecord(record) || typeof record.id !== 'string' || !record.id))
      throw Error('O backup contém registros inválidos e não pode ser restaurado.');
    assertUniqueIds(records as { id: string }[]);
  }
  if (value.managerActivities !== undefined) {
    if (
      !Array.isArray(value.managerActivities) ||
      value.managerActivities.some(
        (activity) =>
          !isRecord(activity) ||
          typeof activity.id !== 'string' ||
          typeof activity.userId !== 'string' ||
          typeof activity.at !== 'string' ||
          typeof activity.description !== 'string',
      )
    )
      throw Error('O backup contém atividades de gestor inválidas.');
    assertUniqueIds(value.managerActivities as { id: string }[]);
  }
  const db = value as unknown as Database;
  if (!db.users.length) throw Error('O backup não contém nenhuma conta de usuário.');
  if (
    db.users.some(
      (user) =>
        typeof user.name !== 'string' ||
        typeof user.email !== 'string' ||
        typeof user.hash !== 'string' ||
        typeof user.salt !== 'string' ||
        (user.phone !== undefined && typeof user.phone !== 'string') ||
        (user.tutorialSeen !== undefined && typeof user.tutorialSeen !== 'boolean') ||
        !user.name.trim() ||
        !user.email.trim(),
    )
  )
    throw Error('O backup contém contas de usuário inválidas.');
  const emails = new Set<string>();
  for (const user of db.users) {
    const email = normalizeEmail(user.email);
    if (emails.has(email))
      throw Error('O backup contém e-mails duplicados e não pode ser restaurado.');
    emails.add(email);
  }
  if (!db.users.some((user) => user.isAdministrator))
    throw Error('O backup não contém uma conta de administrador.');
  if (
    db.institutions.some(
      (institution) =>
        typeof institution.name !== 'string' ||
        !institution.name.trim() ||
        !optionalString(institution.acronym) ||
        !optionalString(institution.color) ||
        !optionalString(institution.phone) ||
        !optionalString(institution.email) ||
        !optionalString(institution.address) ||
        !optionalString(institution.theme),
    )
  )
    throw Error('O backup contém instituições inválidas.');
  const userIds = new Set(db.users.map((user) => user.id));
  const institutionIds = new Set(db.institutions.map((institution) => institution.id));
  if (
    db.memberships.some(
      (membership) =>
        !ROLES.has(membership.role) ||
        typeof membership.active !== 'boolean' ||
        !isStringArray(membership.categoryIds) ||
        !optionalString(membership.validUntil),
    )
  )
    throw Error('O backup contém vínculos inválidos.');
  if (
    db.memberships.some(
      (membership) =>
        !userIds.has(membership.userId) || !institutionIds.has(membership.institutionId),
    )
  )
    throw Error('O backup contém vínculos com referências inexistentes.');
  if (
    db.categories.some(
      (category) =>
        typeof category.institutionId !== 'string' ||
        typeof category.name !== 'string' ||
        !category.name.trim() ||
        typeof category.archived !== 'boolean' ||
        !optionalString(category.icon) ||
        !optionalString(category.color),
    )
  )
    throw Error('O backup contém categorias inválidas.');
  if (db.categories.some((category) => !institutionIds.has(category.institutionId)))
    throw Error('O backup contém categorias com instituições inexistentes.');
  if (
    db.invites.some(
      (invite) =>
        typeof invite.institutionId !== 'string' ||
        typeof invite.email !== 'string' ||
        !invite.email.trim() ||
        invite.role !== 'member' ||
        typeof invite.expiresAt !== 'string' ||
        typeof invite.used !== 'boolean' ||
        typeof invite.revoked !== 'boolean' ||
        (invite.categoryIds !== undefined && !isStringArray(invite.categoryIds)) ||
        !optionalString(invite.validUntil),
    )
  )
    throw Error('O backup contém convites inválidos.');
  if (db.invites.some((invite) => !institutionIds.has(invite.institutionId)))
    throw Error('O backup contém convites com instituições inexistentes.');
  if (
    db.notices.some(
      (notice) =>
        typeof notice.institutionId !== 'string' ||
        typeof notice.authorId !== 'string' ||
        typeof notice.title !== 'string' ||
        typeof notice.body !== 'string' ||
        !PRIORITIES.has(notice.priority) ||
        typeof notice.requiresConfirmation !== 'boolean' ||
        !AUDIENCES.has(notice.audience) ||
        !isStringArray(notice.categoryIds) ||
        (notice.recipientIds !== undefined && !isStringArray(notice.recipientIds)) ||
        !NOTICE_STATUSES.has(notice.status) ||
        typeof notice.createdAt !== 'string' ||
        !optionalString(notice.scheduledAt) ||
        (notice.scheduledAt !== undefined && Number.isNaN(Date.parse(notice.scheduledAt))) ||
        (notice.status === 'scheduled' && !notice.scheduledAt) ||
        !optionalString(notice.publishedAt) ||
        !Array.isArray(notice.receipts) ||
        notice.receipts.some(
          (receipt) =>
            !isRecord(receipt) ||
            typeof receipt.userId !== 'string' ||
            !optionalString(receipt.openedAt) ||
            !optionalString(receipt.confirmedAt),
        ),
    )
  )
    throw Error('O backup contém notificações inválidas.');
  if (
    db.notices.some(
      (notice) => !institutionIds.has(notice.institutionId) || !userIds.has(notice.authorId),
    )
  )
    throw Error('O backup contém notificações com referências inexistentes.');
  if (
    db.notices
      .flatMap((notice) => notice.messages || [])
      .some(
        (message) =>
          !isRecord(message) ||
          typeof message.id !== 'string' ||
          typeof message.threadUserId !== 'string' ||
          typeof message.authorId !== 'string' ||
          typeof message.body !== 'string' ||
          typeof message.createdAt !== 'string',
      )
  )
    throw Error('O backup contém mensagens de notificação inválidas.');
  if (
    value.managerActivities !== undefined &&
    (value.managerActivities as { userId: string }[]).some(
      (activity) => !userIds.has(activity.userId),
    )
  )
    throw Error('O backup contém atividades de gestor com referências inexistentes.');
  const normalized = normalizeInstitutions(db);
  return { db: normalized.db, changed: normalized.changed };
}

export function parseDatabase(raw: string): Database {
  return readDatabase(raw).db;
}

export function serializeDatabase(db: Database) {
  return JSON.stringify(db, null, 2);
}

export function backupFileName(now = new Date()) {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `vercia-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`;
}

export function loadDatabase(): Database {
  const raw = localStorage.getItem(DATABASE_KEY);
  if (!raw) {
    const db = initialDatabase();
    saveDatabase(db);
    // The requested clean start replaces the previous local dataset once.
    localStorage.removeItem('vercia.database.v1');
    session.clear();
    return db;
  }
  try {
    const { db, changed } = readDatabase(raw);
    if (changed) saveDatabase(db);
    return db;
  } catch {
    throw new Error(
      'Os dados locais estão inválidos. Preserve uma cópia antes de limpar o armazenamento do navegador.',
    );
  }
}
export function saveDatabase(db: Database) {
  try {
    localStorage.setItem(DATABASE_KEY, JSON.stringify(db));
  } catch {
    throw new Error('Não foi possível salvar. Verifique o espaço e as permissões do navegador.');
  }
}
export const session = {
  get: () => sessionStorage.getItem('vercia.session'),
  set: (id: string) => sessionStorage.setItem('vercia.session', id),
  clear: () => sessionStorage.removeItem('vercia.session'),
};

export const ROLLBACK_KEY = 'vercia.rollback';

export function saveRollback(db: Database) {
  try {
    localStorage.setItem(ROLLBACK_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors etc.
  }
}

export function loadRollback(): Database | null {
  try {
    const raw = localStorage.getItem(ROLLBACK_KEY);
    if (!raw) return null;
    return parseDatabase(raw);
  } catch {
    return null;
  }
}

export function clearRollback() {
  try {
    localStorage.removeItem(ROLLBACK_KEY);
  } catch {
    // ignore
  }
}
