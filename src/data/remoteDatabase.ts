import type { Unsubscribe } from 'firebase/firestore';
import type { Database } from '../domain/models';
import {
  firebaseAuth,
  firebaseConfigured,
  firestore,
  localModeRequested,
  REMOTE_DOCUMENT_PATH,
} from './firebase';
import { parseDatabase } from './storage';

/**
 * Atividades de gestor são um registro auxiliar. Uma atividade apontando para
 * uma conta removida não pode impedir todos os navegadores de abrir o banco:
 * essas entradas são descartadas na leitura (o restante continua validado).
 */
function withoutDanglingActivities(payload: unknown): unknown {
  if (typeof payload !== 'object' || payload === null) return payload;
  const data = payload as { users?: unknown; managerActivities?: unknown };
  if (!Array.isArray(data.users) || !Array.isArray(data.managerActivities)) return payload;
  const userIds = new Set(
    data.users
      .map((user) =>
        typeof user === 'object' && user !== null ? (user as { id?: unknown }).id : undefined,
      )
      .filter((id): id is string => typeof id === 'string'),
  );
  const managerActivities = data.managerActivities.filter((activity) => {
    if (typeof activity !== 'object' || activity === null) return true;
    const userId = (activity as { userId?: unknown }).userId;
    // Entradas malformadas ficam para o validador recusar o documento.
    return typeof userId !== 'string' || userIds.has(userId);
  });
  if (managerActivities.length === data.managerActivities.length) return payload;
  return { ...data, managerActivities };
}

/** Converte o documento do Firestore na base validada que o app já conhece. */
export function toDatabase(payload: unknown): Database {
  if (!payload) throw Error('O banco compartilhado ainda não possui dados.');
  return parseDatabase(JSON.stringify(withoutDanglingActivities(payload)));
}

/** Outra aba/dispositivo gravou entre a leitura e a gravação desta alteração. */
export class RemoteConflictError extends Error {
  constructor() {
    super(
      'Os dados foram alterados por outra pessoa enquanto você editava. A versão mais recente será recarregada.',
    );
    this.name = 'RemoteConflictError';
  }
}

export function isRemoteConflict(error: unknown) {
  return (
    error instanceof RemoteConflictError ||
    (error as { name?: string } | null)?.name === 'RemoteConflictError'
  );
}

async function documentRef() {
  const separator = REMOTE_DOCUMENT_PATH.indexOf('/');
  if (separator < 1)
    throw Error(`Caminho de documento inválido: ${REMOTE_DOCUMENT_PATH}. Use "coleção/documento".`);
  const { doc } = await import('firebase/firestore');
  return doc(
    await firestore(),
    REMOTE_DOCUMENT_PATH.slice(0, separator),
    REMOTE_DOCUMENT_PATH.slice(separator + 1),
  );
}

function revisionOf(data: Record<string, unknown> | undefined) {
  const value = Number(data?.rev);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

let authentication: Promise<void> | null = null;
/** Última revisão conhecida do documento; base para detectar gravações concorrentes. */
let currentRevision = 0;
/** Serializa as gravações para uma alteração nossa nunca conflitar com a anterior. */
let saveQueue: Promise<void> = Promise.resolve();
/** Enquanto gravamos, snapshots antigos não podem "rebaixar" a revisão conhecida. */
let saving = false;

/**
 * O Firebase exige uma sessão para aplicar as regras de segurança. Usamos login
 * anônimo enquanto a autenticação por e-mail/senha do Firebase não é ativada.
 */
function ensureAuthenticated() {
  authentication ??= (async () => {
    const auth = await firebaseAuth();
    if (!auth.currentUser) {
      const { signInAnonymously } = await import('firebase/auth');
      await signInAnonymously(auth);
    }
  })().catch((error) => {
    authentication = null;
    throw error;
  });
  return authentication;
}

const enabled = firebaseConfigured && !localModeRequested();

export const remoteDatabase = {
  enabled,

  /** Lê a base compartilhada. Retorna `null` quando o documento ainda não existe. */
  async load(): Promise<Database | null> {
    if (!enabled) return null;
    await ensureAuthenticated();
    const { getDoc } = await import('firebase/firestore');
    const snapshot = await getDoc(await documentRef());
    if (!snapshot.exists()) {
      currentRevision = 0;
      return null;
    }
    const data = snapshot.data();
    currentRevision = revisionOf(data);
    return toDatabase(data?.payload);
  },

  /**
   * Substitui a base compartilhada pela versão informada.
   * Usa transação + revisão: se o documento mudou desde a última leitura, a
   * gravação é recusada com `RemoteConflictError` em vez de apagar o trabalho
   * de outra pessoa.
   */
  save(db: Database): Promise<void> {
    if (!enabled) return Promise.resolve();
    const write = saveQueue.then(async () => {
      await ensureAuthenticated();
      const { runTransaction, serverTimestamp } = await import('firebase/firestore');
      const reference = await documentRef();
      const database = await firestore();
      saving = true;
      try {
        const revision = await runTransaction(database, async (transaction) => {
          const snapshot = await transaction.get(reference);
          const serverRevision = snapshot.exists() ? revisionOf(snapshot.data()) : 0;
          if (snapshot.exists() && serverRevision !== currentRevision)
            throw new RemoteConflictError();
          const nextRevision = serverRevision + 1;
          transaction.set(reference, {
            version: db.version,
            payload: JSON.parse(JSON.stringify(db)),
            rev: nextRevision,
            updatedAt: serverTimestamp(),
          });
          return nextRevision;
        });
        currentRevision = revision;
      } finally {
        saving = false;
      }
    });
    // A fila continua mesmo se esta gravação falhar.
    saveQueue = write.catch(() => {});
    return write;
  },

  /** Acompanha alterações feitas por outros dispositivos. */
  subscribe(onChange: (db: Database) => void, onError?: (error: Error) => void): Unsubscribe {
    if (!enabled) return () => {};
    let active = true;
    let unsubscribe: Unsubscribe = () => {};
    ensureAuthenticated()
      .then(async () => {
        if (!active) return;
        const { onSnapshot } = await import('firebase/firestore');
        const reference = await documentRef();
        if (!active) return;
        unsubscribe = onSnapshot(
          reference,
          (snapshot) => {
            if (!snapshot.exists() || snapshot.metadata.hasPendingWrites) return;
            try {
              const data = snapshot.data();
              // Revisões só crescem; ignora snapshots atrasados.
              if (!saving) currentRevision = Math.max(currentRevision, revisionOf(data));
              onChange(toDatabase(data?.payload));
            } catch (error) {
              onError?.(error as Error);
            }
          },
          (error) => onError?.(error),
        );
      })
      .catch((error: Error) => onError?.(error));
    return () => {
      active = false;
      unsubscribe();
    };
  },
};
