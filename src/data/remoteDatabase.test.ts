import { describe, expect, it } from 'vitest';
import { initialDatabase } from './initialDatabase';
import { toDatabase } from './remoteDatabase';
import { serializeDatabase } from './storage';

describe('Banco compartilhado', () => {
  it('valida o payload gravado no Firestore', () => {
    const db = initialDatabase();
    expect(toDatabase(JSON.parse(serializeDatabase(db)))).toEqual(db);
  });

  it('recusa documento sem dados', () => {
    expect(() => toDatabase(undefined)).toThrow(/ainda não possui dados/);
  });

  it('recusa payload fora do formato esperado', () => {
    expect(() => toDatabase({ version: 1 })).toThrow();
  });

  it('descarta atividades de gestor de contas que não existem mais', () => {
    const db = initialDatabase();
    const validActivity = {
      id: 'valida',
      userId: db.users[0].id,
      at: new Date().toISOString(),
      description: 'Publicou uma notificação.',
    };
    const loaded = toDatabase({
      ...JSON.parse(serializeDatabase(db)),
      managerActivities: [
        validActivity,
        { id: 'orfa', userId: 'conta-removida', at: validActivity.at, description: 'Órfã' },
      ],
    });
    expect(loaded.managerActivities).toEqual([validActivity]);
  });

  it('mantém atividades malformadas para o validador recusar o documento', () => {
    expect(() =>
      toDatabase({
        ...JSON.parse(serializeDatabase(initialDatabase())),
        managerActivities: [{ id: 'quebrada' }],
      }),
    ).toThrow(/atividades de gestor/);
  });
});
