import { describe, expect, it } from 'vitest';
import {
  DATABASE_WARNING_BYTES,
  FIRESTORE_DOCUMENT_LIMIT,
  databaseSizeBytes,
  formatBytes,
} from './size';

describe('Tamanho do documento do Firestore', () => {
  it('mede bytes UTF-8 do JSON', () => {
    const db = { nome: 'Instituição', valor: 'ação' };
    expect(databaseSizeBytes(db)).toBe(Buffer.byteLength(JSON.stringify(db), 'utf8'));
  });

  it('formata bytes, KB e MB', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB');
  });

  it('mantém o aviso abaixo do limite do Firestore', () => {
    expect(DATABASE_WARNING_BYTES).toBeLessThan(FIRESTORE_DOCUMENT_LIMIT);
  });
});
