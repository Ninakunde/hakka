# Hakka: Design (v2, stuck-benefit case tracker)

Working title: **Hakka** (Marathi for "right / entitlement"). Rename freely.
Date: 2026-12-07. Owner: Chinmaya. Status: draft for approval.
Supersedes v1 (scheme eligibility finder), dropped after prior-art check showed myScheme and Haqdarshak already cover eligibility and applications.

## 1. Intent

A free, Marathi-first web app for people in Maharashtra whose government benefit is stuck: a pension that stopped, ration not given, a housing or scholarship application that never moved. It turns the problem into a **case** saved on the phone and walks the person through the Right to Information (RTI) route step by step: the RTI application, then the first appeal, then the second appeal to the State Information Commission. It tracks every deadline and drafts each next letter when it is due.

Why: the law gives people a way to force an answer, but most give up after the first letter because the deadlines, appeal stages and formats are confusing. Existing tools draft one letter or calculate dates once. Nothing found keeps the case going. This is a personal project, built for fun and to be useful.

## 2. Prior art (checked 2026-12-07)

| What | Covers | Does not cover |
|---|---|---|
| RTI Wiki (righttoinformation.wiki) | RTI drafter, first appeal generator, one-off timeline calculator, voice tool, welfare guides (e.g. pension escalation ladder), Maharashtra fee page | Saving a case, reminders, drafting the next stage from a saved case, Marathi (not listed). Logged-in features and app not verified |
| filemyrti.com, mysmartcopilot.com, Vakeel360 | Deadline calculators, letter generators | Same gaps; English |
| Maharashtra RTI Online portal | Online filing, first appeal, status for online filings | Paper RTIs (local offices), guidance, reminders |
| Marathi form PDFs (rtimahasangh, Zilla Parishad sites) | Blank Marathi forms | Guidance, filling, tracking |
| myScheme, Haqdarshak | Scheme eligibility and applications | RTI follow-through |

**What Hakka adds:** the whole case lifecycle in one place, starting from a stuck benefit, in Marathi, with Maharashtra rules built in, plus an NGO mode for many cases. Hakka links out to myScheme for eligibility and to RTI Wiki guides where useful, rather than rebuilding them.

## 3. Users

One app, two modes, one shared core.

- **Citizen mode.** One person, one or two cases. Low-end Android, patchy data, minimal typing, Marathi first.
- **NGO worker mode.** A field worker running many cases for different people. A case list sorted by what is due next, more legal detail (sections, rule references, sources), and export/import of cases to move between phones.

## 4. Goals (v1)

1. **Start from the stuck benefit.** The user picks a problem ("pension stopped", "ration not given", "housing application stuck", "scholarship not received", "wages not paid", "other"). Each problem template suggests which office usually holds the information and which questions to ask in the RTI. The user can edit everything.
2. **RTI application builder.** Guided questions produce a filled RTI application in Marathi or English (letter language chosen separately from app language), with fee guidance including the BPL exemption.
3. **Saved case with a timeline.** After filing, the user records the date and how it was filed (post, by hand, online portal). The app shows the stages and their due dates: reply due, first appeal window, appellate decision due, second appeal window.
4. **What's due next.** Opening the app shows each case's next action and how many days are left, flagged as safe / due soon / due today / overdue.
5. **Reminders.** Each deadline can be added to the phone's calendar (a calendar file download that Google Calendar opens), because web apps cannot reliably send scheduled notifications offline.
6. **Next-stage letters.** When a stage is reached (no reply, unsatisfactory reply, no appellate decision), the app drafts the first appeal or second appeal from the saved case, in the correct format for Maharashtra, addressed to the right authority (second appeals: the right regional bench of the Maharashtra State Information Commission).
7. **Record what happened.** The user logs replies received (date, satisfied or not, optional photo of the reply kept on device) so the case history is in one place and feeds the next letter.
8. **Output.** Every letter can be printed, saved as PDF, or shared via WhatsApp.
9. **Help fallback.** Official free legal aid (District Legal Services Authority, Pune; national legal aid helpline), numbers verified before launch. Clear "not legal advice" note.
10. **Eligibility link-out.** "Not sure you qualify? Check myScheme" link, nothing more.

## 5. Non-goals (v1)

