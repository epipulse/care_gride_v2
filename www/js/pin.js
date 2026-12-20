/* Personal PIN for staff on shared team phones: who is using the phone, so every record carries the right name.
   The PIN is never stored: only a salted PBKDF2-SHA-256 hash on the staff record (it syncs, so the same PIN works on
   any team phone, also offline). A short PIN cannot stop someone who has the team token and tools to try every PIN
   against the hash; it stops casual use of someone else's name, which is what it is for.
   Works in the browser and in Node 20+ (WebCrypto). */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else { root.CG = root.CG || {}; root.CG.pin = m; }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const ITER = 120000, LOCK_MINUTES = 10, MAX_TRIES = 5;
  const subtle = () => (globalThis.crypto && globalThis.crypto.subtle) || require('crypto').webcrypto.subtle;
  const rand = () => { const a = new Uint8Array(16); (globalThis.crypto || require('crypto').webcrypto).getRandomValues(a); return [...a].map((b) => b.toString(16).padStart(2, '0')).join(''); };

  /** A reason the PIN is not acceptable, or '' when it is fine. */
  function weak(pin) {
    const p = String(pin || '');
    if (!/^\d{4,6}$/.test(p)) return 'Use 4 to 6 digits.';
    if (/^(\d)\1+$/.test(p)) return 'Not all the same digit.';
    const up = '01234567890', down = '09876543210';
    if (up.includes(p) || down.includes(p)) return 'Not a simple sequence like 1234.';
    if (/^(19|20)\d\d$/.test(p)) return 'Not a year.';
    return '';
  }

  async function hash(pin, salt, iter) {
    const s = subtle();
    const key = await s.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
    const bits = await s.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(String(salt)), iterations: iter || ITER}, key, 256);
    return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  /** Fields to save on the staff record for a new PIN. */
  async function make(pin, now) {
    const w = weak(pin); if (w) throw new Error(w);
    const pinSalt = rand();
    return {pinSalt, pinIter: ITER, pinHash: await hash(pin, pinSalt, ITER), pinSetAt: now || new Date().toISOString()};
  }

  /** Does the PIN match this staff record? */
  async function check(staff, pin) {
    if (!staff || !staff.pinHash || !staff.pinSalt) return false;
    const h = await hash(pin, staff.pinSalt, staff.pinIter || ITER);
    let d = h.length ^ staff.pinHash.length;
    for (let i = 0; i < h.length; i++) d |= h.charCodeAt(i) ^ staff.pinHash.charCodeAt(i % staff.pinHash.length);
    return d === 0;
  }

  /** Wrong tries on this phone: after 5, wait 1 minute; each further 5 doubles the wait (max 1 hour). */
  function fail(state, now) {
    const s = Object.assign({fails: 0, until: 0}, state); s.fails++;
    if (s.fails % MAX_TRIES === 0) s.until = now + Math.min(60, Math.pow(2, s.fails / MAX_TRIES - 1)) * 60000;
    return s;
  }
  const waitMs = (state, now) => Math.max(0, ((state || {}).until || 0) - now);

  /** Should the phone lock again? (away or untouched for LOCK_MINUTES) */
  const idle = (lastActive, now, minutes) => now - lastActive > (minutes || LOCK_MINUTES) * 60000;

  /** Who may reset someone else's PIN. */
  const canReset = (staff) => !!staff && ['Supervisor', 'Admin'].includes(staff.role);

  return {ITER, LOCK_MINUTES, MAX_TRIES, weak, hash, make, check, fail, waitMs, idle, canReset};
});
