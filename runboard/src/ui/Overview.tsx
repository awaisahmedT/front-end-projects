import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import type { Run, Status, TestCase } from '../server/types.js';
import { api } from './api.js';
import { Icon, LABEL, ORDER, Problem, Ring, SuiteIcon, day, passRate, total, type IconName } from './bits.js';

const short = (name: string) => name.replace(/ (regression|smoke test)$/, '');

/** Lines stretch with the card, so the points and labels are HTML and keep their shape. */
function Trend({ runs }: { runs: Run[] }) {
  const points = runs.map((run, i) => ({ run, rate: passRate(run.counts) ?? 0, x: runs.length === 1 ? 50 : (i / (runs.length - 1)) * 100 }));
  const y = (rate: number) => 100 - rate;
  const line = points.map((p, i) => {
    if (!i) return `M${p.x} ${y(p.rate)}`;
    const last = points[i - 1]!, middle = (last.x + p.x) / 2;
    return `C${middle} ${y(last.rate)} ${middle} ${y(p.rate)} ${p.x} ${y(p.rate)}`;
  }).join('');
  return (
    <div className="trend">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="glow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8fb0ff" stopOpacity=".7" /><stop offset="1" stopColor="#8fb0ff" stopOpacity="0" /></linearGradient></defs>
        {[25, 50, 75].map((g) => <path key={g} className="rule" d={`M0 ${g}H100`} />)}
        <path d={`${line}V100H${points[0]!.x}Z`} fill="url(#glow)" /><path className="line" d={line} />
      </svg>
      {points.map(({ run, rate, x }, i) => (
        <a key={run.id} href={`#run-${run.id}`} className={i === points.length - 1 ? 'now' : ''} style={{ left: `${x}%`, top: `${y(rate)}%` }}>
          <span className="sr">{run.name}: </span><b>{rate}%</b>
        </a>
      ))}
    </div>
  );
}

function Figure({ icon, tone, label, value, children }: { icon: IconName; tone: string; label: string; value: ReactNode; children: ReactNode }) {
  return <li className="card"><span className={`suite ${tone}`} aria-hidden="true"><Icon name={icon} /></span><div><h2>{label}</h2><p className="figure">{value}</p><p className="more">{children}</p></div></li>;
}

function FailureMap({ runs, cases, status }: { runs: Run[]; cases: TestCase[]; status: Map<string, Status> }) {
  return (
    <div className="scroll" role="region" aria-label="Results of each case in each run" tabIndex={0}>
      <table className="map">
        <thead><tr><th scope="col">Test case</th>{runs.map((r) => <th key={r.id} scope="col"><a href={`#run-${r.id}`}>{short(r.name).replace(/^(Release|Hotfix) /, '')}</a></th>)}</tr></thead>
        <tbody>{cases.map((c) => (
          <tr key={c.id}><th scope="row">{c.title}</th>{runs.map((r) => {
            const s = status.get(`${r.id}-${c.id}`);
            return <td key={r.id}><i className={s ?? 'none'} title={s ? LABEL[s] : 'Not in this run'}><span className="sr">{s ? LABEL[s] : 'Not in this run'}</span></i></td>;
          })}</tr>))}</tbody>
      </table>
    </div>
  );
}

