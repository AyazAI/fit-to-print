// node test/cut.js out.ttf wght wdth YTLC spacing : writes one font, for test/check_font.py
const fs = require("fs"), path = require("path");
const { Font } = require("../src/sfnt.js");
const b = fs.readFileSync(path.join(__dirname, "../font/base.ttf"));
const f = new Font(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const [out, wght, wdth, YTLC, sp] = process.argv.slice(2);
fs.writeFileSync(out, f.cut({ wght: +wght, wdth: +wdth, YTLC: +YTLC }, +sp, "Zoë Sans"));
