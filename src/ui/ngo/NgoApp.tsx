// Screens for NGO workers who handle many people's cases: a table, a filter, and a faster form.
import { useState } from 'preact/hooks';
import { currentStage, newCase, sortByDue } from '../../core/case';
import type { DeadlineStatus } from '../../core/deadlines';
import { formatDate } from '../../core/dates';
import { renderLetter } from '../../core/letters';
import { BackupButton, RestoreButton } from '../shared/Backup';
import { CaseDetail } from '../shared/CaseDetail';
import { DetailsFields, emptyDraft, ProblemGrid, QuestionsFields, type Draft } from '../shared/CaseForm';
import { DeadlineBadge, Layout, MissingList } from '../shared/components';
import { useApp } from '../shared/useApp';

// 'detail' shows extra information such as rule sources.
export function NgoApp({ path, go }: { path: string; go: (to: string) => void }) {
  if (path.startsWith('/ngo/case/')) return <CaseDetail id={path.slice('/ngo/case/'.length)} detail back="/ngo" />;
  if (path === '/ngo/new') return <NgoNew go={go} />;
  return <CaseTable />;
}

// All cases in a table, most urgent first, with a filter by urgency.
function CaseTable() {
  const app = useApp();
  const [filter, setFilter] = useState<DeadlineStatus | 'all'>('all');
  const rules = app.loaded?.rules;
  if (!rules) return <Layout title="…">{null}</Layout>;
  const rows = sortByDue(app.cases, rules, app.today).filter(({ d }) => filter === 'all' || d?.status === filter);
  return (
    <Layout title={app.tr('ngo.title')} back="/">
      <div class="row">
        <a class="btn primary" href="#/ngo/new">➕ {app.tr('home.new_case')}</a>
        <label>
          {app.tr('ngo.filter')}{' '}
          <select name="filter" value={filter} onChange={(e) => setFilter(e.currentTarget.value as DeadlineStatus | 'all')}>
            {(['all', 'overdue', 'due_today', 'due_soon', 'safe'] as const).map((s) => (
              <option key={s} value={s}>{app.tr(`ngo.status.${s}`)}</option>
            ))}
          </select>
        </label>
      </div>
      <table class="table">
        <thead>
          <tr>
            <th>{app.tr('field.applicant_name')}</th>
            <th>{app.tr('ngo.problem')}</th>
            <th>{app.tr('case.stage')}</th>
            <th>{app.tr('ngo.next_due')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ c, d }) => {
            const p = rules.problems.find((x) => x.id === c.problemId);
            return (
              <tr key={c.id} data-testid="ngo-row">
                <td><a href={`#/ngo/case/${c.id}`}>{c.applicant.name || app.tr('home.unnamed')}</a></td>
                <td>{p ? app.lo(p.name) : c.problemId}</td>
                <td>{app.tr(`stage.${currentStage(c)}`)}</td>
                <td>{d ? <>{formatDate(d.due)} <DeadlineBadge d={d} /></> : '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <h2>{app.tr('ngo.backup')}</h2>
      <div class="row">
        <BackupButton />
        <RestoreButton />
      </div>
    </Layout>
  );
}

// The same form as the citizen app, but on one page instead of three steps.
function NgoNew({ go }: { go: (to: string) => void }) {
  const app = useApp();
  const [d, setD] = useState<Draft | null>(null);
  const [missing, setMissing] = useState<string[] | null>(null);
  const rules = app.loaded?.rules;
  if (!rules) return <Layout title="…" back="/ngo">{null}</Layout>;
  if (!d)
    return (
      <Layout title={app.tr('new.title')} back="/ngo">
        <ProblemGrid onPick={(p) => setD(emptyDraft(p.id, app.lang))} />
      </Layout>
    );
  // Save only if the RTI letter can be written in full.
  const save = async () => {
    const c = newCase(d, app.today);
    const r = renderLetter('rti_application', c, rules, app.today);
    if (!r.ok) return setMissing(r.missing);
    await app.store.put(c);
    await app.refresh();
    go(`/ngo/case/${c.id}`);
  };
  return (
    <Layout title={app.tr('new.title')} back="/ngo">
      <DetailsFields d={d} set={setD} />
      <QuestionsFields d={d} set={setD} />
      {missing && <MissingList missing={missing} />}
      <button class="btn primary" onClick={save}>{app.tr('new.make_letter')}</button>
    </Layout>
  );
}
