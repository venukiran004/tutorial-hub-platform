// node .build/genai/stats.js [course]: one line per lesson with what it contains
const fs = require("fs"), path = require("path");
const course = process.argv[2] || "genai", dir = `courses/${course}/lessons`;
global.window = global; const L = [];
global.EC = { receiveLesson: x => L.push(x) };
const walk = d => fs.readdirSync(d).forEach(f => { const p = path.join(d, f); fs.statSync(p).isDirectory() ? walk(p) : p.endsWith(".js") && eval(fs.readFileSync(p, "utf8")); });
walk(dir);
const words = o => JSON.stringify(o).split(/\s+/).length;
const all = b => { const r = []; const go = x => { if (Array.isArray(x)) x.forEach(go); else if (x && typeof x === "object") { if (x.t) r.push(x); Object.values(x).forEach(go); } }; go(b); return r; };
const key = id => id.replace(/^[a-z]+/, "").split(".").map(Number);
L.sort((a, b) => { const x = key(a.id), y = key(b.id); return x[0] - y[0] || x[1] - y[1]; });
console.log("id     words code out  diag  kinds                        iq  quiz ex  drills");
for (const l of L) {
  const bs = all(l.blocks), c = bs.filter(b => b.t === "code"), d = bs.filter(b => b.t === "diagram");
  const kinds = [...new Set(d.map(b => b.kind))].join(",");
  console.log(l.id.padEnd(6), String(words(l)).padStart(5), String(c.length).padStart(4), String(c.filter(b => b.out).length).padStart(3), String(d.length).padStart(4), " ", kinds.padEnd(28).slice(0, 28), String((l.interview && l.interview.questions || []).length).padStart(3), String((l.quiz && l.quiz.questions || []).length).padStart(4), bs.some(b => b.t === "exercise") ? " y" : " -", String(bs.filter(b => b.t === "drill").length).padStart(4));
}
