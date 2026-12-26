/** @param {Uint8Array} bytes */
export function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** @returns {Uint8Array|null} null bila bukan base64 */
export function fromBase64(v) {
  try { return Uint8Array.from(atob(v), c => c.charCodeAt(0)); } catch { return null; }
}
