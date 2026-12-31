import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import type { Result, Status } from '../server/types.js';
import { api } from './api.js';
import { Bar, Dialog, Field, LABEL, ORDER, Problem, Ring, SuiteIcon, day, passRate, total } from './bits.js';

export function Runs({ canEdit }: { canEdit: boolean }) {
  const runs = useQuery({ queryKey: ['runs'], queryFn: api.runs });
  const [open, setOpen] = useState<'new' | 'import' | null>(null);
  return (
    <>
      <div className="row"><h1>Runs</h1>
        {canEdit && <div className="actions"><button type="button" onClick={() => setOpen('import')}>Import Playwright report</button>
          <button type="button" className="primary" onClick={() => setOpen('new')}>New run</button></div>}
      </div>
      <Problem error={runs.error} retry={runs.refetch} />
      {runs.isPending && <p className="wait" role="status">Loading runs…</p>}
      <ul className="list">
        {runs.data?.map((run) => (
          <li key={run.id}><a href={`#run-${run.id}`}>
            <Ring value={passRate(run.counts)} />
            <span><strong>{run.name}</strong><small>{run.environment}, {day(run.createdAt)}, {run.createdBy}</small></span>
            <Bar counts={run.counts} />
            <span className="num">{passRate(run.counts) === null ? 'Not started' : `${passRate(run.counts)}% passed`}<small>{run.closedAt ? 'Closed' : `${run.counts.untested} left to run`}</small></span>
          </a></li>
        ))}
      </ul>
      {open === 'new' && <NewRun onClose={() => setOpen(null)} />}
      {open === 'import' && <ImportRun onClose={() => setOpen(null)} />}
    </>
  );
}

function useCreated(onClose: () => void) {
  const client = useQueryClient();
  return (run: { id: number }) => { void client.invalidateQueries(); onClose(); location.hash = `run-${run.id}`; };
}

function NewRun({ onClose }: { onClose: () => void }) {
  const cases = useQuery({ queryKey: ['cases'], queryFn: api.cases });
  const [name, setName] = useState('');
  const [environment, setEnvironment] = useState('Staging');
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const suites = [...new Set(cases.data?.map((c) => c.suite))].sort();
  const caseIds = (cases.data ?? []).filter((c) => !skipped.has(c.suite)).map((c) => c.id);
  const save = useMutation({ mutationFn: () => api.addRun({ name, environment, caseIds }), onSuccess: useCreated(onClose) });
  return (
    <Dialog title="New run" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label="Name">{(id) => <input id={id} value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} placeholder="Release 2.7 regression" />}</Field>
        <Field label="Environment">{(id) => <input id={id} value={environment} onChange={(e) => setEnvironment(e.target.value)} required maxLength={60} />}</Field>
        <fieldset><legend>Suites to include</legend>
          {suites.map((suite) => (
            <label key={suite} className="check"><input type="checkbox" checked={!skipped.has(suite)} onChange={() => setSkipped((old) => {
              const next = new Set(old); if (!next.delete(suite)) next.add(suite); return next;
            })} />{suite} ({cases.data!.filter((c) => c.suite === suite).length})</label>
          ))}
        </fieldset>
        <Problem error={cases.error ?? save.error} />
        <button className="primary" disabled={save.isPending || !caseIds.length}>Start run with {caseIds.length} cases</button>
      </form>
    </Dialog>
  );
}

const SAMPLE = JSON.stringify({ suites: [{ title: 'checkout.spec.ts', suites: [{ title: 'Checkout', specs: [
  { title: 'Pay with a saved card', tests: [{ status: 'expected', results: [{}] }] },
  { title: 'Discount code changes the total', tests: [{ status: 'unexpected', results: [{ error: { message: 'Expected "$45.00", received "$40.00"' } }] }] },
  { title: 'Gift message is printed', tests: [{ status: 'flaky', results: [{}, {}] }] }] }] }] }, null, 2);

function ImportRun({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('CI build');
  const [text, setText] = useState('');
  const save = useMutation({
    mutationFn: async () => {
      let report: unknown;
      try { report = JSON.parse(text); } catch { throw new Error('This is not valid JSON. Use the output of Playwright’s JSON reporter.'); }
      return api.importRun({ name, environment: 'CI', report });
    },
    onSuccess: useCreated(onClose),
  });
  return (
    <Dialog title="Import Playwright report" onClose={onClose}>
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }}>
        <p>Run <code>npx playwright test --reporter=json</code> and choose the file. New tests become new cases.</p>
        <Field label="Run name">{(id) => <input id={id} value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} />}</Field>
        <Field label="Report file">{(id) => <input id={id} type="file" accept=".json,application/json" onChange={async (e) => setText((await e.target.files?.[0]?.text()) ?? '')} />}</Field>
        <Field label="Or paste the JSON">{(id) => <textarea id={id} rows={7} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} required />}</Field>
        <Problem error={save.error} />
        <div className="actions"><button type="button" onClick={() => setText(SAMPLE)}>Use a sample report</button><button className="primary" disabled={save.isPending}>Import</button></div>
      </form>
    </Dialog>
  );
}

