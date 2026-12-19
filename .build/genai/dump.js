// node .build/genai/dump.js genai 9.8 ... : code blocks of the given lessons, with title, lang, code and output
const fs = require("fs"), path = require("path");
const [course, ...ids] = process.argv.slice(2); global.window = global; const L = {};
global.EC = { receiveLesson: x => L[x.id] = x };
const walk = d => fs.readdirSync(d).forEach(f => { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") && eval(fs.readFileSync(p, "utf8")); });
walk(`courses/${course}/lessons`);
const all = b => { const r = []; const go = x => { if (Array.isArray(x)) x.forEach(go); else if (x && typeof x === "object") { if (x.t) r.push(x); Object.values(x).forEach(go); } }; go(b); return r; };
for (const id of ids) for (const b of all(L[id].blocks).filter(b => b.t === "code")) {
  console.log(`\n### ${id} | ${b.lang} | ${b.title}${b.out ? " | HAS OUT" : ""}\n${b.code}${b.out ? "\n--- out ---\n" + b.out : ""}${b.caption ? "\n--- caption: " + b.caption.slice(0, 200) : ""}`);
}
