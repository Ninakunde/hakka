// Tests that use the citizen app as a person would: tap, type, and check what appears.
import { fireEvent, screen, waitFor, cleanup } from '@testing-library/preact';
import { sampleCase } from '../../core/fixtures';
import { renderApp, withEvents } from './helpers';

afterEach(() => cleanup());

// Type into the field with this name.
const type = (name: string, value: string) =>
  fireEvent.input(document.querySelector(`[name="${name}"]`)!, { target: { value } });

test('create case end-to-end produces a letter with applicant name and no {{', async () => {
  const { store } = renderApp({ hash: '#/new' });
  fireEvent.click(await screen.findByText('Pension stopped'));
  type('name', 'Asha Patil');
  type('address', '1 Lane, Pune');
  type('district', 'Pune');
  type('office', 'Tehsil Office');
  type('office_address', 'Main Rd');
  fireEvent.click(screen.getByText('Next'));
  fireEvent.click(await screen.findByText(/Why was it stopped\?/));
  fireEvent.click(screen.getByText('Save and continue'));
  fireEvent.click(await screen.findByRole('button', { name: /Make the RTI letter/ }));
  const letter = await screen.findByTestId('letter');
  expect(letter.textContent).toContain('Asha Patil');
  expect(letter.textContent).not.toContain('{{');
  expect(await store.list()).toHaveLength(1);
});

test('after filing, Home shows the case with a reply deadline badge', async () => {
  const c = withEvents(sampleCase(), { type: 'filed', date: '2027-01-15', mode: 'post' });
  renderApp({ cases: [c] });
  await waitFor(() => expect(document.querySelector('[data-status]')).not.toBeNull());
});

test('recording no reply shows Make the first appeal and its deadline', async () => {
  const c = withEvents(sampleCase(), { type: 'filed', date: '2027-01-01', mode: 'post' });
  renderApp({ hash: `#/case/${c.id}`, cases: [c] });
  fireEvent.click(await screen.findByText('No reply'));
  fireEvent.click(screen.getByText('Save'));
  expect(await screen.findByText(/Make the first appeal/)).toBeTruthy();
  expect(screen.getByText(/Last day for first appeal/)).toBeTruthy();
});

test('event dated in the future shows an error and does not save', async () => {
  const c = sampleCase();
  const { store } = renderApp({ hash: `#/case/${c.id}`, cases: [c] });
  fireEvent.click(await screen.findByText('Filed'));
  fireEvent.input(document.querySelector('[name="date"]')!, { target: { value: '2027-02-01' } });
  fireEvent.click(screen.getByText('Save'));
  expect((await screen.findByRole('alert')).textContent).toMatch(/future/);
  expect((await store.get(c.id))!.events).toHaveLength(0);
});

test('second appeal with no matching bench lists what is missing', async () => {
  const c = withEvents(
    sampleCase({ applicant: { name: 'A', address: 'B', district: 'Nowhere', isBpl: false } }),
    { type: 'filed', date: '2026-12-01', mode: 'post' },
    { type: 'no_reply_marked', date: '2026-12-12' },
    { type: 'first_appeal_filed', date: '2026-12-13', mode: 'post' },
    { type: 'faa_no_decision_marked', date: '2026-12-26' },
  );
  renderApp({ hash: `#/case/${c.id}`, cases: [c] });
  fireEvent.click(await screen.findByText(/Make the second appeal/));
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toMatch(/Information Commission office for your district/);
  expect(screen.queryByTestId('letter')).toBeNull();
});

test('deadline line shows from-date, rule label and last-verified date', async () => {
  const c = withEvents(sampleCase(), { type: 'filed', date: '2027-01-15', mode: 'post' });
  renderApp({ hash: `#/case/${c.id}`, cases: [c] });
  expect(await screen.findByText(/Calculated from 15-01-2027 using the rule "rule pio_reply" \(last checked 01-01-2026\)/)).toBeTruthy();
});

test('backup banner appears with one case and no backup', async () => {
  renderApp({ cases: [sampleCase()] });
  expect(await screen.findByTestId('backup-banner')).toBeTruthy();
});

test('placeholder rules show the red test-data banner', async () => {
  renderApp();
  expect(await screen.findByText(/TEST DATA/)).toBeTruthy();
});

test('Marathi with unreviewed strings shows the translation note', async () => {
  renderApp({ lang: 'mr' });
  expect(await screen.findByText(/अजून तपासला जात आहे/)).toBeTruthy();
});

test('I3: undo last step removes the last event', async () => {
  const c = withEvents(sampleCase(), { type: 'filed', date: '2027-01-15', mode: 'post' });
  const { store } = renderApp({ hash: `#/case/${c.id}`, cases: [c] });
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  fireEvent.click(await screen.findByText(/Undo last step/));
  await waitFor(async () => expect((await store.get(c.id))!.events).toHaveLength(0));
});

test('I3+I4: edit details lets the user pick the district from a list', async () => {
  const c = sampleCase({ applicant: { name: 'A', address: 'B', district: 'Poona', isBpl: false } });
  const { store } = renderApp({ hash: `#/case/${c.id}`, cases: [c] });
  fireEvent.click(await screen.findByText(/Edit details/));
  const sel = document.querySelector('select[name="district"]') as HTMLSelectElement;
  expect([...sel.options].map((o) => o.value)).toContain('Pune');
  fireEvent.change(sel, { target: { value: 'Pune' } });
  fireEvent.click(screen.getByText('Save'));
  await waitFor(async () => expect((await store.get(c.id))!.applicant.district).toBe('Pune'));
});

test('I2: marking "No reply" too early shows an error', async () => {
  const c = withEvents(sampleCase(), { type: 'filed', date: '2027-01-15', mode: 'post' });
  renderApp({ hash: `#/case/${c.id}`, cases: [c] });
  fireEvent.click(await screen.findByText('No reply'));
  fireEvent.click(screen.getByText('Save'));
  expect((await screen.findByRole('alert')).textContent).toMatch(/too early/i);
});
