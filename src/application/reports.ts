import type { Notice, User } from '../domain/models';

function csvCell(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

export function noticeReportCsv(notice: Notice, users: User[]) {
  const header = ['Pessoa', 'E-mail', 'Abertura', 'Confirmação'];
  const rows = notice.receipts.map((receipt) => {
    const person = users.find((user) => user.id === receipt.userId);
    return [
      person?.name || 'Usuário',
      person?.email || '',
      receipt.openedAt ? new Date(receipt.openedAt).toLocaleString('pt-BR') : 'Não aberta',
      notice.requiresConfirmation
        ? receipt.confirmedAt
          ? new Date(receipt.confirmedAt).toLocaleString('pt-BR')
          : 'Pendente'
        : 'Não solicitada',
    ];
  });
  return [header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n');
}

export function reportFileName(title: string, now = new Date()) {
  const slug = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  const day = now.toISOString().slice(0, 10);
  return `vercia-acompanhamento-${slug || 'notificacao'}-${day}.csv`;
}
