#!/usr/bin/env node
/**
 * Diagnóstico rápido do Firebase usado pelo Vercia.
 * Lê o `.env.local`, tenta um login anônimo e uma leitura do documento da base.
 * Uso: npm run firebase:check
 */
import { readFileSync, existsSync } from 'node:fs';

function loadEnv(path) {
  if (!existsSync(path)) return {};
  const env = {};
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!match || line.trimStart().startsWith('#')) continue;
    env[match[1]] = match[2].replace(/^["']|["']$/g, '');
  }
  return env;
}

async function main() {
  const env = { ...loadEnv('.env'), ...loadEnv('.env.local'), ...process.env };
  const apiKey = env.VITE_FIREBASE_API_KEY;
  const projectId = env.VITE_FIREBASE_PROJECT_ID;
  const documentPath = env.VITE_FIREBASE_DATABASE_DOC || 'databases/vercia';

  if (!apiKey || !projectId) {
    console.error('✗ VITE_FIREBASE_API_KEY e VITE_FIREBASE_PROJECT_ID não estão configurados.');
    console.error('  Copie .env.example para .env.local e preencha os dados do projeto.');
    process.exitCode = 1;
    return;
  }

  console.log(`Projeto: ${projectId}`);
  console.log(`Documento: ${documentPath}`);

  const authResponse = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${apiKey}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ returnSecureToken: true }),
    },
  );
  const auth = await authResponse.json();

  if (auth.error) {
    console.error(`✗ Login anônimo falhou (${auth.error.message}).`);
    console.error('  Ative Authentication → Sign-in method → Anônimo no Console do Firebase.');
    process.exitCode = 1;
    return;
  }
  console.log(`✓ Login anônimo ok (uid ${auth.localId.slice(0, 6)}…).`);

  const [collection, documentId] = documentPath.split('/');
  const docResponse = await fetch(
    `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/${collection}/${documentId}`,
    { headers: { Authorization: `Bearer ${auth.idToken}` } },
  );
  const doc = await docResponse.json();

  if (doc.error) {
    if (doc.error.status === 'NOT_FOUND') {
      console.log('✓ Firestore acessível, base ainda vazia (será criada no 1º acesso).');
      return;
    }
    console.error(`✗ Leitura do documento falhou (${doc.error.status || doc.error.code}).`);
    if (
      doc.error.status === 'PERMISSION_DENIED' &&
      /has not been used|disabled/.test(doc.error.message)
    )
      console.error(
        '  Ative o Cloud Firestore no projeto (Firebase Console → Firestore Database).',
      );
    else if (doc.error.status === 'PERMISSION_DENIED')
      console.error('  Publique as regras: npx firebase-tools deploy --only firestore:rules');
    else console.error(`  ${doc.error.message}`);
    process.exitCode = 1;
    return;
  }

  if (!doc.fields?.payload)
    console.log('✓ Firestore acessível, base ainda vazia (será criada no 1º acesso).');
  else console.log(`✓ Firestore acessível, base existente desde ${doc.updateTime}.`);
}

main().catch((error) => {
  console.error(`✗ Falha inesperada: ${error.message}`);
  process.exitCode = 1;
});
