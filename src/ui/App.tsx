import Brand from './Brand';
import { createInstitution, institutionTextColor } from '../domain/institution';
import { getInstitutionTheme } from '../domain/themes';
import { categoryColor, categoryIcon } from './categoryIcons';
import AccountDialog from './dialogs/AccountDialog';
import ArchiveDialog from './dialogs/ArchiveDialog';
import DeleteDraftDialog from './dialogs/DeleteDraftDialog';
import NoticeReport from './dialogs/NoticeReport';
import ReadingDialog from './dialogs/ReadingDialog';
import MemberDialog from './dialogs/MemberDialog';
import CategoryDialog from './dialogs/CategoryDialog';
import InvitationDialog from './dialogs/InvitationDialog';
import InviteDetails from './dialogs/InviteDetails';
import NoticeEditor from './dialogs/NoticeEditor';
import Dashboard from './Dashboard';
import InstitutionSetup from './InstitutionSetup';
import InstitutionPicker from './InstitutionPicker';
import AuthScreen from './AuthScreen';
import Tutorial from './Tutorial';
import UserWorkspace from './UserWorkspace';
import ThemeToggle from './ThemeToggle';
import { Pagination } from './Pagination';
import AdminScreen from './AdminScreen';
import NoticeTable from './NoticeTable';
import { Empty } from './components';
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import {
  Bell,
  LayoutDashboard,
  Users,
  Tags,
  Link,
  LogOut,
  Plus,
  ArrowUpRight,
  Search,
  Check,
  ChevronRight,
  Building2,
  AlertTriangle,
  Copy,
  Send,
} from 'lucide-react';
import type { Database, Notice, Priority, User } from '../domain/models';
import { loadDatabase, saveDatabase, session, DATABASE_KEY } from '../data/storage';
import { remoteDatabase, isRemoteConflict } from '../data/remoteDatabase';
import SyncBadge, { type SyncState } from './SyncBadge';
import { createUser, markTutorialSeen, normalizeEmail, verifyPassword } from '../application/auth';
import {
  publishNotice,
  publishScheduledNotices,
  recordReceipt,
  requireManager,
  scheduleNotice,
  validInvite,
  membershipIsActive,
  editPublishedNotice,
} from '../application/service';
import { uid, date, input } from './helpers';
import { assertValidEmail, assertValidName, assertValidPhone } from '../domain/validation';
import {
  assertInstitutionAddress,
  assertNoticeContent,
  assertScheduledAt,
} from '../domain/content';

/** Remove o convite da URL sem descartar outros parÃ¢metros (ex.: ?local=1). */
function clearInviteFromUrl() {
  const params = new URLSearchParams(location.search);
  params.delete('invite');
  const query = params.toString();
  history.replaceState(null, '', `${location.pathname}${query ? `?${query}` : ''}`);
}

