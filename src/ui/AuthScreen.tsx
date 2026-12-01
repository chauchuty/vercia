import Brand from './Brand';
import ThemeToggle from './ThemeToggle';
import SyncBadge, { type SyncState } from './SyncBadge';
import PasswordInput from './PasswordInput';
import type { FormEvent, ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { Database, Invite, User } from '../domain/models';
import { validInvite } from '../application/service';
import { EMAIL_PATTERN, NAME_PATTERN, isValidEmail, isValidName } from '../domain/validation';
import { Field, ValidatedForm, type FieldRules } from './FormValidation';

const acceptRules: FieldRules = {
  name: (value, data) => {
    if (!data.has('name')) return undefined;
    if (!value.trim()) return 'Informe seu nome.';
    return isValidName(value)
      ? undefined
      : 'Informe um nome válido com ao menos duas letras, sem números ou símbolos.';
  },
  password: (value, data) => {
    if (!value) return 'Informe sua senha.';
    return data.has('name') && value.length < 8
      ? 'Use uma senha com pelo menos 8 caracteres.'
      : undefined;
  },
};

const loginRules: FieldRules = {
  email: (value) => {
    if (!value.trim()) return 'Informe seu e-mail.';
    return isValidEmail(value) ? undefined : 'Informe um e-mail válido, como voce@colegio.com.br.';
  },
  password: (value) => (value ? undefined : 'Informe sua senha.'),
};

interface Props {
  data: Database;
  user: User | undefined;
  invite: Invite | undefined;
  inviteToken: string;
  errorBox: ReactNode;
  busy: boolean;
  syncState: SyncState;
  lastSyncAt?: Date | null;
  onRetrySync: () => void;
  onAccept: (e: FormEvent<HTMLFormElement>) => void;
  onLogin: (e: FormEvent<HTMLFormElement>) => void;
  onBack: () => void;
}
export default function AuthScreen({
  data,
  user,
  invite,
  inviteToken,
  errorBox,
  busy,
  syncState,
  lastSyncAt,
  onRetrySync,
  onAccept,
  onLogin,
  onBack,
}: Props) {
  return (
    <div className="auth-shell">
      <header className="standalone-topbar">
        <ThemeToggle />
        <SyncBadge state={syncState} lastSyncAt={lastSyncAt} onRetry={onRetrySync} />
      </header>
      <main className="auth-main">
        <div className="auth-form">
          <Brand />

          <h1>{inviteToken ? 'Você foi convidado' : 'Entrar'}</h1>
          <p className="muted">
            {inviteToken
              ? `Acesse ${data.institutions.find((i) => i.id === invite?.institutionId)?.name || 'a instituição'} com segurança.`
              : 'Acesse suas notificações e sua instituição.'}
          </p>
          {errorBox}
          {inviteToken && (!invite || !validInvite(invite)) && (
            <p className="error" role="alert">
              Este convite é inválido, expirou, foi revogado ou já foi utilizado. Solicite um novo
              link ao gestor. Em outro navegador, os convites locais não estarão disponíveis.
            </p>
          )}
          {inviteToken ? (
            <ValidatedForm onSubmit={onAccept} rules={acceptRules}>
              <label>
                E-mail convidado
                <input value={invite?.email || ''} disabled />
              </label>
              {!user && (
                <>
                  {!data.users.some((u) => u.email === invite?.email) && (
                    <Field label="Seu nome" name="name">
                      <input
                        name="name"
                        required
                        minLength={2}
                        maxLength={120}
                        pattern={NAME_PATTERN}
                        autoComplete="name"
                        placeholder="Ex.: Ana Souza"
                      />
                    </Field>
                  )}
                  <Field label="Senha" name="password" help="Mínimo de 8 caracteres.">
                    <PasswordInput
                      name="password"
                      required
                      minLength={8}
                      autoComplete="current-password"
                    />
                  </Field>
                </>
              )}
              <button className="primary" disabled={busy || !invite || !validInvite(invite)}>
                {busy ? 'Aguarde…' : 'Aceitar convite'}
                <ArrowUpRight size={17} />
              </button>
              <button type="button" className="text-button navigation-button" onClick={onBack}>
                Voltar ao acesso
              </button>
            </ValidatedForm>
          ) : (
            <ValidatedForm onSubmit={onLogin} rules={loginRules}>
              <Field label="E-mail" name="email">
                <input
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  pattern={EMAIL_PATTERN}
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="voce@colegio.com.br"
                />
              </Field>
              <Field label="Senha" name="password">
                <PasswordInput
                  name="password"
                  required
                  autoComplete="current-password"
                  placeholder="Sua senha"
                />
              </Field>
              <button className="primary" disabled={busy}>
                {busy ? 'Entrando…' : 'Entrar no Vercia'}
                <ArrowUpRight size={17} />
              </button>
              <p className="help">
                Primeiro acesso? Utilize o link de convite enviado pela sua instituição. Sem acesso
                à senha? Procure um gestor.
              </p>
            </ValidatedForm>
          )}
          <div className="local-note">
            <span />
            {syncState === 'online'
              ? 'Banco compartilhado · dados sincronizados entre dispositivos'
              : syncState === 'offline'
                ? 'Sem conexão · usando a cópia deste navegador'
                : syncState === 'connecting'
                  ? 'Conectando ao banco compartilhado…'
                  : 'Versão local · dados salvos neste navegador'}
          </div>
        </div>
      </main>
    </div>
  );
}
