/*
 * DirectoryMediaStore: the MediaStore over a FileSystemDirectoryHandle, the part the two directory stores share (the
 * folder the user picked, js/host/media-store-fsa.js, and the Origin Private File System, media-store-opfs.js). A
 * "/" in a name is a real subdirectory, created on demand. A subclass gives `root` (the directory) and, if the
 * directory comes later, `ready` (a promise every method awaits first, outside its error handling, as the page's own
 * storage opens), and may say:
 *   permissionErrors   a refused permission (NotAllowedError, SecurityError) is 'unsupported', not 'io' (a folder
 *                      the user picked can lose its permission; the page's own storage cannot)
 *   skipVanished       a file removed between a directory's listing and its read is left out of the list rather
 *                      than failing the whole listing
 * Every method answers with a MediaStoreError (the contract's FAILURES section, js/host/media-store.js).
 */
import { MediaStoreError, checkName, checkRange, measureOnce } from './media-store.js';

export const toBytes = (b) => (b instanceof Uint8Array ? b : new Uint8Array(b));

export class DirectoryMediaStore {
  get supported() { return { randomAccess: true, writes: true, persistent: true }; }
  get permissionErrors() { return false; }
  get skipVanished() { return false; }

  // the directory holding `name`, creating missing parts when asked; -> [dir, leafName]
  async _dir(name, create = false) {
    const parts = name.split('/'); const leaf = parts.pop();
    let d = this.root;
    for (const p of parts) d = await d.getDirectoryHandle(p, { create });
    return [d, leaf];
  }

  _wrap(e, name) {
    if (e instanceof MediaStoreError) return e;
    // the browser reports a full disk as QuotaExceededError on the writable's write/close
    if (e && (e.name === 'QuotaExceededError' || e.code === 22)) return new MediaStoreError('quota', `No space left for ${name}`, e);
    if (this.permissionErrors && e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) return new MediaStoreError('unsupported', `${name}: permission was refused`, e);
    return new MediaStoreError('io', `${name}: ${e && e.message ? e.message : 'storage error'}`, e);
  }

  async stat(name) {
    checkName(name);
    await this.ready;
    try {
      const [d, leaf] = await this._dir(name);
      const f = await (await d.getFileHandle(leaf, { create: false })).getFile();
      return { name, size: f.size, mtime: f.lastModified };
    } catch (e) { if (e && e.name === 'NotFoundError') return null; throw this._wrap(e, name); }
  }

  // walk the tree under `prefix`; a prefix ending in "/" restricts to that directory
  async list(prefix = '') {
    return this._listing(prefix, await this._case());
  }
  // the listing itself, with the store's case rule given to it rather than asked for: detectCase() lists a store to
  // measure it, and a listing that asked for the rule from inside the measurement would wait on itself. Every
  // caller from outside goes through list(), which asks once and shares the answer.
  async _listing(prefix, ci) {
    await this.ready;
    const out = [];
    const base = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
    // start at the deepest directory the prefix names that exists, under ITS OWN path, and filter by name
    // (a prefix whose directory doesn't exist must not walk the root as if it were that directory). Each step
    // takes the entry's real spelling from its parent's listing, so a store that does not tell cases apart lists
    // GAME.DSK under library/ when it was asked for LIBRARY/, rather than under a path it does not have.
    let start = this.root, at = '';
    if (base) {
      for (const p of base.split('/')) {
        let real = null;
        try { for await (const [n, h] of start.entries()) if (h.kind === 'directory' && (ci ? n.toLowerCase() === p.toLowerCase() : n === p)) { real = n; break; } } catch (e) { break; }
        if (real === null) break;
        try { start = await start.getDirectoryHandle(real, { create: false }); at = at ? `${at}/${real}` : real; }
        catch (e) { break; }
      }
    }
    const walk = async (dir, path) => {
      for await (const [name, handle] of dir.entries()) {
        const full = path ? `${path}/${name}` : name;
        if (handle.kind === 'directory') { await walk(handle, full); continue; }
        if (!(ci ? full.toLowerCase().startsWith(prefix.toLowerCase()) : full.startsWith(prefix))) continue;
        let f;
        if (this.skipVanished) {
          try { f = await handle.getFile(); } catch (e) { if (e && e.name === 'NotFoundError') continue; throw this._wrap(e, full); }
        } else f = await handle.getFile();
        out.push({ name: full, size: f.size, mtime: f.lastModified });
      }
    };
    // a listing is no exception to the MediaStoreError rule: a lapsed permission, a security refusal or a quota error
    // from the directory walk is wrapped, not let out raw
    try { await walk(start, at); } catch (e) { throw this._wrap(e, prefix || 'the store'); }
    return out.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  }

