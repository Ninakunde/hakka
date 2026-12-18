// Form fields for a case, used by the citizen app, NGO mode and 'Edit details'.
import type { Case } from '../../core/case';
import type { Lang, ProblemTemplate } from '../../core/types';
import { useApp } from './useApp';

// A case that is still being filled in, before it has an id or any events.
export type Draft = Omit<Case, 'id' | 'createdAt' | 'updatedAt' | 'events'>;

// A blank form for the chosen problem.
export function emptyDraft(problemId: string, lang: Lang): Draft {
  return {
    problemId,
    applicant: { name: '', address: '', district: '', phone: '', isBpl: false },
    authority: { officeName: '', address: '' },
    infoRequested: [],
    letterLang: lang,
    flags: { viaApio: false, lifeOrLiberty: false },
  };
}

// Large buttons for choosing what is stuck.
export function ProblemGrid({ onPick }: { onPick: (p: ProblemTemplate) => void }) {
  const app = useApp();
  return (
    <div class="grid">
      {app.loaded?.rules.problems.map((p) => (
        <button key={p.id} class="tile" onClick={() => onPick(p)}>
          <span class="icon" aria-hidden="true">{p.icon}</span>
          {app.lo(p.name)}
        </button>
      ))}
    </div>
  );
}

// A labelled text box, with one or several lines.
function Field(props: { label: string; value: string; onInput: (v: string) => void; multiline?: boolean; hint?: string; name: string }) {
  return (
    <label class="field">
      <span>{props.label}</span>
      {props.hint && <small>{props.hint}</small>}
      {props.multiline ? (
        <textarea name={props.name} value={props.value} onInput={(e) => props.onInput(e.currentTarget.value)} rows={3} />
      ) : (
        <input name={props.name} value={props.value} onInput={(e) => props.onInput(e.currentTarget.value)} />
      )}
    </label>
  );
}

// A labelled tick box.
function Check(props: { label: string; checked: boolean; onChange: (v: boolean) => void; name: string; hint?: string }) {
  return (
    <label class="check">
      <input type="checkbox" name={props.name} checked={props.checked} onChange={(e) => props.onChange(e.currentTarget.checked)} />
      <span>
        {props.label}
        {props.hint && <small> {props.hint}</small>}
      </span>
    </label>
  );
}

/** District picker built from the Information Commission bench lists, so the second-appeal office can always be found. */
function DistrictSelect({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const app = useApp();
  const districts = [...new Set(app.loaded?.rules.benches.flatMap((b) => b.districts) ?? [])].sort();
  const known = districts.includes(value);
  return (
    <label class="field">
      <span>{app.tr('field.district')}</span>
      <select name="district" value={known ? value : ''} onChange={(e) => onChange(e.currentTarget.value)}>
        <option value="" disabled>
          {value && !known ? app.tr('form.district_unknown', { value }) : app.tr('form.district_pick')}
        </option>
        {districts.map((x) => (
          <option key={x} value={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}

// Who is applying and which office it goes to.
export function DetailsFields({ d, set }: { d: Draft; set: (d: Draft) => void }) {
  const app = useApp();
  const problem = app.loaded?.rules.problems.find((p) => p.id === d.problemId);
  // Each helper changes one field and copies the rest: applicant, authority, flags.
  const ap = (k: keyof Draft['applicant'], v: string | boolean) => set({ ...d, applicant: { ...d.applicant, [k]: v } });
  const au = (k: keyof Draft['authority'], v: string) => set({ ...d, authority: { ...d.authority, [k]: v } });
  const fl = (k: keyof Draft['flags'], v: boolean) => set({ ...d, flags: { ...d.flags, [k]: v } });
  return (
    <div class="form">
      <h2>{app.tr('form.about_you')}</h2>
      <Field name="name" label={app.tr('field.applicant_name')} value={d.applicant.name} onInput={(v) => ap('name', v)} />
      <Field name="address" multiline label={app.tr('field.applicant_address')} value={d.applicant.address} onInput={(v) => ap('address', v)} />
      <DistrictSelect value={d.applicant.district} onChange={(v) => ap('district', v)} />
      <Field name="phone" label={app.tr('field.applicant_phone')} value={d.applicant.phone ?? ''} onInput={(v) => ap('phone', v)} />
      <Check name="bpl" label={app.tr('form.bpl')} checked={d.applicant.isBpl} onChange={(v) => ap('isBpl', v)} />
      <h2>{app.tr('form.which_office')}</h2>
      <Field
        name="office"
        label={app.tr('field.office_name')}
        hint={problem ? app.lo(problem.officeTypeHint) : undefined}
        value={d.authority.officeName}
        onInput={(v) => au('officeName', v)}
      />
      <Field name="office_address" multiline label={app.tr('field.office_address')} value={d.authority.address} onInput={(v) => au('address', v)} />
      <Check name="life" label={app.tr('form.life_liberty')} hint={app.tr('form.life_liberty_hint')} checked={d.flags.lifeOrLiberty} onChange={(v) => fl('lifeOrLiberty', v)} />
      <Check name="apio" label={app.tr('form.via_apio')} hint={app.tr('form.via_apio_hint')} checked={d.flags.viaApio} onChange={(v) => fl('viaApio', v)} />
      <fieldset class="choice">
        <legend>{app.tr('form.letter_lang')}</legend>
        {(['mr', 'en'] as const).map((l) => (
          <label key={l}>
            <input type="radio" name="letterLang" checked={d.letterLang === l} onChange={() => set({ ...d, letterLang: l })} />
            {l === 'mr' ? 'मराठी' : 'English'}
          </label>
        ))}
      </fieldset>
    </div>
  );
}

// What to ask the office: tap a ready-made question or type your own, one per line.
export function QuestionsFields({ d, set }: { d: Draft; set: (d: Draft) => void }) {
  const app = useApp();
  const problem = app.loaded?.rules.problems.find((p) => p.id === d.problemId);
  const text = d.infoRequested.join('\n');
  // Add a question unless it is already there.
  const add = (q: string) => !d.infoRequested.includes(q) && set({ ...d, infoRequested: [...d.infoRequested.filter((x) => x.trim()), q] });
  return (
    <div class="form">
      <h2>{app.tr('form.what_info')}</h2>
      <p class="small">{app.tr('form.what_info_hint')}</p>
      <div class="chips">
        {problem?.suggestedQuestions.map((q, i) => {
          const s = d.letterLang === 'mr' ? q.mr : q.en;
          return (
            <button key={i} class="chip" onClick={() => add(s)}>
              + {s}
            </button>
          );
        })}
      </div>
      <label class="field">
        <span>{app.tr('field.info_requested')}</span>
        <textarea
          name="questions"
          rows={6}
          value={text}
          onInput={(e) => set({ ...d, infoRequested: e.currentTarget.value.split('\n') })}
        />
      </label>
    </div>
  );
}
