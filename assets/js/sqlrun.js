/* ============================================================================
   SQLRUN — run the SQL course's queries in the browser, on real PostgreSQL
   ----------------------------------------------------------------------------
   Progressive enhancement for the SQL course only. Every SQL code block gets
   a Run button that opens an editable copy of the query; every exercise gets
   a "Try it" pad that compares the learner's result with the reference
   solution's, row by row.

   The engine is PGlite (PostgreSQL compiled to WebAssembly), loaded from
   jsDelivr the first time a learner presses Run — nothing is downloaded by a
   reader who never does. One database per page, preloaded with the shop
   dataset (EC.sqlDataset, courses/sql/shop.js); changes persist on the page
   until "Reset data".

   Without a network the page loses nothing: the result tables in the lesson
   were produced by running the same queries on PostgreSQL.

   A code block opts out with `run: false` in the lesson (rendered as
   data-run="0"): used for other engines' syntax, plan output and fragments.
   ========================================================================= */
(function () {
  "use strict";
  var EC = window.EC = window.EC || {};
  var VERSION = "0.6.3";
  var CDN = "https://cdn.jsdelivr.net/npm/@electric-sql/pglite@" + VERSION + "/dist/index.js";
  var MAX_ROWS = 200;

  /* ------------------------------------------------------------ engine -- */
  var dbPromise = null;
  function getDb() {
    if (!dbPromise) {
      dbPromise = import(CDN)
        .then(function (m) { return m.PGlite.create(); })
        .then(function (db) {
          return db.exec(EC.sqlDataset || "").then(function () { return db; });
        })
        .catch(function (e) { dbPromise = null; throw e; });
    }
    return dbPromise;
  }
  function resetDb() {
    var old = dbPromise;
    dbPromise = null;
    return (old ? old.then(function (db) { return db.close(); }).catch(function () {}) : Promise.resolve())
      .then(getDb);
  }

  // Values come back as PostgreSQL's own text, so the tables look like psql's
  // and like the lessons, not like JavaScript's Date and boolean printing.
  var TEXT = function (v) { return v; };
  var PARSERS = {
    16: function (v) { return v === "t" ? "true" : v === "f" ? "false" : v; },
    20: TEXT, 700: TEXT, 701: TEXT, 1700: TEXT,
    1082: TEXT, 1083: TEXT, 1114: TEXT, 1184: TEXT, 1186: TEXT, 1266: TEXT,
    114: TEXT, 3802: TEXT, 2950: TEXT,
    1000: TEXT, 1005: TEXT, 1007: TEXT, 1009: TEXT, 1015: TEXT, 1016: TEXT, 1021: TEXT, 1022: TEXT,
    1182: TEXT, 1115: TEXT, 1185: TEXT, 1231: TEXT, 199: TEXT, 3807: TEXT
  };

  /* ---------------------------------------------------- statement split -- */
  // Split on ; outside quotes, identifiers, comments and dollar-quoted bodies,
  // so a CREATE FUNCTION ... $$ ... ; ... $$ stays one statement.
  function split(sql) {
    var out = [], start = 0, i = 0, n = sql.length;
    while (i < n) {
      var c = sql[i], d = sql[i + 1];
      if (c === "-" && d === "-") { var e = sql.indexOf("\n", i); i = e < 0 ? n : e; continue; }
      if (c === "/" && d === "*") { var e2 = sql.indexOf("*/", i + 2); i = e2 < 0 ? n : e2 + 2; continue; }
      if (c === "'" || c === '"') {
        var q = c; i++;
        while (i < n) { if (sql[i] === q) { if (sql[i + 1] === q) { i += 2; continue; } break; } i++; }
        i++; continue;
      }
      if (c === "$") {
        var m = /^\$[A-Za-z_]*\$/.exec(sql.slice(i));
        if (m) { var close = sql.indexOf(m[0], i + m[0].length); i = close < 0 ? n : close + m[0].length; continue; }
      }
      if (c === ";") { out.push(sql.slice(start, i)); start = i + 1; }
      i++;
    }
    out.push(sql.slice(start));
    return out.map(function (s) { return s; }).filter(function (s) { return stripComments(s).trim(); });
  }
  function stripComments(s) {
    return s.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
  }
  function isQuery(s) {
    var t = stripComments(s).trim().toUpperCase();
    return /^(SELECT|WITH|VALUES|TABLE)\b/.test(t) && !/\b(INSERT|UPDATE|DELETE|MERGE)\b/.test(t.replace(/'[^']*'/g, ""));
  }
  function ordered(s) {
    // Ordered comparison only when the outermost query ends with an ORDER BY.
    var t = stripComments(s).replace(/'[^']*'/g, "''"), depth = 0, last = -1;
    for (var i = 0; i < t.length; i++) {
      if (t[i] === "(") depth++;
      else if (t[i] === ")") depth--;
      else if (depth === 0 && /^order\s+by\b/i.test(t.slice(i, i + 12))) last = i;
    }
    return last >= 0;
  }

  /* ----------------------------------------------------------- running -- */
  function runAll(db, sql) {
    var stmts = split(sql), results = [];
    var chain = Promise.resolve();
    stmts.forEach(function (s, k) {
      chain = chain.then(function () {
        // Keep going after an error, as psql does by default: a block that shows
        // four errors shows all four. Inside BEGIN … the transaction is aborted
        // and PostgreSQL itself refuses the rest, which is the lesson.
        var t0 = performance.now();
        return db.query(s, [], { rowMode: "array", parsers: PARSERS }).then(function (r) {
          results.push({ k: k + 1, sql: s, fields: (r.fields || []).map(function (f) { return f.name; }),
                         rows: r.rows || [], affected: r.affectedRows, ms: performance.now() - t0 });
        }, function (err) {
          results.push({ k: k + 1, sql: s, error: err, ms: performance.now() - t0 });
        });
      });
    });
    return chain.then(function () { return { results: results, total: stmts.length }; });
  }

  /* --------------------------------------------------------- rendering -- */
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function cell(v) {
    if (v === null || v === undefined) return '<td class="sr-null">NULL</td>';
    if (typeof v === "object") v = JSON.stringify(v);
    var s = String(v);
    var num = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s);
    return "<td" + (num ? ' class="sr-num"' : "") + ">" + esc(s) + "</td>";
  }
  function table(fields, rows) {
    var shown = rows.slice(0, MAX_ROWS);
    return '<div class="sr-tablewrap"><table class="sr-table"><thead><tr>' +
      fields.map(function (f) { return "<th>" + esc(f) + "</th>"; }).join("") + "</tr></thead><tbody>" +
      shown.map(function (r) { return "<tr>" + r.map(cell).join("") + "</tr>"; }).join("") +
      "</tbody></table></div>" +
      (rows.length > MAX_ROWS ? '<p class="sr-more">… and ' + (rows.length - MAX_ROWS) + " more rows</p>" : "");
  }
  function verb(sql) {
    var m = /^\s*([A-Za-z]+)(\s+[A-Za-z]+)?/.exec(stripComments(sql));
    if (!m) return "OK";
    var w = m[1].toUpperCase(), w2 = (m[2] || "").trim().toUpperCase();
    return ["CREATE", "DROP", "ALTER"].indexOf(w) >= 0 && w2 ? w + " " + w2 : w;
  }
  function hint(msg) {
    var m = String(msg || "");
    if (/aggregate functions are not allowed in WHERE/i.test(m))
      return "WHERE runs before groups exist. Filter on an aggregate in HAVING (lesson 1.1).";
    if (/window functions are not allowed in (WHERE|HAVING)/i.test(m))
      return "Window functions are computed after WHERE and HAVING. Compute it in a subquery or CTE, then filter outside (lesson 3.1).";
    if (/must appear in the GROUP BY clause/i.test(m))
      return "Every selected column must be grouped or aggregated: add it to GROUP BY, or wrap it in an aggregate (lesson 2.4).";
    if (/column "([^"]+)" does not exist/i.test(m))
      return "Check the spelling and the table alias. An alias defined in SELECT is not visible in WHERE or GROUP BY (lesson 1.1). The shop's columns are listed in lesson 1.1.";
    if (/relation "([^"]+)" does not exist/i.test(m))
      return "That table is not in this page's database. The shop has customers, orders, order_items, products, events and employees; a block that builds its own table must be run first. Reset data restores the shop.";
    if (/division by zero/i.test(m)) return "Guard the denominator with NULLIF(x, 0) (lesson 1.2).";
    if (/more than one row returned by a subquery/i.test(m))
      return "A scalar subquery must return one row. Aggregate it, add a condition, or use IN / EXISTS (lesson 4.1).";
    if (/syntax error/i.test(m))
      return "If the block's comments name another engine (DuckDB, MySQL, SQL Server, SQLite), this line is that engine's syntax; PostgreSQL rejects it.";
    if (/duplicate key value/i.test(m)) return "A unique constraint refused the row. Reset data if an earlier run already inserted it.";
    if (/already exists/i.test(m)) return "The object was created by an earlier run on this page. Reset data, or add IF NOT EXISTS.";
    return "";
  }
  function errorBox(r) {
    var e = r.error || {}, msg = e.message || String(e), pos = Number(e.position || 0);
    var where = "";
    if (pos > 0) {
      var src = r.sql, before = src.slice(0, pos - 1), line = before.split("\n").length;
      var lineText = src.split("\n")[line - 1] || "", col = before.length - before.lastIndexOf("\n") - 1;
      where = '<pre class="sr-caret">' + esc(lineText) + "\n" + new Array(Math.max(0, col) + 1).join(" ") + "^</pre>";
    }
    var h = hint(msg);
    return '<div class="sr-error"><div class="sr-error-h">ERROR in statement ' + r.k + "</div>" +
      '<div class="sr-error-msg">' + esc(msg) + "</div>" + where +
      (h ? '<div class="sr-error-hint">' + esc(h) + "</div>" : "") + "</div>";
  }
  function renderResults(out) {
    var html = out.results.map(function (r) {
      if (r.error) return errorBox(r);
      var meta = '<div class="sr-meta"><span>Statement ' + r.k + "</span>";
      if (r.fields.length) meta += "<span>" + r.rows.length + (r.rows.length === 1 ? " row" : " rows") + "</span>";
      else meta += "<span>" + esc(verb(r.sql)) + (r.affected != null && /INSERT|UPDATE|DELETE|MERGE/.test(verb(r.sql)) ? " · " + r.affected + " affected" : "") + "</span>";
      meta += "<span>" + r.ms.toFixed(1) + " ms</span></div>";
      return '<div class="sr-result">' + meta + (r.fields.length ? table(r.fields, r.rows) : "") + "</div>";
    }).join("");
    return html || '<p class="sr-more">Nothing to run.</p>';
  }

  /* ----------------------------------------------------------- the pad -- */
  var LOADING = "Starting PostgreSQL in your browser — the first run downloads the engine, about 5 MB, once.";
  var OFFLINE = "Could not load the in-browser database (offline, or the CDN is blocked). Nothing is lost: every result table in this lesson was produced by running its query.";

  function autosize(ta) { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight + 2, 560) + "px"; }

  function makePad(initial, opts) {
    opts = opts || {};
    var pad = document.createElement("div");
    pad.className = "sqlpad" + (opts.exercise ? " sqlpad-ex" : "");
    pad.innerHTML =
      (opts.exercise ? '<div class="sqlpad-h">Try it here <span>PostgreSQL in your browser, preloaded with the shop</span></div>' : "") +
      '<textarea class="sqlpad-ta" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="SQL editor"></textarea>' +
      '<div class="sqlpad-bar">' +
      '<button type="button" class="sqlpad-run">Run <kbd>Ctrl</kbd><kbd>Enter</kbd></button>' +
      (opts.check ? '<label class="sqlpad-pick">Check against <select></select></label><button type="button" class="sqlpad-check">Check</button>' : "") +
      '<button type="button" class="sqlpad-reset">Reset query</button>' +
      '<button type="button" class="sqlpad-resetdb" title="Drop everything this page created and reload the shop">Reset data</button>' +
      '<span class="sqlpad-status" role="status"></span></div>' +
      '<div class="sqlpad-out" aria-live="polite"></div>';
    var ta = pad.querySelector("textarea"), out = pad.querySelector(".sqlpad-out"), status = pad.querySelector(".sqlpad-status");
    ta.value = initial;
    ta.placeholder = opts.placeholder || "";
    setTimeout(function () { autosize(ta); }, 0);
    ta.addEventListener("input", function () { autosize(ta); });
    ta.addEventListener("keydown", function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") { e.preventDefault(); run(); }
      if (e.key === "Tab" && !e.shiftKey) {                // indent instead of leaving the editor
        e.preventDefault();
        var s = ta.selectionStart; ta.setRangeText("  ", s, ta.selectionEnd, "end");
      }
    });

    function busy(on, text) {
      pad.classList.toggle("is-busy", on);
      status.textContent = text || "";
    }
    function withDb(fn) {
      busy(true, dbPromise ? "Running…" : LOADING);
      return getDb().then(function (db) { busy(true, "Running…"); return fn(db); })
        .catch(function (e) { out.innerHTML = '<div class="sr-error"><div class="sr-error-msg">' + esc(OFFLINE) + "</div></div>"; console.warn(e); })
        .then(function () { busy(false); });
    }
    function run() {
      return withDb(function (db) {
        return runAll(db, ta.value).then(function (res) { out.innerHTML = renderResults(res); });
      });
    }
    pad.querySelector(".sqlpad-run").addEventListener("click", run);
    pad.querySelector(".sqlpad-reset").addEventListener("click", function () { ta.value = initial; autosize(ta); out.innerHTML = ""; });
    pad.querySelector(".sqlpad-resetdb").addEventListener("click", function () {
      busy(true, "Reloading the shop…");
      resetDb().then(function () { out.innerHTML = '<p class="sr-more">Data reset: the six shop tables, exactly as lesson 1.1 prints them.</p>'; },
                     function () { out.innerHTML = '<div class="sr-error"><div class="sr-error-msg">' + esc(OFFLINE) + "</div></div>"; })
        .then(function () { busy(false); });
    });
    if (opts.check) wireCheck(pad, ta, out, opts.check, withDb);
    return pad;
  }

  /* ------------------------------------------------- exercise checking -- */
  function key(row) { return JSON.stringify(row.map(function (v) { return v === null || v === undefined ? null : String(v); })); }
  function compare(mine, ref, isOrdered) {
    if (mine.fields.length !== ref.fields.length)
      return { ok: false, why: "Your result has " + mine.fields.length + " column" + (mine.fields.length === 1 ? "" : "s") +
               "; the reference has " + ref.fields.length + " (" + ref.fields.join(", ") + ")." };
    var a = mine.rows.map(key), b = ref.rows.map(key);
    if (isOrdered) {
      var same = a.length === b.length && a.every(function (x, i) { return x === b[i]; });
      if (same) return { ok: true };
    }
    var count = {}, onlyMine = [], onlyRef = [];
    b.forEach(function (x) { count[x] = (count[x] || 0) + 1; });
    a.forEach(function (x) { if (count[x]) count[x]--; else onlyMine.push(x); });
    Object.keys(count).forEach(function (x) { for (var i = 0; i < count[x]; i++) onlyRef.push(x); });
    if (!onlyMine.length && !onlyRef.length) {
      return isOrdered ? { ok: false, why: "The right rows, in a different order. The reference sorts its result: check your ORDER BY." } : { ok: true };
    }
    return { ok: false, why: "Your result has " + a.length + " row" + (a.length === 1 ? "" : "s") + "; the reference has " + b.length + ".",
             onlyMine: onlyMine.slice(0, 8).map(JSON.parse), onlyRef: onlyRef.slice(0, 8).map(JSON.parse),
             fields: ref.fields };
  }
  function wireCheck(pad, ta, out, spec, withDb) {
    var sel = pad.querySelector("select");
    spec.parts.forEach(function (p, i) {
      var o = document.createElement("option");
      o.value = String(i);
      o.textContent = spec.parts.length > 1 ? "part " + (i + 1) + ": " + p.label : "the reference result";
      sel.appendChild(o);
    });
    pad.querySelector(".sqlpad-check").addEventListener("click", function () {
      var part = spec.parts[Number(sel.value) || 0];
      withDb(function (db) {
        // The reference runs inside a transaction that is rolled back, so it
        // never changes the learner's data; earlier solution statements run
        // first, in case the part depends on them.
        var refRes;
        return db.exec("BEGIN").then(function () {
          return runAll(db, spec.setup.slice(0, part.index).join(";\n") + (part.index ? ";\n" : "") + part.sql);
        }).then(function (r) { refRes = r; return db.exec("ROLLBACK"); }, function (e) { return db.exec("ROLLBACK").then(function () { throw e; }); })
        .then(function () { return runAll(db, ta.value); })
        .then(function (mineRes) {
          var mine = mineRes.results.filter(function (r) { return !r.error && r.fields.length; }).pop();
          var ref = refRes.results[refRes.results.length - 1];
          var html = renderResults(mineRes);
          if (!ref || ref.error) { out.innerHTML = html + '<div class="sr-check bad">The reference query did not run here, so there is nothing to compare with. Compare by eye with the reference solution.</div>'; return; }
          if (mineRes.results.some(function (r) { return r.error; }) || !mine) {
            out.innerHTML = html + '<div class="sr-check bad">Run a query that returns rows, then check it.</div>'; return;
          }
          var c = compare(mine, ref, part.ordered);
          if (c.ok) {
            html += '<div class="sr-check ok">Matches the reference: ' + ref.rows.length + " row" + (ref.rows.length === 1 ? "" : "s") +
              (part.ordered ? ", in the same order" : "") + ". Column names may differ; the values are the same.</div>";
          } else {
            html += '<div class="sr-check bad"><div>' + esc(c.why) + "</div>" +
              (c.onlyRef && c.onlyRef.length ? '<div class="sr-check-sub">Rows the reference has and yours does not:</div>' + table(c.fields, c.onlyRef) : "") +
              (c.onlyMine && c.onlyMine.length ? '<div class="sr-check-sub">Rows in yours that the reference does not have:</div>' + table(c.fields, c.onlyMine) : "") +
              "</div>";
          }
          out.innerHTML = html;
        });
      });
    });
  }
  // The reference parts: the solution's queries that return rows. Statements
  // before each part are replayed first, so a part may use a temp table or a
  // view the solution created. Solutions with their own transaction control
  // are not checkable here (a nested BEGIN would break the rollback).
  function checkSpec(solutionSql) {
    var stmts = split(solutionSql);
    if (stmts.some(function (s) { return /^\s*(BEGIN|COMMIT|ROLLBACK|START\s+TRANSACTION|SAVEPOINT)\b/i.test(stripComments(s)); })) return null;
    var parts = [];
    stmts.forEach(function (s, i) {
      if (isQuery(s)) {
        var label = stripComments(s).replace(/\s+/g, " ").trim().slice(0, 64);
        parts.push({ sql: s, index: i, ordered: ordered(s), label: label + (label.length >= 64 ? "…" : "") });
      }
    });
    return parts.length ? { parts: parts, setup: stmts } : null;
  }

  /* ------------------------------------------------------------ mount -- */
  function mountCode(cb) {
    if (cb.dataset.sqlrun || cb.dataset.run === "0") return;
    var lang = cb.querySelector(".cb-lang"), code = cb.querySelector("code[data-raw]"), head = cb.querySelector(".cb-head");
    if (!lang || !code || !head || lang.textContent.trim().toLowerCase() !== "sql") return;
    if (cb.closest(".solution") || cb.closest(".ex-body") || cb.closest(".iv-a")) return;   // exercises get their own pad
    cb.dataset.sqlrun = "1";
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "cb-run";
    btn.setAttribute("aria-expanded", "false");
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14l11-7z" fill="currentColor"/></svg><span>Run</span>';
    head.insertBefore(btn, head.querySelector(".cb-copy"));
    var pad = null;
    btn.addEventListener("click", function () {
      if (!pad) {
        pad = makePad(code.getAttribute("data-raw"));
        cb.parentNode.insertBefore(pad, cb.nextSibling);
        pad.querySelector(".sqlpad-run").click();
      } else {
        pad.hidden = !pad.hidden;
      }
      btn.setAttribute("aria-expanded", pad.hidden ? "false" : "true");
    });
  }
  function mountExercise(ex) {
    if (ex.dataset.sqlrun) return;
    var solCode = ex.querySelector(".solution code[data-raw]");
    var lang = ex.querySelector(".solution .cb-lang");
    if (!solCode || !lang || lang.textContent.trim().toLowerCase() !== "sql") return;
    if (ex.querySelector(".solution .codeblock[data-run='0']")) return;
    ex.dataset.sqlrun = "1";
    var spec = checkSpec(solCode.getAttribute("data-raw"));
    var pad = makePad("", { exercise: true, check: spec, placeholder: "-- Write your query here, then Run.\n-- Check compares your last result with the reference, without showing its SQL." });
    var foot = ex.querySelector(".ex-foot");
    ex.insertBefore(pad, foot);
  }
  function scan(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll(".codeblock"), mountCode);
    Array.prototype.forEach.call((root || document).querySelectorAll(".exercise"), mountExercise);
  }

  EC.sqlrun = { scan: scan, split: split, compare: compare, checkSpec: checkSpec, ordered: ordered };
  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", function () { scan(); });
    else scan();
    // Lessons render after load in some paths; mount whatever appears later.
    if (window.MutationObserver) {
      var pending = false;
      new MutationObserver(function () {
        if (pending) return;
        pending = true;
        setTimeout(function () { pending = false; scan(); }, 50);
      }).observe(document.body, { childList: true, subtree: true });
    }
  }
})();
