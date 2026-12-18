// Screens for a person tracking their own case. NGO mode is separate, in src/ui/ngo.
import { useState } from 'preact/hooks';
import { currentStage, newCase, sortByDue } from '../../core/case';
import { renderLetter } from '../../core/letters';
import { BackupBanner, BackupButton, RestoreButton } from '../shared/Backup';
import { CaseDetail } from '../shared/CaseDetail';
import { DetailsFields, emptyDraft, ProblemGrid, QuestionsFields, type Draft } from '../shared/CaseForm';
import { DeadlineBadge, Layout, MissingList } from '../shared/components';
import { useApp } from '../shared/useApp';

// '/case/' is 6 characters, so slice(6) leaves the case id.
export function CitizenApp({ path, go }: { path: string; go: (to: string) => void }) {
  if (path.startsWith('/case/')) return <CaseDetail id={path.slice(6)} back="/" />;
  if (path === '/new') return <NewCase go={go} />;
  if (path === '/help') return <Help />;
  return <Home />;
}

// Home: the list of cases, most urgent first.
function Home() {
  const app = useApp();
  const rules = app.loaded?.rules;
  if (!rules) return <Layout title="Hakka">{app.tr('ui.loading')}</Layout>;
  const rows = sortByDue(app.cases, rules, app.today);
  return (
    <Layout title={app.tr('home.title')}>
      <BackupBanner />
      <a class="btn primary big" href="#/new">➕ {app.tr('home.new_case')}</a>
      {rows.length === 0 && <p>{app.tr('home.empty')}</p>}
      <ul class="cases">
        {rows.map(({ c, d }) => {
          const p = rules.problems.find((x) => x.id === c.problemId);
          return (
            <li key={c.id}>
              <a href={`#/case/${c.id}`} class="case-row">
                <span>
                  {p?.icon} <strong>{c.applicant.name || app.tr('home.unnamed')}</strong> · {p ? app.lo(p.name) : ''}
                </span>
                <span>{d ? <DeadlineBadge d={d} /> : app.tr(`stage.${currentStage(c)}`)}</span>
              </a>
            </li>
          );
        })}
      </ul>
      <div class="row">
        <a href="#/help">ℹ️ {app.tr('home.help')}</a>
        <a href="https://www.myscheme.gov.in" target="_blank" rel="noopener noreferrer">🔎 {app.tr('home.myscheme')}</a>
        <a href="#/ngo">👥 {app.tr('home.ngo_mode')}</a>
        <a href="#/settings">⚙️ {app.tr('home.settings')}</a>
      </div>
      <div class="row">
        <BackupButton />
        <RestoreButton />
      </div>
    </Layout>
  );
}

// New case in three steps: choose the problem, enter details, choose questions.
function NewCase({ go }: { go: (to: string) => void }) {
  const app = useApp();
  const [step, setStep] = useState(0);
  const [d, setD] = useState<Draft | null>(null);
  const [missing, setMissing] = useState<string[] | null>(null);
  const rules = app.loaded?.rules;
  if (!rules) return <Layout title="…" back="/">{null}</Layout>;

  // Check that the letter can be written before saving. If not, list what is missing.
  const finish = async () => {
    const c = newCase(d!, app.today);
    const r = renderLetter('rti_application', c, rules, app.today);
    if (!r.ok) return setMissing(r.missing);
    await app.store.put(c);
    await app.refresh();
    go(`/case/${c.id}`);
  };

  return (
    <Layout title={app.tr('new.title')} back="/">
      <p class="small">{app.tr('new.step', { n: step + 1, total: 3 })}</p>
      {step === 0 && (
        <>
          <h2>{app.tr('new.what_stuck')}</h2>
          <ProblemGrid
            onPick={(p) => {
              setD(emptyDraft(p.id, app.lang));
              setStep(1);
            }}
          />
        </>
      )}
      {step === 1 && d && (
        <>
          <DetailsFields d={d} set={setD} />
          <button class="btn primary" onClick={() => setStep(2)}>{app.tr('ui.next')}</button>
        </>
      )}
      {step === 2 && d && (
        <>
          <QuestionsFields d={d} set={setD} />
          {missing && <MissingList missing={missing} />}
          <div class="row">
            <button class="btn" onClick={() => setStep(1)}>{app.tr('ui.prev')}</button>
            <button class="btn primary" onClick={finish}>{app.tr('new.make_letter')}</button>
          </div>
        </>
      )}
    </Layout>
  );
}

// Free legal aid contacts, taken from the rules data.
function Help() {
  const app = useApp();
  const rules = app.loaded?.rules;
  return (
    <Layout title={app.tr('help.title')} back="/">
      <p>{app.tr('help.intro')}</p>
      <ul>
        {rules?.legalAid.map((a, i) => (
          <li key={i}>
            <strong>{app.lo(a.name)}</strong>: <a href={`tel:${a.phone}`}>{a.phone}</a>
          </li>
        ))}
      </ul>
      <p class="small">{app.tr('ui.not_legal_advice')}</p>
    </Layout>
  );
}
