// Optional PIN that hides cases from casual looking on a shared phone. NOT strong security:
// the cases themselves are not encrypted.
const KEY = 'hakka.pin';

async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const validPin = (pin: string) => /^\d{4}$/.test(pin);

export async function setPin(pin: string, storage: Storage): Promise<void> {
  if (!validPin(pin)) throw new Error('PIN must be 4 digits');
  const salt = crypto.randomUUID();
  storage.setItem(KEY, JSON.stringify({ salt, hash: await sha256(salt + pin) }));
}

/** The stored PIN record, or null if there is none or it is damaged. A damaged record is removed,
 *  so a broken PIN can never lock someone out of their own cases. */
function record(storage: Storage): { salt: string; hash: string } | null {
  const raw = storage.getItem(KEY);
  if (!raw) return null;
  try {
    const r = JSON.parse(raw);
    if (r && typeof r.salt === 'string' && typeof r.hash === 'string') return r;
  } catch {
    /* fall through */
  }
  storage.removeItem(KEY);
  return null;
}

export async function checkPin(pin: string, storage: Storage): Promise<boolean> {
  const r = record(storage);
  return r ? (await sha256(r.salt + pin)) === r.hash : true;
}

export const hasPin = (storage: Storage) => record(storage) !== null;
export const clearPin = (storage: Storage) => storage.removeItem(KEY);
