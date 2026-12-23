// A small font writer. It reads one variable TrueType font and cuts a normal,
// installable font out of it at any point along its axes.
(function (root) {
  "use strict";

  const r16 = (v) => Math.floor(v + 0.5);

  class Font {
    constructor(buffer) {
      this.buf = buffer;
      this.dv = new DataView(buffer);
      const dv = this.dv;
      this.tables = {};
      for (let i = 0, n = dv.getUint16(4); i < n; i++) {
        const p = 12 + i * 16;
        const tag = String.fromCharCode(dv.getUint8(p), dv.getUint8(p + 1), dv.getUint8(p + 2), dv.getUint8(p + 3));
        this.tables[tag] = { off: dv.getUint32(p + 8), len: dv.getUint32(p + 12) };
      }
      const t = this.tables;
      this.upem = dv.getUint16(t.head.off + 18);
      this.count = dv.getUint16(t.maxp.off + 4);
      this.axes = this.readAxes();
      this.cmap = this.readCmap();
      this.loca = this.readLoca();
      const nh = dv.getUint16(t.hhea.off + 34);
      this.hmtx = [];
      for (let g = 0; g < this.count; g++) {
        const k = Math.min(g, nh - 1);
        this.hmtx.push(dv.getUint16(t.hmtx.off + k * 4));
      }
      this.glyphs = [];
      for (let g = 0; g < this.count; g++) this.glyphs.push(this.readGlyph(g));
      this.readGvarHeader();
      this.varCache = new Map();
    }

    readAxes() {
      const dv = this.dv, o = this.tables.fvar.off;
      const start = o + dv.getUint16(o + 4), n = dv.getUint16(o + 8), size = dv.getUint16(o + 10);
      const axes = [];
      for (let i = 0; i < n; i++) {
        const p = start + i * size;
        let tag = "";
        for (let k = 0; k < 4; k++) tag += String.fromCharCode(dv.getUint8(p + k));
        axes.push({ tag, min: dv.getInt32(p + 4) / 65536, def: dv.getInt32(p + 8) / 65536, max: dv.getInt32(p + 12) / 65536 });
      }
      return axes;
    }

    readCmap() {
      const dv = this.dv, o = this.tables.cmap.off, map = new Map();
      for (let i = 0, n = dv.getUint16(o + 2); i < n; i++) {
        const s = o + dv.getUint32(o + 4 + i * 8 + 4);
        if (dv.getUint16(s) !== 4) continue;
        const seg = dv.getUint16(s + 6) / 2;
        const end = s + 14, start = end + seg * 2 + 2, delta = start + seg * 2, range = delta + seg * 2;
        for (let k = 0; k < seg; k++) {
          const a = dv.getUint16(start + k * 2), b = dv.getUint16(end + k * 2);
          const d = dv.getInt16(delta + k * 2), ro = dv.getUint16(range + k * 2);
          for (let c = a; c <= b && c !== 0xffff; c++) {
            let g = ro ? dv.getUint16(range + k * 2 + ro + (c - a) * 2) : c;
            if (g || !ro) g = (g + d) & 0xffff;
            if (g) map.set(c, g);
          }
        }
        break;
      }
      return map;
    }

    readLoca() {
      const dv = this.dv, long = dv.getInt16(this.tables.head.off + 50), o = this.tables.loca.off, out = [];
      for (let g = 0; g <= this.count; g++) out.push(long ? dv.getUint32(o + g * 4) : dv.getUint16(o + g * 2) * 2);
      return out;
    }

    readGlyph(g) {
      const dv = this.dv, base = this.tables.glyf.off;
      if (this.loca[g] === this.loca[g + 1]) return { kind: "empty", x: [], y: [], xMin: 0 };
      let p = base + this.loca[g];
      const n = dv.getInt16(p), xMin = dv.getInt16(p + 2);
      p += 10;
      if (n < 0) {
        const parts = [];
        for (let more = true; more;) {
          const flags = dv.getUint16(p), gid = dv.getUint16(p + 2);
          p += 4;
          let x, y;
          if (flags & 1) { x = dv.getInt16(p); y = dv.getInt16(p + 2); p += 4; }
          else { x = dv.getInt8(p); y = dv.getInt8(p + 1); p += 2; }
          const extra = flags & 8 ? 1 : flags & 0x40 ? 2 : flags & 0x80 ? 4 : 0;
          const m = [];
          for (let k = 0; k < extra; k++) { m.push(dv.getInt16(p)); p += 2; }
          parts.push({ flags, gid, x, y, m });
          more = !!(flags & 0x20);
        }
        return { kind: "composite", parts, xMin };
      }
      const ends = [];
      for (let i = 0; i < n; i++) { ends.push(dv.getUint16(p)); p += 2; }
      p += 2 + dv.getUint16(p); // skip hinting
      const count = n ? ends[n - 1] + 1 : 0, flags = [];
      while (flags.length < count) {
        const f = dv.getUint8(p++);
        flags.push(f);
        if (f & 8) for (let r = dv.getUint8(p++); r > 0; r--) flags.push(f);
      }
      const read = (short, same) => {
        const out = [];
        let v = 0;
        for (const f of flags) {
          if (f & short) { const d = dv.getUint8(p++); v += f & same ? d : -d; }
          else if (!(f & same)) { v += dv.getInt16(p); p += 2; }
          out.push(v);
        }
        return out;
      };
      const x = read(2, 16), y = read(4, 32);
      return { kind: "simple", ends, on: flags.map((f) => f & 1), x, y, xMin };
    }

    readGvarHeader() {
      const dv = this.dv, o = this.tables.gvar.off, nAx = dv.getUint16(o + 4);
      const nShared = dv.getUint16(o + 6), sOff = o + dv.getUint32(o + 8);
      this.shared = [];
      for (let i = 0; i < nShared; i++) {
        const t = [];
        for (let a = 0; a < nAx; a++) t.push(dv.getInt16(sOff + (i * nAx + a) * 2) / 16384);
        this.shared.push(t);
      }
      const long = dv.getUint16(o + 14) & 1, data = o + dv.getUint32(o + 16);
      this.gvarAt = [];
      for (let g = 0; g <= this.count; g++)
        this.gvarAt.push(data + (long ? dv.getUint32(o + 20 + g * 4) : dv.getUint16(o + 20 + g * 2) * 2));
    }

    // All the variation data of one glyph: [{peak, start, end, points|null, dx, dy}]
    variations(g, nPoints) {
      if (this.varCache.has(g)) return this.varCache.get(g);
      const out = [], dv = this.dv, base = this.gvarAt[g], nAx = this.axes.length;
      if (this.gvarAt[g + 1] > base) {
        const head = dv.getUint16(base), n = head & 0xfff;
        let q = base + dv.getUint16(base + 2), p = base + 4;
        const points = (pos) => {
          let c = dv.getUint8(pos++);
          if (c & 0x80) c = ((c & 0x7f) << 8) | dv.getUint8(pos++);
          if (!c) return [null, pos];
          const list = [];
          let v = 0;
          while (list.length < c) {
            const ctl = dv.getUint8(pos++);
            for (let k = (ctl & 0x7f) + 1; k > 0; k--) {
              if (ctl & 0x80) { v += dv.getUint16(pos); pos += 2; } else v += dv.getUint8(pos++);
              list.push(v);
            }
          }
          return [list, pos];
        };
        const deltas = (pos, c) => {
          const list = [];
          while (list.length < c) {
            const ctl = dv.getUint8(pos++);
            for (let k = (ctl & 0x3f) + 1; k > 0; k--) {
              if (ctl & 0x80) list.push(0);
              else if (ctl & 0x40) { list.push(dv.getInt16(pos)); pos += 2; }
              else list.push(dv.getInt8(pos++));
            }
          }
          return [list, pos];
        };
        let common = null;
        if (head & 0x8000) [common, q] = points(q);
        for (let i = 0; i < n; i++) {
          const size = dv.getUint16(p), ti = dv.getUint16(p + 2);
          p += 4;
          const tuple = () => {
            const t = [];
            for (let a = 0; a < nAx; a++) { t.push(dv.getInt16(p) / 16384); p += 2; }
            return t;
          };
          const peak = ti & 0x8000 ? tuple() : this.shared[ti & 0xfff];
          let start = null, end = null;
          if (ti & 0x4000) { start = tuple(); end = tuple(); }
          let pos = q, pts = common, dx, dy;
          if (ti & 0x2000) [pts, pos] = points(pos);
          const c = pts ? pts.length : nPoints;
          [dx, pos] = deltas(pos, c);
          [dy, pos] = deltas(pos, c);
          out.push({ peak, start, end, pts, dx, dy });
          q += size;
        }
      }
      this.varCache.set(g, out);
      return out;
    }

    normalise(loc) {
      return this.axes.map((a) => {
        const v = Math.min(a.max, Math.max(a.min, loc[a.tag] ?? a.def));
        const n = v < a.def ? (v - a.def) / (a.def - a.min) : v > a.def ? (v - a.def) / (a.max - a.def) : 0;
        return Math.round(n * 16384) / 16384;
      });
    }

    static scalar(v, at) {
      let s = 1;
      for (let a = 0; a < at.length; a++) {
        const p = v.peak[a], c = at[a];
        if (p === 0 || c === p) continue;
        const lo = v.start ? v.start[a] : Math.min(p, 0), hi = v.end ? v.end[a] : Math.max(p, 0);
        if (c <= lo || c >= hi) return 0;
        s *= c < p ? (c - lo) / (p - lo) : (hi - c) / (hi - p);
      }
      return s;
    }

    // One glyph's points and advance width at a location, in font units.
    glyphAt(g, at) {
      const src = this.glyphs[g];
      const X = src.kind === "composite" ? src.parts.map((c) => c.x) : src.x;
      const Y = src.kind === "composite" ? src.parts.map((c) => c.y) : src.y;
      const n = X.length, sx = new Float64Array(n + 4), sy = new Float64Array(n + 4);
      for (const v of this.variations(g, n + 4)) {
        const s = Font.scalar(v, at);
        if (!s) continue;
        if (!v.pts) {
          for (let i = 0; i < n + 4; i++) { sx[i] += s * v.dx[i]; sy[i] += s * v.dy[i]; }
          continue;
        }
        const has = new Uint8Array(n + 4), dx = new Float64Array(n + 4), dy = new Float64Array(n + 4);
        v.pts.forEach((pt, k) => { if (pt < n + 4) { has[pt] = 1; dx[pt] = v.dx[k]; dy[pt] = v.dy[k]; } });
        if (src.kind === "simple") {
          let first = 0;
          for (const last of src.ends) {
            fillIn(X, dx, has, first, last);
            fillIn(Y, dy, has, first, last);
            first = last + 1;
          }
        }
        for (let i = 0; i < n + 4; i++) { sx[i] += s * dx[i]; sy[i] += s * dy[i]; }
      }
      // Phantom points n and n+1 carry the left edge and the advance width.
      const shift = sx[n];
      return {
        x: X.map((v, i) => v + sx[i] - (src.kind === "simple" ? shift : 0)),
        y: Y.map((v, i) => v + sy[i]),
        advance: this.hmtx[g] + sx[n + 1] - sx[n],
      };
    }

    advance(char, at) {
      const g = this.cmap.get(char.codePointAt(0));
      return g === undefined ? 0 : this.glyphAt(g, at).advance;
    }

    // Closed contours for drawing: [[{x, y, on}]], composites resolved.
    contours(g, at) {
      const src = this.glyphs[g], now = this.glyphAt(g, at);
      if (src.kind === "simple") {
        const out = [];
        let first = 0;
        for (const last of src.ends) {
          const c = [];
          for (let i = first; i <= last; i++) c.push({ x: now.x[i], y: now.y[i], on: src.on[i] });
          out.push(c);
          first = last + 1;
        }
        return out;
      }
      if (src.kind === "empty") return [];
      return src.parts.flatMap((c, i) => {
        const m = c.m.map((v) => v / 16384);
        const [a, b, cc, d] = m.length === 4 ? m : m.length === 2 ? [m[0], 0, 0, m[1]] : m.length ? [m[0], 0, 0, m[0]] : [1, 0, 0, 1];
        return this.contours(c.gid, at).map((k) => k.map((p) => ({
          x: p.x * a + p.y * cc + now.x[i], y: p.x * b + p.y * d + now.y[i], on: p.on,
        })));
      });
    }

    // Write a static font. spacing is extra room per letter, in em.
    cut(loc, spacing, family) {
      const at = this.normalise(loc), extra = r16(spacing * this.upem);
      const glyphs = [], adv = [], boxes = [];
      const boxOf = (g) => {
        if (boxes[g]) return boxes[g];
        let b = [Infinity, Infinity, -Infinity, -Infinity];
        for (const p of this.contours(g, at).flat()) b = [Math.min(b[0], p.x), Math.min(b[1], p.y), Math.max(b[2], p.x), Math.max(b[3], p.y)];
        return (boxes[g] = b[0] === Infinity ? [0, 0, 0, 0] : [Math.floor(b[0]), Math.floor(b[1]), Math.ceil(b[2]), Math.ceil(b[3])]);
      };
      for (let g = 0; g < this.count; g++) {
        const src = this.glyphs[g], now = this.glyphAt(g, at);
        const w = Math.max(0, r16(now.advance)), pad = w ? extra : 0;
        adv.push(Math.max(0, w + pad));
        if (src.kind === "empty") { glyphs.push(new Uint8Array(0)); continue; }
        // Half the extra room goes on each side of the letter. An accented
        // letter is built from letters that have moved already.
        const half = r16(pad / 2);
        const out = new Bytes();
        const b = boxOf(g).slice();
        const moved = src.kind === "simple" ? half : this.shiftOf(src, extra);
        b[0] += moved; b[2] += moved;
        out.i16(src.kind === "simple" ? src.ends.length : -1);
        b.forEach((v) => out.i16(v));
        if (src.kind === "simple") {
          src.ends.forEach((e) => out.u16(e));
          out.u16(0);
          const xs = now.x.map((v) => r16(v) + half), ys = now.y.map(r16);
          src.on.forEach((o, i) => out.u8(o | (i === 0 ? 0x40 : 0)));
          let last = 0;
          for (const v of xs) { out.i16(v - last); last = v; }
          last = 0;
          for (const v of ys) { out.i16(v - last); last = v; }
        } else {
          src.parts.forEach((c, i) => {
            // 0x200 (use this part's metrics) is dropped: widths come from hmtx.
            out.u16((c.flags | 1) & ~(0x100 | 0x200));
            out.u16(c.gid);
            out.i16(r16(now.x[i]) + (i && this.adv0(c.gid, at) === 0 ? moved : 0));
            out.i16(r16(now.y[i]));
            c.m.forEach((v) => out.i16(v));
          });
        }
        while (out.a.length % 4) out.u8(0);
        glyphs.push(new Uint8Array(out.a));
      }
      return this.assemble(glyphs, adv, family, loc, at);
    }

    adv0(g, at) { return r16(this.glyphAt(g, at).advance); }

    shiftOf(src, extra) {
      const first = src.parts[0].gid;
      return this.hmtx[first] ? r16(extra / 2) : 0;
    }

    assemble(glyphs, adv, family, loc, at) {
      const copy = (tag) => new Uint8Array(this.buf.slice(this.tables[tag].off, this.tables[tag].off + this.tables[tag].len));
      const T = {};
      for (const tag of ["cmap", "prep", "gasp", "GDEF", "GPOS", "GSUB", "head", "hhea", "maxp", "OS/2", "post"]) if (this.tables[tag]) T[tag] = copy(tag);
      const loca = new Bytes(), hmtx = new Bytes();
      let off = 0, xMin = 0, yMin = 0, xMax = 0, yMax = 0, minR = 0;
      glyphs.forEach((g, i) => {
        loca.u32(off);
        off += g.length;
        let lsb = 0;
        if (g.length) {
          const d = new DataView(g.buffer), b = [2, 4, 6, 8].map((k) => d.getInt16(k));
          lsb = b[0];
          xMin = Math.min(xMin, b[0]); yMin = Math.min(yMin, b[1]);
          xMax = Math.max(xMax, b[2]); yMax = Math.max(yMax, b[3]);
          minR = Math.min(minR, adv[i] - b[2]);
        }
        hmtx.u16(adv[i]);
        hmtx.i16(lsb);
      });
      loca.u32(off);
      T.glyf = concat(glyphs);
      T.loca = new Uint8Array(loca.a);
      T.hmtx = new Uint8Array(hmtx.a);

      const view = (tag) => new DataView(T[tag].buffer);
      const head = view("head");
      head.setUint32(8, 0);
      [xMin, yMin, xMax, yMax].forEach((v, i) => head.setInt16(36 + i * 2, v));
      head.setInt16(50, 1);
      head.setUint16(44, 0); // plain style
      const hhea = view("hhea");
      hhea.setUint16(10, Math.max(...adv));
      hhea.setInt16(12, xMin);
      hhea.setInt16(14, minR);
      hhea.setInt16(16, xMax);
      hhea.setUint16(34, this.count);
      const os2 = view("OS/2"), used = adv.filter((a) => a > 0);
      os2.setInt16(2, r16(used.reduce((a, b) => a + b, 0) / used.length));
      // Always "Regular", so apps don't fake a bold or hide the font.
      os2.setUint16(4, 400);
      os2.setUint16(6, 5);
      os2.setUint16(62, (os2.getUint16(62) & ~0x21) | 0x40);
      if (os2.getUint16(0) >= 2) os2.setInt16(86, r16(this.xHeight(at)));
      T.name = nameTable(family);
      return pack(T);
    }

    xHeight(at) {
      return Math.max(...this.contours(this.cmap.get(120), at).flat().map((p) => p.y));
    }
  }

  // Points without their own delta follow their neighbours (the "IUP" rule).
  function fillIn(coord, d, has, first, last) {
    const known = [];
    for (let i = first; i <= last; i++) if (has[i]) known.push(i);
    if (!known.length || known.length === last - first + 1) return;
    known.forEach((a, k) => {
      const b = known[(k + 1) % known.length];
      for (let i = a === last ? first : a + 1; i !== b; i = i === last ? first : i + 1) {
        const [lo, hi] = coord[a] <= coord[b] ? [a, b] : [b, a];
        const c = coord[i];
        if (coord[lo] === coord[hi]) d[i] = d[lo] === d[hi] ? d[lo] : 0;
        else if (c <= coord[lo]) d[i] = d[lo];
        else if (c >= coord[hi]) d[i] = d[hi];
        else d[i] = d[lo] + ((c - coord[lo]) * (d[hi] - d[lo])) / (coord[hi] - coord[lo]);
      }
    });
  }

  class Bytes {
    constructor() { this.a = []; }
    u8(v) { this.a.push(v & 255); }
    u16(v) { this.a.push((v >> 8) & 255, v & 255); }
    i16(v) { this.u16(v < 0 ? v + 65536 : v); }
    u32(v) { this.u16(Math.floor(v / 65536)); this.u16(v % 65536); }
  }

  function concat(list) {
    const out = new Uint8Array(list.reduce((n, a) => n + a.length, 0));
    let p = 0;
    for (const a of list) { out.set(a, p); p += a.length; }
    return out;
  }

  function nameTable(family) {
    const ps = family.normalize("NFD").replace(/[^A-Za-z0-9]/g, "") || "FitToPrint";
    const names = {
      0: "Copyright 2017 The Roboto Flex Project Authors (https://github.com/TypeNetwork/Roboto-Flex). Modified with Fit to Print.",
      1: family, 2: "Regular", 3: "FitToPrint:" + ps, 4: family, 5: "Version 1.000", 6: (ps + "-Regular").slice(0, 63),
      13: "This Font Software is licensed under the SIL Open Font License, Version 1.1.", 14: "https://scripts.sil.org/OFL",
    };
    const ids = Object.keys(names).map(Number), out = new Bytes();
    out.u16(0); out.u16(ids.length); out.u16(6 + ids.length * 12);
    let off = 0;
    for (const id of ids) {
      [3, 1, 0x409, id, names[id].length * 2, off].forEach((v) => out.u16(v));
      off += names[id].length * 2;
    }
    for (const id of ids) for (let i = 0; i < names[id].length; i++) out.u16(names[id].charCodeAt(i));
    return new Uint8Array(out.a);
  }

  function sum(bytes) {
    let s = 0;
    for (let i = 0; i < bytes.length; i += 4)
      s = (s + (((bytes[i] << 24) | ((bytes[i + 1] || 0) << 16) | ((bytes[i + 2] || 0) << 8) | (bytes[i + 3] || 0)) >>> 0)) % 4294967296;
    return s;
  }

  function pack(T) {
    const tags = Object.keys(T).sort(), n = tags.length, pow = Math.floor(Math.log2(n));
    const head = new Bytes();
    head.u32(0x00010000);
    [n, 16 * 2 ** pow, pow, n * 16 - 16 * 2 ** pow].forEach((v) => head.u16(v));
    let off = 12 + n * 16;
    const body = [];
    for (const tag of tags) {
      const data = T[tag], padded = new Uint8Array(Math.ceil(data.length / 4) * 4);
      padded.set(data);
      for (const c of tag) head.u8(c.charCodeAt(0));
      head.u32(sum(padded)); head.u32(off); head.u32(data.length);
      if (tag === "head") pack.headAt = off;
      off += padded.length;
      body.push(padded);
    }
    const file = concat([new Uint8Array(head.a), ...body]);
    new DataView(file.buffer).setUint32(pack.headAt + 8, (0xb1b0afba - sum(file) + 4294967296) % 4294967296);
    return file;
  }

  root.Font = Font;
  if (typeof module !== "undefined") module.exports = { Font };
})(typeof window === "undefined" ? globalThis : window);
