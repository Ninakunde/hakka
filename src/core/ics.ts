import { addDays } from './dates';
import type { Deadline } from './deadlines';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const compact = (d: string) => d.replace(/-/g, '');

/** Split a line into pieces of at most 75 UTF-8 bytes, continuation lines starting with a space (RFC 5545). */
function fold(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let limit = 75;
  for (const ch of line) {
    if (enc.encode(cur + ch).length > limit) {
      out.push(cur);
      cur = ' ';
      limit = 75;
    }
    cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
}

/** All-day calendar event on the due date, with a reminder 2 days before. */
export function toIcs(d: Deadline, title: string, uid: string): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Hakka//RTI case tracker//EN',
    'BEGIN:VEVENT',
    `UID:${esc(uid)}`,
    `DTSTAMP:${compact(d.fromDate)}T000000Z`,
    `DTSTART;VALUE=DATE:${compact(d.due)}`,
    `DTEND;VALUE=DATE:${compact(addDays(d.due, 1))}`,
    `SUMMARY:${esc(title)}`,
    'BEGIN:VALARM',
    'TRIGGER:-P2D',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(title)}`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n');
}
