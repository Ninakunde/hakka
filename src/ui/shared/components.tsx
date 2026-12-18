// Small pieces shared by many screens.
import type { ComponentChildren } from 'preact';
import type { Deadline } from '../../core/deadlines';
import { formatDate } from '../../core/dates';
import { isPlaceholder } from '../../core/snapshot';
import { download, useApp } from './useApp';

// The frame of every screen: back link, title, language buttons, warnings and footer.
export function Layout({ title, children, back }: { title: string; children: ComponentChildren; back?: string }) {
  const app = useApp();
  const rules = app.loaded?.rules;
  return (
    <div class="page">
      <header class="top">
        {back && (
          <a class="back" href={`#${back}`} aria-label={app.tr('ui.back')}>
            ← {app.tr('ui.back')}
          </a>
        )}
        <h1>{title}</h1>
        <div class="lang" role="group" aria-label="Language">
          <button class={app.lang === 'mr' ? 'on' : ''} onClick={() => app.setLang('mr')}>मराठी</button>
          <button class={app.lang === 'en' ? 'on' : ''} onClick={() => app.setLang('en')}>English</button>
        </div>
      </header>
      {/* Red warning if the rules are still test data. */}
      {rules && isPlaceholder(rules) && <p class="banner danger">{app.tr('ui.placeholder_banner')}</p>}
      <main>{children}</main>
      <ReviewNote />
      <footer>
        {rules && <span>{app.tr('ui.data_as_of', { date: formatDate(rules.publishedAt) })}</span>}
      </footer>
    </div>
  );
}

/** Rendered after the screen content so it sees every key the screen used. */
function ReviewNote() {
  const app = useApp();
  return app.screenUnreviewed() ? <p class="banner note">{app.tr('ui.translation_checking')}</p> : null;
}

const BADGE_ICON = { safe: '🟢', due_soon: '🟡', due_today: '🟠', overdue: '🔴' } as const;

// Coloured label such as '5 days left'. An icon and text are used so colour is never the only clue.
export function DeadlineBadge({ d }: { d: Deadline }) {
  const app = useApp();
  const text =
    d.status === 'overdue'
      ? app.tr('deadline.overdue', { n: -d.daysLeft })
      : d.status === 'due_today'
        ? app.tr('deadline.today')
        : app.tr('deadline.days_left', { n: d.daysLeft });
  return (
    <span class={`badge ${d.status}`} data-status={d.status}>
      {BADGE_ICON[d.status]} {text}
    </span>
  );
}

// The due date, and how it was worked out: start date, rule, and when the rule was last checked.
export function DeadlineLine({ d }: { d: Deadline }) {
  const app = useApp();
  const rule = app.loaded?.rules.deadlineRules.find((r) => r.id === d.ruleId);
  return (
    <p class="deadline-line">
      <strong>{app.tr(`deadline.kind.${d.kind}`)}: {formatDate(d.due)}</strong> <DeadlineBadge d={d} />
      <br />
      <small>
        {app.tr('deadline.explain', {
          from: formatDate(d.fromDate),
          rule: rule ? app.lo(rule.label) : d.ruleId,
          verified: formatDate(d.ruleLastVerified),
        })}
      </small>
    </p>
  );
}

// The finished letter, with print and share buttons.
export function LetterView({ text, filename, payHint }: { text: string; filename: string; payHint?: string }) {
  const app = useApp();
  // Use the phone's share menu if it has one; otherwise download a text file.
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: filename, text });
        return;
      } catch {
        /* cancelled: fall through to download */
      }
    }
    download(`${filename}.txt`, text, 'text/plain;charset=utf-8');
  };
  return (
    <section class="letter-box">
      <pre class="letter" data-testid="letter">{text}</pre>
      <div class="row no-print">
        <button class="btn" onClick={() => window.print()}>🖨️ {app.tr('letter.print')}</button>
        <button class="btn" onClick={share}>📤 {app.tr('letter.share')}</button>
      </div>
      {payHint && <p class="no-print"><strong>{app.tr('letter.how_to_pay')}</strong> {payHint}</p>}
      <p class="small no-print">{app.tr('letter.pdf_hint')}</p>
      <p class="small no-print">{app.tr('ui.not_legal_advice')}</p>
    </section>
  );
}

// Lists the details still needed before a letter can be written.
export function MissingList({ missing }: { missing: string[] }) {
  const app = useApp();
  return (
    <div class="banner danger" role="alert">
      <p>{app.tr('letter.missing_intro')}</p>
      <ul>
        {missing.map((m) => (
          <li key={m}>{app.tr(`field.${m}`)}</li>
        ))}
      </ul>
      <p class="small">{app.tr('ui.not_legal_advice')}</p>
    </div>
  );
}
