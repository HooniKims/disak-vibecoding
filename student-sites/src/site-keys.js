// Per-site edit keys for code uploads. The plain key is shown to the student once; only its
// SHA-256 is kept (as the site owner "key:<hex>"). Keys carry ~125 random bits, so a fast hash is enough.
import { createHash, randomInt } from 'node:crypto';

const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'; // 32 chars, no 0/o/1/i/l
export const KEY_OWNER = /^key:[a-f0-9]{64}$/;
export const LEGACY_CODE_OWNER = /^code:[a-f0-9]{64}$/;

export function newEditKey() {
  const groups = [];
  for (let g = 0; g < 5; g++) { let part = ''; for (let i = 0; i < 5; i++) part += ALPHABET[randomInt(ALPHABET.length)]; groups.push(part); }
  return groups.join('-');
}
/** Normalised key text, or null if it cannot be a key. */
export function normalizeKey(value) {
  if (typeof value !== 'string' || value.length > 100) return null;
  const text = value.toLowerCase().replace(/[\s-]/g, '');
  return /^[a-z0-9]{25}$/.test(text) ? text : null;
}
export function keyOwner(value) {
  const text = normalizeKey(value);
  return text ? `key:${createHash('sha256').update(text).digest('hex')}` : null;
}
export function ownerType(owner) {
  if (KEY_OWNER.test(owner)) return 'key';
  if (LEGACY_CODE_OWNER.test(owner)) return 'legacy';
  return 'account';
}
