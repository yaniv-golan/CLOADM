/*
 * THE PURGE AT 0.4.3's SHORT-LINK DEPLOY, run ONCE by the maintainer and never by anything else (no cron, no route of
 * the short-link Worker): it deletes every short link stored before 0.4.3. Those links can't open in a page of 0.4.3
 * or later (the link format changed once, at 0.4.3: docs/automation.md, "Link format (0.4.3)"), so holding them serves
 * no one. Steps: docs/shortlink-deploy.md, "0.4.3: deleting the short links made before it".
 *
 * A link made before 0.4.3 is a <id>.bin whose sealed object is version 1 (byte 0 = 1); 0.4.3's are version 2. For
 * each such link its three objects go: <id>.bin, <id>.png (if there) and <id> (the arrival page). Anything else in the
 * bucket (stats/, limits/, 0.4.3's links) is left as it is. The totals in stats/counts.json are not changed.
 *
 * It is a Worker of its own, deployed beside the short-link Worker with the same bucket bound as BUCKET and a secret
 * PURGE_TOKEN, then deleted again:
 *   POST /           Authorization: Bearer <PURGE_TOKEN>   a DRY RUN: counts what would go, deletes nothing
 *   POST /?delete=1  Authorization: Bearer <PURGE_TOKEN>   deletes them
 * -> 200 { scanned, old, kept, empty, deleted, dryRun } (deleted: the links whose objects were removed). Anything else: 403
 * or 405, and nothing is read.
 */
export const OLD_SEALED_VERSION = 1;

// (bucket: an R2 binding, with list/get/delete) -> { scanned, old, kept, empty, deleted, dryRun }; an empty .bin (no byte
// to read) is counted as empty and left alone
export async function purgePre043(bucket, { dryRun = true } = {}) {
  const out = { scanned: 0, old: 0, kept: 0, empty: 0, deleted: 0, dryRun };
  let cursor;
  do {
    const page = await bucket.list(Object.assign({ limit: 1000 }, cursor ? { cursor } : {}));
    for (const o of page.objects) {
      const m = /^([A-Za-z0-9_-]{8})\.bin$/.exec(o.key);
      if (!m) continue;
      out.scanned++;
      const got = await bucket.get(o.key);
      if (!got) continue;   // removed meanwhile
      const bytes = new Uint8Array(await got.arrayBuffer());
      if (!bytes.length) { out.empty++; continue; }   // nothing a page could open; left for a takedown by hand
      if (bytes[0] !== OLD_SEALED_VERSION) { out.kept++; continue; }
      out.old++;
      if (dryRun) continue;
      await bucket.delete([`${m[1]}.bin`, `${m[1]}.png`, m[1]]);
      out.deleted++;
    }
    cursor = page.truncated ? page.cursor : null;
  } while (cursor);
  return out;
}

export default {
  async fetch(request, env) {
    const answer = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    if (request.method !== 'POST') return answer(405, { error: 'Only POST here.' });
    const token = env.PURGE_TOKEN || '', got = request.headers.get('Authorization') || '';
    if (token.length < 16 || got !== `Bearer ${token}`) return answer(403, { error: 'Not allowed.' });
    const dryRun = new URL(request.url).searchParams.get('delete') !== '1';
    return answer(200, await purgePre043(env.BUCKET, { dryRun }));
  },
};
