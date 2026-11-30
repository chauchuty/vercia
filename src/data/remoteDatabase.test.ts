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
});
