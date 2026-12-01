/** Limite de tamanho de um documento do Firestore. */
export const FIRESTORE_DOCUMENT_LIMIT = 1024 * 1024;
/** A partir daqui vale avisar o administrador antes de bater no limite. */
export const DATABASE_WARNING_BYTES = 700 * 1024;

/** Tamanho do documento JSON que é gravado no Firestore, em bytes UTF-8. */
export function databaseSizeBytes(db: unknown) {
  return new TextEncoder().encode(JSON.stringify(db)).length;
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
