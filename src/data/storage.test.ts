import { beforeEach, describe, it, expect, vi } from 'vitest';
import {
  DATABASE_KEY,
  backupFileName,
  clearRollback,
  loadDatabase,
  loadRollback,
  parseDatabase,
  saveDatabase,
  saveRollback,
  serializeDatabase,
  session,
} from './storage';
import { verifyPassword } from '../application/auth';
function memoryStorage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };
}
beforeEach(() => {
  vi.stubGlobal('localStorage', memoryStorage());
  vi.stubGlobal('sessionStorage', memoryStorage());
});
describe('Inicialização limpa', () => {
  it('cria somente o Administrador e nenhuma instituição ou registro operacional', async () => {
    const db = loadDatabase();
    expect(db.users).toHaveLength(1);
    expect(db.users[0]).toMatchObject({
      name: 'Administrador',
      email: 'administrador@vercia.local',
      isAdministrator: true,
    });
    for (const key of ['institutions', 'memberships', 'categories', 'invites', 'notices'] as const)
      expect(db[key]).toEqual([]);
    expect(await verifyPassword(db.users[0], 'Administrador123!')).toBe(true);
    expect(await verifyPassword(db.users[0], 'senha-incorreta')).toBe(false);
  });
  it('remove dados antigos e encerra a sessão anterior na atualização', () => {
    localStorage.setItem('vercia.database.v1', JSON.stringify({ users: [{ id: 'old' }] }));
    session.set('old');
    loadDatabase();
    expect(localStorage.getItem('vercia.database.v1')).toBeNull();
    expect(session.get()).toBeNull();
    expect(localStorage.getItem(DATABASE_KEY)).toBeTruthy();
  });
  it('adiciona identidade às instituições antigas sem apagar os demais dados', () => {
    const db = loadDatabase();
    localStorage.setItem(
      DATABASE_KEY,
      JSON.stringify({ ...db, institutions: [{ id: 'old', name: 'Colégio Antigo' }] }),
    );
    const migrated = loadDatabase();
    expect(migrated.users).toEqual(db.users);
    expect(migrated.institutions).toEqual([
      { id: 'old', name: 'Colégio Antigo', acronym: 'COLE', color: '#1c7055' },
    ]);
    expect(loadDatabase()).toEqual(migrated);
  });
  it('preserva os dados novos e a sessão ao reabrir', () => {
    const db = loadDatabase();
    db.institutions.push({
      id: 'new',
      name: 'Minha instituição',
      acronym: 'MINS',
      color: '#1c7055',
    });
    db.users[0].hash = 'changed';
    saveDatabase(db);
    session.set(db.users[0].id);
    expect(loadDatabase()).toEqual(db);
    expect(session.get()).toBe(db.users[0].id);
  });
});

