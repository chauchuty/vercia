import type { DialogProps } from './types';
import { Modal } from '../components';
import { uid, input } from '../helpers';
import {
  EMAIL_PATTERN,
  assertValidEmail,
  isValidEmail,
  normalizeEmail,
} from '../../domain/validation';
import { Field, ValidatedForm, type FieldRules } from '../FormValidation';
import { validInvite, membershipIsActive } from '../../application/service';
import { Link } from 'lucide-react';

const rules: FieldRules = {
  email: (value) => {
    if (!value.trim()) return 'Informe o e-mail da pessoa convidada.';
    return isValidEmail(value) ? undefined : 'Informe um e-mail válido, como pessoa@exemplo.com.';
  },
  validUntil: (value) => {
    if (!value) return undefined;
    const [year, month, day] = value.split('-').map(Number);
    const selected = new Date(year, month - 1, day);
    if (
      selected.getFullYear() !== year ||
      selected.getMonth() !== month - 1 ||
      selected.getDate() !== day
    )
      return 'Informe uma data válida.';
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return selected.getTime() < today.getTime()
      ? 'A validade do acesso não pode estar no passado.'
      : undefined;
  },
};
export default function InvitationDialog({
  modal,
  manager,
  selected,
  data,
  inst,
  members,
  categories,
  invites,
  errorBox,
  busy,
  run,
  manage,
  commit,
  close,
  notify,
  setPage,
}: Pick<
  DialogProps,
  | 'modal'
  | 'manager'
  | 'selected'
  | 'data'
  | 'inst'
  | 'members'
  | 'categories'
  | 'invites'
  | 'errorBox'
  | 'busy'
  | 'run'
  | 'manage'
  | 'commit'
  | 'close'
  | 'notify'
  | 'setPage'
>) {
  return (
    <>
      {modal === 'invite' && manager && (
        <Modal title="Convidar pessoa" onClose={close}>
          <ValidatedForm
            rules={rules}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(() => {
                manage();
                const email = assertValidEmail(input(f, 'email'));
                const normalizedEmail = normalizeEmail(email);
                const validUntil = input(f, 'validUntil');
                if (
                  validUntil &&
                  !membershipIsActive({
                    id: '',
                    userId: '',
                    institutionId: inst,
                    role: 'member',
                    active: true,
                    categoryIds: [],
                    validUntil,
                  })
                )
                  throw Error('A validade do acesso não pode estar no passado.');
                const u = data.users.find((u) => normalizeEmail(u.email) === normalizedEmail);
                if (
                  u &&
                  (u.isAdministrator ||
                    u.isManager ||
                    data.memberships.some((m) => m.userId === u.id && m.role === 'manager'))
                )
                  throw Error('Administradores e gestores não podem ser convidados como usuários.');
                if (u && members.some((m) => m.userId === u.id && membershipIsActive(m)))
                  throw Error('Esta pessoa já participa da instituição.');
                if (
                  invites.some((i) => normalizeEmail(i.email) === normalizedEmail && validInvite(i))
                )
                  throw Error('Já existe um convite pendente para este e-mail.');
                commit({
                  ...data,
                  invites: [
                    ...data.invites,
                    {
                      id: uid(),
                      institutionId: inst,
                      email,
                      role: 'member',
                      categoryIds: f.getAll('categories').map(String),
                      validUntil: validUntil || undefined,
                      expiresAt: new Date(
                        Date.now() + Number(input(f, 'minutes')) * 60000,
                      ).toISOString(),
                      used: false,
                      revoked: false,
                    },
                  ],
                });
                close();
                setPage('invites');
                notify('Convite criado. Copie o link para compartilhar.');
              });
            }}
          >
            {errorBox}
            <p className="muted">
              O convite é exclusivo para o e-mail informado. Compartilhe o link manualmente.
            </p>
            <Field
              label="E-mail"
              name="email"
              help="Use um endereço completo, com @ e domínio. Ex.: pessoa@exemplo.com."
            >
              <input
                type="email"
                name="email"
                required
                maxLength={254}
                pattern={EMAIL_PATTERN}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                defaultValue={invites.find((i) => i.id === selected)?.email || ''}
                placeholder="pessoa@exemplo.com"
              />
            </Field>
            <label>
              Validade do convite
              <select name="minutes">
                <option value="5">5 minutos</option>
                <option value="10">10 minutos</option>
                <option value="15">15 minutos</option>
                <option value="30">30 minutos</option>
              </select>
            </label>
            <Field
              label="Validade do acesso do usuário (opcional)"
              name="validUntil"
              help="O acesso termina às 23:59 do dia selecionado."
            >
              <input
                type="date"
                name="validUntil"
                defaultValue={invites.find((i) => i.id === selected)?.validUntil || ''}
              />
            </Field>
            <fieldset>
              <legend>Categorias do usuário</legend>
              {categories
                .filter((c) => !c.archived)
                .map((c) => (
                  <label className="check-label" key={c.id}>
                    <input
                      type="checkbox"
                      name="categories"
                      value={c.id}
                      defaultChecked={invites
                        .find((i) => i.id === selected)
                        ?.categoryIds?.includes(c.id)}
                    />
                    {c.name}
                  </label>
                ))}
              {!categories.some((c) => !c.archived) && (
                <small className="help">Crie categorias para associá-las aos usuários.</small>
              )}
            </fieldset>
            <button className="primary" disabled={busy}>
              <Link size={17} />
              Gerar convite
            </button>
          </ValidatedForm>
        </Modal>
      )}
    </>
  );
}
