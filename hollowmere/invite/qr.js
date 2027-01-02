// Draws a QR code as SVG on the page itself (no outside service). Small on purpose: text up to 106 bytes,
// error correction M, sizes 1 to 6, always mask 0.
(function () {
  'use strict';
  const TOTAL = [26, 44, 70, 100, 134, 172]; // codewords per size
  const BLOCKS = [1, 1, 1, 2, 2, 4];
  const ECC = [10, 16, 26, 18, 24, 16]; // error correction codewords per block
  const FORMAT = 0b101010000010010; // level M, mask 0

  function mul(a, b) { // in GF(256), polynomial 0x11d
    let z = 0;
    for (let i = 7; i >= 0; i--) z = (z << 1) ^ ((z >> 7) * 0x11d) ^ (((b >> i) & 1) * a);
    return z;
  }

  function eccOf(data, n) {
    const gen = Array(n).fill(0);
    gen[n - 1] = 1;
    for (let i = 0, r = 1; i < n; i++, r = mul(r, 2)) {
      for (let j = 0; j < n; j++) gen[j] = mul(gen[j], r) ^ (gen[j + 1] || 0);
    }
    const rem = Array(n).fill(0);
    for (const d of data) {
      const f = d ^ rem.shift();
      rem.push(0);
      gen.forEach((g, j) => { rem[j] ^= mul(g, f); });
    }
    return rem;
  }

  /** The code as rows of true (dark) and false. */
  function qrMatrix(text) {
    const bytes = [...new TextEncoder().encode(text)];
    const v = TOTAL.findIndex((t, k) => t - BLOCKS[k] * ECC[k] >= bytes.length + 2);
    if (v < 0) throw new Error('too long for this QR code');
    const room = TOTAL[v] - BLOCKS[v] * ECC[v];

    // byte mode (0100), length, text, end (0000), then filler
    const nib = [4, bytes.length >> 4, bytes.length & 15, ...bytes.flatMap((b) => [b >> 4, b & 15]), 0];
    const data = [];
    for (let i = 0; i < nib.length; i += 2) data.push((nib[i] << 4) | nib[i + 1]);
    for (let pad = 0xec; data.length < room; pad ^= 0xec ^ 0x11) data.push(pad);

    const len = room / BLOCKS[v];
    const blocks = Array.from({ length: BLOCKS[v] }, (_, b) => data.slice(b * len, (b + 1) * len));
    const ecc = blocks.map((b) => eccOf(b, ECC[v]));
    const words = [];
    for (let i = 0; i < len; i++) blocks.forEach((b) => words.push(b[i]));
    for (let i = 0; i < ECC[v]; i++) ecc.forEach((e) => words.push(e[i]));

    const size = 21 + v * 4;
    const m = Array.from({ length: size }, () => Array(size).fill(null)); // null = free for data
    const set = (x, y, dark) => { if (m[y] && x >= 0 && x < size) m[y][x] = dark; };
    for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, d !== 2 && d !== 4);
      }
    }
    if (v > 0) {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(size - 7 + dx, size - 7 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
    const f = (i) => ((FORMAT >> i) & 1) === 1;
    for (let i = 0; i < 15; i++) {
      if (i < 6) set(8, i, f(i)); else if (i < 8) set(8, i + 1, f(i)); else set(i === 8 ? 7 : 14 - i, 8, f(i));
      if (i < 8) set(size - 1 - i, 8, f(i)); else set(8, size - 15 + i, f(i));
    }
    set(8, size - 8, true);

    let n = 0;
    for (let right = size - 1; right > 0; right -= 2) {
      if (right === 6) right = 5;
      const up = ((right + 1) & 2) === 0;
      for (let k = 0; k < size; k++) for (const x of [right, right - 1]) {
        const y = up ? size - 1 - k : k;
        if (m[y][x] !== null) continue;
        const bit = ((words[n >> 3] >> (7 - (n & 7))) & 1) === 1; // leftover squares read as 0
        m[y][x] = bit !== ((x + y) % 2 === 0);
        n++;
      }
    }
    return m;
  }

  function qrSvg(text) {
    const m = qrMatrix(text);
    const d = m.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + 4} ${y + 4}h1v1h-1z` : ''))).join('');
    const s = m.length + 8;
    return `<svg viewBox="0 0 ${s} ${s}" aria-hidden="true" shape-rendering="crispEdges"><path d="${d}"/></svg>`;
  }

  if (typeof module !== 'undefined') module.exports = { qrMatrix, qrSvg };
  else window.qrSvg = qrSvg;
})();
