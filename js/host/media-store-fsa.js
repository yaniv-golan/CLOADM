/*
 * FsaMediaStore: the MediaStore over a directory the user picked with the File System Access API.
 *
 * The files are the user's own, in a folder they chose, so the Library can offer "keep my media here"
 * instead of leaving it inside the browser. Where the browser allows it the file is written back in
 * place (createWritable with keepExistingData, so a sector write does not rewrite the image).
 *
 * Permission is asked for separately from choosing the folder. The Library remembers the folder handle in
 * IndexedDB (js/host/folder-handle.js); after a reload the browser may ask again, and the page then offers to
 * reconnect (media-store-open.js, openChosenStore).
 *
 * Uploading is never involved: a File System Access handle is local to the machine.
 */
import { MediaStoreError, checkName } from './media-store.js';
import { DirectoryMediaStore, toBytes } from './media-store-directory.js';

export const fsaAvailable = () => typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';

export class FsaMediaStore extends DirectoryMediaStore {
  constructor(directory) { super(); this.directory = directory; }
  get kind() { return 'fsa'; }
  get name() { return this.directory && this.directory.name; }
  get root() { return this.directory; }
  // a folder the user picked can lose its permission (after a reload the browser may ask again)
  get permissionErrors() { return true; }

  // ask for read/write permission; true when granted
  static async authorize(directory, mode = 'readwrite') {
    const opts = { mode };
    if ((await directory.queryPermission(opts)) === 'granted') return true;
    return (await directory.requestPermission(opts)) === 'granted';
  }

  // write in place where the browser allows it (keepExistingData), so a disk sector write does not
  // rewrite the whole image; fall back to read-splice-write where it does not.
  async writeRange(name, offset, bytes) {
    checkName(name);
    const at = offset;
    const data = toBytes(bytes);
    const cur = await this.read(name);
    if (!Number.isInteger(at) || at < 0) throw new MediaStoreError('io', `Bad offset ${at}`);
    const end = at + data.length;
    try {
      const [d, leaf] = await this._dir(name);
      const fh = await d.getFileHandle(leaf, { create: true });
      const w = await fh.createWritable({ keepExistingData: true });
      try {
        await w.write({ type: 'write', position: at, data });   // grows the file if `end` is past it
        await w.truncate(Math.max(end, cur.length));
      } finally { await w.close(); }
      const f = await fh.getFile();
      return { name, size: f.size, mtime: f.lastModified };
    } catch (e) {
      if (e && (e.name === 'NotSupportedError' || e.name === 'InvalidStateError')) {
        const next = end <= cur.length ? cur : new Uint8Array(end);
        if (next !== cur) next.set(cur);
        next.set(data, at);
        return this.write(name, next);
      }
      throw this._wrap(e, name);
    }
  }
}
