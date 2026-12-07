> **SUPERSEDED 2026-12-07:** written for the v1 eligibility design, which was dropped. Do not execute. A new plan follows the v2 design.

# Hakka Plan 1: Core Engine and Citizen/NGO App

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working, offline-capable web app where a person picks a life event, answers a short set of questions, and sees likely schemes with document checklists, in English and Marathi, with an NGO mode showing more detail.

**Architecture:** A pure TypeScript core (`src/core`) holds types, the snapshot validator, a three-valued rule engine and question selection. Two Preact front ends (`src/ui/citizen`, `src/ui/ngo`) import only from `src/core` and `src/ui/shared`. Scheme data arrives as a versioned JSON snapshot (`public/data/schemes.json`), cached on the device, with a bundled copy as fallback. In Plan 3 the snapshot will be produced by the admin editor; here it is a hand-written file.

**Tech Stack:** Node 22 LTS, Vite 6, TypeScript 5 (strict), Preact 10, Vitest + @testing-library/preact + jsdom, vite-plugin-pwa, Cloudflare Pages.

**Spec:** `docs/specs/2026-12-07-scheme-helper-design.md`

**Plan series (spec is split by subsystem; each plan ships working software):**
1. This plan: core + citizen/NGO app (bundled snapshot).
2. Complaint / RTI letter builder + legal-aid fallback.
3. Cloudflare D1 + scheme admin editor + publish/rollback + snapshot serving.
4. Proofreading tool.

## Global Constraints

- App shell JS under ~200 KB gzipped (`npm run size` fails above 200 KB).
- Works offline after first load; installable to home screen.
- English + Marathi at launch. No hard-coded UI strings: all go through `t()`.
- Every Marathi string carries `reviewed: true/false`. Screens with unreviewed Marathi show a "translation being checked" note.
- Results are worded "likely eligible", "maybe (check this)", "not eligible". Never "you are eligible" or a guarantee.
- Every scheme has an official `sourceUrl` and `lastVerified` date. **No eligibility figure may be entered without an official source** (repo rule from CLAUDE.md Section 4). Unverifiable values are not entered; the scheme is left out until sourced.
- Nothing a user enters leaves the device. No analytics, no network calls except fetching the snapshot.
- Large tap targets (min 48×48 px), high contrast, icons alongside text.
- Citizen and NGO UIs import only from `src/core` and `src/ui/shared`, never from each other.

## Review Focus

1. **Income unit confusion:** users think monthly; rules use annual. Expect the question to ask per month, show the computed yearly figure, and store annual. Test in Task 3.
2. **Indian number formats and Marathi digits:** "1,20,000" and "१२०००" must parse as numbers. Test in Task 3 (`parseNumber`).
3. **"I don't know" answers:** an unknown answer must give "maybe", never "not eligible". Tests in Task 2 and Task 6.
4. **Bad or stale cached data:** a corrupt cache or a cache older than the bundled copy must not win. Test in Task 4.
5. **No matching schemes:** show a helpful empty state (with a link back and the legal-aid note placeholder), never a blank screen. Test in Task 6.

---

### Task 0: Machine setup and project scaffold

Node is not installed on this machine (checked 2026-12-07). Git 2.54 is.

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `src/main.tsx`, `.gitignore`

- [ ] **Step 1: Install Node 22 LTS** (Chinmaya approves the install)
Run (PowerShell): `winget install OpenJS.NodeJS.LTS`, then open a new terminal.
Expected: `node --version` prints `v22.x`.

- [ ] **Step 2: Scaffold** in `Leadership-and-Projects/scheme-helper/`: `npm create vite@latest . -- --template preact-ts`, then `npm i -D vitest @testing-library/preact jsdom vite-plugin-pwa`. Set `"strict": true` in tsconfig. Scripts: `dev`, `build`, `test` (`vitest run`), `size` (Task 9).