export default function App() {
  const [initial] = useState(() => {
    try {
      return { db: loadDatabase(), error: '' };
    } catch (e) {
      return { db: null, error: (e as Error).message };
    }
  });
  const [db, setDb] = useState<Database | null>(initial.db);
  const [userId, setUserId] = useState(() => {
    const id = session.get();
    if (!id) return null;
    if (initial.db?.users.some((user) => user.id === id)) return id;
    session.clear();
    return null;
  });
  const [institutionId, setInstitutionId] = useState('');
  const [creatingInstitution, setCreatingInstitution] = useState(false);
  const [editingInstitution, setEditingInstitution] = useState(false);
  const [page, setPage] = useState('dashboard');
  const [error, setError] = useState(initial.error);
  const [syncState, setSyncState] = useState<SyncState>(
    remoteDatabase.enabled ? 'connecting' : 'local',
  );
  const [retryKey, setRetryKey] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  // SÃ³ gravamos no banco compartilhado depois de carregar a versÃ£o do servidor;
  // caso contrÃ¡rio a cÃ³pia local antiga poderia sobrescrever dados de outros usuÃ¡rios.
  const [remoteReady, setRemoteReady] = useState(!remoteDatabase.enabled);
  // AlteraÃ§Ã£o que nÃ£o chegou ao servidor (ex.: queda de rede durante a gravaÃ§Ã£o).
  // Ã‰ reenviada antes de recarregar, para nÃ£o ser descartada silenciosamente.
  const pendingSave = useRef<Database | null>(null);
  async function retryRemote() {
    if (!remoteDatabase.enabled) return;
    if (pendingSave.current) {
      try {
        await remoteDatabase.save(pendingSave.current);
        pendingSave.current = null;
        setSyncState('online');
        setRemoteReady(true);
        setLastSyncAt(new Date());
        setError('');
        return;
      } catch (error) {
        if (!isRemoteConflict(error)) {
          setSyncState('offline');
          setError(`NÃ£o foi possÃ­vel salvar no banco compartilhado: ${(error as Error).message}`);
          return;
        }
        pendingSave.current = null;
        setError((error as Error).message);
      }
    }
    setRemoteReady(false);
    setSyncState('connecting');
    setRetryKey((key) => key + 1);
  }
  const [toast, setToast] = useState('');
  const [busy, setBusy] = useState(false);
  const [modal, setModal] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [peoplePage, setPeoplePage] = useState(1);
  const [invitePage, setInvitePage] = useState(1);
  const [inviteToken, setInviteToken] = useState(
    new URLSearchParams(location.search).get('invite') || '',
  );
  useEffect(() => {
    // Com o banco compartilhado, outras abas chegam pelo Firestore; observar o
    // LocalStorage aqui aplicaria uma cÃ³pia local possivelmente desatualizada.
    if (remoteDatabase.enabled) return;
    const sync = (event: StorageEvent) => {
      if (event.key === DATABASE_KEY) {
        try {
          setDb(loadDatabase());
        } catch (e) {
          setError((e as Error).message);
        }
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  function applyRemote(next: Database) {
    saveDatabase(next);
    setDb(next);
    setSyncState('online');
    setRemoteReady(true);
    setLastSyncAt(new Date());
    const id = session.get();
    if (id && !next.users.some((user) => user.id === id)) {
      session.clear();
      setUserId(null);
    }
  }
  // Banco compartilhado (Firestore): carrega, acompanha alteraÃ§Ãµes de outros
  // dispositivos e mantÃ©m a cÃ³pia local como cache/fallback offline.
  useEffect(() => {
    if (!remoteDatabase.enabled) return;
    let active = true;
    let retryTimer: number | undefined;
    const scheduleRetry = () => {
      window.clearTimeout(retryTimer);
      retryTimer = window.setTimeout(() => {
        if (active) retryRemote();
      }, 30000);
    };
    const retryOnReconnect = () => {
      if (active) retryRemote();
    };
    window.addEventListener('online', retryOnReconnect);
    const apply = (next: Database) => {
      if (active) applyRemote(next);
    };
    const attempt = () => {
      const timeout = new Promise<never>((_, reject) => {
        window.setTimeout(
          () => reject(Error('Tempo esgotado ao carregar o banco compartilhado.')),
          15000,
        );
      });
      Promise.race([remoteDatabase.load(), timeout])
        .then(async (remote) => {
          if (!active) return;
          if (remote) {
            apply(remote);
            setRemoteReady(true);
            return;
          }
          // Primeiro acesso ao projeto: publica a base local como semente.
          if (initial.db) await remoteDatabase.save(initial.db);
          if (active) {
            setRemoteReady(true);
            setSyncState('online');
          }
        })
        .catch((e: Error) => {
          if (active) {
            setSyncState('offline');
            setError(`Banco compartilhado indisponÃ­vel: ${e.message}`);
            scheduleRetry();
          }
        });
    };
    if (navigator.onLine) attempt();
    else {
      // Sem internet: nÃ£o espera o tempo limite; usa a cÃ³pia local na hora.
      setSyncState('offline');
      setError('Sem conexÃ£o. Usando os dados salvos neste dispositivo.');
      scheduleRetry();
    }
    const unsubscribe = remoteDatabase.subscribe(apply, (e) => {
      if (active) {
        setSyncState('offline');
        setError(`Banco compartilhado indisponÃ­vel: ${e.message}`);
        scheduleRetry();
      }
    });
    return () => {
      active = false;
      window.clearTimeout(retryTimer);
      window.removeEventListener('online', retryOnReconnect);
      unsubscribe();
    };
  }, [initial.db, retryKey]);
  useEffect(() => {
    if (!remoteDatabase.enabled) return;
    // Perder a conexÃ£o no meio da sessÃ£o tambÃ©m bloqueia gravaÃ§Ãµes: sem isso,
    // a alteraÃ§Ã£o ficaria sÃ³ no navegador e seria descartada ao reconectar.
    const goOffline = () => {
      setSyncState('offline');
      setRemoteReady(false);
    };
    window.addEventListener('offline', goOffline);
    return () => window.removeEventListener('offline', goOffline);
  }, []);
  useEffect(() => {
    if (!db) return;
    const publishDue = () => {
      // Agendamentos sÃ£o publicados somente com o banco compartilhado ativo;
      // ao reconectar o ciclo recomeÃ§a e publica o que estiver vencido.
      if (remoteDatabase.enabled && !remoteReady) return;
      const next = publishScheduledNotices(db);
      if (next === db) return;
      try {
        commit(next);
      } catch {
        // Sem conexÃ£o: tenta de novo no prÃ³ximo ciclo.
      }
    };
    publishDue();
    const timer = window.setInterval(publishDue, 30000);
    return () => window.clearInterval(timer);
  }, [db, remoteReady]);
  useEffect(() => {
    setPeoplePage(1);
    setInvitePage(1);
  }, [institutionId]);
  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(''), 4500);
  }
  function commit(next: Database, options: { allowOffline?: boolean } = {}) {
    // Sem o banco compartilhado carregado, gravar sÃ³ no navegador daria a
    // impressÃ£o de que a aÃ§Ã£o foi salva â€” e ela seria descartada ao reconectar.
    if (remoteDatabase.enabled && !options.allowOffline && !remoteReady)
      throw Error(
        'Sem conexÃ£o com o banco compartilhado. A alteraÃ§Ã£o nÃ£o foi salva; tente novamente quando a conexÃ£o voltar.',
      );
    const actor = db?.users.find((u) => u.id === userId);
    if (
      db &&
      actor &&
      !actor.isAdministrator &&
      (actor.isManager ||
        db.memberships.some((m) => m.userId === actor.id && m.active && m.role === 'manager'))
    ) {
      const labels = {
        institutions: 'instituiÃ§Ãµes',
        memberships: 'vÃ­nculos',
        categories: 'categorias',
        invites: 'convites',
        notices: 'notificaÃ§Ãµes',
      } as const;
      const changes = (Object.keys(labels) as (keyof typeof labels)[]).filter(
        (key) => JSON.stringify(db[key]) !== JSON.stringify(next[key]),
      );
      if (changes.length)
        next = {
          ...next,
          managerActivities: [
            ...(db.managerActivities || []),
            {
              id: uid(),
              userId: actor.id,
              at: new Date().toISOString(),
              description: `Atualizou ${changes.map((key) => labels[key]).join(', ')}.`,
            },
          ],
        };
    }
    saveDatabase(next);
    setDb(next);
    if (remoteDatabase.enabled && remoteReady)
      void remoteDatabase
        .save(next)
        .then(() => {
          pendingSave.current = null;
          setLastSyncAt(new Date());
        })
        .catch((e: Error) => {
          if (isRemoteConflict(e)) {
            pendingSave.current = null;
            setError(e.message);
            void remoteDatabase
              .load()
              .then((remote) => {
                if (remote) applyRemote(remote);
              })
              .catch(() => {});
            return;
          }
          pendingSave.current = next;
          setSyncState('offline');
          setError(
            `NÃ£o foi possÃ­vel salvar no banco compartilhado: ${e.message} A alteraÃ§Ã£o ficou pendente e serÃ¡ reenviada.`,
          );
        });
    if (userId && !next.users.some((user) => user.id === userId)) {
      session.clear();
      setUserId(null);
    }
  }
  async function run(action: () => void | Promise<void>) {
    setError('');
    setBusy(true);
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (!db)
    return (
      <main className="fatal">
        <h1>NÃ£o foi possÃ­vel abrir o Vercia</h1>
        <p role="alert">{error}</p>
      </main>
    );
  if (syncState === 'connecting')
    return (
      <main className="fatal">
        <h1>Conectando ao banco compartilhadoâ€¦</h1>
        <p>Carregando os dados mais recentes antes de liberar o acesso.</p>
      </main>
    );
  const data = db;
  const user = db.users.find((u) => u.id === userId);
  const memberships = db.memberships.filter((m) => m.userId === userId && membershipIsActive(m));
  const membership = memberships.find((m) => m.institutionId === institutionId) || memberships[0];
  const institution = db.institutions.find((i) => i.id === membership?.institutionId);
  const inst = institution?.id || '';
  const manager = membership?.role === 'manager';
  function manage() {
    if (!user) throw Error('Entre na sua conta.');
    requireManager(data, user.id, inst);
  }
  function openModal(kind: string, id?: string) {
    setSelected(id || null);
    setError('');
    setModal(kind);
  }
  function close() {
    setModal(null);
    setError('');
  }
  function login(u: User) {
    session.set(u.id);
    setUserId(u.id);
    setInstitutionId('');
    setPage('dashboard');
  }
  async function authenticate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(async () => {
      const u = data.users.find(
        (u) => normalizeEmail(u.email) === normalizeEmail(input(f, 'email')),
      );
      if (!u || !(await verifyPassword(u, input(f, 'password'))))
        throw Error('E-mail ou senha incorretos.');
      login(u);
    });
  }
  function institutionContact(form: FormData) {
    const phone = assertValidPhone(input(form, 'phone'));
    const email = assertValidEmail(input(form, 'email'));
    return { phone, email, address: assertInstitutionAddress(input(form, 'address')) };
  }
  async function setup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(async () => {
      if (
        !user ||
        user.isAdministrator ||
        !(user.isManager || memberships.some((m) => m.role === 'manager'))
      )
        throw Error('Somente gestores podem criar instituiÃ§Ãµes.');
      const name = input(f, 'institution');
      const id = uid();
      const newInstitution = {
        ...createInstitution(id, name, input(f, 'acronym'), input(f, 'color')),
        theme: input(f, 'theme') || 'generic',
        ...institutionContact(f),
      };
      commit({
        ...data,
        institutions: [...data.institutions, newInstitution],
        memberships: [
          ...data.memberships,
          {
            id: uid(),
            userId: user.id,
            institutionId: id,
            role: 'manager',
            active: true,
            categoryIds: [],
          },
        ],
      });
      setInstitutionId(id);
      setCreatingInstitution(false);
    });
  }
  async function acceptInvite(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    await run(async () => {
      const invite = data.invites.find((i) => i.id === inviteToken);
      if (!invite || !validInvite(invite))
        throw Error('Convite invÃ¡lido, expirado, utilizado ou revogado.');
      if (invite.role !== 'member')
        throw Error('Este convite antigo de gestor nÃ£o pode mais ser utilizado.');
      if (
        invite.validUntil &&
        !membershipIsActive({
          id: '',
          userId: '',
          institutionId: '',
          role: 'member',
          active: true,
          categoryIds: [],
          validUntil: invite.validUntil,
        })
      )
        throw Error('A validade do acesso deste convite jÃ¡ terminou.');
      let u = user;
      let users = data.users;
      if (!u) {
        const existing = users.find(
          (u) => normalizeEmail(u.email) === normalizeEmail(invite.email),
        );
        if (existing) {
          if (!(await verifyPassword(existing, input(f, 'password'))))
            throw Error('Senha incorreta para a conta convidada.');
          u = existing;
        } else {
          u = await createUser(input(f, 'name'), invite.email, input(f, 'password'));
          users = [...users, u];
        }
      }
      if (normalizeEmail(u.email) !== normalizeEmail(invite.email))
        throw Error('Entre com a conta do e-mail convidado.');
      if (
        u.isAdministrator ||
        u.isManager ||
        data.memberships.some((m) => m.userId === u!.id && m.role === 'manager')
      )
        throw Error('Contas de administrador e gestor nÃ£o podem aceitar convites de usuÃ¡rio.');
      const prior = data.memberships.find(
        (m) => m.userId === u!.id && m.institutionId === invite.institutionId,
      );
      if (prior && membershipIsActive(prior))
        throw Error('VocÃª jÃ¡ participa desta instituiÃ§Ã£o.');
      commit({
        ...data,
        users,
        invites: data.invites.map((i) => (i.id === invite.id ? { ...i, used: true } : i)),
        memberships: prior
          ? data.memberships.map((m) =>
              m.id === prior.id
                ? {
                    ...m,
                    active: true,
                    role: 'member',
                    categoryIds: invite.categoryIds || [],
                    validUntil: invite.validUntil,
                  }
                : m,
            )
          : [
              ...data.memberships,
              {
                id: uid(),
                userId: u.id,
                institutionId: invite.institutionId,
                role: 'member',
                active: true,
                categoryIds: invite.categoryIds || [],
                validUntil: invite.validUntil,
              },
            ],
      });
      login(u);
      setInstitutionId(invite.institutionId);
      setInviteToken('');
      clearInviteFromUrl();
      notify('Convite aceito. Bem-vindo Ã  instituiÃ§Ã£o!');
    });
  }
  const invite = data.invites.find((i) => i.id === inviteToken);
  const errorBox = error && (
    <div className="error" role="alert">
      <AlertTriangle size={17} />
      {error}
    </div>
  );
  if (!user || inviteToken)
    return (
      <AuthScreen
        data={data}
        user={user}
        invite={invite}
        inviteToken={inviteToken}
        errorBox={errorBox}
        busy={busy}
        syncState={syncState}
        lastSyncAt={lastSyncAt}
        onRetrySync={retryRemote}
        onAccept={acceptInvite}
        onLogin={authenticate}
        onBack={() => {
          setInviteToken('');
          clearInviteFromUrl();
        }}
      />
    );
  function finishTutorial() {
    if (!user) return;
    commit({ ...data, users: markTutorialSeen(data.users, user.id) }, { allowOffline: true });
  }
  const tutorial = !user.tutorialSeen ? (
    <Tutorial user={user} manager={manager} onFinish={finishTutorial} />
  ) : null;
  if (user.isAdministrator)
    return (
      <>
        <AdminScreen
          data={data}
          user={user}
          errorBox={errorBox}
          busy={busy}
          run={run}
          commit={commit}
          syncState={syncState}
          lastSyncAt={lastSyncAt}
          onRetrySync={retryRemote}
          clearError={() => setError('')}
          notify={notify}
          onAccount={() => openModal('account')}
          onLogout={() => {
            session.clear();
            setUserId(null);
          }}
          onCreate={(e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            const element = e.currentTarget;
            run(async () => {
              const name = assertValidName(input(form, 'name'));
              const email = assertValidEmail(input(form, 'email'));
              if (data.users.some((u) => normalizeEmail(u.email) === email))
                throw Error('JÃ¡ existe uma conta com este e-mail.');
              const created = await createUser(
                name,
                email,
                input(form, 'password'),
                input(form, 'phone'),
              );
              commit({ ...data, users: [...data.users, { ...created, isManager: true }] });
              element.reset();
            });
          }}
        />
        <AccountDialog
          modal={modal}
          data={data}
          user={user}
          errorBox={errorBox}
          busy={busy}
          run={run}
          commit={commit}
          close={close}
          notify={notify}
          setUserId={setUserId}
          setInstitutionId={setInstitutionId}
        />
        {tutorial}
        {toast && (
          <div className="toast" role="status">
            <Check size={18} />
            {toast}
          </div>
        )}
      </>
    );
  const managerMemberships = memberships.filter((m) => m.role === 'manager');
  const canManageInstitutions = !!user.isManager || managerMemberships.length > 0;
  if (canManageInstitutions && !institutionId && !creatingInstitution)
    return (
      <InstitutionPicker
        user={user}
        institutions={data.institutions.filter((i) =>
          managerMemberships.some((m) => m.institutionId === i.id),
        )}
        onSelect={(id) => {
          setInstitutionId(id);
          setPage('dashboard');
        }}
        onCreate={() => {
          setEditingInstitution(false);
          setCreatingInstitution(true);
        }}
        onLogout={() => {
          session.clear();
          setUserId(null);
        }}
        syncState={syncState}
        lastSyncAt={lastSyncAt}
        onRetrySync={retryRemote}
      />
    );
  if (canManageInstitutions && creatingInstitution)
    return (
      <InstitutionSetup
        user={user}
        onSubmit={
          editingInstitution && institution
            ? (e) => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                run(() => {
                  manage();
                  const updated = {
                    ...institution,
                    ...createInstitution(
                      institution.id,
                      input(form, 'institution'),
                      input(form, 'acronym'),
                      input(form, 'color'),
                    ),
                    ...institutionContact(form),
                    theme: input(form, 'theme') || 'generic',
                  };
                  commit({
                    ...data,
                    institutions: data.institutions.map((item) =>
                      item.id === updated.id ? updated : item,
                    ),
                  });
                  setCreatingInstitution(false);
                  notify('InstituiÃ§Ã£o atualizada.');
                });
              }
            : setup
        }
        institution={editingInstitution ? institution : undefined}
        onLogout={() => {
          session.clear();
          setUserId(null);
        }}
        errorBox={errorBox}
        busy={busy}
        onBack={() => setCreatingInstitution(false)}
        syncState={syncState}
        lastSyncAt={lastSyncAt}
        onRetrySync={retryRemote}
      />
    );
  const actor = user;
  const notices = data.notices.filter((n) => n.institutionId === inst);
  const members = data.memberships.filter(
    (m) =>
      m.institutionId === inst && !data.users.some((u) => u.id === m.userId && u.isAdministrator),
  );
  const people = members.filter((m) => m.userId !== user.id);
  const categories = data.categories.filter((c) => c.institutionId === inst);
  const invites = data.invites.filter((i) => i.institutionId === inst);
  const peoplePages = Math.max(1, Math.ceil(people.length / 10));
  const currentPeoplePage = Math.min(peoplePage, peoplePages);
  const invitePages = Math.max(1, Math.ceil(invites.length / 10));
  const currentInvitePage = Math.min(invitePage, invitePages);
  const published = notices.filter((n) => n.status === 'published');
  const mine = published.filter((n) => n.receipts.some((r) => r.userId === user.id));
  const unread = mine.filter((n) => !n.receipts.find((r) => r.userId === user.id)?.openedAt);
  const nav = [
    { id: 'dashboard', label: 'VisÃ£o geral', icon: LayoutDashboard },
    { id: 'inbox', label: 'Minha caixa', icon: Bell },
    ...(manager
      ? [
          { id: 'notices', label: 'NotificaÃ§Ãµes', icon: Send },
          { id: 'members', label: 'Pessoas', icon: Users },
          { id: 'categories', label: 'Categorias', icon: Tags },
          { id: 'invites', label: 'Convites', icon: Link },
        ]
      : []),
  ];
  const currentNotice = notices.find((n) => n.id === selected);
  function openNotice(n: Notice) {
    run(() => {
      commit(recordReceipt(data, actor.id, n.id), { allowOffline: true });
      openModal('read', n.id);
    });
  }
  async function saveNotice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const native = e.nativeEvent as SubmitEvent;
    const publish = (native.submitter as HTMLButtonElement)?.value === 'publish';
    const f = new FormData(e.currentTarget);
    await run(() => {
      manage();
      const old = selected ? notices.find((n) => n.id === selected) : undefined;
      const editingPublished = !!old && old.status !== 'draft' && old.status !== 'scheduled';
      const scheduledAt = input(f, 'scheduledAt');
      const content = assertNoticeContent(input(f, 'title'), input(f, 'body'));
      let notice: Notice = {
        id: old?.id || uid(),
        institutionId: inst,
        authorId: actor.id,
        title: content.title,
        body: content.body,
        priority: input(f, 'priority') as Priority,
        requiresConfirmation: f.has('confirmation'),
        audience: input(f, 'audience') as 'all' | 'categories' | 'individuals',
        categoryIds: f.getAll('categories').map(String),
        recipientIds: f.getAll('recipientIds').map(String),
        status: 'draft',
        createdAt: old?.createdAt || new Date().toISOString(),
        receipts: [],
      };
      if (notice.audience === 'categories' && !notice.categoryIds.length)
        throw Error('Selecione pelo menos uma categoria.');
      if (notice.audience === 'individuals' && !notice.recipientIds?.length)
        throw Error('Selecione pelo menos uma pessoa.');
      if (editingPublished && old) notice = editPublishedNotice(data, actor.id, old, notice);
      else if (publish)
        notice = scheduledAt
          ? scheduleNotice(data, actor.id, notice, scheduledAt)
          : publishNotice(data, actor.id, notice);
      else if (scheduledAt) notice = { ...notice, scheduledAt: assertScheduledAt(scheduledAt) };
      commit({
        ...data,
        notices: old
          ? data.notices.map((n) => (n.id === notice.id ? notice : n))
          : [...data.notices, notice],
      });
      close();
      notify(
        editingPublished
          ? 'NotificaÃ§Ã£o atualizada.'
          : old?.status === 'scheduled'
            ? publish
              ? scheduledAt
                ? 'Agendamento atualizado.'
                : 'NotificaÃ§Ã£o publicada com sucesso.'
              : 'Agendamento cancelado e salvo como rascunho.'
            : publish
              ? scheduledAt
                ? 'NotificaÃ§Ã£o agendada com sucesso.'
                : 'NotificaÃ§Ã£o publicada com sucesso.'
              : 'Rascunho salvo.',
      );
    });
  }
  const dialogProps = {
    modal,
    manager,
    currentNotice,
    selected,
    data,
    inst,
    user,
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
    openModal,
    saveNotice,
    setPage,
    setUserId,
    setInstitutionId,
  };
  if (!manager)
    return (
      <>
        <UserWorkspace
          user={user}
          data={data}
          institution={institution}
          memberships={memberships}
          notices={notices}
          onInstitutionChange={(id) => {
            setInstitutionId(id);
            setPage('dashboard');
          }}
          onOpen={openNotice}
          onAccount={() => openModal('account')}
        />
        {error && !modal && <div className="user-error">{errorBox}</div>}
        <ReadingDialog {...dialogProps} />
        <AccountDialog {...dialogProps} />
        {tutorial}
        {toast && (
          <div className="toast" role="status">
            <Check size={18} />
            {toast}
          </div>
        )}
      </>
    );
  return (
    <div
      className="app-shell themed-manager"
      style={
        {
          '--accent': getInstitutionTheme(institution?.theme).color,
          '--theme-pale': getInstitutionTheme(institution?.theme).pale,
          '--sprite-x': `${((getInstitutionTheme(institution?.theme).index % 4) * 100) / 3}%`,
          '--sprite-y': `${Math.floor(getInstitutionTheme(institution?.theme).index / 4) * 50}%`,
        } as CSSProperties
      }
    >
      <aside className="sidebar">
        <Brand />
        <button
          type="button"
          className="institution institution-edit"
          onClick={() => {
            setEditingInstitution(true);
            setCreatingInstitution(true);
          }}
        >
          <span className="sr-only">Editar instituiÃ§Ã£o</span>
          <span
            className="institution-symbol"
            style={
              institution
                ? {
                    backgroundColor: institution.color,
                    color: institutionTextColor(institution.color),
                  }
                : undefined
            }
          >
            {institution?.acronym || <Building2 size={21} />}
          </span>
          <span className="institution-label">
            <strong>{institution?.name || 'Sem instituiÃ§Ã£o'}</strong>
            <small>{manager ? 'EspaÃ§o de gestÃ£o' : 'Comunidade escolar'}</small>
          </span>
        </button>
        <button
          className="institution-switch text-button"
          onClick={() => {
            setInstitutionId('');
            setPage('dashboard');
          }}
        >
          Trocar instituiÃ§Ã£o
        </button>
        <span className="nav-label">PRINCIPAL</span>
        <nav aria-label="NavegaÃ§Ã£o principal">
          {nav.map((item) => (
            <button
              key={item.id}
              className={page === item.id ? 'active' : ''}
              onClick={() => {
                setPage(item.id);
                setFilter('all');
                setSearch('');
              }}
            >
              <item.icon size={19} />
              {item.label}
              {item.id === 'inbox' && unread.length > 0 && (
                <span className="nav-count">{unread.length}</span>
              )}
            </button>
          ))}
        </nav>
        <small className="mobile-scroll-hint">Deslize o menu para ver mais opÃ§Ãµes</small>
        <div className="sidebar-bottom">
          <div className="profile">
            <span className="avatar">{user.name.slice(0, 2).toUpperCase()}</span>
            <div>
              <strong>{user.name}</strong>
              <small>{manager ? 'Gestor' : 'UsuÃ¡rio'}</small>
            </div>
            <button
              className="icon-button"
              aria-label="Sair"
              onClick={() => {
                session.clear();
                setUserId(null);
                setInstitutionId('');
              }}
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <span>
            Seu colÃ©gio <ChevronRight size={14} />
            <strong>{nav.find((n) => n.id === page)?.label}</strong>
          </span>
          <div>
            <ThemeToggle />
            <SyncBadge state={syncState} lastSyncAt={lastSyncAt} onRetry={retryRemote} />
            <button
              className="icon-button"
              aria-label="Abrir minha caixa"
              onClick={() => {
                setPage('inbox');
                setFilter('all');
              }}
            >
              <Bell size={19} />
            </button>
            <button
              className="avatar small"
              aria-label={`Minha conta ${user.name.slice(0, 2).toUpperCase()}`}
              onClick={() => openModal('account')}
            >
              {user.name.slice(0, 2).toUpperCase()}
            </button>
          </div>
        </header>
        <main className="main-content">
          {error && !modal && errorBox}
          {!membership ? (
            <Empty
              title="VocÃª precisa de um convite"
              description="PeÃ§a ao gestor o link de acesso Ã  instituiÃ§Ã£o."
            />
          ) : (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">
                    {manager ? 'ESPAÃ‡O DO GESTOR' : 'SUA COMUNIDADE'}
                  </span>
                  <h1>
                    {page === 'dashboard'
                      ? `OlÃ¡, ${user.name.split(' ')[0]}`
                      : nav.find((n) => n.id === page)?.label}
                  </h1>
                  <p>
                    {page === 'dashboard'
                      ? manager
                        ? 'Veja como anda a comunicaÃ§Ã£o da sua instituiÃ§Ã£o.'
                        : 'Confira as mensagens da sua instituiÃ§Ã£o.'
                      : (
                          {
                            inbox: 'Tudo o que vocÃª precisa saber, em um sÃ³ lugar.',
                            notices: 'Mensagens que conectam a sua comunidade.',
                            members: 'Cada pessoa faz parte dessa conexÃ£o.',
                            categories: 'Organize os grupos da sua instituiÃ§Ã£o.',
                            invites: 'Abra as portas para sua comunidade.',
                          } as Record<string, string>
                        )[page]}
                  </p>
                </div>
                {manager && (
                  <button
                    className="primary"
                    onClick={() =>
                      openModal(
                        page === 'members' || page === 'invites'
                          ? 'invite'
                          : page === 'categories'
                            ? 'category'
                            : 'compose',
                      )
                    }
                  >
                    <Plus size={18} />
                    {page === 'members' || page === 'invites'
                      ? 'Convidar pessoa'
                      : page === 'categories'
                        ? 'Nova categoria'
                        : 'Nova notificaÃ§Ã£o'}
                  </button>
                )}
              </div>
              {page === 'dashboard' && (
                <Dashboard
                  user={user}
                  notices={notices}
                  members={members}
                  onNavigate={(page) => {
                    setPage(page);
                    setFilter('all');
                    setSearch('');
                  }}
                  onOpen={openNotice}
                  onManage={openModal}
                />
              )}
              {(page === 'notices' || page === 'inbox') && (
                <section className="panel">
                  <div className="toolbar">
                    <div className="tabs">
                      {(page === 'inbox'
                        ? [
                            ['all', 'Todas'],
                            ['unread', 'NÃ£o abertas'],
                            ['pending', 'ConfirmaÃ§Ã£o pendente'],
                          ]
                        : [
                            ['all', 'Todas'],
                            ['published', 'Publicadas'],
                            ['scheduled', 'Agendadas'],
                            ['draft', 'Rascunhos'],
                            ['archived', 'Arquivadas'],
                          ]
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          className={filter === id ? 'selected' : ''}
                          onClick={() => setFilter(id)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                    <div className="search">
                      <Search size={17} />
                      <input
                        aria-label="Buscar notificaÃ§Ãµes"
                        placeholder="Buscar pelo tÃ­tuloâ€¦"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </div>
                  </div>
                  <NoticeTable
                    search={search}
                    filter={filter}
                    userId={user.id}
                    onOpen={openNotice}
                    onManage={openModal}
                    items={page === 'inbox' ? mine : notices}
                    personal={page === 'inbox'}
                  />
                </section>
              )}
              {page === 'members' && manager && (
                <section className="panel">
                  <div className="panel-heading">
                    <h2>
                      Pessoas da instituiÃ§Ã£o <span className="count">{people.length}</span>
                    </h2>
                  </div>
                  <p className="mobile-table-hint">Deslize a tabela para ver todas as colunas</p>
                  <div
                    className="table-wrap"
                    role="region"
                    aria-label="Pessoas da instituiÃ§Ã£o"
                    tabIndex={0}
                  >
                    <table>
                      <thead>
                        <tr>
                          <th>Pessoa</th>
                          <th>Categorias</th>
                          <th>Perfil</th>
                          <th>SituaÃ§Ã£o</th>
                          <th>
                            <span className="sr-only">AÃ§Ãµes</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {people
                          .slice((currentPeoplePage - 1) * 10, currentPeoplePage * 10)
                          .map((m) => {
                            const u = data.users.find((u) => u.id === m.userId)!;
                            return (
                              <tr key={m.id}>
                                <td>
                                  <div className="person-cell">
                                    <span className="avatar">
                                      {u.name.slice(0, 2).toUpperCase()}
                                    </span>
                                    <div>
                                      <strong>{u.name}</strong>
                                      <small>
                                        {u.email}
                                        {u.phone ? ` Â· ${u.phone}` : ''}
                                      </small>
                                    </div>
                                  </div>
                                </td>
                                <td>
                                  {m.categoryIds
                                    .map((id) => categories.find((c) => c.id === id)?.name)
                                    .filter(Boolean)
                                    .join(', ') || 'Sem categoria'}
                                </td>
                                <td>{m.role === 'manager' ? 'Gestor' : 'UsuÃ¡rio'}</td>
                                <td>
                                  <span
                                    className={`badge ${membershipIsActive(m) ? 'published' : 'archived'}`}
                                  >
                                    {!m.active
                                      ? 'Inativo'
                                      : membershipIsActive(m)
                                        ? 'Ativo'
                                        : 'Expirado'}
                                  </span>
                                </td>
                                <td>
                                  <button
                                    className="text-button"
                                    onClick={() => openModal('member', m.id)}
                                  >
                                    Gerenciar
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                  <Pagination
                    page={currentPeoplePage}
                    pages={peoplePages}
                    setPage={setPeoplePage}
                  />
                </section>
              )}
              {page === 'categories' && manager && (
                <div className="category-grid">
                  {!categories.length ? (
                    <section className="panel">
                      <Empty
                        title="DÃª um lugar a cada grupo"
                        description="Crie categorias como Professores, FamÃ­lias ou CoordenaÃ§Ã£o."
                      />
                    </section>
                  ) : (
                    categories.map((c) => {
                      const Icon = categoryIcon(c.icon);
                      const color = categoryColor(c.color);
                      return (
                        <section className="panel category-card" key={c.id}>
                          <span
                            className="category-icon"
                            style={{ color, backgroundColor: `${color}20` }}
                          >
                            <Icon size={22} />
                          </span>
                          <span className="badge">{c.archived ? 'Arquivada' : 'Ativa'}</span>
                          <h2>{c.name}</h2>
                          <p>
                            {members.filter((m) => m.active && m.categoryIds.includes(c.id)).length}{' '}
                            pessoas vinculadas
                          </p>
                          <button
                            className="text-button"
                            onClick={() => openModal('category', c.id)}
                          >
                            Gerenciar categoria <ArrowUpRight size={16} />
                          </button>
                        </section>
                      );
                    })
                  )}
                </div>
              )}
              {page === 'invites' && manager && (
                <section className="panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Convites da instituiÃ§Ã£o</h2>
                      <p>Copie o link e compartilhe manualmente. NÃ£o enviamos e-mails.</p>
                    </div>
                  </div>
                  {!invites.length ? (
                    <Empty
                      title="Sua comunidade comeÃ§a com um convite"
                      description="Convide uma pessoa usando o e-mail dela."
                    />
                  ) : (
                    <>
                      <p className="mobile-table-hint">
                        Deslize a tabela para ver todas as colunas
                      </p>
                      <div
                        className="table-wrap"
                        role="region"
                        aria-label="Convites da instituiÃ§Ã£o"
                        tabIndex={0}
                      >
                        <table>
                          <thead>
                            <tr>
                              <th>E-mail</th>
                              <th>Perfil</th>
                              <th>Validade</th>
                              <th>SituaÃ§Ã£o</th>
                              <th>AÃ§Ãµes</th>
                            </tr>
                          </thead>
                          <tbody>
                            {invites
                              .slice((currentInvitePage - 1) * 10, currentInvitePage * 10)
                              .map((i) => (
                                <tr key={i.id}>
                                  <td>{i.email}</td>
                                  <td>{i.role === 'manager' ? 'Gestor' : 'UsuÃ¡rio'}</td>
                                  <td>{date(i.expiresAt)}</td>
                                  <td>
                                    <span className="badge">
                                      {i.used
                                        ? 'Aceito'
                                        : i.revoked
                                          ? 'Revogado'
                                          : validInvite(i)
                                            ? 'Pendente'
                                            : 'Expirado'}
                                    </span>
                                  </td>
                                  <td>
                                    <div className="inline-actions">
                                      <button
                                        className="text-button"
                                        onClick={() => openModal('invite-details', i.id)}
                                      >
                                        Detalhes
                                      </button>
                                      {validInvite(i) && (
                                        <>
                                          <button
                                            className="text-button"
                                            onClick={() =>
                                              run(async () => {
                                                await navigator.clipboard.writeText(
                                                  `${location.origin}${location.pathname}?invite=${i.id}`,
                                                );
                                                notify(
                                                  'Link copiado. Compartilhe com a pessoa convidada.',
                                                );
                                              })
                                            }
                                          >
                                            <Copy size={15} />
                                            Copiar link
                                          </button>
                                          <button
                                            className="text-button danger"
                                            onClick={() =>
                                              run(() => {
                                                manage();
                                                commit({
                                                  ...data,
                                                  invites: data.invites.map((x) =>
                                                    x.id === i.id ? { ...x, revoked: true } : x,
                                                  ),
                                                });
                                              })
                                            }
                                          >
                                            Revogar
                                          </button>
                                        </>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                      <Pagination
                        page={currentInvitePage}
                        pages={invitePages}
                        setPage={setInvitePage}
                      />
                    </>
                  )}
                </section>
              )}
            </>
          )}
          <footer>
            Vercia <span>ComunicaÃ§Ã£o que aproxima.</span>
            <small>
              {remoteDatabase.enabled
                ? 'Dados sincronizados com o banco compartilhado.'
                : 'Dados armazenados somente neste navegador.'}
            </small>
          </footer>
        </main>
      </div>
      <NoticeEditor {...dialogProps} />
      <InvitationDialog {...dialogProps} />
      <InviteDetails {...dialogProps} />
      <CategoryDialog {...dialogProps} />
      <MemberDialog {...dialogProps} />
      <ReadingDialog {...dialogProps} />
      <NoticeReport {...dialogProps} />
      <DeleteDraftDialog {...dialogProps} />
      <ArchiveDialog {...dialogProps} />
      <AccountDialog {...dialogProps} />
      {tutorial}
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
    </div>
  );
}
