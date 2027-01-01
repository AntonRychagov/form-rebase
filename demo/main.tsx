import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { rebaseRows, type Conflict } from '../src/core.js';
import { labels, scenarios, type Language, type Scenario, type Text } from './copy';
import { Icon, Product, Wordmark, type ProductId } from './icons';
import './styles.css';

type Row = { id: ProductId; qty: number };
type Choice = 'local' | 'remote';
type Mode = 'id' | 'index';

const base: Row[] = [{ id: 42, qty: 1 }, { id: 17, qty: 1 }, { id: 25, qty: 1 }];
const initial: Row[] = [{ id: 42, qty: 2 }, base[1], base[2]];
const versions: Record<Scenario, Row[]> = {
  reorder: [base[1], base[2], base[0]],
  conflict: [base[1], base[2], { id: 42, qty: 4 }],
  remove: [base[1], base[2]],
};
const hosted = !!document.querySelector('meta[name=hosted]');
const published = !!document.querySelector('meta[name=npm-published]');
const repository = document.querySelector<HTMLMetaElement>('meta[name=repository]')?.content;
const command = published ? 'npm install form-rebase' : 'npm install ./form-rebase-0.1.0.tgz';

function find(rows: Row[], id: number) {
  return rows.find(row => row.id === id);
}

// Illustrate a positional merge by replaying edits at their original indices.
function byPosition(local: Row[], remote: Row[]): Row[] {
  return remote.flatMap((server, index) => {
    const original = base[index];
    const draft = find(local, original.id);
    if (!draft) return [];
    return draft.qty === original.qty ? [server] : [{ ...server, qty: draft.qty }];
  });
}

function example(local: Row[], remote: Row[], choice: Choice | undefined) {
  const format = (rows: Row[]) => '[' + rows.map(row =>
    '{ id: ' + row.id + ', qty: ' + row.qty + ' }').join(', ') + ']';
  return [
    "import { rebaseRows } from 'form-rebase';",
    '',
    'type Row = { id: number; qty: number };',
    '',
    'const result = rebaseRows<Row>({',
    '  base:   ' + format(base) + ',',
    '  local:  ' + format(local) + ',',
    '  remote: ' + format(remote) + ',',
    '  getRowId: row => row.id,',
    ...(choice ? ["  resolve: conflict => conflict.id === 42 ? '" + choice + "' : undefined,"] : []),
    '});',
    '',
    'console.log(result.rows, result.conflicts, result.canSave);',
  ].join('\n');
}

function Copy({ text, t }: { text: string; t: Text }) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle');

  useEffect(() => {
    if (status !== 'copied') return;
    const timeout = setTimeout(() => setStatus('idle'), 1800);
    return () => clearTimeout(timeout);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('manual');
    }
  }

  return <>
    <button className="copy" onClick={copy} type="button" aria-live="polite">
      <Icon name={status === 'copied' ? 'check' : 'copy'} size={16}/>
      {status === 'copied' ? t.copied : t.copy}
    </button>
    {status === 'manual' &&
      <label className="manual">{t.manual}
        <textarea readOnly autoFocus value={text} onFocus={event => event.currentTarget.select()}/>
      </label>}
  </>;
}

