// node build.js : puts everything into one file, index.html
const fs = require("fs"), path = require("path"), zlib = require("zlib");
const read = (f) => fs.readFileSync(path.join(__dirname, f), "utf8");
const font = zlib.gzipSync(fs.readFileSync(path.join(__dirname, "font/base.ttf")), { level: 9 }).toString("base64");
const js = [`window.FONT_GZ = "${font}";`, ...["sentences", "sfnt", "fit", "page"].map((f) => read(`src/${f}.js`))].join("\n");
const html = read("src/index.src.html").replace("/*CSS*/", () => read("src/style.css")).replace("/*JS*/", () => js);
fs.writeFileSync(path.join(__dirname, "index.html"), html);
console.log("index.html", (html.length / 1024).toFixed(0), "KB");
