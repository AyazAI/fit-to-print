(function () {
  "use strict";
  const { DIMS, PLAIN, Tuner, race, toShape, fromShape, shuffle } = window.Fit;
  const $ = (id) => document.getElementById(id);
  const PRACTICE = 4, FIRST_FIT = 36, MORE_FIT = 24, PAIRS = 10;
  const COLORS = { ink: "#15171c", red: "#d3222a", blue: "#1b4fc4", green: "#08794c" };
  const params = new URLSearchParams(location.hash.slice(1));

  let base; // the variable font
  let S; // the current fitting

  // ---------- letters ----------
  const css = (s) => `"wght" ${s.wght.toFixed(1)}, "wdth" ${s.wdth.toFixed(1)}, "YTLC" ${s.YTLC.toFixed(1)}`;

  // Every shape is scaled to fill the same area as plain, so a shape can't win
  // just by being bigger.
  const SAMPLE = "eeeeeeetttttaaaaooooiiinnnnssshhhrrrdddllluuccmmwwffggyyppbbvk        ";
  function room(shape) {
    const at = base.normalise(shape);
    let w = 0;
    const seen = {};
    for (const c of SAMPLE) w += seen[c] ?? (seen[c] = base.advance(c, at) / base.upem);
    return (w / SAMPLE.length + shape.space) * shape.YTLC;
  }
  let plainRoom;
  const scaleOf = (shape) => Math.sqrt((plainRoom ||= room(toShape(PLAIN))) / room(shape));

  function dress(el, shape, px) {
    el.style.fontVariationSettings = css(shape);
    el.style.letterSpacing = shape.space.toFixed(4) + "em";
    if (px) el.style.fontSize = (px * scaleOf(shape)).toFixed(2) + "px";
  }

  // One letter as path commands. TrueType curves are quadratic, with some
  // points left implied halfway between two control points.
  function trace(char, shape, sink, x0, y0, k) {
    const g = base.cmap.get(char.codePointAt(0));
    for (const c of base.contours(g, base.normalise(shape))) {
      const P = c.map((p) => ({ x: x0 + p.x * k, y: y0 - p.y * k, on: p.on })), n = P.length;
      const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      let s = P.findIndex((p) => p.on);
      const start = s < 0 ? mid(P[n - 1], P[0]) : P[s];
      if (s < 0) s = n - 1;
      sink.moveTo(start.x, start.y);
      for (let i = 1; i <= n; i++) {
        const p = P[(s + i) % n];
        if (p.on) { sink.lineTo(p.x, p.y); continue; }
        const q = P[(s + i + 1) % n], end = i === n ? start : q.on ? q : mid(p, q);
        sink.quadraticCurveTo(p.x, p.y, end.x, end.y);
        if (q.on) i++;
      }
      sink.closePath();
    }
  }
  function pathOf(char, shape, x0, y0, k) {
    let d = "";
    const f = (v) => v.toFixed(1);
    trace(char, shape, {
      moveTo: (x, y) => (d += `M${f(x)} ${f(y)}`), lineTo: (x, y) => (d += `L${f(x)} ${f(y)}`),
      quadraticCurveTo: (a, b, x, y) => (d += `Q${f(a)} ${f(b)} ${f(x)} ${f(y)}`), closePath: () => (d += "Z"),
    }, x0, y0, k);
    return d;
  }
  const widthOf = (char, shape) => base.advance(char, base.normalise(shape));

  // ---------- front page: a pattern sheet with every size nested ----------
  function drawSheet(time) {
    const c = $("sheet"), W = c.clientWidth, H = c.clientHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const wide = W > 800, t = time / 1000;
    const wave = (speed, off) => 0.5 + 0.5 * Math.sin(t * speed + off);
    const letters = wide
      ? [["a", "ink", [], 0.71, 0.86, 1.32, 0], ["g", "red", [11, 6], 0.93, 0.5, 0.92, 2], ["R", "blue", [2, 5], 0.55, 0.36, 0.62, 4], ["e", "green", [16, 5, 3, 5], 0.94, 1.09, 0.8, 5]]
      : [["a", "ink", [], 0.6, 0.41, 0.6, 0], ["g", "red", [9, 5], 0.98, 0.27, 0.46, 2], ["R", "blue", [2, 4], 0.17, 0.17, 0.32, 4]];
    for (const [ch, color, dash, cx, by, size, off] of letters) {
      const k = (size * H) / base.upem, n = 8;
      g.strokeStyle = COLORS[color];
      g.setLineDash(dash);
      const sway = wave(0.35, off), sway2 = wave(0.23, off * 2);
      for (let i = 0; i < n; i++) {
        const q = i / (n - 1);
        const shape = { wght: 130 + 760 * q * (0.55 + 0.45 * sway), wdth: 62 + 84 * q * (0.5 + 0.5 * sway2) + 8 * sway2, YTLC: 430 + 135 * (0.25 + 0.75 * q) * (0.6 + 0.4 * sway), space: 0 };
        g.lineWidth = i === n - 1 ? 2.2 : 1.1;
        g.beginPath();
        trace(ch, shape, g, cx * W - (widthOf(ch, shape) * k) / 2, by * H, k);
        g.stroke();
      }
      g.setLineDash([]);
    }
  }
  let sheetOn = false;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  function sheetLoop(time) {
    if (document.body.dataset.view !== "intro") { sheetOn = false; return; }
    drawSheet(still.matches ? 4000 : time + 4000);
    if (!still.matches) requestAnimationFrame(sheetLoop); else sheetOn = false;
  }

  function view(name) {
    document.body.dataset.view = name;
    scrollTo(0, 0);
    if (name === "intro" && !sheetOn) { sheetOn = true; requestAnimationFrame(sheetLoop); }
  }

  // ---------- one sentence at a time ----------
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const painted = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(performance.now()))));

  function newFitting(px, pretend) {
    return {
      px, pretend, tuner: new Tuner(), tried: [], pairs: [], wrong: 0, shown: 0, best: null, id: {},
      decks: { true: [], false: [] }, last: toShape(PLAIN), count: 0,
    };
  }
  function draw(truth) {
    const d = S.decks[truth];
    if (!d.length) d.push(...shuffle(window.SENTENCES.filter((s) => s.truth === truth)));
    return d.pop();
  }

  let answer = null; // set while a sentence is on screen
  function press(says, stamp) {
    if (answer) { const a = answer; answer = null; a({ says, stamp }); }
    const b = $(says ? "yes" : "no");
    b.classList.add("hit");
    setTimeout(() => b.classList.remove("hit"), 120);
  }

  function morphTo(shape) {
    const svg = $("morph"), from = S.last, k = 170 / base.upem;
    svg.setAttribute("viewBox", "0 0 190 190");
    svg.style.visibility = "visible";
    const t0 = performance.now(), ms = S.pretend ? 170 : 420;
    return new Promise((done) => {
      const step = () => {
        const q = Math.min(1, (performance.now() - t0) / ms), e = q * q * (3 - 2 * q), now = {};
        for (const d of DIMS) now[d.key] = from[d.key] + (shape[d.key] - from[d.key]) * e;
        const d = pathOf("a", now, 95 - (widthOf("a", now) * k) / 2, 140, k);
        svg.innerHTML = `<path d="${d}" fill="none" stroke="${COLORS.blue}" stroke-width="1.6"/>`;
        if (q < 1) requestAnimationFrame(step);
        else { S.last = shape; done(); }
      };
      step();
    });
  }

  // Shows one sentence. Resolves to {ms, chars, truth}, or null if it can't count.
  async function ask(shape, { reveal, truth = Math.random() < 0.5 } = {}) {
    const mine = S, s = draw(truth), el = $("sentence");
    el.textContent = "";
    if (reveal) await morphTo(shape);
    await wait(S.pretend ? 40 : reveal ? 120 : 500);
    $("morph").style.visibility = "hidden";
    if (S !== mine) return null;
    dress(el, shape, S.px);
    let hidden = document.hidden;
    const onHide = () => (hidden = true);
    document.addEventListener("visibilitychange", onHide);
    el.textContent = s.text;
    const shown = await painted();
    const got = new Promise((r) => (answer = r));
    let ms, says;
    if (S.pretend) {
      const p = pretendReader(shape, s);
      await wait(p.ms / 11);
      ({ ms, says } = p);
      press(says, 0);
    } else {
      const a = await got;
      ms = a.stamp - shown;
      says = a.says;
    }
    document.removeEventListener("visibilitychange", onHide);
    el.textContent = "";
    if (S !== mine) return null;
    S.shown++;
    if (says !== s.truth) {
      S.wrong++;
      $("oops").textContent = s.truth ? "That one was true." : "That one was false.";
      await wait(S.pretend ? 250 : 900);
      $("oops").textContent = "";
      return null;
    }
    return ms > 300 && ms < 12000 && !hidden ? { ms, chars: s.text.length, truth: s.truth } : null;
  }

  // A made-up reader, so people can see the page work without three minutes
  // of reading. It has a favourite shape and is noisy, like a person.
  const FAVOURITE = fromShape({ wght: 760, wdth: 138, YTLC: 562, space: 0.05 });
  function pretendReader(shape, s) {
    const u = fromShape(shape), gauss = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
    const far = u.reduce((a, v, i) => a + (v - FAVOURITE[i]) ** 2, 0);
    return { ms: 1650 * (s.text.length / 33) ** 0.6 * Math.exp(0.9 * far + 0.18 * gauss), says: Math.random() < 0.03 ? !s.truth : s.truth };
  }

  function tape(done, total, color) {
    const svg = $("tape"), W = svg.clientWidth || innerWidth, step = W / total;
    let out = `<rect width="${W}" height="34" fill="#fff"/><rect width="${(done * step).toFixed(1)}" height="34" fill="${color}"/>`;
    for (let i = 1; i < total; i++) {
      const five = i % 5 === 0, x = (i * step).toFixed(1), ink = i <= done ? "#fff" : COLORS.ink;
      out += `<path d="M${x} 0V${five ? 15 : 9}" stroke="${ink}" stroke-width="1.2"/>`;
      if (five) out += `<text x="${x}" y="29" text-anchor="middle" font-size="13" fill="${ink}">${i}</text>`;
    }
    svg.innerHTML = out + `<path d="M0 34H${W}" stroke="${COLORS.ink}" stroke-width="1.5"/>`;
  }

  async function practise() {
    $("stage").textContent = "Practice";
    for (let i = 0; i < PRACTICE; i++) {
      tape(i, PRACTICE, COLORS.green);
      await ask(toShape(PLAIN), { truth: i % 2 === 0 });
    }
  }

  async function tune(count) {
    const mine = S;
    $("stage").textContent = "Fitting your letters";
    for (let i = 0; i < count && S === mine;) {
      tape(i, count, COLORS.blue);
      const u = S.tuner.next(), shape = toShape(u);
      const r = await ask(shape, { reveal: true });
      if (S !== mine) return;
      if (!r) { if (S.shown > 4 * (S.tried.length + 12)) return; continue; }
      S.tuner.add(u, r.chars, r.ms, r.truth);
      S.tried.push({ shape, time: Math.log(r.ms) - 0.6 * Math.log(r.chars / 33) });
      i++;
    }
    if (S === mine) S.best = S.tuner.best();
  }

  async function runRace(count) {
    const mine = S, shapes = { mine: toShape(S.best), plain: toShape(PLAIN) };
    $("stage").textContent = "Blind race: your font or the plain one?";
    for (let i = 0; i < count && S === mine; i++) {
      const pair = {}, order = shuffle(["mine", "plain"]), truth = Math.random() < 0.5;
      for (const [k, who] of order.entries()) {
        for (let tries = 0; !pair[who]; tries++) {
          tape(i * 2 + k, count * 2, COLORS.red);
          pair[who] = await ask(shapes[who], { truth });
          if (S !== mine) return;
          if (tries > 8) return;
        }
      }
      S.pairs.push(pair);
    }
  }

  async function start(px, pretend) {
    S = newFitting(px, pretend);
    const mine = S;
    document.body.classList.toggle("pretend", !!pretend);
    view("trial");
    if (!pretend) await practise();
    await tune(FIRST_FIT);
    if (S === mine) await runRace(PAIRS);
    if (S === mine) await finish();
  }

  // ---------- result ----------
  const familyOf = (name) => {
    const clean = [...(name || "").normalize("NFC")].filter((c) => base.cmap.has(c.codePointAt(0)) && !/[<>"\\]/.test(c)).join("").trim().slice(0, 16);
    return clean ? clean + " Sans" : "Your Sans";
  };
  let worn, wornFace;
  async function wear(shape) {
    const face = new FontFace("Mine", base.cut(shape, shape.space, "Mine").buffer);
    await face.load();
    if (wornFace) document.fonts.delete(wornFace);
    document.fonts.add(face);
    wornFace = face;
    worn = shape;
    $("result").classList.add("mine");
  }

  function drawBig(shape) {
    const k = 520 / base.upem, w = widthOf("a", shape) * k, pw = widthOf("a", toShape(PLAIN)) * k;
    const W = 460, X = 250, y = 395, xh = shape.YTLC * 0.001 * base.upem * k;
    const plain = toShape(PLAIN);
    const font = 'font-family="Mine" font-size="16"';
    $("big").setAttribute("viewBox", `0 0 ${W} 470`);
    $("big").innerHTML = `
      <path d="${pathOf("a", shape, X - w / 2, y, k)}" fill="${COLORS.ink}"/>
      <path d="${pathOf("a", plain, X - pw / 2, y, k)}" fill="none" stroke="${COLORS.red}" stroke-width="2.5" stroke-dasharray="9 6"/>
      <g stroke="${COLORS.blue}" stroke-width="1.5" fill="none">
        <path d="M10 ${y}H${W}M10 ${y - xh}H${W}" stroke-width="1"/>
        <path d="M24 ${y - 2}V${y - xh + 2}M19 ${y - 10}L24 ${y - 2}L29 ${y - 10}M19 ${y - xh + 10}L24 ${y - xh + 2}L29 ${y - xh + 10}"/>
      </g>
      <text ${font} fill="${COLORS.blue}" x="36" y="${y - xh / 2}">x-height</text>
      <text ${font} fill="${COLORS.ink}" x="10" y="442">Solid: ${S && S.best ? "yours" : "this font"}</text>
      <text ${font} fill="${COLORS.red}" x="${W}" y="442" text-anchor="end">Dashed: plain</text>`;
  }

  function drawMeasures(shape) {
    const u = fromShape(shape), show = { wght: (v) => v.toFixed(0), wdth: (v) => v.toFixed(0) + "%", YTLC: (v) => (v / 10).toFixed(0) + "%", space: (v) => (v >= 0 ? "+" : "−") + Math.abs(v * 100).toFixed(0) + "%" };
    $("measures").innerHTML = DIMS.map((d, i) => {
      const r = S && S.best ? S.tuner.range(u, i) : null, x = (v) => (2 + 96 * v).toFixed(1) + "%";
      return `<dt>${d.name}</dt><dd><svg aria-hidden="true">
        <line x1="2%" x2="98%" y1="11" y2="11" stroke="#b9c2c8" stroke-width="1.5"/>
        ${r ? `<line x1="${x(r[0])}" x2="${x(r[1])}" y1="11" y2="11" stroke="${COLORS.blue}" stroke-width="7" opacity=".32"/>` : ""}
        <line x1="${x(PLAIN[i])}" x2="${x(PLAIN[i])}" y1="3" y2="19" stroke="${COLORS.red}" stroke-width="2.5" stroke-dasharray="4 2"/>
        <circle cx="${x(u[i])}" cy="11" r="6.5" fill="${COLORS.ink}"/></svg></dd><dd class="val">${show[d.key](shape[d.key])}</dd>`;
    }).join("");
    $("measureNote").textContent = S && S.best
      ? "Dot: yours. Red dashes: plain. The blue band is where the best spot could still be, going by your answers. Wide bands mean it isn't sure."
      : "Dot: this font. Red dashes: plain.";
  }

  function drawRace() {
    const r = race(S.pairs), n = S.pairs.length, abs = Math.abs(r.faster), dir = r.faster >= 0 ? "faster" : "slower";
    S.race = r;
    $("verdict").textContent = r.verdict === "won" ? `Your font won, ${abs.toFixed(0)}% faster` : r.verdict === "lost" ? "Your font lost to the plain one" : "Too close to call";
    const mean = (who) => Math.exp(S.pairs.reduce((s, p) => s + Math.log(p[who].ms) - 0.6 * Math.log(p[who].chars / 33), 0) / n) / 1000;
    const m = mean("mine"), p = mean("plain"), top = Math.max(m, p);
    $("bars").innerHTML = [["Yours", m, COLORS.ink], ["Plain", p, COLORS.red]].map(([t, v, c]) =>
      `<div class="bar"><span>${t}</span><div style="background:${c};width:${((100 * v) / top).toFixed(1)}%">${v.toFixed(2)} s</div></div>`).join("");
    const give = Math.max(r.high - r.faster, r.faster - r.low);
    let text = `${n} pairs of sentences, in an order you weren't told. Yours read ${abs.toFixed(0)}% ${dir}, give or take ${give.toFixed(0)}%.`;
    if (r.verdict === "close") text += " So this could be luck. That's the usual result after a few minutes of reading.";
    if (r.verdict === "lost") text += " The AI guessed wrong about you. Plain it is, or keep tuning.";
    if (S.wrong > 0.2 * S.shown) text += ` You got ${S.wrong} of ${S.shown} wrong, so read a little slower for a better fit.`;
    $("racetext").textContent = text;
    $("more").hidden = n >= 30;
  }

  function drawTried() {
    $("tried").innerHTML = "";
    for (const t of [...S.tried].sort((a, b) => a.time - b.time)) {
      const el = document.createElement("span");
      el.textContent = "a";
      el.style.fontVariationSettings = css(t.shape);
      el.title = Math.exp(t.time - Math.log(1000)).toFixed(2) + " s";
      $("tried").append(el);
    }
  }

  function setName() {
    const f = familyOf($("name").value);
    $("fontname").textContent = f;
    document.title = f + " · Fit to Print";
  }

  async function finish() {
    const shape = toShape(S.best);
    await wear(shape);
    const raced = S.pairs.length >= PAIRS;
    view("result");
    $("whose").textContent = S.pretend ? "Fitted to a pretend reader" : "Fitted to you";
    $("own").hidden = !S.pretend;
    $("take").hidden = $("nameit").hidden = !!S.pretend;
    $("name").value = S.pretend ? "Robo" : S.name || "";
    $("racebox").hidden = !raced;
    $("triedbox").hidden = false;
    setName();
    drawBig(shape);
    drawMeasures(shape);
    if (raced) drawRace();
    drawTried();
  }

  // Someone opened a link to a finished font.
  async function openShared() {
    const v = (params.get("f") || "").split("_").map(Number);
    if (v.length !== 4 || v.some((x) => !Number.isFinite(x))) return false;
    const shape = {};
    DIMS.forEach((d, i) => (shape[d.key] = Math.min(d.max, Math.max(d.min, v[i]))));
    await wear(shape);
    const who = familyOf(params.get("n"));
    $("name").value = who === "Your Sans" ? "" : who.replace(/ Sans$/, "");
    setName();
    if (who === "Your Sans") $("fontname").textContent = "Somebody Sans";
    $("whose").textContent = "Fitted to how " + (who === "Your Sans" ? "a friend" : who.replace(/ Sans$/, "")) + " reads";
    for (const id of ["take", "nameit", "racebox", "triedbox"]) $(id).hidden = true;
    $("wearMine").textContent = "This font";
    drawBig(shape);
    drawMeasures(shape);
    view("result");
    return true;
  }

  // ---------- taking it home ----------
  function save(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function toast(text) {
    $("toast").textContent = text;
    $("toast").classList.add("on");
    clearTimeout(toast.t);
    toast.t = setTimeout(() => $("toast").classList.remove("on"), 2200);
  }
  const fileOf = (f) => f.normalize("NFD").replace(/[^A-Za-z0-9]+/g, (m) => (/\s/.test(m) ? "-" : "")) || "Fit-to-Print";
  function downloadFont() {
    const f = $("fontname").textContent;
    save(new Blob([base.cut(worn, worn.space, f)], { type: "font/ttf" }), fileOf(f) + ".ttf");
    toast("Open the file to install it");
  }
  function linkNow() {
    const n = $("name").value.trim(), f = DIMS.map((d) => +worn[d.key].toFixed(d.key === "space" ? 3 : 0)).join("_");
    return location.href.split("#")[0] + "#f=" + f + (n ? "&n=" + encodeURIComponent(n) : "");
  }

  function picture() {
    const c = document.createElement("canvas"), g = c.getContext("2d"), W = (c.width = 1200), H = (c.height = 675);
    g.fillStyle = "#f4f7f8";
    g.fillRect(0, 0, W, H);
    const k = 620 / base.upem, plain = toShape(PLAIN), cx = 950;
    const wide = widthOf("a", worn) * k;
    g.beginPath(); trace("a", worn, g, cx - wide / 2, 500, k); g.fillStyle = COLORS.ink; g.fill();
    g.beginPath(); trace("a", plain, g, cx - (widthOf("a", plain) * k) / 2, 500, k);
    g.strokeStyle = COLORS.red; g.lineWidth = 4; g.setLineDash([14, 9]); g.stroke(); g.setLineDash([]);
    g.textBaseline = "alphabetic";
    const name = $("fontname").textContent;
    g.fillStyle = COLORS.ink;
    const fit = (text, size, max) => { do { g.font = `${size}px Mine`; size -= 2; } while (g.measureText(text).width > max && size > 14); };
    fit(name, 124, 660);
    g.fillText(name, 60, 215);
    const vals = [["Weight", worn.wght.toFixed(0)], ["Width", worn.wdth.toFixed(0) + "%"], ["x-height", (worn.YTLC / 10).toFixed(0) + "%"], ["Spacing", (worn.space >= 0 ? "+" : "−") + Math.abs(worn.space * 100).toFixed(0) + "%"]];
    vals.forEach(([a, b], i) => { g.font = "30px Mine"; g.fillText(a, 62, 300 + i * 46); g.fillText(b, 262, 300 + i * 46); });
    g.fillStyle = COLORS.red;
    fit("Dashed: the plain font it started from", 26, 600);
    g.fillText("Dashed: the plain font it started from", 62, 512);
    g.fillStyle = COLORS.ink;
    const line = S && S.pretend ? "A font fitted to a pretend reader." : "A font fitted to how I read.";
    fit(line + " ayazai.github.io/fit-to-print", 30, 1080);
    g.fillText(line + " ayazai.github.io/fit-to-print", 62, 615);
    return c;
  }

  // ---------- wiring ----------
  $("begin").onclick = () => { view("size"); sizeNow(); };
  const sizeNow = () => dress($("sizeSample"), toShape(PLAIN), +$("sizeRange").value);
  $("sizeRange").oninput = sizeNow;
  $("go").onclick = () => start(+$("sizeRange").value, false);
  $("pretend").onclick = () => start(innerWidth < 600 ? 19 : 44, true);
  $("fitme").onclick = () => {
    S = null;
    history.replaceState(null, "", location.pathname + location.search);
    document.body.classList.remove("pretend");
    $("wearMine").textContent = "Yours";
    view("size");
    sizeNow();
  };
  const again = async (job) => { const mine = S; view("trial"); await job(); if (S === mine) await finish(); };
  $("more").onclick = () => again(() => runRace(PAIRS));
  // New letters need a new race, against fresh sentences.
  $("tune").onclick = () => again(async () => { await tune(MORE_FIT); S.pairs = []; await runRace(PAIRS); });
  for (const [id, says] of [["yes", true], ["no", false]]) {
    $(id).addEventListener("pointerdown", (e) => { e.preventDefault(); if (!S?.pretend) press(says, e.timeStamp); });
    // Keyboard and screen reader clicks have no pointer before them.
    $(id).addEventListener("click", (e) => { if (e.detail === 0 && !S?.pretend) press(says, e.timeStamp); });
  }
  addEventListener("keydown", (e) => {
    if (document.body.dataset.view !== "trial" || S?.pretend || e.repeat) return;
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); press(e.key === "ArrowRight", e.timeStamp); }
  });
  $("name").oninput = () => { if (S) S.name = $("name").value; setName(); };
  $("download").onclick = $("download2").onclick = downloadFont;
  $("picture").onclick = () => picture().toBlob((b) => save(b, fileOf($("fontname").textContent) + ".png"));
  $("link").onclick = async () => {
    try { await navigator.clipboard.writeText(linkNow()); toast("Link copied"); }
    catch { prompt("Copy this link", linkNow()); }
  };
  $("wearMine").onclick = $("wearPlain").onclick = (e) => {
    const plain = e.target.id === "wearPlain";
    $("try").classList.toggle("isplain", plain);
    $("wearPlain").setAttribute("aria-pressed", plain);
    $("wearMine").setAttribute("aria-pressed", !plain);
  };

  async function boot() {
    const bytes = Uint8Array.from(atob(window.FONT_GZ), (c) => c.charCodeAt(0));
    const buf = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
    base = new window.Font(buf);
    const face = new FontFace("Base", buf, { weight: "100 1000", stretch: "50% 151%" });
    document.fonts.add(await face.load());
    if (!(await openShared())) view("intro");
    document.body.classList.add("ready");
  }
  addEventListener("hashchange", () => location.reload());
  boot();
  window.FTP = { get S() { return S; }, picture, linkNow, drawSheet, get base() { return base; }, get worn() { return worn; } };
})();
