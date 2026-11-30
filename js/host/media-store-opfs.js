/*
 * OpfsMediaStore: the MediaStore over the Origin Private File System — storage the page owns, invisible
 * to the user's file manager, which survives a reload and needs no permission prompt.
 *
 * Layout: one flat directory under the origin's private root, names in the contract's form. A "/" in a
 * name is a real subdirectory, created on demand.
 *
 * OPFS gives random access through FileSystemSyncAccessHandle (inside a worker) or, in the main thread,
 * only whole-file reads and writes. This module runs in the main thread (CLOADM has no workers and no
 * build step), so readRange reads the file and slices, and writeRange reads, splices and writes back.
 * That is honest and correct; the interface leaves the door open for a worker-backed handle later, and
 * disk images and DriveWire can move to one without changing the contract or any caller.
 */
import { DirectoryMediaStore } from './media-store-directory.js';

export const opfsAvailable = () => typeof navigator !== 'undefined' && !!navigator.storage && typeof navigator.storage.getDirectory === 'function';

export class OpfsMediaStore extends DirectoryMediaStore {
  constructor({ root = null } = {}) { super(); this.root = root; this.ready = this._open(); }
  get kind() { return 'opfs'; }
  async _open() { if (!this.root) this.root = await navigator.storage.getDirectory(); return this; }   // resolves to the store, so `await store.ready` gives a usable store
  // a file removed between the directory listing and its read (a delete or a rename in flight, as the Library does
  // while it lists) is no longer there: left out of the list, not an error for the whole of it
  get skipVanished() { return true; }
}
