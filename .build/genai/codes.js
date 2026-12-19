// node .build/genai/codes.js genai 9.8 ...: titles, sizes, imports, output presence of code blocks
const fs = require("fs"), path = require("path");
const [course, ...ids] = process.argv.slice(2); global.window = global; const L = {};
global.EC = { receiveLesson: x => L[x.id] = x };
const walk = d => fs.readdirSync(d).forEach(f => { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") && eval(fs.readFileSync(p, "utf8")); });
walk(`courses/${course}/lessons`);
const all = b => { const r = []; const go = x => { if (Array.isArray(x)) x.forEach(go); else if (x && typeof x === "object") { if (x.t) r.push(x); Object.values(x).forEach(go); } }; go(b); return r; };
for (const id of ids.length ? ids : Object.keys(L)) for (const b of all(L[id].blocks).filter(b => b.t === "code")) {
  const imp = [...new Set((b.code.match(/^(?:from|import) [\w.]+/gm) || []).map(s => s.split(" ")[1].split(".")[0]))].join(",");
  console.log(id.padEnd(6), (b.out ? "OUT" : "   "), (b.lang||"").padEnd(7), String(b.code.split("\n").length).padStart(4), (b.title || "").slice(0, 60).padEnd(60), imp);
}
