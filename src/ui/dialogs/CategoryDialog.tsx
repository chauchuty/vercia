import type { DialogProps } from './types';
import { Modal } from '../components';
import { uid, input } from '../helpers';
import { categoryIcons, categoryColor, type CategoryIconName } from '../categoryIcons';
import ColorSlider from '../ColorSlider';
import { Field, ValidatedForm, type FieldRules } from '../FormValidation';
import { assertCategoryName } from '../../domain/content';
import { useEffect, useState } from 'react';

const rules: FieldRules = {
  name: (value) => {
    const name = value.trim();
    if (!name) return 'Informe o nome da categoria.';
    if (name.length < 2) return 'O nome precisa ter pelo menos 2 caracteres.';
    if (name.length > 80) return 'O nome pode ter no máximo 80 caracteres.';
    return undefined;
  },
};
export default function CategoryDialog({
  modal,
  manager,
  selected,
  data,
  inst,
  categories,
  errorBox,
  busy,
  run,
  manage,
  commit,
  close,
  notify,
}: Pick<
  DialogProps,
  | 'modal'
  | 'manager'
  | 'selected'
  | 'data'
  | 'inst'
  | 'categories'
  | 'errorBox'
  | 'busy'
  | 'run'
  | 'manage'
  | 'commit'
  | 'close'
  | 'notify'
>) {
  const [color, setColor] = useState(categoryColor());
  useEffect(() => {
    if (modal === 'category')
      setColor(categoryColor(categories.find((c) => c.id === selected)?.color));
  }, [modal, selected]);
  return (
    <>
      {modal === 'category' && manager && (
        <Modal title={selected ? 'Gerenciar categoria' : 'Nova categoria'} onClose={close}>
          <ValidatedForm
            rules={rules}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(() => {
                manage();
                const name = assertCategoryName(input(f, 'name'));
                if (
                  categories.some(
                    (c) => c.id !== selected && c.name.toLowerCase() === name.toLowerCase(),
                  )
                )
                  throw Error('Já existe uma categoria com este nome.');
                const c = {
                  id: selected || uid(),
                  institutionId: inst,
                  name,
                  archived: f.has('archived'),
                  icon: Object.hasOwn(categoryIcons, input(f, 'icon')) ? input(f, 'icon') : 'tags',
                  color: categoryColor(input(f, 'color')),
                };
                commit({
                  ...data,
                  categories: selected
                    ? data.categories.map((x) => (x.id === selected ? c : x))
                    : [...data.categories, c],
                });
                close();
                notify('Categoria salva.');
              });
            }}
          >
            {errorBox}
            <Field label="Nome da categoria" name="name" help="Entre 2 e 80 caracteres.">
              <input
                name="name"
                required
                minLength={2}
                maxLength={80}
                defaultValue={categories.find((c) => c.id === selected)?.name}
                placeholder="Ex.: Professores"
              />
            </Field>
            <fieldset className="category-icon-picker">
              <legend>Ícone da categoria</legend>
              <div className="category-icon-options">
                {(Object.keys(categoryIcons) as CategoryIconName[]).map((key) => {
                  const { icon: Icon, label } = categoryIcons[key];
                  const existing = categories.find((c) => c.id === selected)?.icon;
                  const chosen =
                    existing && Object.hasOwn(categoryIcons, existing) ? existing : 'tags';
                  return (
                    <label key={key} className="category-icon-option" title={label}>
                      <input type="radio" name="icon" value={key} defaultChecked={chosen === key} />
                      <span>
                        <Icon size={20} />
                        <span className="sr-only">{label}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            <label>
              Cor da categoria
              <ColorSlider key={selected || 'new'} name="color" value={color} onChange={setColor} />
            </label>
            {selected && (
              <label className="check-label">
                <input
                  type="checkbox"
                  name="archived"
                  defaultChecked={categories.find((c) => c.id === selected)?.archived}
                />
                Arquivar categoria
              </label>
            )}
            <p className="help">
              Associe as pessoas às categorias na tela Pessoas. Arquivar não altera notificações já
              publicadas.
            </p>
            <button className="primary" disabled={busy}>
              Salvar categoria
            </button>
          </ValidatedForm>
        </Modal>
      )}
    </>
  );
}
