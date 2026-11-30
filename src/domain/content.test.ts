import { describe, expect, it } from 'vitest';
import {
  CATEGORY_NAME_MAX,
  INSTITUTION_ADDRESS_MAX,
  NOTICE_BODY_MAX,
  NOTICE_MESSAGE_MAX,
  NOTICE_TITLE_MAX,
  assertCategoryName,
  assertInstitutionAddress,
  assertNoticeContent,
  assertNoticeMessage,
  assertScheduledAt,
} from './content';

describe('Conteúdo das notificações', () => {
  it('normaliza título e mensagem preservando as quebras de linha internas', () => {
    expect(
      assertNoticeContent('  Reunião   geral  ', '  Primeira linha\r\nSegunda linha  '),
    ).toEqual({
      title: 'Reunião geral',
      body: 'Primeira linha\nSegunda linha',
    });
  });

  it('rejeita título e mensagem vazios ou acima dos limites', () => {
    expect(() => assertNoticeContent('   ', 'Mensagem')).toThrow('título');
    expect(() => assertNoticeContent('Oi', 'Mensagem')).toThrow(`3 e ${NOTICE_TITLE_MAX}`);
    expect(() => assertNoticeContent('x'.repeat(NOTICE_TITLE_MAX + 1), 'Mensagem')).toThrow(
      `3 e ${NOTICE_TITLE_MAX}`,
    );
    expect(() => assertNoticeContent('Título', '   ')).toThrow('mensagem');
    expect(() => assertNoticeContent('Título', 'x'.repeat(NOTICE_BODY_MAX + 1))).toThrow('5.000');
  });

  it('normaliza e limita as mensagens da conversa', () => {
    expect(assertNoticeMessage('  Olá\r\npessoal  ')).toBe('Olá\npessoal');
    expect(() => assertNoticeMessage('   ')).toThrow('2.000');
    expect(() => assertNoticeMessage('x'.repeat(NOTICE_MESSAGE_MAX + 1))).toThrow('2.000');
  });

  it('valida datas de agendamento futuras e dentro do limite', () => {
    const now = new Date('2026-03-01T10:00:00Z');
    expect(assertScheduledAt('2026-03-01T12:00:00Z', now)).toBe('2026-03-01T12:00:00.000Z');
    expect(() => assertScheduledAt('', now)).toThrow('data');
    expect(() => assertScheduledAt('data-inválida', now)).toThrow('válidas');
    expect(() => assertScheduledAt('2026-03-01T09:00:00Z', now)).toThrow('futuro');
    expect(() => assertScheduledAt('2028-03-01T12:00:00Z', now)).toThrow('antecedência');
  });
});

describe('Conteúdo das categorias e endereços', () => {
  it('normaliza e limita o nome da categoria', () => {
    expect(assertCategoryName('  Professores   do turno  ')).toBe('Professores do turno');
    expect(() => assertCategoryName(' ')).toThrow('nome da categoria');
    expect(() => assertCategoryName('x')).toThrow(`${CATEGORY_NAME_MAX}`);
    expect(() => assertCategoryName('x'.repeat(CATEGORY_NAME_MAX + 1))).toThrow(
      `${CATEGORY_NAME_MAX}`,
    );
  });

  it('normaliza o endereço opcional e recusa excesso de tamanho', () => {
    expect(assertInstitutionAddress('  Rua   das Flores, 10  ')).toBe('Rua das Flores, 10');
    expect(assertInstitutionAddress('   ')).toBe('');
    expect(() => assertInstitutionAddress('x'.repeat(INSTITUTION_ADDRESS_MAX + 1))).toThrow(
      `${INSTITUTION_ADDRESS_MAX}`,
    );
  });
});
