// Tests for NGO mode, the PIN lock and photo resizing.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { sampleCase } from '../../core/fixtures';
import { checkPin, setPin, validPin } from '../../core/pin';
import { fitWithin } from '../../core/photo';
import { memStorage, renderApp, withEvents } from './helpers';

afterEach(() => cleanup());

// Three cases with different urgency. Today is 2027-01-20 in these tests.
const overdue = withEvents(sampleCase({ applicant: { name: 'Late Lata', address: 'x', district: 'Pune', isBpl: false } }), { type: 'filed', date: '2026-12-01', mode: 'post' });
const soon = withEvents(sampleCase({ applicant: { name: 'Soon Sunil', address: 'x', district: 'Pune', isBpl: false } }), { type: 'filed', date: '2027-01-15', mode: 'post' });
const safe = withEvents(
  sampleCase({ applicant: { name: 'Safe Sita', address: 'x', district: 'Pune', isBpl: false } }),
  { type: 'filed', date: '2027-01-01', mode: 'post' },
  { type: 'reply_received', date: '2027-01-19', satisfied: false },
);

test('NGO table sorts overdue first', async () => {
  renderApp({ hash: '#/ngo', cases: [safe, soon, overdue] });
  await waitFor(() => expect(screen.getAllByTestId('ngo-row')).toHaveLength(3));
  expect(screen.getAllByTestId('ngo-row').map((r) => r.textContent?.split(' ')[0])).toEqual(['Late', 'Soon', 'Safe']);
});

test('NGO filter shows only due_soon', async () => {
  renderApp({ hash: '#/ngo', cases: [safe, soon, overdue] });
  await waitFor(() => expect(screen.getAllByTestId('ngo-row')).toHaveLength(3));
  fireEvent.change(document.querySelector('[name="filter"]')!, { target: { value: 'due_soon' } });
  await waitFor(() => expect(screen.getAllByTestId('ngo-row')).toHaveLength(1));
  expect(screen.getByTestId('ngo-row').textContent).toContain('Soon Sunil');
});

test('NGO case detail shows source links as https anchors', async () => {
  renderApp({ hash: `#/ngo/case/${soon.id}`, cases: [soon] });
  const links = await screen.findAllByText('source');
  expect(links.length).toBeGreaterThan(0);
  for (const a of links) expect((a as HTMLAnchorElement).href.startsWith('https://')).toBe(true);
});

test('restore shows result counts', async () => {
  renderApp({ hash: '#/ngo' });
  const json = JSON.stringify({ format: 'hakka-cases', version: 1, exportedAt: 'x', cases: [sampleCase(), { bad: 1 }] });
  const input = await screen.findByTestId('restore-input');
  const file = new File([json], 'b.json', { type: 'application/json' });
  Object.defineProperty(input, 'files', { value: [file] });
  fireEvent.change(input);
  expect((await screen.findByTestId('restore-result')).textContent).toMatch(/1 new, 0 updated, 1 skipped/);
});

// Keeps the two modes independent, so a change to one cannot break the other.
test('NGO code never imports citizen code', () => {
  const dir = join(__dirname, '..', 'ngo');
  for (const f of readdirSync(dir)) expect(readFileSync(join(dir, f), 'utf8')).not.toMatch(/from ['"][^'"]*citizen/);
  const cdir = join(__dirname, '..', 'citizen');
  for (const f of readdirSync(cdir)) expect(readFileSync(join(cdir, f), 'utf8')).not.toMatch(/from ['"][^'"]*\/ngo/);
});

test('PIN: only 4 digits; right PIN passes; stored value is not the PIN', async () => {
  const s = memStorage();
  expect(validPin('12a4')).toBe(false);
  await expect(setPin('123', s)).rejects.toThrow();
  await setPin('4321', s);
  expect(await checkPin('4321', s)).toBe(true);
  expect(await checkPin('1111', s)).toBe(false);
  expect(s.getItem('hakka.pin')).not.toContain('4321');
});

test('PinGate hides cases until the right PIN is entered', async () => {
  const storage = memStorage({ 'hakka.lang': 'en' });
  await setPin('2468', storage);
  renderApp({ cases: [sampleCase()], storage });
  expect(screen.queryByText('My cases')).toBeNull();
  fireEvent.input(document.querySelector('[name="pin"]')!, { target: { value: '1111' } });
  fireEvent.click(screen.getByText('Open'));
  expect(await screen.findByText('Wrong PIN.')).toBeTruthy();
  fireEvent.input(document.querySelector('[name="pin"]')!, { target: { value: '2468' } });
  fireEvent.click(screen.getByText('Open'));
  expect(await screen.findByText('My cases')).toBeTruthy();
});

test('fitWithin keeps longest edge within max and never upscales', () => {
  expect(fitWithin(4000, 3000, 1200)).toEqual({ w: 1200, h: 900 });
  expect(fitWithin(800, 600, 1200)).toEqual({ w: 800, h: 600 });
});