- [ ] **Step 3: Smoke test** `src/core/smoke.test.ts`: `expect(1 + 1).toBe(2)`.
Run: `npm test` → PASS. Run: `npm run build` → exits 0.

- [ ] **Step 4: Commit**
`git init`, then `git add -A && git commit -m "chore: scaffold Vite + Preact + Vitest"`

---

### Task 1: Types and snapshot validator

**Files:**
- Create: `src/core/types.ts`, `src/core/validate.ts`
- Test: `src/core/validate.test.ts`

**Interfaces:**
- Produces (`types.ts`):
```ts
export type Lang = 'en' | 'mr';
export type Localized = { en: string; mr: string };
export type LifeEventId = 'new_baby' | 'pregnancy' | 'lost_job' | 'turned_60' | 'family_death'
  | 'disability' | 'need_housing' | 'medical_emergency' | 'child_education' | 'low_income_food';
export type Answers = {
  householdSize?: number; annualIncome?: number; age?: number;
  gender?: 'female' | 'male' | 'other'; rationCard?: 'none' | 'phh' | 'aay' | 'other';
  category?: 'general' | 'obc' | 'sc' | 'st' | 'other'; residentOfMaharashtra?: boolean;
  occupation?: 'unorganised' | 'farmer' | 'salaried' | 'none' | 'other';
  hasDisability?: boolean; ownsPuccaHouse?: boolean;
};
export type Field = keyof Answers;
export type Condition =
  | { field: Field; op: 'eq' | 'neq' | 'lt' | 'lte' | 'gt' | 'gte'; value: number | string | boolean }
  | { field: Field; op: 'in'; value: (string | number)[] }
  | { all: Condition[] } | { any: Condition[] };
export type SchemeDocument = { id: string; name: Localized; howToGet: Localized };
export type Scheme = {
  id: string; name: Localized; summary: Localized; lifeEvents: LifeEventId[];
  eligibility: Condition; documentIds: string[]; howToApply: Localized;
  sourceUrl: string; lastVerified: string; ngoNotes?: Localized;
};
export type Snapshot = { version: number; publishedAt: string; schemes: Scheme[]; documents: SchemeDocument[] };
```
- Produces (`validate.ts`): `validateSnapshot(x: unknown): { ok: true; snapshot: Snapshot } | { ok: false; errors: string[] }`. Plan 3's admin editor reuses it.

- [ ] **Step 1: Write failing tests** in `validate.test.ts` (fixtures use obviously fake schemes like `test-scheme-a`, never real figures):
  - `accepts a minimal valid snapshot` → `ok === true`
  - `rejects a scheme whose sourceUrl is not https` → error mentions `sourceUrl`
  - `rejects lastVerified not in YYYY-MM-DD` → error mentions `lastVerified`
  - `rejects a condition on an unknown field` → error mentions the field name
  - `rejects a documentId with no matching document` → error mentions the id
  - `rejects missing Marathi name` (`name.mr === ''`) → error
- [ ] **Step 2:** `npm test -- validate` → FAIL (module not found).
- [ ] **Step 3: Implement** `validateSnapshot` by hand (no schema library, to keep the bundle small). Collect all errors, do not stop at the first. Errors are prefixed with the scheme id, e.g. `"test-scheme-a: sourceUrl must start with https://"`.
- [ ] **Step 4:** `npm test -- validate` → PASS.
- [ ] **Step 5: Commit** `feat(core): snapshot types and validator`

---

### Task 2: Three-valued rule engine

**Files:**
- Create: `src/core/engine.ts`
- Test: `src/core/engine.test.ts`

**Interfaces:**
- Consumes: `Condition`, `Answers`, `Scheme`, `Field` from Task 1.
- Produces:
```ts
export type Verdict = 'likely' | 'maybe' | 'no';
export type Reason = { field: Field; met: boolean | null };   // null = not answered
export type Assessment = { schemeId: string; verdict: Verdict; reasons: Reason[] };
export function evaluate(c: Condition, a: Answers): boolean | null;
export function assessScheme(s: Scheme, a: Answers): Assessment;
export function assessAll(schemes: Scheme[], a: Answers): Assessment[]; // order: likely, maybe, no; stable within group
```

