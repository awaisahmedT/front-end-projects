import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PRIORITIES, type Priority, type TestCase } from '../server/types.js';
import { api } from './api.js';
import { Dialog, Field, Problem, SuiteIcon } from './bits.js';

export function Cases({ canEdit }: { canEdit: boolean }) {
  const cases = useQuery({ queryKey: ['cases'], queryFn: api.cases });
  const [search, setSearch] = useState('');
  const [suite, setSuite] = useState('');
  const [editing, setEditing] = useState<TestCase | 'new' | null>(null);
  const suites = [...new Set(cases.data?.map((c) => c.suite))].sort();
  const shown = cases.data?.filter((c) => (!suite || c.suite === suite) && c.title.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <>
      <div className="row"><h1>Test cases</h1>{canEdit && <button type="button" className="primary" onClick={() => setEditing('new')}>New case</button>}</div>
      <div className="filters card">
        <Field label="Search titles">{(id) => <input id={id} type="search" value={search} onChange={(e) => setSearch(e.target.value)} />}</Field>
        <Field label="Suite">{(id) => <select id={id} value={suite} onChange={(e) => setSuite(e.target.value)}><option value="">All suites</option>{suites.map((s) => <option key={s}>{s}</option>)}</select>}</Field>
      </div>
      <Problem error={cases.error} retry={cases.refetch} />
      <p role="status">{shown ? `${shown.length} ${shown.length === 1 ? 'case' : 'cases'}` : 'Loading cases…'}</p>
      <ul className="results">
        {shown?.map((c) => (
          <li key={c.id}>
            <SuiteIcon name={c.suite} />
            <div className="case"><details><summary>{c.title}</summary><pre>{c.steps || 'No steps written yet.'}</pre></details><small>{c.suite}, {c.priority} priority</small></div>
            {canEdit && <button type="button" onClick={() => setEditing(c)} aria-label={`Edit ${c.title}`}>Edit</button>}
          </li>
        ))}
      </ul>
      {editing && <CaseForm initial={editing === 'new' ? null : editing} suites={suites} onClose={() => setEditing(null)} />}
    </>
  );
}

function CaseForm({ initial, suites, onClose }: { initial: TestCase | null; suites: string[]; onClose: () => void }) {
  const client = useQueryClient();
  const [form, setForm] = useState({ title: initial?.title ?? '', suite: initial?.suite ?? '', priority: initial?.priority ?? ('medium' as Priority), steps: initial?.steps ?? '' });
  const set = (patch: Partial<typeof form>) => setForm((old) => ({ ...old, ...patch }));
  const save = useMutation({ mutationFn: () => api.saveCase(form, initial?.id), onSuccess: () => { void client.invalidateQueries(); onClose(); } });
  return (
    <Dialog title={initial ? 'Edit case' : 'New case'} onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label="Title">{(id) => <input id={id} value={form.title} onChange={(e) => set({ title: e.target.value })} required maxLength={160} />}</Field>
        <Field label="Suite">{(id) => <><input id={id} list="suites" value={form.suite} onChange={(e) => set({ suite: e.target.value })} required maxLength={60} /><datalist id="suites">{suites.map((s) => <option key={s} value={s} />)}</datalist></>}</Field>
        <Field label="Priority">{(id) => <select id={id} value={form.priority} onChange={(e) => set({ priority: e.target.value as Priority })}>{PRIORITIES.map((p) => <option key={p} value={p}>{p[0]!.toUpperCase() + p.slice(1)}</option>)}</select>}</Field>
        <Field label="Steps">{(id) => <textarea id={id} rows={5} value={form.steps} onChange={(e) => set({ steps: e.target.value })} maxLength={4000} />}</Field>
        <Problem error={save.error} />
        <button className="primary" disabled={save.isPending}>Save case</button>
      </form>
    </Dialog>
  );
}
