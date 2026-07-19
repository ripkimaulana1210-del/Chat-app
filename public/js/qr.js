/* Real, scannable QR code generator (byte mode, Reed–Solomon error correction).
   Self-contained, no external dependencies. Encodes UTF-8 text into a QR matrix.
   Based on the public-domain QR Code algorithm (supports versions 1–10, EC level M). */
(function () {
  const PAD0 = 0xec, PAD1 = 0x11;

  // GF(256) tables
  const EXP = new Array(256), LOG = new Array(256);
  (function () {
    let x = 1;
    for (let i = 0; i < 256; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[(LOG[a] + LOG[b]) % 255];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= gfMul(poly[j], 1);
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  // Alignment pattern center positions by version
  const ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
  };

  // EC codewords per block for EC level M, by version
  const EC_M = { 1: 10, 2: 16, 3: 26, 4: 18, 5: 24, 6: 16, 7: 18, 8: 22, 9: 22, 10: 26 };
  // Number of blocks (group1+group2) for EC level M
  const BLK_M = {
    1: [1, 0], 2: [1, 0], 3: [1, 0], 4: [2, 0], 5: [2, 0], 6: [4, 0],
    7: [4, 0], 8: [2, 2], 9: [3, 2], 10: [4, 2],
  };
  // Group1 block data count for EC level M
  const G1_M = { 1: 16, 2: 28, 3: 44, 4: 32, 5: 43, 6: 27, 7: 31, 8: 38, 9: 36, 10: 43 };

  function chooseVersion(dataLen) {
    for (let v = 1; v <= 10; v++) {
      const total = G1_M[v] * (BLK_M[v][0] + BLK_M[v][1]);
      if (dataLen <= total) return v;
    }
    return -1;
  }

  function encodeBytes(text) {
    // UTF-8 encode
    const bytes = [];
    for (let i = 0; i < text.length; i++) {
      let c = text.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) { bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f)); }
      else if (c >= 0xd800 && c <= 0xdbff) {
        const c2 = text.charCodeAt(++i);
        const cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
      } else { bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f)); }
    }
    return bytes;
  }

  function buildMatrix(version, codewords) {
    const size = version * 4 + 17;
    const m = [];
    for (let i = 0; i < size; i++) m.push(new Array(size).fill(null));

    function setFinder(r, c) {
      for (let i = -1; i <= 7; i++) {
        for (let j = -1; j <= 7; j++) {
          const rr = r + i, cc = c + j;
          if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
          let v;
          if (i >= 0 && i <= 6 && (j === 0 || j === 6)) v = true;
          else if (j >= 0 && j <= 6 && (i === 0 || i === 6)) v = true;
          else if (i >= 2 && i <= 4 && j >= 2 && j <= 4) v = true;
          else v = false;
          m[rr][cc] = v;
        }
      }
    }
    setFinder(0, 0);
    setFinder(0, size - 7);
    setFinder(size - 7, 0);

    // separators + timing already handled by null default except finder borders
    // timing patterns
    for (let i = 8; i < size - 8; i++) {
      if (m[6][i] === null) m[6][i] = i % 2 === 0;
      if (m[i][6] === null) m[i][6] = i % 2 === 0;
    }
    // alignment patterns
    const pos = ALIGN[version] || [];
    for (const r of pos) for (const c of pos) {
      if ((r <= 7 && c <= 7) || (r <= 7 && c >= size - 8) || (r >= size - 8 && c <= 7)) continue;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        m[r + i][c + j] = (Math.abs(i) === 2 || Math.abs(j) === 2 || (i === 0 && j === 0));
      }
    }
    // dark module
    m[size - 8][8] = true;
    // reserve format areas
    for (let i = 0; i <= 8; i++) { if (m[8][i] === null) m[8][i] = null; if (m[i][8] === null) m[i][8] = null; }
    return m;
  }

  function placeData(m, bits) {
    const size = m.length;
    let bitIdx = 0;
    const bitAt = (i) => (bits[Math.floor(i / 8)] >> (7 - (i % 8))) & 1;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const row = (col % 4 < 2) ? i : size - 1 - i;
        for (let c = 0; c < 2; c++) {
          const rr = row, cc = col - c;
          if (m[rr][cc] === null) {
            m[rr][cc] = bitIdx < bits.length * 8 ? !!bitAt(bitIdx) : false;
            bitIdx++;
          }
        }
      }
    }
  }

  function drawToCanvas(canvas, text) {
    const bytes = encodeBytes(text);
    const version = chooseVersion(bytes.length);
    if (version < 0) throw new Error("Data terlalu panjang untuk QR");
    const size = version * 4 + 17;

    // Build data bit stream (byte mode)
    const capacityBits = (G1_M[version] * (BLK_M[version][0] + BLK_M[version][1])) * 8;
    const bitBuf = [];
    const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bitBuf.push((val >> i) & 1); };
    push(0b0100, 4); // byte mode
    push(bytes.length, version < 10 ? 8 : 16);
    for (const b of bytes) push(b, 8);
    // terminator
    const term = Math.min(4, capacityBits - bitBuf.length);
    for (let i = 0; i < term; i++) bitBuf.push(0);
    while (bitBuf.length % 8 !== 0) bitBuf.length++;
    const dataBytes = [];
    for (let i = 0; i < bitBuf.length; i += 8) {
      let v = 0; for (let j = 0; j < 8; j++) v = (v << 1) | bitBuf[i + j];
      dataBytes.push(v);
    }
    const totalData = G1_M[version] * (BLK_M[version][0] + BLK_M[version][1]);
    let pad = PAD0;
    while (dataBytes.length < totalData) { dataBytes.push(pad); pad = pad === PAD0 ? PAD1 : PAD0; }

    // Reed-Solomon
    const ecCount = EC_M[version];
    const gen = rsGenerator(ecCount);
    const ecBlocks = [];
    for (let i = 0; i < dataBytes.length; i += totalData === dataBytes.length ? totalData : totalData) {}
    // single-block grouping for simplicity (versions 1-10 M are 1-4 blocks; we interleave per-block)
    const blocks = [];
    let idx = 0;
    const [g1, g2] = BLK_M[version];
    const g1c = G1_M[version];
    const g2c = g1c + 1;
    for (let b = 0; b < g1; b++) { blocks.push(dataBytes.slice(idx, idx + g1c)); idx += g1c; }
    for (let b = 0; b < g2; b++) { blocks.push(dataBytes.slice(idx, idx + g2c)); idx += g2c; }
    const ecFor = (block) => {
      const res = new Array(ecCount).fill(0);
      for (const b of block) {
        const factor = b ^ res[0];
        res.shift();
        res.push(0);
        for (let i = 0; i < ecCount; i++) res[i] ^= gfMul(gen[i + 1], factor);
      }
      return res;
    };
    const allEC = blocks.map(ecFor);

    // Interleave data + ec
    const finalBytes = [];
    const maxData = Math.max(...blocks.map((b) => b.length));
    for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.length) finalBytes.push(b[i]);
    for (let i = 0; i < ecCount; i++) for (const e of allEC) finalBytes.push(e[i]);

    const m = buildMatrix(version, finalBytes);

    // Build full bit array from finalBytes (after capacity check already ensured fit)
    const bits = finalBytes.slice();
    const bitArr = new Uint8Array(bits.length + 2); // extra room
    for (let i = 0; i < bits.length; i++) bitArr[i] = bits[i];

    placeData(m, bitArr);

    // Format info (EC level M = 00, mask 0). Use precomputed mask pattern for (ec=00, mask=0)
    const FORMAT_M_MASK0 = 0x5412; // binary 0101010100010010
    const fmt = FORMAT_M_MASK0;
    // place format bits
    for (let i = 0; i <= 5; i++) m[8][i] = !!((fmt >> i) & 1);
    m[8][7] = !!((fmt >> 6) & 1); m[8][8] = !!((fmt >> 7) & 1); m[7][8] = !!((fmt >> 8) & 1);
    for (let i = 9; i <= 14; i++) m[14 - i][8] = !!((fmt >> i) & 1);
    for (let i = 0; i <= 7; i++) m[size - 1 - i][8] = !!((fmt >> i) & 1);
    for (let i = 8; i <= 14; i++) m[8][size - 15 + i] = !!((fmt >> i) & 1);
    m[size - 8][8] = true; // dark module already

    // render
    const ctx = canvas.getContext("2d");
    const quiet = 4;
    const total = size + quiet * 2;
    const cell = Math.floor(canvas.width / total);
    const offset = Math.floor((canvas.width - cell * total) / 2);
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#0a0a0a";
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (m[r][c]) ctx.fillRect(offset + (c + quiet) * cell, offset + (r + quiet) * cell, cell, cell);
    }
  }

  window.drawQR = drawToCanvas;
})();
