// Lists Marathi strings not yet proofread. High-risk (letter., deadline.) first.
import { readFileSync } from 'node:fs';

const mr = JSON.parse(readFileSync(new URL('../src/i18n/mr.json', import.meta.url), 'utf8')) as Record<string, { text: string; reviewed: boolean }>;
// Sort order: letters first, then deadlines, then the rest. A mistake in a letter or deadline does the most harm.
const rank = (k: string) => (k.startsWith('letter.') ? 0 : k.startsWith('deadline.') ? 1 : 2);
const rows = Object.entries(mr).filter(([, v]) => !v.reviewed).sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
for (const [k, v] of rows) console.log(`${k}\t${v.text}`);
console.log(`\n${rows.length} unreviewed of ${Object.keys(mr).length}`);