export function RunPage({ id, canEdit }: { id: number; canEdit: boolean }) {
  const client = useQueryClient();
  const run = useQuery({ queryKey: ['run', id], queryFn: () => api.run(id) });
  const [show, setShow] = useState<Status | 'all'>('all');
  const close = useMutation({ mutationFn: () => api.closeRun(id), onSuccess: () => client.invalidateQueries() });
  if (run.error) return <><h1>Run not available</h1><Problem error={run.error} retry={run.refetch} /><a href="#runs">Back to runs</a></>;
  if (!run.data) return <p className="wait" role="status">Loading run…</p>;
  const { data } = run;
  const editable = canEdit && !data.closedAt;
  const shown = data.results.filter((r) => show === 'all' || r.status === show);
  return (
    <>
      <p><a href="#runs">All runs</a></p>
      <div className="row"><h1>{data.name}</h1>{editable && <button type="button" onClick={() => close.mutate()} disabled={close.isPending}>Close run</button>}</div>
      <div className="card runhead"><Ring value={passRate(data.counts)} large /><div>
      <p>{data.environment}, started {day(data.createdAt)} by {data.createdBy}. {data.closedAt ? `Closed ${day(data.closedAt)}, so results are locked.` : `${data.counts.untested} left to run.`}</p>
      <Bar counts={data.counts} /></div></div>
      <Problem error={close.error} />
      <div className="tabs" role="group" aria-label="Filter by result">
        <button type="button" aria-pressed={show === 'all'} onClick={() => setShow('all')}>All {total(data.counts)}</button>
        {ORDER.map((s) => <button type="button" key={s} aria-pressed={show === s} onClick={() => setShow(s)}>{LABEL[s]} {data.counts[s]}</button>)}
      </div>
      {!shown.length && <p className="wait">No cases with this result.</p>}
      <ul className="results">{shown.map((r) => <ResultRow key={r.caseId} runId={id} result={r} editable={editable} />)}</ul>
    </>
  );
}

function ResultRow({ runId, result, editable }: { runId: number; result: Result; editable: boolean }) {
  const client = useQueryClient();
  const [note, setNote] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: (input: { status: Status; note: string }) => api.setResult(runId, result.caseId, input),
    onSuccess: (run) => {
      setNote(null);
      client.setQueryData(['run', runId], run);
      void client.invalidateQueries({ queryKey: ['runs'] });
      void client.invalidateQueries({ queryKey: ['failures'] });
      void client.invalidateQueries({ queryKey: ['history'] });
    },
  });
  return (
    <li className={result.status}>
      <SuiteIcon name={result.suite} />
      <div className="case">
        <details><summary>{result.title}</summary><pre>{result.steps || 'No steps written yet.'}</pre></details>
        <small>{result.suite}, {result.priority} priority{result.updatedBy && `, ${LABEL[result.status].toLowerCase()} by ${result.updatedBy}`}</small>
        {result.note && note === null && <p className="note">{result.note}</p>}
      </div>
      {editable ? (
        <div className="marks" role="group" aria-label={`Result for ${result.title}`}>
          {(['passed', 'failed', 'blocked'] as const).map((s) => (
            <button type="button" key={s} className={s} aria-pressed={result.status === s} disabled={save.isPending}
              onClick={() => (s === 'passed' ? save.mutate({ status: s, note: '' }) : s === 'failed' ? setNote(result.note) : save.mutate({ status: s, note: result.note }))}>
              {{ passed: 'Pass', failed: 'Fail', blocked: 'Block' }[s]}
            </button>
          ))}
        </div>
      ) : <span className={`tag ${result.status}`}>{LABEL[result.status]}</span>}
      {note !== null && (
        <form className="why" onSubmit={(e) => { e.preventDefault(); save.mutate({ status: 'failed', note }); }}>
          <Field label="What went wrong?">{(fid) => <input id={fid} autoFocus value={note} onChange={(e) => setNote(e.target.value)} required maxLength={1000} />}</Field>
          <button className="primary" disabled={save.isPending}>Save failure</button><button type="button" onClick={() => setNote(null)}>Cancel</button>
        </form>
      )}
      <Problem error={save.error} />
    </li>
  );
}
