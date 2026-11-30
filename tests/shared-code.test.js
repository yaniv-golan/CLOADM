// Code that existed in more than one place, now in one: each shared piece is tested here on values derived by hand,
// and each former copy is shown to use it (so no copy can drift back in).
// Run: node tests/shared-code.test.js
const fs = require('fs'), path = require('path');

let fail = 0, n = 0;
const check = (name, cond, detail = '') => { n++; if (!cond) { fail++; console.log(`FAIL ${name} ${detail}`); } else console.log(`ok   ${name}`); };
const J = JSON.stringify;
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

(async () => {
  // ---------------- PNG rows: js/media/png.js pngRows ----------------
  {
    const { pngRows, PngError } = await import('../js/media/png.js');
    const rowsOf = (raw, w, h, bpp) => { const out = []; for (const [y, r] of pngRows(Uint8Array.from(raw), w, h, bpp)) out.push([y, [...r]]); return out; };
    // 3 pixels of 8 bits, one row per filter: Sub [10,5,5] -> 10,15,20; Up [1,1,1] -> 11,16,21; Average [0,0,0] ->
    // (0+11)>>1=5, (5+16)>>1=10, (10+21)>>1=15; Paeth [0,0,0] over 5,10,15 -> each pixel's p = a+b-c is nearest b
    const raw = [1, 10, 5, 5, 2, 1, 1, 1, 3, 0, 0, 0, 4, 0, 0, 0, 0, 7, 7, 7];
    check('pngRows: Sub, Up, Average, Paeth and None undone (values worked by hand)',
      J(rowsOf(raw, 3, 5, 8)) === J([[0, [10, 15, 20]], [1, [11, 16, 21]], [2, [5, 10, 15]], [3, [5, 10, 15]], [4, [7, 7, 7]]]), J(rowsOf(raw, 3, 5, 8)));
    // RGB: Sub takes the byte one pixel (3 bytes) back: 1,2,3 then 4+1, 5+2, 6+3
    check('pngRows: a filter works a pixel\'s bytes apart (RGB, 24 bits)', J(rowsOf([1, 1, 2, 3, 4, 5, 6], 2, 1, 24)) === J([[0, [1, 2, 3, 5, 7, 9]]]));
    // 2-bit samples: 5 pixels pack into 2 bytes, and Sub works on whole bytes (unit 1)
    check('pngRows: packed samples under 8 bits: the stride is rounded up, the filters work byte by byte', J(rowsOf([1, 0x1B, 0x01], 5, 1, 2)) === J([[0, [0x1B, 0x1C]]]));
    // a filter of 5 in row 1: row 0 is given first, then the error, with its row and filter
    const seen = [];
    let err = null;
    try { for (const [y] of pngRows(Uint8Array.from([0, 9, 5, 9]), 1, 2, 8)) seen.push(y); } catch (e) { err = e; }
    check('pngRows: a filter above 4 is a PngError naming its row and filter, thrown when that row is reached',
      J(seen) === J([0]) && err instanceof PngError && err.row === 1 && err.filter === 5, J({ seen, err: err && err.message }));
  }

  // ---------------- the GIME's geometry: js/chips/gime.js ----------------
  {
    const gime = await import('../js/chips/gime.js');
    // the CoCo 3 Service Manual's $FF98 LPR (1, 1, 2, 8, 9, 10, 11, endless) and $FF99 HRES bytes a row
    check('gime.js exports the GIME\'s lines a row and bytes a row, frozen', J(gime.GIME_LPR) === J([1, 1, 2, 8, 9, 10, 11, 0x10000])
      && J(gime.HRES_BYTES) === J([16, 20, 32, 40, 64, 80, 128, 160]) && Object.isFrozen(gime.GIME_LPR) && Object.isFrozen(gime.HRES_BYTES));
    const sp = read('js/screen-pixels.js');
    check('js/screen-pixels.js imports them and keeps no copy', /import \{ GIME, GIME_LPR, HRES_BYTES \} from '\.\/chips\/gime\.js'/.test(sp) && !/const (GIME_LPR|HRES_BYTES) =/.test(sp));
  }

  console.log(`\n${n - fail}/${n} passed`);
  process.exitCode = fail ? 1 : 0;
})().catch((e) => { console.log('FAIL', e.stack); process.exitCode = 1; });
