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

export async function checkPin(pin: string, storage: Storage): Promise<boolean> {
  const raw = storage.getItem(KEY);
  if (!raw) return true;
  try {
    const { salt, hash } = JSON.parse(raw) as { salt: string; hash: string };
    return (await sha256(salt + pin)) === hash;
  } catch {
    return false;
  }
}

export const hasPin = (storage: Storage) => storage.getItem(KEY) !== null;
export const clearPin = (storage: Storage) => storage.removeItem(KEY);
