// The page for one case: its stage, next deadline, letters, and history.
import { useEffect, useState } from 'preact/hooks';
import {
  addEvent,
  allowedEvents,
  currentStage,
  nextDeadline,
  rulesChangedSinceFiling,
  type Case,
  type CaseEvent,
  type EventType,
  undoLastEvent,
} from '../../core/case';
import { formatDate } from '../../core/dates';
import { toIcs } from '../../core/ics';
import { renderLetter } from '../../core/letters';
import type { LetterKind } from '../../core/types';
import { DetailsFields, type Draft } from './CaseForm';
import { DeadlineLine, Layout, LetterView, MissingList } from './components';
import { download, useApp } from './useApp';

// The letter to offer at each stage. Stages not listed need no new letter.
const LETTER_FOR_STAGE: Partial<Record<string, LetterKind>> = {
  draft: 'rti_application',
  can_first_appeal: 'first_appeal',
  can_second_appeal: 'second_appeal',
};

// 'detail' is true in NGO mode and adds the rule sources at the bottom.
export function CaseDetail({ id, detail = false, back }: { id: string; detail?: boolean; back: string }) {
  const app = useApp();
  // undefined = still loading, null = no such case.
  const [c, setC] = useState<Case | null | undefined>(undefined);
  const [letter, setLetter] = useState<LetterKind | null>(null);
  const [form, setForm] = useState<EventType | null>(null);
  const [editing, setEditing] = useState<Draft | null>(null);

  useEffect(() => {
    app.store.get(id).then((x) => setC(x ?? null));
  }, [id]);

  const rules = app.loaded?.rules;
  if (c === undefined || !rules) return <Layout title="…" back={back}>{null}</Layout>;
  if (c === null) return <Layout title={app.tr('case.not_found')} back={back}>{null}</Layout>;

  const stage = currentStage(c);
  const dl = nextDeadline(c, rules, app.today);
  const problem = rules.problems.find((p) => p.id === c.problemId);
  const stageLetter = LETTER_FOR_STAGE[stage];

  // Save the case, close the form, and refresh the main list.
  const save = async (next: Case) => {
    await app.store.put(next);
    setC(next);
    setForm(null);
    await app.refresh();
  };

  const rendered = letter ? renderLetter(letter, c, rules, app.today) : null;
  const fee = letter ? rules.fees.find((f) => f.id === letter) : undefined;
  // How to pay the fee, hidden for BPL applicants who are exempt.
  const payHint = fee && !(fee.bplExempt && c.applicant.isBpl) ? app.lo(fee.howToPay) : undefined;

  return (
    <Layout title={`${problem ? app.lo(problem.name) : ''} · ${c.applicant.name}`} back={back}>
      <p class="stage">
        {app.tr('case.stage')}: <strong>{app.tr(`stage.${stage}`)}</strong>
      </p>
      <p class="next">{app.tr(`next.${stage}`)}</p>

      {dl && (
        <div class="card">
          <DeadlineLine d={dl} />
          <button
            class="btn"
            onClick={() =>
              download(`hakka-${dl.kind}-${dl.due}.ics`, toIcs(dl, `${app.tr(`deadline.kind.${dl.kind}`)}: ${c.applicant.name}`, `${c.id}-${dl.kind}`), 'text/calendar')
            }
          >
            📅 {app.tr('case.add_calendar')}
          </button>
          {detail && <p class="small">{app.tr('ngo.check_manually')}</p>}
        </div>
      )}
      {/* Warn if the rules data was updated after filing. */}
      {rulesChangedSinceFiling(c, rules) && <p class="banner note">{app.tr('case.rules_changed')}</p>}

      <div class="row">
        {stageLetter && (
          <button class="btn primary" onClick={() => setLetter(stageLetter)}>
            ✍️ {app.tr(`letter.draft.${stageLetter}`)}
          </button>
        )}
        {stage !== 'draft' && (
          <button class="btn" onClick={() => setLetter('rti_application')}>
            📄 {app.tr('letter.view_rti')}
          </button>
        )}
      </div>

      {rendered && (rendered.ok ? <LetterView text={rendered.text} filename={`hakka-${letter}`} payHint={payHint} /> : <MissingList missing={rendered.missing} />)}

      <h2>{app.tr('case.what_happened')}</h2>
      <div class="row">
        {/* Only offer the steps that make sense at this stage. */}
        {allowedEvents(c).map((t) => (
          <button key={t} class="btn" onClick={() => setForm(t)}>
            {app.tr(`event.${t}`)}
          </button>
        ))}
      </div>
      {form && <EventForm type={form} c={c} onSave={save} onCancel={() => setForm(null)} />}

      <div class="row">
        {c.events.length > 0 && (
          <button
            class="btn"
            onClick={() => window.confirm(app.tr('case.undo_confirm')) && save(undoLastEvent(c))}
          >
            ↩️ {app.tr('case.undo')}
          </button>
        )}
        <button
          class="btn"
          onClick={() =>
            setEditing({ problemId: c.problemId, applicant: { ...c.applicant }, authority: { ...c.authority }, infoRequested: [...c.infoRequested], letterLang: c.letterLang, flags: { ...c.flags } })
          }
        >
          ✏️ {app.tr('case.edit')}
        </button>
      </div>
      {editing && (
        <div class="card" data-testid="edit-form">
          <DetailsFields d={editing} set={setEditing} />
          <div class="row">
            <button class="btn primary" onClick={() => (save({ ...c, ...editing, updatedAt: new Date().toISOString() }), setEditing(null))}>{app.tr('ui.save')}</button>
            <button class="btn" onClick={() => setEditing(null)}>{app.tr('ui.cancel')}</button>
          </div>
        </div>
      )}

      <h2>{app.tr('case.history')}</h2>
      <ol class="history">
        {c.events.map((e, i) => (
          <li key={i}>
            {formatDate(e.date)}: {app.tr(`event.${e.type}`)}
            {e.satisfied !== undefined && ` (${app.tr(e.satisfied ? 'form.satisfied' : 'form.not_satisfied')})`}
            {e.mode && ` · ${app.tr(`letter.mode.${e.mode}`)}`}
            {e.note && ` · ${e.note}`}
            {e.photoIds?.map((p) => <Photo key={p} id={p} />)}
          </li>
        ))}
      </ol>

      {detail && (
        <section class="card">
          <h2>{app.tr('ngo.rule_detail')}</h2>
          {dl && <p class="small">rule: {dl.ruleId}</p>}
          {problem?.ngoNotes && <p>{app.lo(problem.ngoNotes)}</p>}
          {problem?.guideUrl?.startsWith('https://') && (
            <p>
              <a href={problem.guideUrl} target="_blank" rel="noopener noreferrer">{app.tr('ngo.guide')}</a>
            </p>
          )}
          <ul class="small">
            {rules.deadlineRules.map((r) => (
              <li key={r.id}>
                {app.lo(r.label)}: {r.days ? `${r.days} d` : `${r.hours} h`} ·{' '}
                <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">{app.tr('ngo.source')}</a> · {formatDate(r.lastVerified)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </Layout>
  );
}

// Show a saved photo, and free its memory when it leaves the screen.
function Photo({ id }: { id: string }) {
  const app = useApp();
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null;
    app.store.getPhoto(id).then((b) => b && setUrl((u = URL.createObjectURL(b))));
    return () => u && URL.revokeObjectURL(u);
  }, [id]);
  return url ? <img class="thumb" src={url} alt="" /> : null;
}

// Form for recording a step, such as 'Filed' or 'Reply received'.
function EventForm({ type, c, onSave, onCancel }: { type: EventType; c: Case; onSave: (c: Case) => void; onCancel: () => void }) {
  const app = useApp();
  const [date, setDate] = useState(app.today);
  const [mode, setMode] = useState<CaseEvent['mode']>('post');
  const [satisfied, setSatisfied] = useState(false);
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Only some events need these extra questions.
  const asksSatisfied = type === 'reply_received' || type === 'faa_order_received';
  const asksMode = type === 'filed' || type === 'first_appeal_filed' || type === 'second_appeal_filed';

  const submit = async () => {
    const photoIds: string[] = [];
    const e: CaseEvent = { type, date, ...(asksMode ? { mode } : {}), ...(asksSatisfied ? { satisfied } : {}), ...(note.trim() ? { note: note.trim() } : {}) };
    const r = addEvent(c, e, app.today, app.loaded!.rules);
    if (!r.ok) return setError(app.tr(`error.${r.error}`));
    // Save the photo only after the event is accepted. The photo code loads only when needed.
    if (file) {
      const { compressPhoto } = await import('../../core/photo');
      photoIds.push(await app.store.putPhoto(await compressPhoto(file)));
      r.case.events[r.case.events.length - 1].photoIds = photoIds;
    }
    onSave(r.case);
  };

  return (
    <div class="card form" data-testid="event-form">
      <h3>{app.tr(`event.${type}`)}</h3>
      <label class="field">
        <span>{app.tr('form.date')}</span>
        <input type="date" name="date" value={date} max={app.today} onInput={(e) => setDate(e.currentTarget.value)} />
      </label>
      {asksMode && (
        <fieldset class="choice">
          <legend>{app.tr('form.how_filed')}</legend>
          {(['post', 'hand', 'online'] as const).map((m) => (
            <label key={m}>
              <input type="radio" name="mode" checked={mode === m} onChange={() => setMode(m)} /> {app.tr(`letter.mode.${m}`)}
            </label>
          ))}
        </fieldset>
      )}
      {asksSatisfied && (
        <fieldset class="choice">
          <legend>{app.tr('form.satisfied_q')}</legend>
          <label>
            <input type="radio" name="sat" checked={satisfied} onChange={() => setSatisfied(true)} /> {app.tr('form.satisfied')}
          </label>
          <label>
            <input type="radio" name="sat" checked={!satisfied} onChange={() => setSatisfied(false)} /> {app.tr('form.not_satisfied')}
          </label>
        </fieldset>
      )}
      {asksSatisfied && (
        <label class="field">
          <span>{app.tr('form.photo')}</span>
          <input type="file" accept="image/*" capture="environment" onChange={(e) => setFile(e.currentTarget.files?.[0] ?? null)} />
        </label>
      )}
      <label class="field">
        <span>{app.tr('form.note')}</span>
        <input name="note" value={note} onInput={(e) => setNote(e.currentTarget.value)} />
      </label>
      {error && (
        <p class="banner danger" role="alert">
          {error}
        </p>
      )}
      <div class="row">
        <button class="btn primary" onClick={submit}>{app.tr('ui.save')}</button>
        <button class="btn" onClick={onCancel}>{app.tr('ui.cancel')}</button>
      </div>
    </div>
  );
}
