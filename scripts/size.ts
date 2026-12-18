// Fails if the app's JavaScript (gzipped) is over budget.
import { readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

// 200 KB, so the app stays quick to load on slow mobile data.
const BUDGET = 200 * 1024;
const dir = new URL('../dist/assets/', import.meta.url);
const total = readdirSync(dir).filter((f) => f.endsWith('.js')).reduce((n, f) => n + gzipSync(readFileSync(new URL(f, dir))).length, 0);
console.log(`JS gzipped: ${(total / 1024).toFixed(1)} KB (budget ${BUDGET / 1024} KB)`);
// A non-zero exit code makes an automated check fail.
if (total > BUDGET) process.exit(1);
