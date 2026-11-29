import { describe, it, expect } from 'vitest';
import {
  EMAIL_PATTERN,
  NAME_PATTERN,
  PHONE_PATTERN,
  formatPhone,
  isValidEmail,
  isValidName,
  isValidPhone,
  normalizeEmail,
  phoneDigits,
} from './validation';

describe('Validação de e-mail', () => {
  it('aceita formatos completos e normaliza maiúsculas e espaços', () => {
    expect(isValidEmail('pessoa@exemplo.com')).toBe(true);
    expect(isValidEmail('nome.sobrenome@escola.edu.br')).toBe(true);
    expect(normalizeEmail('  Pessoa@Exemplo.COM ')).toBe('pessoa@exemplo.com');
  });
  it('recusa valores incompletos ou malformados', () => {
    for (const email of [
      '',
      'pessoa',
      'pessoa@',
      '@exemplo.com',
      'pessoa@exemplo',
      'pessoa@@exemplo.com',
      'pessoa @exemplo.com',
      'pessoa..silva@exemplo.com',
      'pessoa@exemplo..com',
      'pessoa@exemplo.c',
    ])
      expect(isValidEmail(email)).toBe(false);
  });
});

describe('Validação de telefone', () => {
  it('aceita celular e fixo com DDD, inclusive com máscara ou +55', () => {
    for (const phone of [
      '(11) 91234-5678',
      '11912345678',
      '+55 11 91234-5678',
      '(11) 3456-7890',
      '1134567890',
    ])
      expect(isValidPhone(phone)).toBe(true);
  });
  it('recusa números com quantidade errada, DDD inexistente ou nono dígito inválido', () => {
    for (const phone of [
      '',
      '123',
      '1191234567',
      '119123456789',
      '(00) 91234-5678',
      '(20) 91234-5678',
      '(11) 81234-5678',
      '(11) 61234-5678',
    ])
      expect(isValidPhone(phone)).toBe(false);
  });
  it('formata progressivamente enquanto a pessoa digita', () => {
    expect(formatPhone('11')).toBe('(11');
    expect(formatPhone('119')).toBe('(11) 9');
    expect(formatPhone('1191234')).toBe('(11) 9123-4');
    expect(formatPhone('11912345678')).toBe('(11) 91234-5678');
    expect(formatPhone('+55 (11) 3456-7890')).toBe('(11) 3456-7890');
    expect(phoneDigits('+55 (11) 91234-5678')).toBe('11912345678');
  });
});

describe('Padrões dos campos HTML', () => {
  it('são expressões regulares válidas nos modos unicode u e v', () => {
    for (const pattern of [EMAIL_PATTERN, PHONE_PATTERN, NAME_PATTERN]) {
      expect(() => new RegExp(`^(?:${pattern})$`, 'u')).not.toThrow();
      expect(() => new RegExp(`^(?:${pattern})$`, 'v')).not.toThrow();
    }
  });
});

describe('Validação de nome', () => {
  it('aceita nomes com acentos, espaços, hífens e apóstrofos', () => {
    for (const name of ['Ana Souza', 'José D’Ávila', 'Maria-José', 'Conceição'])
      expect(isValidName(name)).toBe(true);
  });
  it('recusa nomes vazios, curtos, com números ou símbolos', () => {
    for (const name of ['', 'A', 'Ana 123', 'Ana @ Souza', '1234', '--'])
      expect(isValidName(name)).toBe(false);
  });
});
