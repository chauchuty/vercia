import { describe, it, expect } from 'vitest';
import {
  createCredentials,
  createUser,
  markTutorialSeen,
  updateUserProfile,
  verifyPassword,
} from './auth';
import type { User } from '../domain/models';

const users: User[] = [
  {
    id: 'u1',
    name: 'Ana Souza',
    email: 'ana@exemplo.com',
    phone: '(11) 91234-5678',
    salt: 'salt-1',
    hash: 'hash-1',
    isManager: true,
  },
  {
    id: 'u2',
    name: 'Bia Lima',
    email: 'bia@exemplo.com',
    salt: 'salt-2',
    hash: 'hash-2',
  },
];

describe('Contas de usuário', () => {
  it('cria a conta com nome, e-mail e telefone normalizados', async () => {
    const user = await createUser(
      ' Ana Souza ',
      'ANA@Exemplo.COM ',
      'SenhaTeste123!',
      '11912345678',
    );
    expect(user).toMatchObject({
      name: 'Ana Souza',
      email: 'ana@exemplo.com',
      phone: '(11) 91234-5678',
    });
    expect(await verifyPassword(user, 'SenhaTeste123!')).toBe(true);
    expect(await verifyPassword(user, 'senha-incorreta')).toBe(false);
  });

  it('aceita telefone opcional e recusa dados inválidos', async () => {
    expect(
      (await createUser('Ana Souza', 'ana@exemplo.com', 'SenhaTeste123!', '')).phone,
    ).toBeUndefined();
    await expect(createUser('Ana 123', 'ana@exemplo.com', 'SenhaTeste123!')).rejects.toThrow(
      'nome',
    );
    await expect(createUser('Ana Souza', 'ana@exemplo', 'SenhaTeste123!')).rejects.toThrow(
      'e-mail',
    );
    await expect(createUser('Ana Souza', 'ana@exemplo.com', '1234567')).rejects.toThrow('senha');
    await expect(
      createUser('Ana Souza', 'ana@exemplo.com', 'SenhaTeste123!', '123'),
    ).rejects.toThrow('telefone');
  });

  it('atualiza o perfil preservando senha e permissões', () => {
    const updated = updateUserProfile(
      users,
      'u1',
      'Ana Silva',
      'ana.silva@exemplo.com',
      '1134567890',
    );
    expect(updated[0]).toMatchObject({
      id: 'u1',
      name: 'Ana Silva',
      email: 'ana.silva@exemplo.com',
      phone: '(11) 3456-7890',
      salt: 'salt-1',
      hash: 'hash-1',
      isManager: true,
    });
    expect(updated[1]).toBe(users[1]);
  });

  it('recusa e-mail duplicado, telefone inválido e conta inexistente', () => {
    expect(() => updateUserProfile(users, 'u1', 'Ana Souza', 'bia@exemplo.com')).toThrow(
      'Já existe uma conta',
    );
    expect(() => updateUserProfile(users, 'u1', 'Ana Souza', 'ana@exemplo.com', '123')).toThrow(
      'telefone',
    );
    expect(() => updateUserProfile(users, 'x', 'Ana Souza', 'ana@exemplo.com')).toThrow(
      'não encontrada',
    );
  });

  it('gera credenciais novas sem depender do perfil atual', async () => {
    const credentials = await createCredentials('OutraSenha123!');
    expect(credentials.hash).toHaveLength(64);
    expect(credentials.salt).toBeTruthy();
    await expect(createCredentials('curta')).rejects.toThrow('senha');
  });

  it('marca o tutorial como visto sem alterar os outros dados da conta', () => {
    const updated = markTutorialSeen(users, 'u1');
    expect(updated[0]).toMatchObject({
      id: 'u1',
      tutorialSeen: true,
      name: 'Ana Souza',
      hash: 'hash-1',
      isManager: true,
    });
    expect(updated[1]).toBe(users[1]);
    expect(() => markTutorialSeen(users, 'x')).toThrow('não encontrada');
  });
});