describe('Backup dos dados', () => {
  it('exporta e restaura os mesmos dados', () => {
    const db = loadDatabase();
    expect(parseDatabase(serializeDatabase(db))).toEqual(db);
  });
  it('rejeita arquivos inválidos, de outra versão ou incompletos', () => {
    const db = loadDatabase();
    expect(() => parseDatabase('{')).toThrow('JSON');
    expect(() => parseDatabase(JSON.stringify({ ...db, version: 1 }))).toThrow('versão');
    const incomplete = { ...db } as Partial<typeof db>;
    delete incomplete.notices;
    expect(() => parseDatabase(JSON.stringify(incomplete))).toThrow('incompleto');
    expect(() => parseDatabase(JSON.stringify({ ...db, users: [null] }))).toThrow(
      'registros inválidos',
    );
  });
  it('rejeita backup sem administrador ou com contas inválidas', () => {
    const db = loadDatabase();
    expect(() =>
      parseDatabase(
        JSON.stringify({
          ...db,
          users: db.users.map((user) => ({ ...user, isAdministrator: false })),
        }),
      ),
    ).toThrow('administrador');
    expect(() =>
      parseDatabase(JSON.stringify({ ...db, users: [{ ...db.users[0], name: '' }] })),
    ).toThrow('contas de usuário');
  });
  it('completa a identidade de instituições antigas ao importar', () => {
    const db = loadDatabase();
    const imported = parseDatabase(
      JSON.stringify({ ...db, institutions: [{ id: 'old', name: 'Colégio Antigo' }] }),
    );
    expect(imported.institutions[0]).toMatchObject({
      acronym: 'COLE',
      color: '#1c7055',
    });
  });
  it('rejeita ids e e-mails duplicados, telefone inválido e atividades corrompidas', () => {
    const db = loadDatabase();
    const user = db.users[0];
    expect(() =>
      parseDatabase(
        JSON.stringify({
          ...db,
          categories: [{ id: 'same' }, { id: 'same' }],
        }),
      ),
    ).toThrow('duplicados');
    expect(() =>
      parseDatabase(
        JSON.stringify({
          ...db,
          users: [
            user,
            { ...user, id: 'outro', isAdministrator: false, email: user.email.toUpperCase() },
          ],
        }),
      ),
    ).toThrow('e-mails duplicados');
    expect(() =>
      parseDatabase(JSON.stringify({ ...db, users: [{ ...user, phone: 123 }] })),
    ).toThrow('contas de usuário');
    expect(() =>
      parseDatabase(JSON.stringify({ ...db, managerActivities: [{ id: 'atividade' }] })),
    ).toThrow('atividades de gestor');
  });
  it('rejeita estruturas inválidas e referências inexistentes', () => {
    const db = loadDatabase();
    expect(() =>
      parseDatabase(
        JSON.stringify({
          ...db,
          memberships: [
            {
              id: 'vinculo',
              userId: 'usuario-inexistente',
              institutionId: 'instituicao-inexistente',
              role: 'member',
              active: true,
              categoryIds: [],
            },
          ],
        }),
      ),
    ).toThrow('referências inexistentes');
    expect(() =>
      parseDatabase(
        JSON.stringify({
          ...db,
          categories: [{ id: 'categoria', institutionId: 'x', name: 'Categoria', archived: 'não' }],
        }),
      ),
    ).toThrow('categorias inválidas');
    expect(() =>
      parseDatabase(
        JSON.stringify({
          ...db,
          notices: [
            {
              id: 'notificacao',
              institutionId: 'instituicao-inexistente',
              authorId: db.users[0].id,
              title: 'Título',
              body: 'Mensagem',
              priority: 'low',
              requiresConfirmation: false,
              audience: 'all',
              categoryIds: [],
              status: 'published',
              createdAt: new Date().toISOString(),
              receipts: [],
            },
          ],
        }),
      ),
    ).toThrow('referências inexistentes');
    expect(() =>
      parseDatabase(
        JSON.stringify({
          ...db,
          managerActivities: [
            { id: 'atividade', userId: 'usuario-inexistente', at: '', description: '' },
          ],
        }),
      ),
    ).toThrow('referências inexistentes');
  });
  it('aceita notificações agendadas e rejeita status ou data inválidos', () => {
    const db = loadDatabase();
    const institution = {
      id: 'instituicao',
      name: 'Escola',
      acronym: 'ESCO',
      color: '#1c7055',
    };
    const notice = {
      id: 'agendada',
      institutionId: institution.id,
      authorId: db.users[0].id,
      title: 'Aviso',
      body: 'Mensagem',
      priority: 'low',
      requiresConfirmation: false,
      audience: 'all',
      categoryIds: [],
      status: 'scheduled',
      createdAt: new Date().toISOString(),
      scheduledAt: new Date(Date.now() + 86400000).toISOString(),
      receipts: [],
    };
    const imported = parseDatabase(
      JSON.stringify({ ...db, institutions: [institution], notices: [notice] }),
    );
    expect(imported.notices[0]).toMatchObject({
      status: 'scheduled',
      scheduledAt: notice.scheduledAt,
    });
    expect(() =>
      parseDatabase(
        JSON.stringify({
          ...db,
          institutions: [institution],
          notices: [{ ...notice, status: 'unknown' }],
        }),
      ),
    ).toThrow('notificações inválidas');
    expect(() =>
      parseDatabase(
        JSON.stringify({
          ...db,
          institutions: [institution],
          notices: [{ ...notice, scheduledAt: 123 }],
        }),
      ),
    ).toThrow('notificações inválidas');
    expect(() =>
      parseDatabase(
        JSON.stringify({
          ...db,
          institutions: [institution],
          notices: [{ ...notice, scheduledAt: undefined }],
        }),
      ),
    ).toThrow('notificações inválidas');
  });
  it('mantém um snapshot de reversão antes de importar e limpa ao desfazer', () => {
    const db = loadDatabase();
    saveRollback(db);
    expect(loadRollback()).toEqual(db);
    clearRollback();
    expect(loadRollback()).toBeNull();
  });
  it('gera o nome do arquivo com a data do backup', () => {
    expect(backupFileName(new Date(2026, 0, 5))).toBe('vercia-backup-2026-01-05.json');
  });
});
