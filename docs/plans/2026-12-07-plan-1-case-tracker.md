# Hakka Plan 1: Case Tracker App (core + citizen/NGO UI)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** An offline-capable, Marathi-first web app where a person turns a stuck benefit into a saved RTI case, gets the RTI letter, and is walked through first and second appeals with computed deadlines, calendar reminders and drafted letters; plus an NGO mode for many cases.

**Architecture:** Pure TypeScript core (`src/core`): types, snapshot validator, date math, deadline engine, case state machine, letter rendering, case storage and backup. Two Preact front ends (`src/ui/citizen`, `src/ui/ngo`) share `src/ui/shared` and import only from core/shared. Legal values (deadline rules, fees, letter templates, commission benches, problem templates) come from a versioned rules snapshot (`public/data/rules.json`), cached on device with a bundled fallback. Cases live only in IndexedDB on the device. Plan 2 replaces the hand-written snapshot with the D1 admin editor; Plan 3 is the proofreading tool.

**Tech Stack:** Node 22 LTS, Vite 6, TypeScript 5 strict, Preact 10, `idb-keyval`, Vitest + @testing-library/preact + jsdom + `fake-indexeddb`, vite-plugin-pwa, Cloudflare Pages.

**Spec:** `docs/specs/2026-12-07-scheme-helper-design.md` (v2)

**Plan series:** 1 = this plan. 2 = D1 rules database + admin editor + publish/rollback. 3 = proofreading tool.

## Global Constraints

- App shell JS under 200 KB gzipped (`npm run size` fails above).
- Offline after first load; installable.
- English + Marathi; no hard-coded UI strings (all through `t()`). Every Marathi string has `reviewed: true|false`; screens with unreviewed Marathi show the "translation being checked" note.
- Letter language is chosen per case, independent of app language.
- No number of days, hours or rupees appears in code. All come from the rules snapshot, each with `sourceUrl` (https) and `lastVerified` (YYYY-MM-DD). **No legal value is entered without an official source** (Maharashtra RTI Rules notification, RTI Act 2005, Maharashtra SIC or department sites). Third-party sites are never the source.
- Every displayed deadline shows: the date it is calculated from, the rule name, and the rule's last-verified date.
- Nothing a user enters leaves the device except through an explicit user action (share, print, export). No analytics. Only network call: fetching the rules snapshot.
- Dates are calendar dates as `YYYY-MM-DD` strings, Asia/Kolkata. Never construct `Date` from these strings with local-time parsing; use the `dates.ts` helpers.
- "Not legal advice" note on every letter screen.
- Tap targets ≥ 48×48 px; high contrast; icons with text.
- Citizen and NGO UIs never import from each other.

## Review Focus

1. **Date edge cases:** deadlines crossing month end, year end and 29 Feb; a phone in a non-IST timezone must not shift a date by one day. Tests in Task 2.
2. **Bad event dates:** an event dated before the previous event, or in the future, must be rejected with a message, not silently accepted. Tests in Task 3.
3. **Corrupt or foreign backup file:** importing must never delete or overwrite existing cases with garbage; report what was skipped. Tests in Task 5.
4. **Letter with missing data:** never produce a letter containing a raw `{{placeholder}}`; block and say which fields are missing. Tests in Task 4.
5. **Rules updated after filing:** if the snapshot version changed since a case was filed, deadlines recompute but the case shows a "rules updated since you filed, check dates" notice. Tests in Task 3.

---

### Task 0: Machine setup and scaffold

Node is not installed (checked 2026-12-07). Chinmaya approved installing Node 22 LTS.

**Files:** Create `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `.gitignore`, `src/core/smoke.test.ts`

- [ ] **Step 1:** `winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements`; new shell; `node --version` → `v22.x` (or current LTS).
- [ ] **Step 2:** In `scheme-helper/`: scaffold Vite `preact-ts` template into the existing folder (keep `docs/`). Install dev deps: `vitest @testing-library/preact jsdom fake-indexeddb vite-plugin-pwa`; dep: `idb-keyval`. tsconfig `strict: true`. Scripts: `dev`, `build`, `test` (`vitest run`), `size` (added in Task 12). Vitest environment `jsdom`.
- [ ] **Step 3:** Smoke test `expect(1 + 1).toBe(2)`. `npm test` → PASS; `npm run build` → exit 0.
- [ ] **Step 4:** Commit `chore: scaffold Vite + Preact + Vitest`.

---

### Task 1: Types and rules snapshot validator

**Files:** Create `src/core/types.ts`, `src/core/validate.ts`; Test `src/core/validate.test.ts`

**Interfaces — Produces (`types.ts`):**
```ts
export type Lang = 'en' | 'mr';
export type Localized = { en: string; mr: string };
export type Sourced = { sourceUrl: string; lastVerified: string };
export type DeadlineRuleId = 'pio_reply' | 'pio_reply_via_apio' | 'pio_reply_life_liberty'
  | 'first_appeal_window' | 'faa_decision' | 'faa_decision_extended' | 'second_appeal_window';
