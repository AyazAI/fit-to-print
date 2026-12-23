// How well can this work, given how noisy reading times are?
// node test/simulate.js [readers] [noise] [shape effect]   (leave the last two out for the whole table)
// Every reader here is made up: a hidden favourite shape, a slowdown that grows
// away from it, practice, sentence length, and noise.
const { Tuner, race, PLAIN } = require("../src/fit.js");
const N = +process.argv[2] || 200, TRIALS = +process.env.ANSWERS || 36;
function rngFrom(seed) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function reader(rng, size, noise) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const fav = PLAIN.map(() => 0.15 + 0.7 * rng()), wt = PLAIN.map(() => 0.3 + rng());
  const sum = wt.reduce((a, b) => a + b);
  // `size` is how much slower, in logs, the far side of the box is.
  // A quarter of it comes from odd combinations: thin and narrow, say.
  const clash = 0.25 * (rng() < 0.5 ? 1 : -1);
  const cost = (u) => size * (u.reduce((s, v, i) => s + (wt[i] / sum) * Math.min(1, ((v - fav[i]) / 0.7) ** 2), 0)
    + clash * ((u[0] - fav[0]) * (u[1] - fav[1])));
  let t = 0;
  const read = (u) => {
    const chars = 28 + Math.floor(rng() * 18);
    let e = gauss() * noise;
    if (rng() < 0.05) e += 0.7; // a lost thought
    const y = 7.6 + 0.6 * Math.log(chars / 33) + 0.2 * Math.exp(-t++ / 15) + cost(u) + e;
    return { ms: Math.exp(y), chars };
  };
  return { cost, read };
}
const pct = (v) => (100 * v).toFixed(0) + "%", avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
console.log("shape effect | noise | true gain over plain | best possible | really faster | race: won / close / lost after 10, 30 pairs");
const only = (i, all) => (process.argv[i] ? [+process.argv[i]] : all);
for (const noise of only(3, [0.2, 0.3])) for (const size of only(4, [0, 0.15, 0.4, 0.8])) {
  const gain = [], ideal = [], v = { 10: [0, 0, 0], 30: [0, 0, 0] };
  for (let s = 0; s < N; s++) {
    const rng = rngFrom(s * 7919 + 13), r = reader(rng, size, noise), tuner = new Tuner(rng);
    for (let i = 0; i < TRIALS; i++) { const u = tuner.next(), x = r.read(u); tuner.add(u, x.chars, x.ms); }
    const b = tuner.best();
    gain.push(1 - Math.exp(r.cost(b) - r.cost(PLAIN)));
    ideal.push(1 - Math.exp(-r.cost(PLAIN)));
    const pairs = [];
    let done = false;
    for (let k = 1; k <= 30; k++) {
      const first = rng() < 0.5, a = r.read(first ? b : PLAIN), c = r.read(first ? PLAIN : b);
      pairs.push(first ? { mine: a, plain: c } : { mine: c, plain: a });
      if (k % 10 === 0) {
        const w = race(pairs).verdict;
        if (k === 10) v[10][["won", "close", "lost"].indexOf(w)]++;
        if (!done && (w !== "close" || k === 30)) { v[30][["won", "close", "lost"].indexOf(w)]++; done = true; }
      }
    }
  }
  const show = (a) => a.map((x) => pct(x / N)).join(" / ");
  console.log(`${String(size).padEnd(12)} | ${noise}   | ${(100 * avg(gain)).toFixed(1).padStart(5)}%  | ${(100 * avg(ideal)).toFixed(1).padStart(5)}% | ${pct(gain.filter((g) => g > 0.0001).length / N)} | ${show(v[10])} | ${show(v[30])}`);
}