- No user accounts, logins, or server storage of cases or anything a user enters.
- No filing on the user's behalf; the app prepares, the person files.
- No PIO address directory (user enters the office; templates suggest the office type). Possible later.
- No NGO contacts directory (deferred; needs hand-checked entries with each NGO's permission).
- No central-government (CIC) route in v1; Maharashtra state and local authorities only. Central route later.
- No eligibility checking.

## 6. Anti-goals (failure even if it "works")

- **A wrong deadline or fee.** Missing an appeal window can end a case. Every deadline rule and fee comes from an official source with a "last verified" date, and the app always shows the date it calculated from so the user can check.
- **Losing someone's case.** Data lives on the phone, so clearing the browser loses it. The app must make backup easy and visible.
- **Leaking personal data.** Cases hold names, addresses, benefit details and photos of letters. Nothing leaves the phone unless the user shares or exports it.
- **Too heavy for a cheap phone.**
- **Sounding like a lawyer.** Plain Marathi, one step at a time.

## 7. Constraints

- Works offline after first load; installable to home screen.
- Small app shell (target under ~200 KB JS gzipped).
- Marathi + English at launch; Hindi next. No hard-coded UI strings.
- Free hosting on Cloudflare Pages (`*.pages.dev`); no always-on server.
- Large tap targets, high contrast, icons with text.
- All legal values (deadlines, fees, forms, authorities) live in data, not code, and each carries a source URL and last-verified date. **No value is entered without an official source.** Maharashtra changed its RTI rules in 2026 (per RTI Wiki, notifications in June and July 2026); figures must be taken from the current official notification.

## 8. Approaches considered

| Approach | Trade-offs | Decision |
|---|---|---|
| **A. Offline-capable web app (PWA)** | Link-shareable, no install, free hosting, cases stay on device, rules are data. Not in app stores; no reliable scheduled notifications (solved with calendar files). | **Chosen** |
| B. WhatsApp chatbot | Where users are, and could send real reminders. Paid platform, approval, a server, and every case passes through it. | Later, maybe, as a reminder channel only |
| C. Native Android app | Real notifications, Play Store. Install friction, fees, slower, rule updates need app updates. | Rejected |

## 9. How it is built

**Decided by Chinmaya**
- Pivot to the stuck-benefit case tracker with RTI follow-through; eligibility replaced by a myScheme link.
- One app, two modes (citizen, NGO worker) on a shared core.
- Letter output: print, plus help option.
- PWA on Cloudflare Pages, free `pages.dev` address.
- Rules data in a database with an admin editor (only Chinmaya edits for now).
- Claude writes Marathi; Chinmaya's proofreaders check it via the proofreading tool.

**Claude's calls (correct any)**
- **Stack:** Vite + TypeScript + Preact, `vite-plugin-pwa`, Vitest. Cloudflare Pages Functions + D1 for admin and proofreading only.
- **Structure:** `src/core` (types, case state machine, deadline engine, letter rendering, snapshot loading), `src/ui/citizen`, `src/ui/ngo`, `src/ui/shared`. UIs import only from core and shared.
- **Case state machine:** stages `draft → filed → reply_due → (reply_ok → closed) | (no_reply | reply_unsatisfactory) → first_appeal_filed → faa_decision_due → (resolved → closed) | second_appeal_filed → closed`. Each transition records a date. Deadlines are computed from those dates plus rule values from data (e.g. reply period, appeal windows, extensions such as filing via an assistant PIO or a 48-hour life-and-liberty case). The engine never hard-codes a number.
- **Deadline display:** always show "calculated from <date> using rule <name>, last verified <date>". Edge cases the engine does not model are listed in NGO mode as "check manually".
- **Storage:** cases in IndexedDB on the device. **Backup:** a visible "Back up my cases" button exports a file (share to WhatsApp-to-self, Drive, etc.); import restores it. A banner nags gently if cases exist and no backup has been made in 30 days. Photos are stored compressed.
- **Shared phones:** optional "hide cases" screen lock with a 4-digit PIN. Stated plainly in the app as privacy from casual looking, not real security.
- **Reminders:** per-deadline "Add to calendar" (.ics). On open, due items show at the top.
- **Letters:** templates per stage (RTI application, first appeal, second appeal) and per language, filled from the case. Format follows the current Maharashtra rules' annexures, confirmed from the official notification during data entry.
- **Problem templates:** each has suggested office type, suggested information requests, related guide link (e.g. RTI Wiki), and NGO notes. Stored as data.
- **Rules snapshot + admin editor:** problem templates, deadline rules, fees, letter templates and Information Commission benches live in D1. Admin page behind an admin code: edit drafts, validate, "test with a sample case" panel, **Publish** writes a versioned snapshot the app downloads and caches (bundled copy as fallback). Every save keeps history; any snapshot can be rolled back. **Rollback republishes the old content as a new, higher version number**, because devices always keep the highest version they have seen. New Marathi text enters the proofreading queue automatically.
- **Proofreading tool:** unchanged from v1 design: one line at a time with English source and context, Correct / Incorrect / Not sure; corrections typed in Devanagari or English letters; Claude converts and re-queues; high-risk lines (letter text, deadline wording) need two "Correct" votes from different names, other UI one; shared access code; name entered once; owner progress view behind admin code. Every Marathi string carries `reviewed`; unreviewed screens show a "translation being checked" note; letter text is proofread first.
- **Location:** `Leadership-and-Projects/scheme-helper/` for now.

## 10. Later (not v1)

- Central government route (CIC, rtionline.gov.in).
- PIO address directory for Pune offices.
- Hand-checked NGO directory.
- Hindi.
- WhatsApp reminder channel.
- Other grievance routes beyond RTI (e.g. Aaple Sarkar grievance portal, departmental complaints) as parallel steps in a case.

## 11. Left to the builder

- Exact screen wording and order within the flows.
- Visual design within the accessibility constraints.
- Test and folder layout inside `src/core` and `src/ui`.

## 12. Data entry rules

- Problem templates, deadline rules, fees, letter formats and Information Commission benches are drafted by Claude from **official sources only** (Maharashtra RTI Rules notification, RTI Act 2005 text, Maharashtra SIC site, department sites). Third-party sites like RTI Wiki may point to sources but are never the source.
- Chinmaya checks each value against its linked source before publishing. Unverifiable values are marked `[UNVERIFIED]` in the sources log and not published.