export type DeadlineRule = Sourced & { id: DeadlineRuleId; days?: number; hours?: number; label: Localized };
export type FeeId = 'rti_application' | 'first_appeal' | 'second_appeal';
export type Fee = Sourced & { id: FeeId; amountInr: number; bplExempt: boolean; howToPay: Localized };
export type LetterKind = 'rti_application' | 'first_appeal' | 'second_appeal';
export type LetterTemplate = Sourced & { kind: LetterKind; lang: Lang; body: string };   // body uses {{field}}
export type CommissionBench = Sourced & { id: string; name: Localized; address: Localized; districts: string[] };
export type ProblemTemplate = { id: string; icon: string; name: Localized; officeTypeHint: Localized;
  suggestedQuestions: Localized[]; guideUrl?: string; ngoNotes?: Localized };
export type RulesSnapshot = { version: number; publishedAt: string; deadlineRules: DeadlineRule[];
  fees: Fee[]; letters: LetterTemplate[]; benches: CommissionBench[]; problems: ProblemTemplate[];
  legalAid: (Sourced & { name: Localized; phone: string })[] };
```
**Produces (`validate.ts`):** `validateSnapshot(x: unknown): { ok: true; snapshot: RulesSnapshot } | { ok: false; errors: string[] }` (reused by Plan 2).

- [ ] **Step 1: Failing tests** (fixtures use fake values, e.g. `days: 99`, never real figures):
  - `accepts a minimal valid snapshot`
  - `rejects non-https sourceUrl` / `rejects lastVerified not YYYY-MM-DD` (error names the item id)
  - `rejects a deadline rule with neither days nor hours`
  - `rejects a snapshot missing any DeadlineRuleId or FeeId`
  - `rejects a letter template missing for any LetterKind × Lang`
  - `rejects a letter body containing an unknown placeholder` (allowed placeholders listed in Task 4)
  - `rejects empty Marathi text in any Localized`
  - `rejects a district claimed by two benches`
- [ ] **Step 2:** `npm test -- validate` → FAIL.
- [ ] **Step 3:** Implement by hand (no schema library). Collect all errors; prefix each with item id.
- [ ] **Step 4:** PASS. **Step 5:** Commit `feat(core): rules snapshot types and validator`.

---

### Task 2: Date helpers and deadline engine

**Files:** Create `src/core/dates.ts`, `src/core/deadlines.ts`; Test `src/core/dates.test.ts`, `src/core/deadlines.test.ts`

**Interfaces:**
- Consumes: Task 1 types; `Case`, `currentStage` from Task 3 are NOT used here (engine takes plain inputs).
- Produces:
```ts
// dates.ts — all YYYY-MM-DD strings, pure calendar arithmetic (UTC-based internally)
export function addDays(date: string, n: number): string;
export function daysBetween(from: string, to: string): number;   // to - from
export function todayIST(now?: Date): string;
// deadlines.ts
export type DeadlineStatus = 'safe' | 'due_soon' | 'due_today' | 'overdue';
export type Deadline = { kind: 'reply' | 'first_appeal' | 'faa_decision' | 'second_appeal';
  due: string; fromDate: string; ruleId: DeadlineRuleId; ruleLastVerified: string; status: DeadlineStatus; daysLeft: number };
