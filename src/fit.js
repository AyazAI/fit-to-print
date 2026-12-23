// The learning part. Each answer gives one noisy time for one letter shape.
// A Gaussian process turns those into a guess, with error bars, for every
// other shape, and picks which shape to show next.
(function (root) {
  "use strict";

  // The four measurements. Every shape is a point in a box from 0 to 1.
  const DIMS = [
    { key: "wght", name: "Weight", min: 100, max: 900, plain: 400 },
    { key: "wdth", name: "Width", min: 50, max: 151, plain: 100 },
    { key: "YTLC", name: "x-height", min: 416, max: 570, plain: 514 },
    { key: "space", name: "Spacing", min: -0.04, max: 0.14, plain: 0 },
  ];
  const PLAIN = DIMS.map((d) => (d.plain - d.min) / (d.max - d.min));
  const toShape = (u) => Object.fromEntries(DIMS.map((d, i) => [d.key, d.min + u[i] * (d.max - d.min)]));
  const fromShape = (s) => DIMS.map((d) => (s[d.key] - d.min) / (d.max - d.min));

  // All times are compared as logs, so 0.1 means about 10% slower.
  const H = {
    base: 1, // how much people differ overall
    length: 0.35, // effect of a sentence twice as long as another
    practice: 0.12, // people speed up as they go
    truth: 0.1, // saying "false" can take longer than saying "true"
    each: 0.14, // how much each measurement might matter on its own
    joint: 0.04, // how much odd combinations might matter
    reach: 0.9, // how far along a measurement evidence carries
    hunch: 0.25, // before any evidence: extreme letters read slower than plain
    noise: 0.27, // everything else
    eager: 1, // how keen to try shapes it knows little about
  };

  function kernel(a, b) {
    let d = 0, k = 0;
    for (let i = 0; i < a.u.length; i++) {
      const q = (a.u[i] - b.u[i]) ** 2;
      k += Math.exp(-q / (2 * H.reach ** 2));
      d += q;
    }
    return H.each ** 2 * k + H.joint ** 2 * Math.exp(-d / (2 * H.reach ** 2));
  }
  const hunch = (u) => H.hunch * u.reduce((s, v, i) => s + (v - PLAIN[i]) ** 2, 0);
  const nuisance = (a, b) => H.base ** 2 + H.length ** 2 * a.len * b.len + H.practice ** 2 * a.t * b.t + H.truth ** 2 * a.yes * b.yes;

  function cholesky(A) {
    const n = A.length, L = A.map(() => new Float64Array(n));
    for (let i = 0; i < n; i++)
      for (let j = 0; j <= i; j++) {
        let s = A[i][j];
        for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
        L[i][j] = i === j ? Math.sqrt(s) : s / L[j][j];
      }
    return L;
  }
  function forward(L, b) {
    const x = new Float64Array(b.length);
    for (let i = 0; i < b.length; i++) {
      let s = b[i];
      for (let k = 0; k < i; k++) s -= L[i][k] * x[k];
      x[i] = s / L[i][i];
    }
    return x;
  }
  function backward(L, b) {
    const n = b.length, x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let k = i + 1; k < n; k++) s -= L[k][i] * x[k];
      x[i] = s / L[i][i];
    }
    return x;
  }

  const point = (u, chars, trial, truth) => ({ u, yes: truth ? 1 : -1, len: Math.log2(chars / 33), t: Math.log2((trial + 4) / 20) });

  class Tuner {
    constructor(rng = Math.random) {
      this.rng = rng;
      this.data = [];
      this.start = shuffledStart(rng);
    }

    add(u, chars, ms, truth = true) {
      this.data.push({ ...point(u, chars, this.data.length, truth), y: Math.log(ms) - hunch(u) });
      this.solved = null;
    }

    solve() {
      if (this.solved) return this.solved;
      const D = this.data, mid = median(D.map((d) => d.y));
      const A = D.map((a, i) => D.map((b, j) => kernel(a, b) + nuisance(a, b) + (i === j ? H.noise ** 2 : 0)));
      const L = cholesky(A);
      let y = D.map((d) => d.y - mid), w = backward(L, forward(L, y));
      // One lost thought shouldn't bend the font: pull wild times in and refit.
      const left = y.map((v, i) => v - H.noise ** 2 * w[i]);
      y = y.map((v, i) => left[i] + Math.max(-2 * H.noise, Math.min(2 * H.noise, v - left[i])));
      w = backward(L, forward(L, y));
      return (this.solved = { L, w });
    }

    // Expected time of a shape compared with another (plain, unless you say),
    // and how sure that is. mean -0.05 means about 5% faster.
    guess(u, than = PLAIN) {
      const plain = { u: than };
      const q = { u }, prior = kernel(q, q) + kernel(plain, plain) - 2 * kernel(q, plain);
      if (!this.data.length) return { mean: hunch(u) - hunch(than), sd: Math.sqrt(prior) };
      const { L, w } = this.solve();
      const k = this.data.map((d) => kernel(q, d) - kernel(plain, d));
      const v = forward(L, k);
      const mean = k.reduce((s, x, i) => s + x * w[i], hunch(u) - hunch(than));
      return { mean, sd: Math.sqrt(Math.max(1e-9, prior - v.reduce((s, x) => s + x * x, 0))) };
    }

    candidates(n) {
      const out = [];
      for (let i = 0; i < n; i++) out.push(PLAIN.map(() => this.rng()));
      return out;
    }

    // The first few shapes are spread out. After that, show the shape that
    // might be the fastest: a good guess, or one it knows little about.
    next() {
      if (this.data.length < this.start.length) return this.start[this.data.length];
      const eager = H.eager;
      return minBy(this.candidates(500), (u) => { const g = this.guess(u); return g.mean - eager * g.sd; });
    }

    // How far one measurement could move before the evidence says it's worse.
    range(best, dim) {
      const ok = [];
      for (let v = 0; v <= 1.0001; v += 0.02) {
        const u = best.slice();
        u[dim] = v;
        const g = this.guess(u, best);
        if (g.mean < g.sd) ok.push(v);
      }
      return [Math.min(best[dim], ...ok), Math.max(best[dim], ...ok)];
    }

    best() {
      const near = (u, r) => u.map((v) => Math.min(1, Math.max(0, v + (this.rng() - 0.5) * r)));
      const score = (u) => this.guess(u).mean;
      let b = minBy([PLAIN, ...this.candidates(1500)], score);
      for (const r of [0.3, 0.15, 0.06]) b = minBy([b, ...Array.from({ length: 250 }, () => near(b, r))], score);
      return b;
    }
  }

  // Eight spread-out shapes: each measurement gets every eighth of its range once.
  function shuffledStart(rng, n = 8) {
    const cols = PLAIN.map(() => shuffle([...Array(n).keys()], rng).map((k) => (k + 0.5) / n));
    return Array.from({ length: n }, (_, i) => cols.map((c) => c[i]));
  }
  function shuffle(a, rng = Math.random) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function minBy(list, f) {
    let best = null, low = Infinity;
    for (const x of list) { const v = f(x); if (v < low) { low = v; best = x; } }
    return best;
  }
  function median(a) {
    const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  // ---- The race: your font against the plain one, in pairs ----
  // pairs: [{mine: {ms, chars}, plain: {ms, chars}}]
  // You may look at the result after 10, 20 and 30 pairs. Looking three times
  // gives luck three chances, so the bar is higher than for one look
  // (Pocock's rule: p < 0.0221 each time, 5% over all three).
  const T_CRIT = { 9: 2.76, 19: 2.49, 29: 2.42 };
  const PER_CHAR = 0.6; // time grows a bit slower than sentence length
  function race(pairs) {
    const d = pairs.map((p) => Math.log(p.mine.ms / p.plain.ms) - PER_CHAR * Math.log(p.mine.chars / p.plain.chars));
    const n = d.length, m = d.reduce((a, b) => a + b, 0) / n;
    const sd = Math.sqrt(d.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1));
    const give = (T_CRIT[n - 1] || 2.8) * (sd / Math.sqrt(n));
    const pct = (v) => (1 - Math.exp(v)) * 100; // positive = yours is faster
    return { n, faster: pct(m), low: pct(m + give), high: pct(m - give), verdict: m + give < 0 ? "won" : m - give > 0 ? "lost" : "close" };
  }

  const api = { DIMS, PLAIN, Tuner, race, toShape, fromShape, shuffle, H };
  root.Fit = api;
  if (typeof module !== "undefined") module.exports = api;
})(typeof window === "undefined" ? globalThis : window);
