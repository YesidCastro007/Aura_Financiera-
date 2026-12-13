import { useState, type ReactNode } from 'react';
import { Button, Empty, Icon, Modal } from './ui';

/**
 * Editor CRUD genérico para listas (ingresos, gastos, deudas, activos, metas).
 * Muestra filas, y abre un panel con el formulario para crear o editar.
 */
interface Props<T extends { id: string }> {
  items: T[];
  emptyTitle: string;
  emptyText?: string;
  addLabel: string;
  newItem: () => T;
  renderRow: (item: T) => ReactNode;
  renderForm: (draft: T, set: (patch: Partial<T>) => void) => ReactNode;
  validate?: (draft: T) => string | null;
  onSave: (item: T) => void;
  onDelete: (id: string) => void;
  formTitle: (isNew: boolean) => string;
}

export function ListEditor<T extends { id: string }>(p: Props<T>) {
  const [draft, setDraft] = useState<T | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = (item: T | null) => {
    setError(null);
    setIsNew(!item);
    setDraft(item ? { ...item } : p.newItem());
  };
  const save = () => {
    if (!draft) return;
    const msg = p.validate?.(draft) ?? null;
    if (msg) return setError(msg);
    p.onSave(draft);
    setDraft(null);
  };

  return (
    <div className="list-editor">
      {p.items.length === 0 ? (
        <Empty title={p.emptyTitle}>{p.emptyText}</Empty>
      ) : (
        <ul className="rows">
          {p.items.map((item) => (
            <li key={item.id}>
              <button type="button" className="row" onClick={() => open(item)}>
                {p.renderRow(item)}
                <span className="row-edit" aria-hidden>
                  <Icon name="edit" size={16} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <Button variant="secondary" size="sm" onClick={() => open(null)}>
        <Icon name="plus" size={16} /> {p.addLabel}
      </Button>

      <Modal
        open={draft !== null}
        title={p.formTitle(isNew)}
        onClose={() => setDraft(null)}
        footer={
          <>
            {!isNew && draft && (
              <Button
                variant="danger"
                onClick={() => {
                  p.onDelete(draft.id);
                  setDraft(null);
                }}
              >
                <Icon name="trash" size={16} /> Eliminar
              </Button>
            )}
            <span className="spacer" />
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Cancelar
            </Button>
            <Button onClick={save}>Guardar</Button>
          </>
        }
      >
        {draft && (
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            {p.renderForm(draft, (patch) => setDraft((d) => (d ? { ...d, ...patch } : d)))}
            {error && <p className="form-error">{error}</p>}
            <button type="submit" hidden />
          </form>
        )}
      </Modal>
    </div>
  );
}