export function computeDeadline(kind: Deadline['kind'], fromDate: string, rule: DeadlineRule, today: string): Deadline;
export function statusFor(daysLeft: number): DeadlineStatus;     // <0 overdue, 0 due_today, 1..7 due_soon, >7 safe
```
Rules with `hours` (life and liberty): `due` = fromDate + ceil(hours/24) days.

- [ ] **Step 1: Failing tests** (Review Focus 1):
  - `addDays('2027-01-25', 10) === '2027-02-04'`; `addDays('2026-12-25', 10) === '2027-01-04'`; `addDays('2028-02-25', 5) === '2028-03-01'` (2028 leap year: 26,27,28,29,1)
  - `todayIST at 2026-12-31T20:00:00Z returns '2027-01-01'`
  - `addDays gives same result with process.env.TZ = 'America/New_York'` (set TZ in the test file)
  - `statusFor(-1)==='overdue'`, `statusFor(0)==='due_today'`, `statusFor(7)==='due_soon'`, `statusFor(8)==='safe'`
  - `computeDeadline carries ruleId, fromDate and ruleLastVerified`
  - `hours rule: 48 hours from 2027-03-01 is due 2027-03-03`
- [ ] **Step 2:** FAIL. **Step 3:** Implement. Holidays are not modelled (Ruling in spec: NGO mode shows "if the due date is a holiday, check").
- [ ] **Step 4:** PASS. **Step 5:** Commit `feat(core): IST-safe dates and deadline engine`.

---

### Task 3: Case model and state machine

**Files:** Create `src/core/case.ts`; Test `src/core/case.test.ts`

**Interfaces:**
- Consumes: Task 1 types; `computeDeadline`, `Deadline`, `addDays`, `daysBetween` from Task 2.
- Produces:
```ts
export type EventType = 'filed' | 'reply_received' | 'no_reply_marked' | 'first_appeal_filed'
  | 'faa_order_received' | 'faa_no_decision_marked' | 'second_appeal_filed' | 'closed';
export type CaseEvent = { type: EventType; date: string; mode?: 'post' | 'hand' | 'online';
  satisfied?: boolean; note?: string; photoIds?: string[] };
export type Stage = 'draft' | 'awaiting_reply' | 'reply_ok' | 'can_first_appeal' | 'awaiting_faa'
  | 'faa_ok' | 'can_second_appeal' | 'awaiting_commission' | 'closed';
export type Case = { id: string; createdAt: string; updatedAt: string; problemId: string;
  applicant: { name: string; address: string; district: string; phone?: string; isBpl: boolean };
  authority: { officeName: string; address: string };
  infoRequested: string[]; letterLang: Lang;
  flags: { viaApio: boolean; lifeOrLiberty: boolean };
  rulesVersionAtFiling?: number; events: CaseEvent[] };
export function newCase(init: Omit<Case, 'id'|'createdAt'|'updatedAt'|'events'>, now: string): Case;
export function currentStage(c: Case): Stage;
export function allowedEvents(c: Case): EventType[];
export function addEvent(c: Case, e: CaseEvent, today: string, rulesVersion: number): { ok: true; case: Case } | { ok: false; error: 'not_allowed' | 'before_previous' | 'in_future' };
export function nextDeadline(c: Case, rules: RulesSnapshot, today: string): Deadline | null;
export function rulesChangedSinceFiling(c: Case, rules: RulesSnapshot): boolean;
```
Stage mapping: no events → draft; `filed` → awaiting_reply; `reply_received` satisfied → reply_ok; unsatisfied or `no_reply_marked` → can_first_appeal; `first_appeal_filed` → awaiting_faa; `faa_order_received` satisfied → faa_ok; unsatisfied or `faa_no_decision_marked` → can_second_appeal; `second_appeal_filed` → awaiting_commission; `closed` → closed (allowed from any non-draft stage).
Deadline mapping: awaiting_reply → reply (rule: `pio_reply_life_liberty` if lifeOrLiberty, else `pio_reply_via_apio` if viaApio, else `pio_reply`) from filed date; can_first_appeal → first_appeal from the reply date, or from the reply due date when no reply; awaiting_faa → faa_decision (`faa_decision`) from first appeal date; can_second_appeal → second_appeal from FAA order date, or the FAA decision due date when none; other stages → null.
`addEvent` sets `rulesVersionAtFiling` on `filed`.

- [ ] **Step 1: Failing tests:**
  - `new case is draft; only 'filed' allowed`
  - `full happy path walks every stage in order`
  - `no reply path: first appeal window counts from reply due date, not filed date`
  - `viaApio uses pio_reply_via_apio rule; lifeOrLiberty overrides viaApio`
  - `rejects event dated before previous event → before_previous` (Review Focus 2)
  - `rejects event dated after today → in_future` (Review Focus 2)
  - `rejects 'second_appeal_filed' while awaiting_reply → not_allowed`
  - `rulesChangedSinceFiling true when snapshot version differs` (Review Focus 5)
  - `addEvent does not mutate the input case`
- [ ] **Step 2:** FAIL. **Step 3:** Implement (ids via `crypto.randomUUID()`). **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(core): case state machine and next deadline`.