- [ ] **Step 1: Write failing tests:**
  - `lte boundary: income exactly at limit is met` → `evaluate({field:'annualIncome',op:'lte',value:100000},{annualIncome:100000}) === true`
  - `missing answer gives null` → `evaluate(..., {}) === null`
  - `all: one false makes false even if others unknown` → `false`
  - `all: true + unknown gives null`; `any: one true makes true even if others unknown`; `any: false + unknown gives null`
  - `assessScheme: null result gives verdict maybe` (Review Focus 3)
  - `assessScheme: reasons list every leaf field with its met value`
  - `assessAll orders likely, maybe, no`
- [ ] **Step 2:** `npm test -- engine` → FAIL.
- [ ] **Step 3: Implement.** Use Kleene three-valued logic for `all`/`any`. `in` with an unknown answer gives `null`. Verdict: `true → likely`, `null → maybe`, `false → no`.
- [ ] **Step 4:** `npm test -- engine` → PASS.
- [ ] **Step 5: Commit** `feat(core): three-valued eligibility engine`

---

### Task 3: Questions, input parsing, and question selection

**Files:**
- Create: `src/core/questions.ts`, `src/core/parse.ts`
- Test: `src/core/questions.test.ts`, `src/core/parse.test.ts`

**Interfaces:**
- Consumes: Task 1 types, `evaluate` from Task 2.
- Produces:
```ts
// parse.ts
export function parseNumber(input: string): number | null;
// questions.ts
export type QuestionKind = 'number' | 'choice' | 'yesno' | 'monthlyIncome';
export type Question = { field: Field; kind: QuestionKind; labelKey: string; options?: { value: string; labelKey: string }[] };
export const QUESTIONS: Question[];                 // one per Field, in asking order
export function fieldsUsed(c: Condition): Field[];
export function nextQuestion(candidates: Scheme[], a: Answers, skipped: Field[]): Question | null;
```

- [ ] **Step 1: Write failing tests:**
  - `parseNumber("1,20,000") === 120000`; `parseNumber("१२०००") === 12000`; `parseNumber(" 5 ") === 5`; `parseNumber("abc") === null`; `parseNumber("-3") === null` (Review Focus 2)
  - `monthlyIncome question stores annual`: helper `toAnnual(10000) === 120000`, and `QUESTIONS` entry for `annualIncome` has `kind: 'monthlyIncome'` (Review Focus 1)
  - `nextQuestion skips fields no candidate scheme uses`
  - `nextQuestion skips fields whose answer cannot change any remaining verdict` (if every candidate is already `no` or `likely`, return `null`)
  - `nextQuestion never returns a skipped field` ("I don't know" path)
  - `nextQuestion returns null when nothing is left to ask`
