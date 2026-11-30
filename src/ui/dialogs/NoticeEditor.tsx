import type { DialogProps } from './types';
import { Modal } from '../components';
import { priorities } from '../../domain/models';
import { Send, Trash2, Users } from 'lucide-react';
import { Field, ValidatedForm, type FieldRules } from '../FormValidation';
import { useEffect, useState } from 'react';
import { membershipIsActive } from '../../application/service';

const rules: FieldRules = {
  title: (value) => {
    const title = value.trim();
    if (!title) return 'Informe o título da notificação.';
    if (title.length < 3) return 'O título precisa ter pelo menos 3 caracteres.';
    if (title.length > 160) return 'O título pode ter no máximo 160 caracteres.';
    return undefined;
  },
  body: (value) => {
    const body = value.trim();
    if (!body) return 'Escreva a mensagem da notificação.';
    if (body.length > 5000) return 'A mensagem pode ter no máximo 5.000 caracteres.';
    return undefined;
  },
};
function localDateTime(iso?: string) {
  if (!iso) return '';
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return '';
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}T${pad(
    value.getHours(),
  )}:${pad(value.getMinutes())}`;
}
export default function NoticeEditor({
  modal,
  manager,
  currentNotice,
  selected,
  categories,
  data,
  members,
  errorBox,
  busy,
  close,
  openModal,
  saveNotice,
}: Pick<
  DialogProps,
  | 'modal'
  | 'manager'
  | 'currentNotice'
  | 'selected'
  | 'categories'
  | 'data'
  | 'members'
  | 'errorBox'
  | 'busy'
  | 'close'
  | 'openModal'
  | 'saveNotice'
>) {
  const [audience, setAudience] = useState<'all' | 'categories' | 'individuals'>('all');
  const [search, setSearch] = useState('');
  const [selectedPeople, setSelectedPeople] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [schedule, setSchedule] = useState('');
  useEffect(() => {
    if (modal === 'compose') {
      setAudience(currentNotice?.audience || 'all');
      setSearch('');
      setSelectedPeople(currentNotice?.recipientIds || []);
      setSelectedCategories(currentNotice?.categoryIds || []);
      setSchedule(localDateTime(currentNotice?.scheduledAt));
    }
  }, [modal, selected]);
  const available = members
    .filter(
      (member) =>
        member.role === 'member' &&
        (membershipIsActive(member) || currentNotice?.recipientIds?.includes(member.userId)) &&
        data.users.some((user) => user.id === member.userId && !user.isAdministrator),
    )
    .sort((a, b) =>
      (data.users.find((user) => user.id === a.userId)?.name || '').localeCompare(
        data.users.find((user) => user.id === b.userId)?.name || '',
        'pt-BR',
      ),
    );
  const activeMembers = members.filter((member) => membershipIsActive(member));
  const audienceCount = new Set(
    activeMembers
      .filter((member) => {
        if (audience === 'all') return true;
        if (audience === 'categories')
          return member.categoryIds.some((id) => selectedCategories.includes(id));
        return member.role === 'member' && selectedPeople.includes(member.userId);
      })
      .map((member) => member.userId),
  ).size;
  const normalize = (value: string) =>
    value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase();
  const query = normalize(search.trim());
  const canSchedule =
    !currentNotice || currentNotice.status === 'draft' || currentNotice.status === 'scheduled';
  const editingPublished =
    !!currentNotice && currentNotice.status !== 'draft' && currentNotice.status !== 'scheduled';
  return (
    <>
      {modal === 'compose' && manager && (
        <Modal
          title={
            selected
              ? currentNotice?.status === 'scheduled'
                ? 'Editar agendamento'
                : currentNotice?.status === 'draft'
                  ? 'Editar rascunho'
                  : 'Editar notificação'
              : 'Nova notificação'
          }
          onClose={close}
        >
          <ValidatedForm onSubmit={saveNotice} rules={rules}>
            {errorBox}
            <Field label="Título" name="title" help="Entre 3 e 160 caracteres.">
              <input
                name="title"
                required
                minLength={3}
                maxLength={160}
                defaultValue={currentNotice?.title}
                placeholder="Sobre o que vamos conversar?"
              />
            </Field>
            <Field label="Mensagem" name="body" help="Máximo de 5.000 caracteres.">
              <textarea
                name="body"
                required
                rows={6}
                maxLength={5000}
                defaultValue={currentNotice?.body}
                placeholder="Escreva uma mensagem clara para sua comunidade…"
              />
            </Field>
            <div className="form-grid">
              <label>
                Prioridade
                <select name="priority" defaultValue={currentNotice?.priority || 'medium'}>
                  {Object.entries(priorities).map(([key, label]) => (
                    <option value={key} key={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Destinatários
                <select
                  name="audience"
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as typeof audience)}
                >
                  <option value="all">Toda a instituição</option>
                  <option value="categories">Categorias selecionadas</option>
                  <option value="individuals">Pessoas selecionadas</option>
                </select>
              </label>
            </div>
            <p className={`audience-summary${audienceCount ? '' : ' empty'}`} role="status">
              <Users size={15} aria-hidden="true" />
              {audienceCount
                ? `${audienceCount} ${audienceCount === 1 ? 'destinatário ativo' : 'destinatários ativos'}`
                : 'Nenhum destinatário ativo selecionado'}
            </p>
            <fieldset hidden={audience !== 'categories'}>
              <legend>
                Categorias <small>Usadas apenas ao selecionar categorias acima</small>
              </legend>
              {categories
                .filter((c) => !c.archived || currentNotice?.categoryIds.includes(c.id))
                .map((c) => (
                  <label className="check-label" key={c.id}>
                    <input
                      type="checkbox"
                      name="categories"
                      value={c.id}
                      checked={selectedCategories.includes(c.id)}
                      onChange={(event) =>
                        setSelectedCategories((ids) =>
                          event.target.checked ? [...ids, c.id] : ids.filter((id) => id !== c.id),
                        )
                      }
                    />
                    {c.name}
                    {c.archived ? ' · arquivada' : ''}
                  </label>
                ))}
              {!categories.some((c) => !c.archived) && (
                <p className="muted">Nenhuma categoria ativa.</p>
              )}
            </fieldset>
            <fieldset className="recipient-picker" hidden={audience !== 'individuals'}>
              <legend>Selecionar pessoas</legend>
              <label>
                Buscar pessoa
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Nome ou e-mail"
                />
              </label>
              <p className="recipient-selection-count" role="status">
                {selectedPeople.length === 1
                  ? '1 pessoa selecionada'
                  : `${selectedPeople.length} pessoas selecionadas`}
              </p>
              <div className="recipient-options">
                {available.map((member) => {
                  const person = data.users.find((user) => user.id === member.userId)!;
                  const active = membershipIsActive(member);
                  const matches = normalize(`${person.name} ${person.email}`).includes(query);
                  return (
                    <label
                      className="check-label recipient-option"
                      key={member.id}
                      hidden={!matches}
                    >
                      <input
                        type="checkbox"
                        name="recipientIds"
                        value={person.id}
                        checked={selectedPeople.includes(person.id)}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setSelectedPeople((ids) =>
                            checked ? [...ids, person.id] : ids.filter((id) => id !== person.id),
                          );
                        }}
                      />
                      <span>
                        <strong>{person.name}</strong>
                        <small>
                          {person.email}
                          {!active ? ' · acesso inativo' : ''}
                        </small>
                      </span>
                    </label>
                  );
                })}
                {!available.length && (
                  <p className="muted">Nenhum usuário com acesso ativo nesta instituição.</p>
                )}
                {available.length > 0 &&
                  !available.some((m) => {
                    const p = data.users.find((u) => u.id === m.userId)!;
                    return normalize(`${p.name} ${p.email}`).includes(query);
                  }) && <p className="muted">Nenhuma pessoa encontrada.</p>}
              </div>
            </fieldset>
            <label className="check-label confirmation-option">
              <input
                name="confirmation"
                type="checkbox"
                defaultChecked={currentNotice?.requiresConfirmation}
              />
              <span>
                <strong>Solicitar confirmação de ciência</strong>
                <small>Além de abrir, a pessoa precisa confirmar que leu.</small>
              </span>
            </label>
            {canSchedule && (
              <div className="schedule-field">
                <label>
                  <span>
                    Agendar publicação <small>Opcional</small>
                  </span>
                  <input
                    type="datetime-local"
                    name="scheduledAt"
                    value={schedule}
                    onChange={(event) => setSchedule(event.target.value)}
                  />
                </label>
                <p className="help">
                  {schedule
                    ? 'A notificação será publicada automaticamente na data escolhida.'
                    : 'Deixe em branco para publicar agora.'}
                </p>
              </div>
            )}
            <p className="help">
              {currentNotice?.status === 'scheduled'
                ? 'Você pode ajustar o agendamento ou salvar como rascunho para pausar o envio.'
                : editingPublished
                  ? 'Alterações no conteúdo exigem nova leitura e confirmação. O histórico anterior será preservado.'
                  : 'Você poderá editar a notificação após a publicação.'}
            </p>
            {selected && currentNotice?.status === 'draft' && (
              <button
                type="button"
                className="text-button danger"
                onClick={() => openModal('deleteDraft', selected)}
              >
                <Trash2 size={15} />
                Excluir rascunho
              </button>
            )}
            <div className="modal-actions">
              {(!currentNotice ||
                currentNotice.status === 'draft' ||
                currentNotice.status === 'scheduled') && (
                <button type="submit" className="secondary" value="draft" disabled={busy}>
                  {currentNotice?.status === 'scheduled'
                    ? 'Salvar como rascunho'
                    : 'Salvar rascunho'}
                </button>
              )}
              <button type="submit" className="primary" value="publish" disabled={busy}>
                <Send size={16} />
                {editingPublished
                  ? 'Salvar alterações'
                  : schedule
                    ? 'Agendar notificação'
                    : 'Publicar notificação'}
              </button>
            </div>
          </ValidatedForm>
        </Modal>
      )}
    </>
  );
}
