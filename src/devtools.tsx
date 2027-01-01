import type { Conflict, RebaseResult } from './core.js';

export interface RebaseInspectorProps<Row extends object> {
  result: RebaseResult<Row>;
  language?: 'ru' | 'en';
  /** Include conflict payloads in the rendered DOM and server output. */
  showValues?: boolean;
}

const labels = {
  en: {
    title: 'Form Rebase inspector', ready: 'Ready to save', blocked: 'Review required',
    rows: 'Rows', dirty: 'Changed IDs', conflicts: 'Conflicts', more: 'more',
    base: 'Original', local: 'Local', remote: 'Server', missing: 'Missing field', absent: 'Missing row',
    field: 'Field', 'local-delete': 'Deleted locally', 'remote-delete': 'Deleted on server',
    'concurrent-add': 'Added on both sides',
  },
  ru: {
    title: 'Инспектор Form Rebase', ready: 'Можно сохранить', blocked: 'Нужна проверка',
    rows: 'Строки', dirty: 'Изменённые ID', conflicts: 'Конфликты', more: 'ещё',
    base: 'Исходное', local: 'Локальное', remote: 'Сервер', missing: 'Нет поля', absent: 'Нет строки',
    field: 'Поле', 'local-delete': 'Удалено локально', 'remote-delete': 'Удалено на сервере',
    'concurrent-add': 'Добавлено с обеих сторон',
  },
};

const limit = 50;
const clip = (value: string) => value.length > 200 ? value.slice(0, 200) + '…' : value;

// Bound traversal before formatting. Shared nested values can expand exponentially.
function format(value: unknown): string {
  let remaining = 40;
  function visit(item: unknown, depth: number): string {
    if (typeof item === 'string') return JSON.stringify(clip(item));
    if (item === null || typeof item !== 'object') return String(item);
    if (depth >= 5) return '…';
    const array = Array.isArray(item);
    const parts: string[] = [];
    for (const key of Object.keys(item)) {
      if (--remaining < 0) { parts.push('…'); break; }
      const prefix = array ? '' : JSON.stringify(clip(key)) + ': ';
      parts.push(prefix + visit((item as Record<string, unknown>)[key], depth + 1));
    }
    return (array ? '[' : '{') + parts.join(', ') + (array ? ']' : '}');
  }
  return clip(visit(value, 0));
}

/** Read-only diagnostic view. IDs and field names are always visible. */
export function RebaseInspector<Row extends object>({
  result, language = 'en', showValues = false,
}: RebaseInspectorProps<Row>) {
  const text = labels[language];
  const { rows, conflicts, dirtyIds, canSave } = result;

  function preview(conflict: Conflict<Row>, row: Row | undefined) {
    if (row === undefined) return text.absent;
    if (conflict.field === undefined) return format(row);
    if (!Object.prototype.hasOwnProperty.call(row, conflict.field)) return text.missing;
    return format(row[conflict.field]);
  }

  return (
    <section lang={language} aria-label={text.title} style={{
      boxSizing: 'border-box', minWidth: 0, maxWidth: '100%', overflowWrap: 'anywhere',
      border: '1px solid currentColor', padding: '1rem', borderRadius: '0.75rem',
      fontFamily: 'system-ui, sans-serif', lineHeight: 1.5, textAlign: 'start',
    }}>
      <strong>{text.title}</strong>
      <div role="status">{canSave ? text.ready : text.blocked} · {text.rows} {rows.length} · {text.conflicts} {conflicts.length}</div>
      <div>{text.dirty} ({dirtyIds.length}){' '}
        <code style={{ whiteSpace: 'pre-wrap' }}>{dirtyIds.slice(0, limit).map(format).join(', ') || '—'}</code>
        {dirtyIds.length > limit && <span> · {text.more} {dirtyIds.length - limit}</span>}
      </div>
      {conflicts.length > 0 && (
        <ol aria-label={text.conflicts} style={{ marginBottom: 0, paddingInlineStart: '1.5rem' }}>
          {conflicts.slice(0, limit).map((conflict, index) => (
            <li key={index} style={{ marginTop: '0.5rem' }}>
              <code>{format(conflict.id)}</code> · {text[conflict.kind]}
              {conflict.field !== undefined && <code> {format(conflict.field)}</code>}
              {showValues === true && (
                <dl style={{ margin: '0.25rem 0' }}>
                  {(['base', 'local', 'remote'] as const).map(side => (
                    <div key={side} style={{ display: 'flex', flexWrap: 'wrap', gap: '0 0.5rem' }}>
                      <dt>{text[side]}</dt>
                      <dd style={{ margin: 0, minWidth: 0, whiteSpace: 'pre-wrap' }}>
                        <code>{preview(conflict, conflict[side])}</code>
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ol>
      )}
      {conflicts.length > limit && <div>{text.more} {conflicts.length - limit}</div>}
    </section>
  );
}