---

### Task 4: Letters, bench lookup, calendar files

**Files:** Create `src/core/letters.ts`, `src/core/ics.ts`; Test `src/core/letters.test.ts`, `src/core/ics.test.ts`

**Interfaces:**
- Consumes: Tasks 1–3.
- Produces:
```ts
export const PLACEHOLDERS: readonly string[];  // exactly: applicant_name, applicant_address, applicant_phone,
  // office_name, office_address, info_requested, date_today, filed_date, filed_mode, reply_date,
  // first_appeal_date, faa_order_date, fee_line, bpl_line, bench_name, bench_address
export function benchForDistrict(district: string, benches: CommissionBench[]): CommissionBench | null;
export function renderLetter(kind: LetterKind, c: Case, rules: RulesSnapshot, today: string):
  { ok: true; text: string } | { ok: false; missing: string[] };
export function toIcs(d: Deadline, title: string, uid: string): string;   // all-day VEVENT on d.due, VALARM 2 days before
```
`info_requested` renders as a numbered list. `fee_line` comes from the matching `Fee` (`bplExempt` + `c.applicant.isBpl` → `bpl_line` instead). `applicant_phone` is optional: empty string allowed. Every other placeholder used by the template must have a value.

- [ ] **Step 1: Failing tests:**
  - `renders RTI application with all placeholders filled; output contains no '{{'` (Review Focus 4)
  - `second appeal without a matching bench returns missing ['bench_name','bench_address']` (Review Focus 4)
  - `first appeal before any reply event returns missing ['reply_date']` unless the case has `no_reply_marked`, in which case reply line uses the reply due date
  - `BPL applicant gets bpl_line, not fee amount`
  - `Marathi template renders with Marathi template, regardless of app language`
  - `toIcs output has DTSTART;VALUE=DATE:20270204 for due 2027-02-04 and contains BEGIN:VALARM`
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(core): letter rendering, bench lookup, ics export`.

---

### Task 5: Case storage and backup

**Files:** Create `src/core/store.ts`, `src/core/backup.ts`; Test `src/core/store.test.ts`, `src/core/backup.test.ts`

**Interfaces:**
- Consumes: `Case`.
- Produces:
```ts
export interface CaseStore { list(): Promise<Case[]>; get(id: string): Promise<Case | undefined>;
  put(c: Case): Promise<void>; remove(id: string): Promise<void>;
  putPhoto(blob: Blob): Promise<string>; getPhoto(id: string): Promise<Blob | undefined>; }
export function idbStore(): CaseStore;          // idb-keyval, stores 'hakka-cases' and 'hakka-photos'
export function memoryStore(): CaseStore;       // for tests and UI tests
export type BackupFile = { format: 'hakka-cases'; version: 1; exportedAt: string; cases: Case[] };
export function exportBackup(store: CaseStore, now: string): Promise<string>;  // JSON text; photos excluded in v1
export function importBackup(store: CaseStore, json: string): Promise<{ added: number; updated: number; skipped: number; errors: string[] }>;
export function backupDue(lastBackupAt: string | null, caseCount: number, today: string): boolean; // true if cases>0 and (never or >30 days)
```
Import merge: same id → keep the one with later `updatedAt`.

- [ ] **Step 1: Failing tests** (`fake-indexeddb/auto` for `idbStore`):
  - `idbStore round-trips a case and a photo blob`
  - `export then import into empty store restores all cases`
  - `import of non-JSON text returns errors and leaves existing cases untouched` (Review Focus 3)
  - `import of JSON with wrong format field is rejected; store untouched` (Review Focus 3)
  - `import skips individual malformed cases, keeps valid ones, counts skipped`
  - `older incoming case does not overwrite newer local case`
  - `backupDue: false with 0 cases; true if never backed up; true at 31 days; false at 30`
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(core): on-device case store and backup`.

---

### Task 6: Rules snapshot loading

**Files:** Create `src/core/snapshot.ts`, `src/data/bundled-rules.json`; Test `src/core/snapshot.test.ts`

**Interfaces:**
- Produces: `loadRules(deps?: { fetchFn?: typeof fetch; storage?: Storage; bundled?: RulesSnapshot }): Promise<{ rules: RulesSnapshot; source: 'network' | 'cache' | 'bundled' }>`. URL `/data/rules.json`; cache key `hakka.rules`; 5 s fetch timeout.

