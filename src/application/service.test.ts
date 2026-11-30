import { describe, it, expect } from 'vitest';
import { emptyDatabase, type Database, type Notice } from '../domain/models';
import {
  membershipIsActive,
  publishNotice,
  publishScheduledNotices,
  recordReceipt,
  validInvite,
  requireManager,
  scheduleNotice,
  sendNoticeMessage,
  editPublishedNotice,
} from './service';
const draft: Notice = {
  id: 'n',
  institutionId: 'school',
  authorId: 'manager',
  title: 'Reunião',
  body: 'Conteúdo',
  priority: 'high',
  requiresConfirmation: true,
  audience: 'categories',
  categoryIds: ['teachers', 'staff'],
  status: 'draft',
  createdAt: new Date().toISOString(),
  receipts: [],
};
function fixture(): Database {
  return {
    ...emptyDatabase(),
    memberships: [
      {
        id: 'm',
        userId: 'manager',
        institutionId: 'school',
        role: 'manager',
        active: true,
        categoryIds: [],
      },
      {
        id: 'a',
        userId: 'alice',
        institutionId: 'school',
        role: 'member',
        active: true,
        categoryIds: ['teachers', 'staff'],
      },
      {
        id: 'b',
        userId: 'bob',
        institutionId: 'other-school',
        role: 'member',
        active: true,
        categoryIds: ['teachers'],
      },
      {
        id: 'c',
        userId: 'carol',
        institutionId: 'school',
        role: 'member',
        active: false,
        categoryIds: ['teachers'],
      },
    ],
  };
}
describe('Publicação e ciência', () => {
  it('envia somente para as pessoas selecionadas, sem duplicar entregas', () => {
    const db = fixture();
    db.memberships.push({
      id: 'd',
      userId: 'diana',
      institutionId: 'school',
      role: 'member',
      active: true,
      categoryIds: [],
    });
    const individual = {
      ...draft,
      audience: 'individuals' as const,
      recipientIds: ['alice', 'diana', 'alice'],
    };
    expect(publishNotice(db, 'manager', individual).receipts).toEqual([
      { userId: 'alice' },
      { userId: 'diana' },
    ]);
  });
  it('rejeita pessoas inativas ou de outra instituição e seleção vazia', () => {
    const db = fixture();
    const individual = { ...draft, audience: 'individuals' as const };
    expect(() =>
      publishNotice(db, 'manager', { ...individual, recipientIds: ['alice', 'bob'] }),
    ).toThrow('acesso ativo');
    expect(() => publishNotice(db, 'manager', { ...individual, recipientIds: ['carol'] })).toThrow(
      'acesso ativo',
    );
    expect(() => publishNotice(db, 'manager', { ...individual, recipientIds: [] })).toThrow(
      'destinatário',
    );
  });
  it('deduplica destinatários e respeita instituição e vínculos ativos', () => {
    const notice = publishNotice(fixture(), 'manager', draft);
    expect(notice.receipts).toEqual([{ userId: 'alice' }]);
  });
  it('impede publicação por usuário sem permissão e sem destinatários', () => {
    expect(() => publishNotice(fixture(), 'alice', draft)).toThrow('gestor');
    expect(() => publishNotice(fixture(), 'manager', { ...draft, categoryIds: ['empty'] })).toThrow(
      'destinatário',
    );
  });
  it('mantém destinatários após mudanças de categoria', () => {
    const db = fixture();
    const notice = publishNotice(db, 'manager', draft);
    db.notices = [notice];
    db.memberships = db.memberships.map((m) => ({ ...m, categoryIds: [] }));
    const opened = recordReceipt(db, 'alice', 'n');
    expect(opened.notices[0].receipts[0].openedAt).toBeTruthy();
  });
  it('separa abertura e confirmação e preserva o primeiro registro', () => {
    const db = fixture();
    db.notices = [publishNotice(db, 'manager', draft)];
    const opened = recordReceipt(db, 'alice', 'n');
    expect(opened.notices[0].receipts[0].confirmedAt).toBeUndefined();
    const confirmed = recordReceipt(opened, 'alice', 'n', true);
    const repeated = recordReceipt(confirmed, 'alice', 'n', true);
    expect(repeated.notices[0].receipts).toEqual(confirmed.notices[0].receipts);
    expect(confirmed.notices[0].receipts[0].openedAt).toBe(opened.notices[0].receipts[0].openedAt);
  });
  it('bloqueia leitura por destinatário de outra instituição ou desativado', () => {
    const db = fixture();
    db.notices = [publishNotice(db, 'manager', draft)];
    expect(() => recordReceipt(db, 'bob', 'n')).toThrow('acesso');
    db.memberships.find((m) => m.userId === 'alice')!.active = false;
    expect(() => recordReceipt(db, 'alice', 'n')).toThrow('acesso');
  });
  it('bloqueia leitura de notificação arquivada', () => {
    const db = fixture();
    db.notices = [{ ...publishNotice(db, 'manager', draft), status: 'archived' }];
    expect(() => recordReceipt(db, 'alice', 'n')).toThrow('acesso');
  });
  it('normaliza e limita o conteúdo no domínio, inclusive para rascunhos publicados', () => {
    const db = fixture();
    const published = publishNotice(db, 'manager', {
      ...draft,
      title: '  Reunião   geral  ',
      body: '  Primeira linha\r\nSegunda linha  ',
    });
    expect(published.title).toBe('Reunião geral');
    expect(published.body).toBe('Primeira linha\nSegunda linha');
    expect(() => publishNotice(db, 'manager', { ...draft, title: 'Oi' })).toThrow('3 e 160');
    expect(() => publishNotice(db, 'manager', { ...draft, title: 'x'.repeat(161) })).toThrow(
      '3 e 160',
    );
    expect(() => publishNotice(db, 'manager', { ...draft, body: 'x'.repeat(5001) })).toThrow(
      '5.000',
    );
  });
});
describe('Agendamento de notificações', () => {
  it('agenda um rascunho e publica automaticamente quando vence', () => {
    const db = fixture();
    const now = new Date('2026-03-01T10:00:00Z');
    const scheduled = scheduleNotice(db, 'manager', draft, '2026-03-01T12:00:00Z', now);
    expect(scheduled.status).toBe('scheduled');
    expect(scheduled.scheduledAt).toBe('2026-03-01T12:00:00.000Z');
    expect(scheduled.receipts).toEqual([]);
    db.notices = [scheduled];
    expect(publishScheduledNotices(db, new Date('2026-03-01T11:59:00Z'))).toBe(db);
    const published = publishScheduledNotices(db, new Date('2026-03-01T12:00:00Z'));
    expect(published.notices[0].status).toBe('published');
    expect(published.notices[0].scheduledAt).toBeUndefined();
    expect(published.notices[0].receipts).toEqual([{ userId: 'alice' }]);
  });

  it('exige gestor, rascunho e data futura com destinatário válido', () => {
    const db = fixture();
    const now = new Date('2026-03-01T10:00:00Z');
    expect(() => scheduleNotice(db, 'alice', draft, '2026-03-01T12:00:00Z', now)).toThrow('gestor');
    expect(() =>
      scheduleNotice(
        db,
        'manager',
        { ...draft, status: 'published' as const },
        '2026-03-01T12:00:00Z',
        now,
      ),
    ).toThrow('rascunhos');
    expect(() => scheduleNotice(db, 'manager', draft, '2026-03-01T09:00:00Z', now)).toThrow(
      'futuro',
    );
    expect(() =>
      scheduleNotice(
        db,
        'manager',
        { ...draft, categoryIds: ['empty'] },
        '2026-03-01T12:00:00Z',
        now,
      ),
    ).toThrow('destinatário');
  });
});
describe('Mensagens de notificações', () => {
  const message = {
    id: 'message',
    threadUserId: 'alice',
    authorId: 'alice',
    body: 'Olá',
    createdAt: '2026-01-01T12:00:00Z',
  };
  function withNotice() {
    const db = fixture();
    db.notices = [publishNotice(db, 'manager', draft)];
    return db;
  }
  it('permite que o destinatário inicie e o gestor responda na mesma conversa', () => {
    const db = sendNoticeMessage(withNotice(), 'alice', 'n', message);
    const replied = sendNoticeMessage(db, 'manager', 'n', {
      ...message,
      id: 'reply',
      authorId: 'manager',
      body: 'Resposta',
    });
    expect(replied.notices[0].messages?.map((m) => m.body)).toEqual(['Olá', 'Resposta']);
  });
  it('impede acesso de terceiros, resposta sem conversa e envio em notificação arquivada', () => {
    const db = withNotice();
    expect(() => sendNoticeMessage(db, 'bob', 'n', { ...message, authorId: 'bob' })).toThrow(
      'acesso',
    );
    expect(() =>
      sendNoticeMessage(db, 'manager', 'n', { ...message, authorId: 'manager' }),
    ).toThrow('iniciada');
    db.notices[0].status = 'archived';
    expect(() => sendNoticeMessage(db, 'alice', 'n', message)).toThrow('publicadas');
  });
});
describe('Edição de notificação publicada', () => {
  it('preserva histórico de destinatários e confirmações e exige nova leitura após alteração de conteúdo', () => {
    const db = fixture();
    const old = {
      ...publishNotice(db, 'manager', draft),
      receipts: [{ userId: 'alice', openedAt: '2026-01-01', confirmedAt: '2026-01-02' }],
      messages: [
        { id: 'c', threadUserId: 'alice', authorId: 'alice', body: 'Olá', createdAt: '2026-01-01' },
      ],
    };
    db.memberships.push({
      id: 'd',
      userId: 'diana',
      institutionId: 'school',
      role: 'member',
      active: true,
      categoryIds: [],
    });
    const updated = editPublishedNotice(db, 'manager', old, {
      ...old,
      title: 'Atualizada',
      audience: 'individuals',
      recipientIds: ['diana'],
    });
    expect(updated.receipts).toEqual([{ userId: 'diana' }]);
    expect(updated.revisions?.[0].receipts).toEqual(old.receipts);
    expect(updated.revisions?.[0].title).toBe(old.title);
    expect(updated.messages).toEqual(old.messages);
    expect(updated.publishedAt).toBe(old.publishedAt);
  });
  it('redefine leitura da versão alterada e conserva confirmações quando só os destinatários mudam', () => {
    const db = fixture();
    db.memberships.push({
      id: 'd',
      userId: 'diana',
      institutionId: 'school',
      role: 'member',
      active: true,
      categoryIds: [],
    });
    const old = {
      ...publishNotice(db, 'manager', draft),
      receipts: [{ userId: 'alice', openedAt: '2026-01-01', confirmedAt: '2026-01-02' }],
    };
    const changed = editPublishedNotice(db, 'manager', old, { ...old, body: 'Outra versão' });
    expect(changed.receipts).toEqual([{ userId: 'alice' }]);
    const audienceOnly = editPublishedNotice(db, 'manager', old, {
      ...old,
      audience: 'individuals',
      recipientIds: ['alice', 'diana'],
    });
    expect(audienceOnly.receipts).toEqual([old.receipts[0], { userId: 'diana' }]);
    expect(() => editPublishedNotice(db, 'alice', old, { ...old, title: 'Inválido' })).toThrow(
      'gestor',
    );
  });
});
describe('Validade de convites', () => {
  it('rejeita expirados, revogados e utilizados', () => {
    const invite = {
      id: 'i',
      institutionId: 'school',
      email: 'a@a.com',
      role: 'member' as const,
      expiresAt: new Date(Date.now() + 100000).toISOString(),
      used: false,
      revoked: false,
    };
    expect(validInvite(invite)).toBe(true);
    expect(validInvite({ ...invite, used: true })).toBe(false);
    expect(validInvite({ ...invite, revoked: true })).toBe(false);
    expect(validInvite({ ...invite, expiresAt: '2020-01-01' })).toBe(false);
  });
});
describe('Validade do acesso', () => {
  it('mantém o acesso até o final do dia local e bloqueia a partir do dia seguinte', () => {
    const membership = { ...fixture().memberships[1], validUntil: '2026-10-30' };
    expect(membershipIsActive(membership, new Date(2026, 9, 30, 23, 59, 59))).toBe(true);
    expect(membershipIsActive(membership, new Date(2026, 9, 31, 0, 0, 0))).toBe(false);
    expect(membershipIsActive({ ...membership, active: false }, new Date(2026, 9, 30))).toBe(false);
  });
  it('impede administrador com vínculo antigo de atuar como gestor', () => {
    const db = fixture();
    db.users.push({
      id: 'manager',
      name: 'Admin',
      email: 'a@a.com',
      hash: '',
      salt: '',
      isAdministrator: true,
    });
    expect(() => requireManager(db, 'manager', 'school')).toThrow('gestor');
  });
});