function Snippet({ code, t }: { code: string; t: Text }) {
  const split = code.split(/('[^']*'|\b(?:import|from|type|const|number|rebaseRows|undefined|\d+)\b)/g);
  return (
    <section id="setup">
      <h2>{t.install}</h2>
      <p>{published ? t.run : t.unpack}</p>
      {hosted &&
        <div className="downloads">
          <a href="/form-rebase-0.1.0.tgz" download><Icon name="download"/>{t.pkg} <code>.tgz</code></a>
          <a href="/form-rebase-src.zip" download><Icon name="download"/>{t.source} <code>.zip</code></a>
        </div>}
      <div className="command" role="group" aria-label={t.command}>
        <code>{command}</code><Copy text={command} t={t}/>
      </div>
      <p>{t.explanation}</p>
      <div className="snippet">
        <div className="file"><span><Icon name="code"/>order.ts</span><Copy key={code} text={code} t={t}/></div>
        <pre tabIndex={0} aria-label={t.snippet}>
          <code>{split.map((part, index) => index % 2 === 0 ? part :
            <span key={index} className={/^\d/.test(part) ? 'num' : part.startsWith("'") ? 'string' : 'keyword'}>
              {part}
            </span>)}</code>
        </pre>
      </div>
    </section>
  );
}

function Bridge({ targetSlots, mode, local }: { targetSlots: Row[]; mode: Mode; local: Row[] }) {
  const links = base.map((row, i) => {
    const index = mode === 'index' ? i : targetSlots.findIndex(item => item.id === row.id);
    const changed = find(local, row.id)?.qty !== row.qty;
    const y = 50 + 100 * i;
    const end = 50 + 100 * index;
    const path = index < 0 || index >= targetSlots.length
      ? 'M0 ' + y + ' H68'
      : 'M0 ' + y + ' C82 ' + y + ' 78 ' + end + ' 160 ' + end;
    return { path, changed, row, end };
  }).sort((a, b) => Number(a.changed) - Number(b.changed));

  return (
    <svg className={'bridge ' + mode} aria-hidden="true" viewBox="0 0 160 300" preserveAspectRatio="none">
      {links.map(({ path, row, changed, end }) =>
        <g key={row.id} className={changed ? 'changed' : 'plain'}>
          <path d={path} className="outline"/>
          <path d={path}/>
          {changed && <path d={path} className="running"/>}
          <circle r="4.3" cx="1" cy={50 + 100 * base.indexOf(row)}/>
          {end > 0 && end < 300 && <circle r="4.3" cx="159" cy={end}/>}
        </g>)}
    </svg>
  );
}

function EditRow({ row, draft, t, update }: {
  row: Row; draft?: Row; t: Text; update: (qty: number) => void;
}) {
  const title = t.product[row.id];
  return (
    <div className={'item ' + (draft?.qty === row.qty ? '' : 'edited')} data-id={row.id}>
      <Product id={row.id}/>
      <div className="name">
        <strong>{title}</strong>
        <span><code>#{row.id}</code>{draft && draft.qty !== row.qty && ' · ' + t.was.toLowerCase() + ' ' + row.qty}</span>
      </div>
      {draft ?
        <div className="stepper">
          <button type="button" aria-label={(draft.qty === 1 ? t.drop : t.less) + ' · ' + title}
            onClick={() => update(draft.qty - 1)}>
            <Icon name={draft.qty === 1 ? 'trash' : 'minus'} size={16}/>
          </button>
          <output aria-label={t.count + ' · ' + title}>{draft.qty}</output>
          <button type="button" aria-label={t.more + ' · ' + title}
            onClick={() => update(draft.qty + 1)} disabled={draft.qty >= 99}>
            <Icon name="plus" size={16}/>
          </button>
        </div>
        : <button className="restore" type="button" onClick={() => update(row.qty)}>{t.restore}</button>}
    </div>
  );
}

function PreviewRow({ row, value, t, edited, warning }: {
  row: Row; value?: Row; t: Text; edited: boolean; warning: boolean;
}) {
  return (
    <div className={'item preview' + (edited ? ' edited' : '') + (warning ? ' warn' : '') +
      (!value ? ' deleted' : '')} data-id={row.id}>
      <Product id={row.id}/>
      <div className="name">
        <strong>{t.product[row.id]}</strong>
        <span><code>#{row.id}</code></span>
      </div>
      {warning && <Icon name="conflict" size={17}/>}
      {value
        ? <span className="amount" key={value.qty}>{value.qty}</span>
        : <span className="removed">{t.removed}</span>}
    </div>
  );
}

function Issue({ issue, t, choice, choose }: {
  issue: Conflict<Row>; t: Text; choice?: Choice; choose: (value: Choice) => void;
}) {
  const message = issue.kind === 'remote-delete' ? t.missing : issue.kind === 'local-delete' ? t.dropped : t.changed;
  return (
    <div className={'notice ' + (choice ? '' : 'warn')}>
      <Icon name={choice ? 'checkCircle' : 'conflict'} size={22}/>
      <div role="status">
        <strong>{choice ? t.decided : message}</strong>
        <p>{t.product[42]} · {choice ? choice === 'local' ? t.kept : t.accepted : t.conflictHint}</p>
      </div>
      <div className="options" role="group" aria-label={t.conflictHint}>
        {(['local','remote'] as const).map(key =>
          <button type="button" key={key} data-choice={key} aria-pressed={choice === key}
            onClick={() => choose(key)}>
            {choice === key && <Icon name="check" size={16}/>}
            {t[key]} · {issue[key]?.qty ?? t.removed}
          </button>)}
      </div>
    </div>
  );
}

function Diagnostics({ t, values, dirty, unresolved, canSave }: {
  t: Text; values: Record<string, unknown>; dirty: (string | number)[]; unresolved: number; canSave: boolean;
}) {
  const [tab, setTab] = useState('rows');
  return (
    <details className="devtools">
      <summary>
        <span><Icon name="tools"/>DevTools</span>
        <code>dirtyIds <b>{JSON.stringify(dirty)}</b></code>
        <code>conflicts <b>{unresolved}</b></code>
        <code>canSave <b className={canSave ? '' : 'negative'}>{String(canSave)}</b></code>
        <Icon name="down"/>
      </summary>
      <div className="debug-panel">
        <p>{t.diagnosticHint}</p>
        <div className="tabs" role="group" aria-label={t.diagnostic}>
          {Object.keys(values).map(key => (
            <button type="button" key={key} aria-pressed={key === tab} onClick={() => setTab(key)}>{key}</button>
          ))}
        </div>
        <pre tabIndex={0} aria-label={tab}>{JSON.stringify(values[tab], null, 2)}</pre>
      </div>
    </details>
  );
}

function App() {
  const [lang, setLang] = useState<Language>('ru');
  const [mode, setMode] = useState<Mode>('id');
  const [scenario, setScenario] = useState<Scenario>('reorder');
  const [local, setLocal] = useState<Row[]>(initial);
  const [choice, setChoice] = useState<Choice>();
  const t = labels[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = 'Form Rebase · ' + t.headline + ' ' + t.accent;
  }, [lang, t]);

  const remote = versions[scenario];
  const options = { base, local, remote, getRowId: (row: Row) => row.id };
  const proposal = rebaseRows(options);
  const issue = proposal.conflicts[0];
  const result = choice ? rebaseRows({ ...options, resolve: c => c.id === 42 ? choice : undefined }) : proposal;
  const { rows, conflicts, canSave, dirtyIds } = result;

  const indexPreview = byPosition(local, remote);
  const slots = [...remote, ...base.filter(item => !find(remote, item.id))];
  const preview = mode === 'id' ? rows : indexPreview;
  const mismatches = base.filter(row => find(rows, row.id)?.qty !== find(indexPreview, row.id)?.qty);
  const mismatchIds = mismatches.map(row => row.id);

  function edit(id: ProductId, qty: number) {
    if (id === 42) setChoice(undefined);
    setLocal(base.flatMap(item => {
      if (item.id === id) return qty ? [{ id, qty }] : [];
      const current = find(local, item.id);
      return current ? [current] : [];
    }));
  }

  function select(next: Scenario) {
    if (next === scenario) return;
    setScenario(next);
    setChoice(undefined);
    setMode('id');
  }

  function restart() {
    setLocal(initial);
    setChoice(undefined);
    setMode('id');
    setScenario('reorder');
  }

  function summary() {
    if (mode === 'index') {
      if (issue) return [t.ignored, t.indexText];
      if (!mismatches.length) return [t.same, t.sameHint];
      const index = base.findIndex((row, i) => remote[i] && mismatchIds.includes(remote[i].id) &&
        find(local, row.id)?.qty !== row.qty);
      return index < 0 ? [t.mismatch, t.indexText]
        : [t.wrong, t.wrongHint(t.product[base[index].id], t.product[remote[index].id])];
    }
    const moved = rows.find(row => dirtyIds.includes(row.id) &&
      base.findIndex(item => item.id === row.id) !== remote.findIndex(item => item.id === row.id));
    if (moved) return [t.moved, t.movedHint(moved.id, base.findIndex(item => item.id === moved.id) + 1,
      remote.findIndex(item => item.id === moved.id) + 1)];
    if (dirtyIds.length) return [t.localRemoved, t.localRemovedHint];
    return [t.noEdits, t.noEditsHint];
  }

  const [title, detail] = summary();
  const problem = mode === 'index' && (mismatches.length > 0 || Boolean(issue));
  return (
    <>
      <header id="top">
        <div className="wrap header">
          <Wordmark/>
          <code className="version">v0.1.0</code>
          <nav>
            <a href="#setup"><Icon name="code"/>{t.install}</a>
            {repository && <a href={repository}><Icon name="branch"/>GitHub</a>}
          </nav>
          <div className="switch language" role="group" aria-label={t.language}>
            {(['ru','en'] as const).map(key => (
              <button type="button" key={key} lang={key} onClick={() => setLang(key)}
                aria-pressed={key === lang}>{key.toUpperCase()}</button>
            ))}
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="hero">
          <h1>{t.headline} <em>{t.accent}</em></h1>
          <p>{t.lead}</p>
        </div>
        <div className="toolbar">
          <div className="switch scenarios" role="group" aria-label={t.scenario}>
            {scenarios.map(key => <button type="button" key={key} data-scenario={key}
              aria-pressed={scenario === key} onClick={() => select(key)}>
              <Icon name={key}/>{t[key]}
            </button>)}
          </div>
          <button type="button" className="reset" onClick={restart}><Icon name="reset" size={16}/>{t.reset}</button>
        </div>

        <div className="stage">
          <section aria-labelledby="before" className="pane">
            <div className="pane-head"><h2 id="before">{t.before}</h2><span className="draft">{t.localDraft}</span></div>
            {base.map(item => <EditRow key={item.id} row={item} t={t} draft={find(local, item.id)}
              update={qty => edit(item.id, qty)}/>)}
          </section>
          <Bridge mode={mode} targetSlots={slots} local={local}/>
          <section aria-labelledby="after" className="pane">
            <div className="pane-head">
              <h2 id="after">{t.after}</h2>
              <div className="switch strategy" role="group" aria-label={t.strategy}>
                {(['id','index'] as const).map(key => (
                  <button type="button" key={key} data-mode={key} aria-pressed={mode === key}
                    onClick={() => setMode(key)}>{t[key]}</button>
                ))}
              </div>
            </div>
            {slots.map((row, i) => (
              <PreviewRow key={row.id} row={row} value={find(preview, row.id)} t={t}
                warning={mode === 'id' ? conflicts.some(c => c.id === row.id) : mismatchIds.includes(row.id)}
                edited={mode === 'id' ? dirtyIds.includes(row.id) || !find(remote, row.id) :
                  find(local, base[i].id)?.qty !== base[i].qty}/>
            ))}
          </section>
        </div>

        {mode === 'id' && issue ? <Issue issue={issue} choice={choice} choose={setChoice} t={t}/> :
          <div className={'notice ' + (problem ? 'warn' : '')}>
            <Icon name={problem ? 'conflict' : 'checkCircle'} size={22}/>
            <div role="status"><strong>{title}</strong><p>{detail}</p></div>
            <button className="compare" type="button" onClick={() => setMode(mode === 'id' ? 'index' : 'id')}>
              {mode === 'id' ? t.compare : t.showId}
            </button>
          </div>}
        <Diagnostics t={t} values={{base,local,remote,rows,conflicts,indexPreview}} dirty={dirtyIds}
          unresolved={conflicts.length} canSave={canSave}/>
        <p className="sample"><Icon name="lock" size={15}/>{t.sample}</p>
        <Snippet t={t} code={example(local, remote, choice)}/>
      </main>
      <footer className="wrap"><span>Form Rebase · MIT</span>
        {repository && <a href={repository}>GitHub</a>}
        <a href="#top">{t.top}</a>
      </footer>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>);
