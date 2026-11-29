import PasswordInput from '../PasswordInput';
import PhoneInput from '../PhoneInput';
import type { DialogProps } from './types';
import { Modal } from '../components';
import { input } from '../helpers';
import { createCredentials, updateUserProfile, verifyPassword } from '../../application/auth';
import { isValidEmail, isValidName, isValidPassword, isValidPhone } from '../../domain/validation';
import { session } from '../../data/storage';
import { LogOut } from 'lucide-react';
import { Field, ValidatedForm, type FieldRules } from '../FormValidation';

const profileRules: FieldRules = {
  name: (value) => {
    if (!value.trim()) return 'Informe seu nome.';
    return isValidName(value)
      ? undefined
      : 'Informe um nome válido com ao menos duas letras, sem números ou símbolos.';
  },
  email: (value) => {
    if (!value.trim()) return 'Informe seu e-mail.';
    return isValidEmail(value) ? undefined : 'Informe um e-mail válido, como pessoa@exemplo.com.';
  },
  phone: (value) =>
    value.trim() && !isValidPhone(value)
      ? 'Informe um telefone válido com DDD, como (11) 91234-5678.'
      : undefined,
};

const rules: FieldRules = {
  current: (value) => (value ? undefined : 'Informe sua senha atual.'),
  password: (value) => {
    if (!value) return 'Informe a nova senha.';
    return isValidPassword(value)
      ? undefined
      : 'A senha deve ter pelo menos 8 caracteres, incluindo maiúscula, minúscula, número e caractere especial.';
  },
  repeat: (value, data) =>
    value === String(data.get('password') ?? '')
      ? undefined
      : 'As senhas não coincidem. Repita a mesma nova senha.',
};
export default function AccountDialog({
  modal,
  data,
  user,
  errorBox,
  busy,
  run,
  commit,
  close,
  notify,
  setUserId,
  setInstitutionId,
}: Pick<
  DialogProps,
  | 'modal'
  | 'data'
  | 'user'
  | 'errorBox'
  | 'busy'
  | 'run'
  | 'commit'
  | 'close'
  | 'notify'
  | 'setUserId'
  | 'setInstitutionId'
>) {
  return (
    <>
      {modal === 'account' && (
        <Modal title="Minha conta" onClose={close}>
          <p>
            <strong>{user.name}</strong>
            <br />
            <span className="muted">
              {user.email}
              {user.phone ? ` · ${user.phone}` : ''}
            </span>
          </p>
          {errorBox}
          <h3>Dados da conta</h3>
          <ValidatedForm
            rules={profileRules}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(() => {
                const users = updateUserProfile(
                  data.users,
                  user.id,
                  input(f, 'name'),
                  input(f, 'email'),
                  input(f, 'phone'),
                );
                commit({ ...data, users });
                notify('Dados da conta atualizados.');
              });
            }}
          >
            <Field label="Nome" name="name">
              <input name="name" required maxLength={120} defaultValue={user.name} />
            </Field>
            <Field
              label="E-mail"
              name="email"
              help="Use um endereço completo, como pessoa@exemplo.com."
            >
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                defaultValue={user.email}
              />
            </Field>
            <Field
              label="Telefone (opcional)"
              name="phone"
              help="Informe DDD e número. Ex.: (11) 91234-5678."
            >
              <PhoneInput name="phone" defaultValue={user.phone || ''} />
            </Field>
            <button className="secondary" disabled={busy}>
              Salvar dados
            </button>
          </ValidatedForm>
          <h3>Alterar senha</h3>
          <ValidatedForm
            rules={rules}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(async () => {
                if (!(await verifyPassword(user, input(f, 'current'))))
                  throw Error('Senha atual incorreta.');
                if (input(f, 'password') !== input(f, 'repeat'))
                  throw Error('As senhas não coincidem.');
                const credentials = await createCredentials(input(f, 'password'));
                commit({
                  ...data,
                  users: data.users.map((u) => (u.id === user.id ? { ...u, ...credentials } : u)),
                });
                close();
                notify('Senha alterada.');
              });
            }}
          >
            <Field label="Senha atual" name="current">
              <PasswordInput name="current" required autoComplete="current-password" />
            </Field>
            <Field
              label="Nova senha"
              name="password"
              help="Mínimo de 8 caracteres com maiúscula, minúscula, número e caractere especial."
            >
              <PasswordInput name="password" minLength={8} required autoComplete="new-password" />
            </Field>
            <Field label="Repita a nova senha" name="repeat">
              <PasswordInput name="repeat" minLength={8} required autoComplete="new-password" />
            </Field>
            <button className="primary" disabled={busy}>
              Alterar senha
            </button>
          </ValidatedForm>
          <hr />
          <button
            className="secondary account-logout"
            onClick={() => {
              session.clear();
              setUserId(null);
              setInstitutionId('');
              close();
            }}
          >
            <LogOut size={16} />
            Sair da conta
          </button>
        </Modal>
      )}
    </>
  );
}
