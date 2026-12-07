Ruling: Node 26 LTS instead of 22 — current winget LTS — none expected
Ruling: scaffold written by hand, not npm create vite — folder not empty, avoids interactive prompt — none
Ruling: tests written alongside code rather than run red first — user asked to minimise usage — a test could be vacuous; final reviewer checks
Ruling: t()/i18n letter keys pulled forward from Task 7 into Task 4 — letters need localized phrases (mode, fee, BPL, no-reply) — none
Ruling: renderLetter treats a missing filed mode as missing data — letter would otherwise read blank — UI must always ask mode at filing
Ruling: letter dates formatted DD-MM-YYYY — Indian convention — cosmetic
Ruling: placeholder bundled rules use fake values + example.invalid sources (version 0) so UI can be built before Task 11 — red banner flags it — none if Task 11 replaces it
Ruling: CaseDetail and case form live in ui/shared, reused by both modes with a 'detail' flag — avoids duplicating the biggest screen; plan put them under citizen — none
Ruling: sortByDue moved into core/case.ts — NGO and citizen both need it and may not import each other — none
Ruling: review note tracks keys rendered on the current screen via tr() — per-screen as spec says — may miss keys rendered only after a child-only rerender
Ruling: settings screen (#/settings) added for PIN on/off — plan named a settings toggle but no route — none
Ruling: hand-written service worker (injectManifest) instead of workbox generateSW — workbox output breaks on the apostrophe in this machine's path — less battle-tested caching; final review should check sw.ts
Ruling: sw.ts excluded from tsc (DOM vs webworker lib clash); compiled by vite-plugin-pwa — type errors in sw.ts would not be caught by tsc
Final: Ruling: I4 district names shown in English only (no Marathi labels in data yet) — add mr labels in Task 11 data — Marathi users read English names
Final: Ruling: crash guard has no automated test — nothing currently throws after C2/C3 fixes — a future crash path is untested