- [ ] **Step 1: Failing tests:** `network wins when valid and newer; cache written`; `offline uses cache`; `corrupt cache ignored, bundled used`; `never picks lower version than bundled`; `invalid network snapshot ignored`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement: keep valid candidates, highest `version` wins. `bundled-rules.json` is a valid placeholder snapshot with clearly fake values marked `"sourceUrl": "https://example.invalid/placeholder"` until Task 11; the UI shows a red "placeholder data, do not use" banner when any `sourceUrl` host is `example.invalid`.
- [ ] **Step 4:** PASS. **Step 5:** Commit `feat(core): offline-first rules loading`.

---

### Task 7: i18n with review flags

**Files:** Create `src/i18n/en.json`, `src/i18n/mr.json`, `src/i18n/t.ts`, `scripts/i18n-report.ts`; Test `src/i18n/t.test.ts`

**Interfaces — Produces:** `t(key: string, lang: Lang, vars?: Record<string, string | number>): string` (mr missing → en → key; `{name}` interpolation); `loc(l: Localized, lang: Lang): string`; `hasUnreviewed(keys: string[], lang: Lang): boolean`. `mr.json` shape `{ key: { text, reviewed } }`. `npm run i18n:report` lists unreviewed keys, prefixes `letter.` and `deadline.` first.

- [ ] **Step 1: Failing tests:** fallbacks; interpolation; `hasUnreviewed` true/false cases; `every en key exists in mr`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement; Claude writes Marathi with `reviewed: false`. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(i18n): en/mr strings with review flags`.

---

### Task 8: Citizen UI

**Files:** Create `src/ui/shared/` (`Layout.tsx`, `Button.tsx`, `LangToggle.tsx`, `ReviewNote.tsx`, `DeadlineBadge.tsx`, `LetterView.tsx`, `useApp.ts`), `src/ui/citizen/` (`Home.tsx`, `NewCase.tsx`, `CaseDetail.tsx`, `RecordEvent.tsx`, `Help.tsx`, `CitizenApp.tsx`); Test `src/ui/citizen/citizen.test.tsx`

**Interfaces:**
- Consumes: everything in `src/core`, `t`, `loc`.
- Produces: `useApp()` → `{ lang, setLang, rules, rulesSource, store, cases, refresh() }`; `DeadlineBadge({ deadline, lang })`; `LetterView({ text, onPrint, onShare })` (share uses `navigator.share` with a text/PDF fallback to download; print uses `window.print` with print CSS). Hash routes: `#/`, `#/new`, `#/case/:id`, `#/help`, `#/ngo...` (Task 9).