  // the store's own case rule decides how its names are compared: measure it (read-only, js/host/media-store.js
  // CASE), then fold names and prefixes when the file system does not tell them apart. Every caller shares the one
  // in-flight measurement (measureOnce), so a listing started while another measures waits for the real answer
  // instead of taking a guess. Nothing here answers on the side: the measurement itself lists through _listing,
  // which never asks this question, so there is no re-entrant call to answer.
  async _case() {
    await measureOnce(this);
    return this.caseInsensitive;
  }

  async read(name) {
    checkName(name);
    await this.ready;
    try {
      const [d, leaf] = await this._dir(name);
      return new Uint8Array(await (await (await d.getFileHandle(leaf, { create: false })).getFile()).arrayBuffer());
    } catch (e) {
      if (e && e.name === 'NotFoundError') throw new MediaStoreError('not-found', `${name} is not in this store`);
      throw this._wrap(e, name);
    }
  }

  async readRange(name, offset, length) {
    checkName(name);
    const { offset: at, length: n } = checkRange(offset, length);
    const bytes = await this.read(name);
    if (at > bytes.length) throw new MediaStoreError('io', `${name}: offset ${at} is past the end (${bytes.length})`);
    return bytes.slice(at, at + n);
  }

  async write(name, bytes) {
    checkName(name);
    await this.ready;
    const data = toBytes(bytes);
    try {
      const [d, leaf] = await this._dir(name, true);
      const fh = await d.getFileHandle(leaf, { create: true });
      const w = await fh.createWritable();
      await w.write(data);
      await w.close();
      const f = await fh.getFile();
      return { name, size: f.size, mtime: f.lastModified };
    } catch (e) { throw this._wrap(e, name); }
  }

  // the whole file read, spliced and written back (a store that can write in place overrides this)
  async writeRange(name, offset, bytes) {
    checkName(name);
    const at = offset;
    const data = toBytes(bytes);
    const cur = await this.read(name);   // throws not-found as the contract says
    if (!Number.isInteger(at) || at < 0) throw new MediaStoreError('io', `Bad offset ${at}`);
    const end = at + data.length;
    const next = end <= cur.length ? cur : new Uint8Array(end);
    if (next !== cur) next.set(cur);
    next.set(data, at);
    await this.write(name, next);
    return this.stat(name);
  }

  async rename(from, to) {
    checkName(from); checkName(to);
    if (from === to) return this.stat(from);
    // A case-only rename is not refused here: that needs FileSystemHandle.move() to be done without losing the
    // file, which this store does not have. The Session refuses one (MediaLibrary.renameMedia); a direct caller that
    // makes one on a folder that does not tell cases apart loses the file. Reported, not fixed here.
    if (await this.stat(to)) throw new MediaStoreError('exists', `${to} is already in this store`);
    await this.write(to, await this.read(from));
    await this.remove(from);
    return this.stat(to);
  }

  async remove(name) {
    checkName(name);
    await this.ready;
    try {
      const [d, leaf] = await this._dir(name);
      await d.removeEntry(leaf);
      return true;
    } catch (e) { if (e && e.name === 'NotFoundError') return false; throw this._wrap(e, name); }
  }

  async clear(prefix = '') {
    await this.ready;
    let n = 0;
    for (const f of await this.list(prefix)) if (await this.remove(f.name)) n++;
    return n;
  }
}
