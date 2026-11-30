import { describe, expect, it } from 'vitest';
import type { Notice, User } from '../domain/models';
import { noticeReportCsv, reportFileName } from './reports';

const users: User[] = [
  {
    id: 'u1',
    name: 'Ana "Souza"',
    email: 'ana@exemplo.com',
    hash: 'hash',
    salt: 'salt',
  },
  {
    id: 'u2',
    name: 'Bia Lima',
    email: 'bia@exemplo.com',
    hash: 'hash',
    salt: 'salt',
  },
];

const notice: Notice = {
  id: 'n1',
  institutionId: 'i1',
  authorId: 'm1',
  title: 'Reunião de famílias',
  body: 'Mensagem',
  priority: 'medium',
  requiresConfirmation: true,
  audience: 'all',
  categoryIds: [],
  status: 'published',
  createdAt: '2026-01-01T10:00:00.000Z',
  receipts: [{ userId: 'u1', openedAt: '2026-01-02T10:00:00.000Z' }, { userId: 'u2' }],
};

describe('Relatório de acompanhamento', () => {
  it('gera CSV com cabeçalho, abertura e confirmação pendente', () => {
    const csv = noticeReportCsv(notice, users);
    expect(csv).toContain('"Pessoa";"E-mail";"Abertura";"Confirmação"');
    expect(csv).toContain('"Ana ""Souza""";"ana@exemplo.com"');
    expect(csv).toContain('"Pendente"');
    expect(csv.split('\r\n')).toHaveLength(3);
  });

  it('gera um nome de arquivo seguro e datado', () => {
    expect(reportFileName('Reunião de famílias!', new Date('2026-02-03T12:00:00.000Z'))).toBe(
      'vercia-acompanhamento-reuniao-de-familias-2026-02-03.csv',
    );
  });
});
