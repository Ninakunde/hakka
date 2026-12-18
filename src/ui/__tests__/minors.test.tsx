// Screen tests for smaller fixes: backup messages, labels, keyboard access and fee hints.
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { sampleCase } from '../../core/fixtures';
import { memStorage, renderApp } from './helpers';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

test('backup button says photos are not included', async () => {
  renderApp({ cases: [sampleCase()] });
  expect((await screen.findAllByText(/photos are not included/i)).length).toBeGreaterThan(0);
});

test('a failed backup download is not recorded as a backup', async () => {
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: () => { throw new Error('no blob'); } });
  const storage = memStorage({ 'hakka.lang': 'en' });
  renderApp({ cases: [sampleCase()], storage });
  fireEvent.click((await screen.findAllByRole('button', { name: /Back up my cases/ }))[0]);
  await screen.findByText(/backup could not be saved/i);
  expect(storage.getItem('hakka.lastBackup')).toBeNull();
});

test('new PIN box has a label', async () => {
  renderApp({ hash: '#/settings' });
  expect(await screen.findByLabelText(/new 4-digit PIN/i)).toBeTruthy();
});

test('restore file input stays reachable by keyboard', async () => {
  renderApp({ hash: '#/ngo' });
  const input = await screen.findByTestId('restore-input');
  expect(input.classList.contains('hidden')).toBe(false);
  expect(input.classList.contains('sr-only')).toBe(true);
});

test('missing-fields notice repeats the not-legal-advice note', async () => {
  const c = sampleCase({ authority: { officeName: '', address: '' } });
  renderApp({ hash: `#/case/${c.id}`, cases: [c] });
  fireEvent.click(await screen.findByRole('button', { name: /Make the RTI letter/ }));
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toMatch(/not legal advice/i);
});

test('letter shows how to pay the fee', async () => {
  const c = sampleCase();
  renderApp({ hash: `#/case/${c.id}`, cases: [c] });
  fireEvent.click(await screen.findByRole('button', { name: /Make the RTI letter/ }));
  await waitFor(() => expect(screen.getByText(/pay somehow/)).toBeTruthy());
});
