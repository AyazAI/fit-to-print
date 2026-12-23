// Films the pretend reader for the demo. Usage: node tools/film.js out.mp4
// Needs playwright and ffmpeg. The page's clock is stepped, so no frame is lost.
const { chromium } = require("playwright");
const { spawn } = require("child_process");
const path = require("path"), fs = require("fs");
(async () => {
  const FPS = 30, W = 1280, H = 720, out = process.argv[2] || "demo.mp4";
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5 });
  await p.addInitScript(() => { let s = 7; Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
  await p.clock.install();
  await p.goto("file://" + path.join(__dirname, "../index.html"));
  await p.waitForSelector("body.ready", { state: "attached" });
  await p.clock.pauseAt(Date.now() + 3600e3);
  const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", FPS, "-i", "-", "-vf", "scale=1920:1080", "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out]);
  let n = 0;
  const step = async (ms = 1000 / FPS) => {
    await p.clock.runFor(Math.round(ms));
    const f = await p.screenshot({ type: "jpeg", quality: 90 });
    if (!ff.stdin.write(f)) await new Promise((r) => ff.stdin.once("drain", r));
    n++;
  };
  const hold = async (s) => { for (let i = 0; i < s * FPS; i++) await step(); };
  await hold(3);
  await p.click("#pretend");
  // Slow at first so people can read a few, then quicker.
  const speed = () => p.evaluate(() => [document.body.dataset.view, FTP.S.tried.length, FTP.S.pairs.length]);
  for (;;) {
    const [view, tried] = await speed();
    if (view === "result") break;
    await step(tried < 4 ? 6 : tried < 12 ? 33 : tried < 36 ? 66 : 50);
    if (n > 1500) throw new Error("stuck");
  }
  await p.waitForTimeout(300);
  await hold(3.2);
  const scroll = async (to, s) => {
    const from = await p.evaluate(() => scrollY), k = Math.round(s * FPS);
    for (let i = 1; i <= k; i++) { const q = i / k, e = q * q * (3 - 2 * q); await p.evaluate((y) => scrollTo(0, y), from + (to - from) * e); await step(); }
  };
  const top = (id) => p.evaluate((i) => document.getElementById(i).getBoundingClientRect().top + scrollY - 40, id);
  await scroll(await top("racebox"), 0.9);
  await hold(3);
  await scroll(await top("triedbox"), 0.9);
  await hold(2.5);
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log(n, "frames", (n / FPS).toFixed(1), "s", await p.evaluate(() => JSON.stringify([FTP.worn, FTP.S.race])));
  if (process.argv[3]) fs.writeFileSync(process.argv[3], Buffer.from((await p.evaluate(() => FTP.picture().toDataURL())).split(",")[1], "base64"));
  await b.close();
})();
