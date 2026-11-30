/*
 * The short link's encryption: what a short link holds (a link's bytes, js/media/link.js) is sealed in the browser with
 * AES-GCM (128-bit key, 96-bit random IV, 128-bit tag; WebCrypto) before it is uploaded, and the key travels only in
 * the short link's fragment (https://s.cloadm.dev/<id>#<key>), which browsers never send to a server. The server stores
 * the sealed object and cannot read what is in it.
 *
 * The sealed object (FROZEN from 0.4.3: a reader for every version written since is kept; docs/automation.md, "Share
 * links"):
 *   byte 0      LINK_SEALED_VERSION (2). 1 was the sealed object before 0.4.3, recognised only to say so; 3 to 31 are
 *               kept for later layouts (a page says "made by a newer CLOADM"); anything else is damaged
 *   byte 1      the label, in the clear for the server's preview words only: 1 a moment, 2 a BASIC program, 3 a LIZA
 *               postcard, 4 a program's source, 5 program files (js/media/link.js LINK_LABEL). The page checks it agrees
 *               with what the link opens (openSealedLink). 6 to 31 are kept for later labels (newer); 0 and 32 up are
 *               damaged
 *   bytes 2-13  the IV
 *   the rest    AES-GCM of the LINK'S BYTES (byte 0 = 6 onward) and its tag; bytes 0-1 are the additional data, so
 *               neither can be changed without the key refusing it
 *   key         16 random bytes as base64url (22 characters), only in the link
 *
 * Browser-free: crypto.subtle and crypto.getRandomValues exist in browsers and in Node 20+.
 */
import { fromBase64Url, toBase64Url } from '../util.js';

export const KEY_CHARS = 22;
const IV_BYTES = 12, TAG_BYTES = 16, HEAD = 2;
// the sealed object of before 0.4.3: never opened, only recognised to say so
const OLD_SEALED_VERSION = 1;
export const SEAL_OVERHEAD = HEAD + IV_BYTES + TAG_BYTES;

// reason: 'old' (made before 0.4.3), 'newer' or 'damaged'
export class LinkCryptoError extends Error { constructor(message, reason = 'damaged') { super(message); this.reason = reason; } }

const importKey = (raw, use) => crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, [use]);

// is this a key as sealLink writes them? (22 base64url characters: 16 bytes)
export const isLinkKey = (key) => typeof key === 'string' && /^[A-Za-z0-9_-]{22}$/.test(key);

export const LINK_SEALED_VERSION = 2;
export const LINK_LABELS = Object.freeze([1, 2, 3, 4, 5]);
const OLD_SEALED = 'This short link was made by an older CLOADM, before 0.4.3, and doesn\'t open any more. Ask the sender for a new one.';
const DAMAGED_SEALED = 'This short link is damaged: it was cut short or changed on the way.';
// the sealed object's clear header -> { version, label }, or a LinkCryptoError ('old', 'newer' or 'damaged')
export function linkSealedHead(sealed) {
  if (!sealed || sealed.length < SEAL_OVERHEAD) throw new LinkCryptoError(DAMAGED_SEALED);
  const version = sealed[0], label = sealed[1];
  if (version === OLD_SEALED_VERSION) throw new LinkCryptoError(OLD_SEALED, 'old');
  if (version > LINK_SEALED_VERSION && version < 32) throw new LinkCryptoError(`This short link was made by a newer CLOADM (sealed format ${version}; this version reads ${LINK_SEALED_VERSION}): reload the page, or update the command-line tool or plugin.`, 'newer');
  if (version !== LINK_SEALED_VERSION) throw new LinkCryptoError(DAMAGED_SEALED);
  if (label > LINK_LABELS.length && label < 32) throw new LinkCryptoError(`This short link was made by a newer CLOADM (a label this version doesn't know, ${label}): reload the page, or update the command-line tool or plugin.`, 'newer');
  if (!LINK_LABELS.includes(label)) throw new LinkCryptoError(DAMAGED_SEALED);
  return { version, label };
}
// (the link's bytes, label 1-5) -> { key, sealed }
export async function sealLink(bytes, label) {
  if (!(bytes instanceof Uint8Array) || bytes[0] !== 6) throw new LinkCryptoError('Only a link\'s bytes (byte 0 = 6) are sealed.');
  if (!LINK_LABELS.includes(label)) throw new LinkCryptoError(`Not a label of a short link: ${label}`);
  const raw = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const head = Uint8Array.of(LINK_SEALED_VERSION, label);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: head }, await importKey(raw, 'encrypt'), bytes));
  const sealed = new Uint8Array(HEAD + IV_BYTES + ct.length);
  sealed.set(head); sealed.set(iv, HEAD); sealed.set(ct, HEAD + IV_BYTES);
  return { key: toBase64Url(raw), sealed };
}
// (sealed, key) -> { label, bytes }: the link's bytes; LinkCryptoError when the key is not one, the object is from
// before 0.4.3 or a newer CLOADM, or the bytes (the clear header included) were changed or cut
export async function openLink(sealed, key) {
  if (!isLinkKey(key)) throw new LinkCryptoError('The link\'s key is missing or damaged.');
  const { label } = linkSealedHead(sealed);
  let out;
  try {
    out = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: sealed.subarray(HEAD, HEAD + IV_BYTES), additionalData: sealed.subarray(0, HEAD) },
      await importKey(fromBase64Url(key), 'decrypt'), sealed.subarray(HEAD + IV_BYTES)));
  } catch (e) { throw new LinkCryptoError('The link\'s key does not open the stored link: the link was changed, or what it holds was.'); }
  return { label, bytes: out };
}
