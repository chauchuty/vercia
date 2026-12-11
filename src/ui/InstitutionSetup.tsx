import ThemeToggle from './ThemeToggle';
import SyncBadge, { type SyncState } from './SyncBadge';
import { useState, type FormEvent, type ReactNode } from 'react';
import { DEFAULT_INSTITUTION_COLOR, institutionTextColor } from '../domain/institution';
import { Building2, LogOut } from 'lucide-react';
import type { User, Institution } from '../domain/models';
import ColorSlider from './ColorSlider';
import PhoneInput from './PhoneInput';
import { EMAIL_PATTERN, isValidEmail, isValidPhone } from '../domain/validation';
import { Field, ValidatedForm, type FieldRules } from './FormValidation';
import { institutionThemes } from '../domain/themes';

const rules: FieldRules = {
  institution: (value) => {
    const name = value.trim();
    if (!name) return 'Informe o nome da instituição.';
    if (name.length < 2) return 'O nome precisa ter pelo menos 2 caracteres.';
    if (name.length > 120) return 'O nome pode ter no máximo 120 caracteres.';
    return undefined;
  },
  acronym: (value) =>
    /^[A-Za-z0-9]{4}$/.test(value.trim())
      ? undefined
      : 'Use exatamente 4 letras ou números, sem espaços.',
  phone: (value) => {
    if (!value.trim()) return 'Informe o telefone da instituição.';
    return isValidPhone(value)
      ? undefined
      : 'Informe um telefone válido com DDD, como (11) 91234-5678.';
  },
  email: (value) => {
    if (!value.trim()) return 'Informe o e-mail da instituição.';
    return isValidEmail(value) ? undefined : 'Informe um e-mail válido, como nome@dominio.com.br.';
  },
  address: (value) =>
    value.trim().length > 200 ? 'O endereço pode ter no máximo 200 caracteres.' : undefined,
};

interface Props {
  user: User;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onLogout: () => void;
  errorBox: ReactNode;
  busy: boolean;
  onBack?: () => void;
  institution?: Institution;
  syncState: SyncState;
  lastSyncAt?: Date | null;
  onRetrySync?: () => void;
}
export default function InstitutionSetup({
  user,
  onSubmit,
  onLogout,
  errorBox,
  busy,
  onBack,
  institution,
  syncState,
  lastSyncAt,
  onRetrySync,
}: Props) {
  const [acronym, setAcronym] = useState(institution?.acronym || '');
  const [color, setColor] = useState(institution?.color || DEFAULT_INSTITUTION_COLOR);
  return (
    <>
      <header className="standalone-topbar">
        <SyncBadge state={syncState} lastSyncAt={lastSyncAt} onRetry={onRetrySync} />
        <ThemeToggle />
      </header>
      <main className="auth-main" style={{ minHeight: '100vh' }}>
        <section className="auth-form">
          <span className="eyebrow">VERCIA · GESTÃO</span>
          <h1>Olá, {user.name}</h1>
          <p className="muted">
            {institution
              ? 'Atualize os dados da sua instituição.'
              : 'Crie uma instituição para organizar sua comunidade escolar.'}
          </p>
          {errorBox}
          <ValidatedForm onSubmit={onSubmit} rules={rules}>
            <Field label="Nome da instituição" name="institution">
              <input
                name="institution"
                defaultValue={institution?.name}
                required
                minLength={2}
                maxLength={120}
                autoComplete="organization"
                placeholder="Informe o nome da sua instituição"
              />
            </Field>
            <div className="form-grid">
              <Field
                label="Sigla da instituição"
                name="acronym"
                help="Exatamente 4 letras ou números."
              >
                <input
                  name="acronym"
                  required
                  minLength={4}
                  maxLength={4}
                  pattern="[A-Za-z0-9]{4}"
                  value={acronym}
                  onChange={(e) => setAcronym(e.target.value.toUpperCase())}
                  placeholder="Ex.: CHOR"
                />
              </Field>
              <label>
                Cor de referência
                <ColorSlider name="color" value={color} onChange={setColor} />
              </label>
            </div>
            <label>
              Temática visual
              <select name="theme" defaultValue={institution?.theme || 'generic'}>
                {institutionThemes.map((theme) => (
                  <option key={theme.id} value={theme.id}>
                    {theme.label}
                  </option>
                ))}
              </select>
              <small className="help">
                Define as cores e a ilustração exibidas para as pessoas desta instituição.
              </small>
            </label>
            <Field label="Telefone" name="phone" help="Informe DDD e número. Ex.: (11) 91234-5678.">
              <PhoneInput name="phone" required defaultValue={institution?.phone || ''} />
            </Field>
            <Field
              label="E-mail"
              name="email"
              help="Use um endereço completo, como nome@dominio.com.br."
            >
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                pattern={EMAIL_PATTERN}
                autoCapitalize="none"
                spellCheck={false}
                placeholder="contato@instituicao.com.br"
                defaultValue={institution?.email || ''}
              />
            </Field>
            <Field label="Endereço (opcional)" name="address" help="Máximo de 200 caracteres.">
              <input
                name="address"
                autoComplete="street-address"
                maxLength={200}
                defaultValue={institution?.address || ''}
              />
            </Field>
            <div className="institution-preview" aria-label="Prévia da identidade da instituição">
              <span
                className="institution-symbol"
                style={{ backgroundColor: color, color: institutionTextColor(color) }}
              >
                {acronym || 'SIGLA'}
              </span>
              <span>
                Identificação da instituição<small>Sua sigla e cor de referência</small>
              </span>
            </div>
            <button className="primary" disabled={busy}>
              <Building2 size={17} />
              {institution ? 'Salvar instituição' : 'Criar instituição'}
            </button>
          </ValidatedForm>
          <p className="help" style={{ marginTop: 20 }}>
            O endereço é opcional e pode ser atualizado depois.
          </p>
          <div className="navigation-actions">
            {onBack && (
              <button type="button" className="text-button navigation-button" onClick={onBack}>
                Voltar
              </button>
            )}
            <button type="button" className="text-button navigation-button" onClick={onLogout}>
              <LogOut size={16} />
              Sair
            </button>
          </div>
        </section>
      </main>
    </>
  );
}
