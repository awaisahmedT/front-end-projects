// PBKDF2 through Web Crypto, so the same code runs in Node and in the browser demo.
const ITERATIONS = 210_000;
const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (text: string) => Uint8Array.from(text.match(/../g) ?? [], (h) => parseInt(h, 16));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt, iterations }, key, 256));
}
export async function hashPassword(password: string, iterations = ITERATIONS) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `${iterations}:${hex(salt)}:${hex(await derive(password, salt, iterations))}`;
}
export async function verifyPassword(password: string, stored: string) {
  const [iterations = '', salt = '', hash = ''] = stored.split(':');
  const actual = await derive(password, unhex(salt), Number(iterations));
  const expected = unhex(hash);
  let diff = actual.length ^ expected.length;
  actual.forEach((byte, i) => { diff |= byte ^ (expected[i] ?? 0); });
  return diff === 0;
}