- [ ] **Step 2:** `npm test -- parse questions` → FAIL.
- [ ] **Step 3: Implement.** `parseNumber`: map Devanagari digits ०-९ to 0-9, strip commas and spaces, accept non-negative integers only. `nextQuestion`: walk `QUESTIONS` in order; return the first unanswered, unskipped field used by at least one candidate whose current verdict is `maybe`. Export `toAnnual(monthly: number): number` from `questions.ts`.
- [ ] **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(core): question selection and number parsing`

---

### Task 4: Snapshot loading and offline cache

**Files:**
- Create: `src/core/snapshot.ts`, `src/data/bundled-snapshot.json`
- Test: `src/core/snapshot.test.ts`

**Interfaces:**
- Consumes: `validateSnapshot`, `Snapshot`.
- Produces:
```ts
export type LoadedSnapshot = { snapshot: Snapshot; source: 'network' | 'cache' | 'bundled' };
export function loadSnapshot(deps?: { fetchFn?: typeof fetch; storage?: Storage; bundled?: Snapshot }): Promise<LoadedSnapshot>;
```
Network URL: `/data/schemes.json`. Cache key: `hakka.snapshot`.

- [ ] **Step 1: Write failing tests** (inject `fetchFn` and an in-memory `storage`):
  - `uses network when valid and newer than cache; writes cache`
  - `uses cache when fetch rejects (offline)`
  - `ignores corrupt cache JSON and falls back to bundled` (Review Focus 4)
  - `never picks a snapshot with a lower version than bundled` (Review Focus 4)
  - `ignores a network snapshot that fails validateSnapshot`
- [ ] **Step 2:** FAIL.
- [ ] **Step 3: Implement.** Candidates: network, cache, bundled; keep only valid ones; pick highest `version`. Fetch with a 5 s timeout via `AbortController`. `bundled-snapshot.json` starts as a valid snapshot with `schemes: []` until Task 8.
- [ ] **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(core): offline-first snapshot loading`

---

### Task 5: i18n with review flags

**Files:**
- Create: `src/i18n/en.json`, `src/i18n/mr.json`, `src/i18n/t.ts`, `scripts/i18n-report.ts`
- Test: `src/i18n/t.test.ts`

**Interfaces:**
- Produces:
```ts
// mr.json shape: { "<key>": { "text": string, "reviewed": boolean } }; en.json: { "<key>": string }
export function t(key: string, lang: Lang): string;            // mr missing → en; en missing → key
export function hasUnreviewed(keys: string[], lang: Lang): boolean;
export function loc(l: Localized, lang: Lang): string;         // Localized → string, mr '' → en
```
- Script: `npm run i18n:report` prints every `mr` key with `reviewed: false`, grouped by key prefix (`result.`, `letter.`, `ui.`), high-risk prefixes first.

- [ ] **Step 1: Write failing tests:** `t falls back to English when Marathi key missing`; `t returns key when both missing`; `hasUnreviewed true if any key unreviewed in mr`; `hasUnreviewed always false for en`; `every en key exists in mr` (catches forgotten translations).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. Claude writes all Marathi strings with `reviewed: false`. **Step 4:** PASS; `npm run i18n:report` lists them.
- [ ] **Step 5: Commit** `feat(i18n): en/mr strings with review flags`

---

### Task 6: Citizen flow UI

**Files:**
- Create: `src/ui/shared/` (`Layout.tsx`, `Button.tsx`, `LangToggle.tsx`, `ReviewNote.tsx`, `useAppState.ts`), `src/ui/citizen/` (`LifeEventScreen.tsx`, `QuestionScreen.tsx`, `ResultsScreen.tsx`, `DocumentsScreen.tsx`, `CitizenApp.tsx`)
- Test: `src/ui/citizen/citizen.test.tsx`

**Interfaces:**
- Consumes: `loadSnapshot`, `assessAll`, `nextQuestion`, `toAnnual`, `parseNumber`, `t`, `loc`, `hasUnreviewed`.
- Produces: `useAppState()` returning `{ lang, setLang, snapshot, lifeEvent, setLifeEvent, answers, answer(field, value), skip(field), skipped, assessments }` for reuse by NGO mode. Routing by hash: `#/` citizen, `#/ngo` NGO.

Flow: Life event grid (icon + label) → questions one per screen, each with **"I don't know"** → results grouped Likely / Maybe / Not eligible, one-line reason each → tap a scheme → documents checklist with "how to get it" for each. Language toggle on every screen. "Data as of <publishedAt>" in the footer.

