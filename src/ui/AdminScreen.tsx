import Brand from './Brand';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  AlertTriangle,
  Building2,
  ChartNoAxesCombined,
  Download,
  LayoutDashboard,
  LogOut,
  Settings,
  Upload,
  Users,
} from 'lucide-react';
import PasswordInput from './PasswordInput';
import PhoneInput from './PhoneInput';
import ThemeToggle from './ThemeToggle';
import SyncBadge, { type SyncState } from './SyncBadge';
import AdminReports from './AdminReports';
import {
  DATABASE_WARNING_BYTES,
  FIRESTORE_DOCUMENT_LIMIT,
  databaseSizeBytes,
  formatBytes,
} from '../data/size';
import type { Database, User } from '../domain/models';
import {
  backupFileName,
  parseDatabase,
  serializeDatabase,
  saveRollback,
  loadRollback,
  clearRollback,
} from '../data/storage';
import { date } from './helpers';
import { Modal } from './components';
import { createCredentials, updateUserProfile } from '../application/auth';
import {
  EMAIL_PATTERN,
  NAME_PATTERN,
  isValidEmail,
  isValidName,
  isValidPassword,
  isValidPhone,
} from '../domain/validation';
import { Field, ValidatedForm, type FieldRules } from './FormValidation';
import { input } from './helpers';

const MAX_BACKUP_BYTES = 10 * 1024 * 1024;

const createManagerRules: FieldRules = {
  name: (value) => {
    if (!value.trim()) return 'Informe o nome do gestor.';
    return isValidName(value)
      ? undefined
      : 'Informe um nome válido com ao menos duas letras, sem números ou símbolos.';
  },
  email: (value) => {
    if (!value.trim()) return 'Informe o e-mail do gestor.';
    return isValidEmail(value) ? undefined : 'Informe um e-mail válido, como pessoa@exemplo.com.';
  },
  phone: (value) =>
    value.trim() && !isValidPhone(value)
      ? 'Informe um telefone válido com DDD, como (11) 91234-5678.'
      : undefined,
  password: (value) => {
    if (!value) return 'Crie uma senha inicial.';
    return isValidPassword(value)
      ? undefined
      : 'A senha deve ter pelo menos 8 caracteres, incluindo maiúscula, minúscula, número e caractere especial.';
  },
};

const editManagerRules: FieldRules = {
  ...createManagerRules,
  password: (value) =>
    value && !isValidPassword(value)
      ? 'A senha deve ter pelo menos 8 caracteres, incluindo maiúscula, minúscula, número e caractere especial.'
      : undefined,
};