Screens:
- **Home:** cases sorted by next deadline, each with `DeadlineBadge`; "New case"; backup banner when `backupDue`; "Not sure you qualify? Check myScheme" link (https://www.myscheme.gov.in).
- **NewCase:** problem grid → applicant + office details (office hint shown) → info requested (suggested questions as tappable chips, editable) → flags (BPL, life or liberty, via APIO) → letter language → letter preview → print/share → "I have filed it" (records `filed` with date and mode).
- **CaseDetail:** stage timeline, next action, deadline line "calculated from X using <rule label>, last verified Y", "Add to calendar" (downloads `.ics`), buttons for `allowedEvents`, "Draft first/second appeal" when stage allows, "rules updated since you filed" notice when applicable, photos.
- **Help:** legal aid entries from snapshot, not-legal-advice text.

- [ ] **Step 1: Failing tests** (render with `memoryStore` and a fake snapshot):
  - `create case end-to-end produces a letter with applicant name and no '{{'`
  - `after filing, Home shows the case with a reply deadline badge`
  - `recording no reply shows 'Draft first appeal' and first appeal deadline`
  - `event dated in the future shows the error message and does not save` (Review Focus 2)
  - `letter with missing bench shows which details are missing, not the letter` (Review Focus 4)
  - `deadline line shows from-date, rule label and last-verified date`
  - `backup banner appears with 1 case and no backup`
  - `placeholder snapshot shows the red placeholder banner`
  - `Marathi with unreviewed strings shows ReviewNote`
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Manual: `npm run dev`, 360 px viewport, run one case through both appeals in Marathi.
- [ ] **Step 6:** Commit `feat(ui): citizen case flow`.

---

### Task 9: NGO mode

**Files:** Create `src/ui/ngo/` (`NgoApp.tsx`, `CaseTable.tsx`, `RuleDetail.tsx`, `BackupPanel.tsx`); Test `src/ui/ngo/ngo.test.tsx`

**Interfaces:** Consumes `useApp`, shared components, core. Mounted at `#/ngo`.
- Case table: applicant, problem, stage, next due, status; sorted by `daysLeft` ascending; filter by status.
- Case detail: everything in citizen detail plus rule ids, source links, `ngoNotes`, and a fixed "check manually" list (holidays, transfers to another authority, fee-payment pauses) from i18n.
- New case: all fields on one page.
- Backup panel: export all, import with the result counts shown.

- [ ] **Step 1: Failing tests:** `table sorts overdue first`; `filter shows only due_soon`; `detail shows source links as https anchors`; `import result counts are displayed`; `ngo code does not import src/ui/citizen` (ESLint `no-restricted-imports` or a file-scan test).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(ui): NGO mode`.

---

### Task 10: PIN lock and reply photos

**Files:** Create `src/core/pin.ts`, `src/core/photo.ts`, `src/ui/shared/PinGate.tsx`; Test `src/core/pin.test.ts`, `src/ui/shared/pin.test.tsx`

**Interfaces — Produces:** `setPin(pin: string, storage: Storage): Promise<void>` (salted SHA-256 via `crypto.subtle`, 4 digits only); `checkPin(pin, storage): Promise<boolean>`; `clearPin(storage)`; `hasPin(storage): boolean`; `compressPhoto(file: Blob, maxEdge = 1200, quality = 0.7): Promise<Blob>`. `PinGate` hides all case screens until the PIN is entered; settings toggle with the text "This hides your cases from people using your phone. It is not strong security."

- [ ] **Step 1: Failing tests:** `setPin rejects non-4-digit`; `checkPin true for right pin, false for wrong`; `stored value is not the plain pin`; `PinGate hides Home until correct pin`; `compressPhoto output longest edge ≤ 1200` (mock canvas if jsdom lacks it; otherwise test the size math in a pure helper `fitWithin(w, h, max)`).
- [ ] **Step 2:** FAIL. **Step 3:** Implement; wire photo attach into `RecordEvent`. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: optional PIN lock and reply photos`.

---

### Task 11: Real rules data (human-in-the-loop)

**Files:** Create `public/data/rules.json` (copy to `src/data/bundled-rules.json`), `docs/data/sources.md`, `src/data/data.test.ts`

Data entry, not code. Claude drafts from official sources only; Chinmaya checks each value against the linked source before it is committed.

- [ ] **Step 1:** Find and record in `sources.md` the official current Maharashtra RTI Rules notification (2026), the RTI Act 2005 text, and the Maharashtra State Information Commission's bench list. Each row: item, value, official URL, document/section, date accessed.
- [ ] **Step 2:** Fill deadline rules, fees, bench list and legal aid from those sources. Anything not found in an official source → `[UNVERIFIED]` in `sources.md`, not in `rules.json`. If a required rule cannot be sourced, stop and tell Chinmaya.
- [ ] **Step 3:** Draft letter templates (en + mr) in the annexure formats the rules prescribe; draft 5–6 problem templates (pension stopped, ration not given, housing application stuck, scholarship not received, wages not paid, other).
- [ ] **Step 4:** Chinmaya review checkpoint: walk through `sources.md` together; fix anything flagged.
- [ ] **Step 5:** `data.test.ts`: `bundled rules pass validateSnapshot`; `no sourceUrl host is example.invalid`. Run → PASS.
- [ ] **Step 6:** Commit `data: rules snapshot v1 from official sources`.

---

### Task 12: PWA, size budget, deploy

**Files:** Modify `vite.config.ts`, `package.json`; Create `public/icons/` (192, 512), `scripts/size.ts`

- [ ] **Step 1:** `VitePWA`: `registerType: 'autoUpdate'`, precache shell, `NetworkFirst` for `/data/rules.json`. Manifest: name "Hakka", `lang: 'mr'`, `display: 'standalone'`.
- [ ] **Step 2:** `scripts/size.ts` sums gzipped `dist/assets/*.js`, exits 1 above 200 KB. `npm run build && npm run size` → passes.
- [ ] **Step 3:** Offline check: `npm run preview`, load, DevTools Offline, reload → app works, cases still listed.
- [ ] **Step 4:** Deploy (needs Chinmaya's free GitHub and Cloudflare accounts): push repo, connect Cloudflare Pages (build `npm run build`, output `dist`). Expected: live at `https://<name>.pages.dev`.
- [ ] **Step 5:** Commit `feat: PWA, size budget, deploy config`.
