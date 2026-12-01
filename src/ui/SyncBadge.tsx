export type SyncState = 'local' | 'connecting' | 'online' | 'offline';

const LABELS: Record<SyncState, string> = {
  local: 'Ambiente local',
  connecting: 'Conectando…',
  online: 'Base compartilhada',
  offline: 'Sem conexão',
};

const TITLES: Record<SyncState, string> = {
  local: 'Dados salvos somente neste navegador',
  connecting: 'Carregando os dados mais recentes do Firestore',
  online: 'Dados sincronizados com o Firestore',
  offline: 'Sem conexão com o Firestore; usando a cópia deste navegador',
};

interface Props {
  state: SyncState;
  onRetry?: () => void;
}

/** Selo de estado do banco compartilhado, usado na entrada, no admin e na área de gestão. */
export default function SyncBadge({ state, onRetry }: Props) {
  return (
    <span className={`local-chip${state === 'offline' ? ' is-offline' : ''}`} title={TITLES[state]}>
      <span className="status-dot" />
      {LABELS[state]}
      {state === 'offline' && onRetry && (
        <button type="button" className="link-button" onClick={onRetry}>
          Tentar novamente
        </button>
      )}
    </span>
  );
}