interface Props {
  data: Database;
  user: User;
  onCreate: (event: FormEvent<HTMLFormElement>) => void;
  onLogout: () => void;
  onAccount: () => void;
  errorBox: ReactNode;
  busy: boolean;
  run: (action: () => void | Promise<void>) => Promise<void>;
  commit: (data: Database) => void;
  syncState: SyncState;
  lastSyncAt?: Date | null;
  onRetrySync: () => void;
  clearError: () => void;
  notify: (message: string) => void;
}
export default function AdminScreen({
  data,
  user,
  onCreate,
  onLogout,
  onAccount,
  errorBox,
  busy,
  run,
  commit,
  syncState,
  lastSyncAt,
  onRetrySync,
  clearError,
  notify,
}: Props) {
  const [page, setPage] = useState<'dashboard' | 'managers' | 'reports'>('dashboard');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hasRollback, setHasRollback] = useState<boolean>(() => !!loadRollback());
  const backupInput = useRef<HTMLInputElement>(null);
  const managers = data.users.filter(
    (u) =>
      !u.isAdministrator &&
      (u.isManager || data.memberships.some((m) => m.userId === u.id && m.role === 'manager')),
  );
  const activities = [...(data.managerActivities || [])].reverse();
  const databaseSize = databaseSizeBytes(data);
  const editing = managers.find((manager) => manager.id === editingId);

  function exportBackup() {
    const blob = new Blob([serializeDatabase(data)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = backupFileName();
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('Backup exportado.');
  }

  function importBackup(file: File) {
    run(async () => {
      if (file.size > MAX_BACKUP_BYTES)
        throw Error('O arquivo de backup deve ter no máximo 10 MB.');
      const imported = parseDatabase(await file.text());
      const summary = `${imported.users.length} conta(s), ${imported.institutions.length} instituição(ões), ${imported.memberships.length} vínculo(s), ${imported.categories.length} categoria(s), ${imported.invites.length} convite(s) e ${imported.notices.length} notificação(ões)`;
      if (
        !window.confirm(
          `Importar este backup com ${summary}? A importação substitui todos os dados atuais deste navegador. Deseja continuar?`,
        )
      )
        return;
      saveRollback(data);
      commit(imported);
      setHasRollback(true);
      notify('Backup importado. Se sua conta não estiver no arquivo, entre novamente.');
    });
  }
  function undoImport() {
    const backup = loadRollback();
    if (!backup) {
      notify('Nenhum backup de reversão disponível.');
      return;
    }
    if (!window.confirm('Desfazer a última importação e restaurar os dados anteriores?')) return;
    run(() => {
      commit(backup);
      clearRollback();
      setHasRollback(false);
      notify('Importação desfeita.');
    });
  }
  return (
    <div className="app-shell admin-shell">
      <aside className="sidebar">
        <Brand />
        <div className="admin-sidebar-title">
          <span className="eyebrow">ADMINISTRAÇÃO</span>
        </div>
        <nav aria-label="Navegação do administrador">
          <button
            className={page === 'dashboard' ? 'active' : ''}
            aria-current={page === 'dashboard' ? 'page' : undefined}
            onClick={() => setPage('dashboard')}
          >
            <LayoutDashboard size={19} /> Dashboard
          </button>
          <button
            className={page === 'managers' ? 'active' : ''}
            aria-current={page === 'managers' ? 'page' : undefined}
            onClick={() => setPage('managers')}
          >
            <Users size={19} /> Gestores
          </button>
          <button
            className={page === 'reports' ? 'active' : ''}
            aria-current={page === 'reports' ? 'page' : undefined}
            onClick={() => setPage('reports')}
          >
            <ChartNoAxesCombined size={19} /> Relatórios
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="profile">
            <span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span>
            <div>
              <strong>{user.name}</strong>
              <small>Administrador</small>
            </div>
            <button className="icon-button" aria-label="Sair" onClick={onLogout}>
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar admin-topbar">
          <span>
            Administração{' '}
            <strong>
              {page === 'dashboard' ? 'Dashboard' : page === 'managers' ? 'Gestores' : 'Relatórios'}
            </strong>
          </span>
          <div className="admin-topbar-actions">
            <SyncBadge state={syncState} lastSyncAt={lastSyncAt} onRetry={onRetrySync} />
            <ThemeToggle />
            <button className="icon-button" aria-label="Minha conta" onClick={onAccount}>
              <Settings size={19} />
            </button>
            <button className="icon-button" aria-label="Sair" onClick={onLogout}>
              <LogOut size={19} />
            </button>
          </div>
        </header>
        <main className="main-content admin-content">
          {page === 'dashboard' ? (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">ADMINISTRAÇÃO</span>
                  <h1>Olá, {user.name.split(' ')[0]}</h1>
                  <p>Acompanhe a atividade dos gestores.</p>
                </div>
              </div>
              <div className="admin-stats">
                <article className="stat">
                  <div>
                    <span>Gestores cadastrados</span>
                    <span className="stat-icon green">
                      <Users size={19} />
                    </span>
                  </div>
                  <strong>{managers.length}</strong>
                  <small>Contas de gestor</small>
                </article>
                <article className="stat">
                  <div>
                    <span>Instituições</span>
                    <span className="stat-icon blue">
                      <Building2 size={19} />
                    </span>
                  </div>
                  <strong>{data.institutions.length}</strong>
                  <small>Instituições cadastradas</small>
                </article>
              </div>
              <section className="panel admin-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Atividades dos gestores</h2>
                    <p>
                      {syncState === 'local' || syncState === 'offline'
                        ? 'Alterações registradas neste navegador.'
                        : 'Alterações registradas no banco compartilhado.'}
                    </p>
                  </div>
                </div>
                {activities.length ? (
                  <ul className="admin-activity-list">
                    {activities.map((activity) => (
                      <li key={activity.id}>
                        <strong>
                          {data.users.find((u) => u.id === activity.userId)?.name || 'Gestor'}
                        </strong>
                        <span>{activity.description}</span>
                        <small>{date(activity.at)}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="admin-empty">Nenhuma atividade registrada ainda.</p>
                )}
              </section>
              <section className="panel admin-panel">
                <div className="panel-heading">
                  <div>
                    <h2>Backup dos dados</h2>
                    <p>Exporte uma cópia dos dados atuais ou restaure um backup.</p>
                    <p className="help backup-size">
                      Tamanho atual: {formatBytes(databaseSize)} de{' '}
                      {formatBytes(FIRESTORE_DOCUMENT_LIMIT)} por documento.
                    </p>
                    {databaseSize >= DATABASE_WARNING_BYTES && (
                      <p className="help backup-warning">
                        <AlertTriangle size={14} /> O banco está ficando grande. Arquive
                        notificações antigas para não atingir o limite do Firestore.
                      </p>
                    )}
                  </div>
                </div>
                <div className="admin-panel-body">
                  {errorBox}
                  <div className="backup-actions">
                    <button
                      className="secondary"
                      type="button"
                      onClick={exportBackup}
                      disabled={busy}
                    >
                      <Download size={16} />
                      Exportar backup
                    </button>
                    <button
                      className="secondary"
                      type="button"
                      onClick={() => backupInput.current?.click()}
                      disabled={busy}
                    >
                      <Upload size={16} />
                      Importar backup
                    </button>
                    {hasRollback && (
                      <button
                        className="secondary"
                        type="button"
                        onClick={undoImport}
                        disabled={busy}
                      >
                        <Download size={16} />
                        Desfazer importação
                      </button>
                    )}
                    <input
                      ref={backupInput}
                      type="file"
                      accept="application/json,.json"
                      hidden
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        event.target.value = '';
                        if (file) importBackup(file);
                      }}
                    />
                  </div>
                  <p className="help">
                    A importação substitui todos os dados atuais. Guarde o arquivo exportado em um
                    local seguro.
                  </p>
                </div>
              </section>
            </>
          ) : page === 'reports' ? (
            <AdminReports data={data} managers={managers} />
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">ADMINISTRAÇÃO</span>
                  <h1>Gestores</h1>
                  <p>Crie contas e consulte os gestores cadastrados.</p>
                </div>
              </div>
              <div className="admin-manager-grid">
                <section className="panel admin-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Criar gestor</h2>
                      <p>Informe os dados para criar a conta.</p>
                    </div>
                  </div>
                  <div className="admin-panel-body">
                    {errorBox}
                    <ValidatedForm
                      className="admin-form"
                      rules={createManagerRules}
                      onSubmit={onCreate}
                    >
                      <Field label="Nome" name="name">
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
                      <Field
                        label="E-mail"
                        name="email"
                        help="Use um endereço completo, com @ e domínio. Ex.: pessoa@exemplo.com."
                      >
                        <input
                          name="email"
                          type="email"
                          required
                          maxLength={254}
                          pattern={EMAIL_PATTERN}
                          autoComplete="email"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder="pessoa@exemplo.com"
                        />
                      </Field>
                      <Field
                        label="Telefone (opcional)"
                        name="phone"
                        help="Informe DDD e número. Ex.: (11) 91234-5678."
                      >
                        <PhoneInput name="phone" />
                      </Field>
                      <Field
                        label="Senha inicial"
                        name="password"
                        help="Mínimo de 8 caracteres com maiúscula, minúscula, número e caractere especial."
                      >
                        <PasswordInput
                          name="password"
                          minLength={8}
                          required
                          autoComplete="new-password"
                        />
                      </Field>
                      <button className="primary" disabled={busy}>
                        Criar conta de gestor
                      </button>
                    </ValidatedForm>
                  </div>
                </section>
                <section className="panel admin-panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Gestores cadastrados</h2>
                      <p>
                        {managers.length} {managers.length === 1 ? 'conta' : 'contas'}
                      </p>
                    </div>
                  </div>
                  {managers.length ? (
                    <ul className="admin-manager-list">
                      {managers.map((manager) => (
                        <li key={manager.id}>
                          <span className="avatar">{manager.name.slice(0, 2).toUpperCase()}</span>
                          <div>
                            <strong>{manager.name}</strong>
                            <small>
                              {manager.email}
                              {manager.phone ? ` · ${manager.phone}` : ''}
                            </small>
                          </div>
                          <button
                            className="secondary admin-edit-button"
                            onClick={() => {
                              clearError();
                              setEditingId(manager.id);
                            }}
                            aria-label={`Editar ${manager.name}`}
                          >
                            Editar
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="admin-empty">Nenhum gestor cadastrado.</p>
                  )}
                </section>
              </div>
            </>
          )}
        </main>
      </div>
      {editing && (
        <Modal
          title="Editar gestor"
          onClose={() => {
            setEditingId(null);
            clearError();
          }}
        >
          <p className="help">
            Altere os dados da conta. A senha só será alterada se você informar uma nova.
          </p>
          <ValidatedForm
            rules={editManagerRules}
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              run(async () => {
                if (!user.isAdministrator) throw Error('Acesso de administrador necessário.');
                const password = input(form, 'password');
                const users = updateUserProfile(
                  data.users,
                  editing.id,
                  input(form, 'name'),
                  input(form, 'email'),
                  input(form, 'phone'),
                );
                const credentials = password ? await createCredentials(password) : null;
                commit({
                  ...data,
                  users: credentials
                    ? users.map((u) => (u.id === editing.id ? { ...u, ...credentials } : u))
                    : users,
                });
                setEditingId(null);
                notify('Dados do gestor atualizados.');
              });
            }}
          >
            {errorBox}
            <Field label="Nome" name="name">
              <input
                name="name"
                defaultValue={editing.name}
                required
                minLength={2}
                maxLength={120}
                pattern={NAME_PATTERN}
                autoComplete="name"
              />
            </Field>
            <Field
              label="E-mail"
              name="email"
              help="Use um endereço completo, com @ e domínio. Ex.: pessoa@exemplo.com."
            >
              <input
                name="email"
                type="email"
                defaultValue={editing.email}
                required
                maxLength={254}
                pattern={EMAIL_PATTERN}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
              />
            </Field>
            <Field
              label="Telefone (opcional)"
              name="phone"
              help="Informe DDD e número. Ex.: (11) 91234-5678."
            >
              <PhoneInput name="phone" defaultValue={editing.phone || ''} />
            </Field>
            <Field
              label="Nova senha (opcional)"
              name="password"
              help="Mínimo de 8 caracteres com maiúscula, minúscula, número e caractere especial."
            >
              <PasswordInput name="password" minLength={8} autoComplete="new-password" />
            </Field>
            <button className="primary" disabled={busy}>
              Salvar alterações
            </button>
          </ValidatedForm>
        </Modal>
      )}
    </div>
  );
}