export function Overview() {
  const runs = useQuery({ queryKey: ['runs'], queryFn: api.runs });
  const failures = useQuery({ queryKey: ['failures'], queryFn: api.failures });
  const cases = useQuery({ queryKey: ['cases'], queryFn: api.cases });
  const history = useQuery({ queryKey: ['history'], queryFn: api.history });
  if (runs.error) return <Problem error={runs.error} retry={runs.refetch} />;
  if (!runs.data) return <p className="wait" role="status">Loading runs…</p>;
  if (!runs.data.length) return <><h1>No runs yet</h1><p>Start your first run from <a href="#runs">Runs</a>.</p></>;

  const recent = runs.data.slice(0, 8).reverse();
  const scored = recent.filter((r) => passRate(r.counts) !== null);
  const latest = runs.data[0]!;
  const rate = passRate(latest.counts);
  const before = runs.data.slice(1).find((r) => r.environment === latest.environment && passRate(r.counts) !== null);
  const change = before && rate !== null ? rate - passRate(before.counts)! : null;
  const worst = failures.data?.[0];
  const ran = total(latest.counts) - latest.counts.untested;

  const cells = history.data ?? [];
  const status = new Map(cells.map((h) => [`${h.runId}-${h.caseId}`, h.status]));
  const failed = new Set(cells.filter((h) => h.status === 'failed').map((h) => h.caseId));
  const known = (cases.data ?? []).filter((c) => cells.some((h) => h.caseId === c.id));
  const steady = known.filter((c) => !failed.has(c.id)).length;
  const suites = [...new Set(known.map((c) => c.suite))].sort().map((suite) => {
    const ids = new Set(known.filter((c) => c.suite === suite).map((c) => c.id));
    const done = cells.filter((h) => ids.has(h.caseId) && h.status !== 'untested');
    return { suite, cases: ids.size, rate: done.length ? Math.round((done.filter((h) => h.status === 'passed').length / done.length) * 100) : null, failures: done.filter((h) => h.status === 'failed').length };
  }).sort((a, b) => (a.rate ?? 101) - (b.rate ?? 101));

  return (
    <>
      <div className="hero">
        <div className="wide">
          <div className="say">
            <h1>{worst ? `${worst.title}: failed in ${worst.failed} of ${worst.executed} runs` : 'Nothing has failed yet'}</h1>
            <p>{latest.name} is {latest.closedAt ? 'closed' : 'in progress'} on {latest.environment}, with {ran} of {total(latest.counts)} cases run.</p>
            <p className="actions"><a className="button light" href={`#run-${latest.id}`}>{latest.closedAt ? 'See results' : 'Continue run'}</a><a className="button ghost" href="#runs">All runs</a></p>
          </div>
          {scored.length > 0 && <section aria-labelledby="trend"><h2 id="trend">Pass rate, last {scored.length} runs</h2><Trend runs={scored} /></section>}
        </div>
      </div>
      <ul className="figures">
        <Figure icon="check" tone="user" label="Latest pass rate" value={rate === null ? 'New' : `${rate}%`}>{change === null ? 'No earlier run to compare' : change === 0 ? `Same as ${short(before!.name)}` : `${Math.abs(change)} points ${change > 0 ? 'better' : 'worse'} than ${short(before!.name)}`}</Figure>
        <Figure icon="alert" tone="cart" label="Failures in this run" value={latest.counts.failed}>{before ? `${before.counts.failed} in ${short(before.name)}` : 'First run'}</Figure>
        <Figure icon="cases" tone="grid" label="Test cases" value={cases.data?.length ?? '…'}>{suites.length} suites in recent runs</Figure>
        <Figure icon="shield" tone="box" label="Never failed" value={history.data ? steady : '…'}>of {known.length} cases in recent runs</Figure>
      </ul>
      <div className="split">
        <section aria-labelledby="chart-title" className="card chart">
          <div className="row"><h2 id="chart-title">Results by run</h2><ul className="key">{ORDER.map((s) => <li key={s} className={s}>{LABEL[s]}</li>)}</ul></div>
          <ol>
            {recent.map((run) => (
              <li key={run.id}><a href={`#run-${run.id}`}>
                <b>{passRate(run.counts) ?? 0}%</b>
                <span className="stack" aria-hidden="true">{[...ORDER].reverse().map((s) => run.counts[s] > 0 && <i key={s} className={s} style={{ flexGrow: run.counts[s] }} />)}</span>
                <span className="name">{short(run.name)}</span>
                <span className="sr">passed. {ORDER.map((s) => `${run.counts[s]} ${LABEL[s].toLowerCase()}`).join(', ')}, {day(run.createdAt)}</span>
              </a></li>
            ))}
          </ol>
        </section>
        <section aria-labelledby="suite-title" className="card">
          <h2 id="suite-title">Suite health</h2>
          <ul className="suites">{suites.map((s) => <li key={s.suite}><SuiteIcon name={s.suite} /><span><strong>{s.suite}</strong><small>{s.cases} cases, {s.failures} {s.failures === 1 ? 'failure' : 'failures'}</small></span><Ring value={s.rate} /></li>)}</ul>
        </section>
      </div>
      <Problem error={history.error ?? cases.error ?? failures.error} retry={() => { void history.refetch(); void cases.refetch(); void failures.refetch(); }} />
      <section aria-labelledby="map-title" className="card">
        <div className="row"><h2 id="map-title">Failure map</h2><p className="more">Each square is one test in one run. A red row is a test that needs attention.</p></div>
        <FailureMap runs={recent} cases={[...known].sort((a, b) => a.suite.localeCompare(b.suite) || a.id - b.id)} status={status} />
      </section>
      <section aria-labelledby="fail-title" className="card">
        <h2 id="fail-title">Cases that fail most</h2>
        <ul className="failures">{failures.data?.map((c) => (
          <li key={c.caseId}><SuiteIcon name={c.suite} /><span>{c.title} <small>{c.suite}</small></span><span className="track"><i style={{ width: `${(c.failed / c.executed) * 100}%` }} /></span><b>{c.failed} of {c.executed}</b></li>
        ))}</ul>
      </section>
    </>
  );
}
