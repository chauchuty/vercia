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

/** Converte o documento do Firestore na base validada que o app já conhece. */
export function toDatabase(payload: unknown): Database {
  if (!payload) throw Error('O banco compartilhado ainda não possui dados.');
  return parseDatabase(JSON.stringify(payload));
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

let authentication: Promise<void> | null = null;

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
    if (!snapshot.exists()) return null;
    return toDatabase(snapshot.data()?.payload);
  },

  /** Substitui a base compartilhada pela versão informada. */
  async save(db: Database): Promise<void> {
    if (!enabled) return;
    await ensureAuthenticated();
    const { serverTimestamp, setDoc } = await import('firebase/firestore');
    await setDoc(await documentRef(), {
      version: db.version,
      payload: JSON.parse(JSON.stringify(db)),
      updatedAt: serverTimestamp(),
    });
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
              onChange(toDatabase(snapshot.data()?.payload));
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