- [ ] **Step 1: Write failing tests** (render `CitizenApp` with an injected fake snapshot of two test schemes):
  - `picking a life event shows only that event's schemes' questions`
  - `"I don't know" moves on and that scheme shows under Maybe` (Review Focus 3)
  - `monthly income 10,000 is stored as 120000 annual` (Review Focus 1)
  - `no matching schemes shows the empty-state message and a back button` (Review Focus 5)
  - `results never contain the word "guaranteed" or the key result.eligible_certain` (copy rule)
  - `Marathi with unreviewed strings shows ReviewNote`
  - `documents screen lists each documentId's name and howToGet`
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Manual check:** `npm run dev`, open on a phone-width viewport (360 px) and click through once in each language.
- [ ] **Step 6: Commit** `feat(ui): citizen flow`

---

### Task 7: NGO mode

**Files:**
- Create: `src/ui/ngo/NgoApp.tsx`, `src/ui/ngo/RuleDetail.tsx`
- Test: `src/ui/ngo/ngo.test.tsx`

**Interfaces:**
- Consumes: `useAppState` and shared components from Task 6; `Assessment.reasons`.
- Produces: `NgoApp` mounted at `#/ngo`. Same flow as citizen; results add, per scheme: each reason with met / not met / unknown, the rule in plain words (e.g. "Annual income ≤ ₹X"), `sourceUrl` link, `lastVerified`, and `ngoNotes`. All questions can be shown on one page (toggle) for a worker filling in quickly.

- [ ] **Step 1: Failing tests:** `shows sourceUrl as an https link`; `shows lastVerified date`; `renders a reason with met=null as "unknown"`; `all-questions toggle shows every needed question at once`; `ngo bundle does not import from src/ui/citizen` (check with a grep in the test or an ESLint `no-restricted-imports` rule).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat(ui): NGO mode`

---

### Task 8: Real scheme data (human-in-the-loop)

**Files:**
- Create: `public/data/schemes.json`; copy to `src/data/bundled-snapshot.json`
- Create: `docs/data/sources.md` (one row per scheme: official URL, document name, date accessed, figures used)

This task is data entry, not code. Claude drafts each scheme from **official sources only** (central ministry sites, myscheme.gov.in, Maharashtra government sites/GRs). Chinmaya checks every figure against the linked source before it goes in.

- [ ] **Step 1:** Agree the list of 10–15 schemes with Chinmaya, covering every `LifeEventId` at least once.
- [ ] **Step 2:** For each scheme, record the source in `sources.md` first, then write the JSON. Any figure that cannot be found in an official source is marked `[UNVERIFIED]` in `sources.md` and the scheme is **not** added.
- [ ] **Step 3:** Write Marathi `name`, `summary`, `howToApply`, document text (reviewed: false; proofreading in Plan 4).
- [ ] **Step 4:** Add test `src/data/data.test.ts`: `bundled snapshot passes validateSnapshot` and `every LifeEventId has at least one scheme`. Run → PASS.
- [ ] **Step 5: Commit** `data: initial scheme snapshot v1`

---

### Task 9: PWA, size budget, and deploy

**Files:**
- Modify: `vite.config.ts` (add `VitePWA`), `package.json` (`size` script)
- Create: `public/icons/` (192 and 512 px), `scripts/size.ts`

- [ ] **Step 1:** Configure `vite-plugin-pwa`: `registerType: 'autoUpdate'`, precache app shell, runtime cache `/data/schemes.json` with `NetworkFirst`. Manifest: name "Hakka", `lang: mr`, `display: standalone`.
- [ ] **Step 2:** `scripts/size.ts` sums gzipped `dist/assets/*.js`; exits 1 above 200 KB. Run `npm run build && npm run size` → under budget.
- [ ] **Step 3: Offline check:** `npm run preview`, load once, switch the browser DevTools to Offline, reload → app works and shows "data as of" date.
- [ ] **Step 4: Deploy** (needs Chinmaya: a free GitHub account and a free Cloudflare account). Push the repo to GitHub, connect it in Cloudflare Pages (build `npm run build`, output `dist`). Expected: live at `https://<name>.pages.dev`.
- [ ] **Step 5: Commit** `feat: PWA, size budget, deploy config`
