import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';

/**
 * Configuração pública do projeto Web do Firebase.
 * Os valores vêm de variáveis de ambiente (veja `.env.example`) para que cada
 * ambiente aponte para o seu próprio projeto. Sem elas o app continua
 * funcionando somente com o armazenamento local do navegador.
 */
const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseConfigured = Boolean(
  config.apiKey && config.authDomain && config.projectId && config.appId,
);

/** Caminho do documento que guarda a base compartilhada, no formato `coleção/documento`. */
export const REMOTE_DOCUMENT_PATH =
  import.meta.env.VITE_FIREBASE_DATABASE_DOC || 'databases/vercia';

/** `?local=1` força o modo somente-local (útil para testes E2E e demonstrações offline). */
export function localModeRequested() {
  return (
    typeof location !== 'undefined' && new URLSearchParams(location.search).get('local') === '1'
  );
}

let appPromise: Promise<FirebaseApp> | null = null;
let firestorePromise: Promise<Firestore> | null = null;
let authPromise: Promise<Auth> | null = null;

function requireConfig() {
  if (!firebaseConfigured)
    throw Error(
      'Firebase não configurado. Defina as variáveis VITE_FIREBASE_* para usar o banco compartilhado.',
    );
}

/** O SDK é carregado sob demanda para não pesar em quem usa apenas o modo local. */
export function firebaseApp(): Promise<FirebaseApp> {
  requireConfig();
  appPromise ??= import('firebase/app').then(({ initializeApp }) => initializeApp(config));
  return appPromise;
}

export async function firestore(): Promise<Firestore> {
  firestorePromise ??= Promise.all([firebaseApp(), import('firebase/firestore')]).then(
    ([app, { getFirestore }]) => getFirestore(app),
  );
  return firestorePromise;
}

export async function firebaseAuth(): Promise<Auth> {
  authPromise ??= Promise.all([firebaseApp(), import('firebase/auth')]).then(([app, { getAuth }]) =>
    getAuth(app),
  );
  return authPromise;
}
