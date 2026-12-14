/* ============================================================================
   TUTORIAL HUB — PRACTICE RECORD
   ----------------------------------------------------------------------------
   A drill can be marked after its answer is revealed: Solved, Shaky or
   Missed. The marks live in localStorage, per course, and feed two places:

     the lesson page   counts in the drill bar, and a "Review" filter that
                       shows only the problems marked Shaky or Missed;
     the course page   a "Your practice" panel: totals, a streak, the record
                       by level, the weakest sets and a review queue that
                       links straight to each problem.

   The mark is a self-assessment, recorded after the reader compared their
   attempt with the answer. Nothing is sent anywhere; clearing site data
   clears it. Every storage call is wrapped, so a private window or a full
   quota degrades to "nothing recorded" rather than a broken page.

   Stored shape, one key per course (th:marks:<course>):
     { v: 1,
       m: { "<lesson>#<drill n>": [mark, time, level, title] },
       days: ["2026-12-14", ...] }        days on which anything was marked
   mark is "s" (solved), "k" (shaky) or "m" (missed).
   ========================================================================= */
(function () {
  "use strict";
  if (typeof window === "undefined" || !window.EC) return;
  var EC = window.EC;
  var V = 1, PREFIX = "th:marks:";
  var NAMES = { s: "Solved", k: "Shaky", m: "Missed" };
  var LEVELS = ["beginner", "intermediate", "advanced", "expert"];

  function empty() { return { v: V, m: {}, days: [] }; }

  function load(course) {
    var raw;
    try { raw = localStorage.getItem(PREFIX + course); } catch (e) { return empty(); }
    if (!raw) return empty();
    try {
      var d = JSON.parse(raw);
      if (!d || d.v !== V || typeof d.m !== "object") return empty();
      if (!Array.isArray(d.days)) d.days = [];
      return d;
    } catch (e) { return empty(); }
  }

  function save(course, st) {
    try { localStorage.setItem(PREFIX + course, JSON.stringify(st)); return true; }
    catch (e) { return false; }
  }

  function today() {
    var d = new Date();
    return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
  }

  /* Consecutive days with at least one mark, ending today or yesterday: a
     streak is not broken until a whole day has passed without practice. */
  function streak(days) {
    var set = {};
    days.forEach(function (d) { set[d] = 1; });
    var d = new Date(), n = 0;
    function key(x) {
      return x.getFullYear() + "-" + ("0" + (x.getMonth() + 1)).slice(-2) + "-" + ("0" + x.getDate()).slice(-2);
    }
    if (!set[key(d)]) d.setDate(d.getDate() - 1);
    while (set[key(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  EC.marks = {
    load: load,
    set: function (course, key, mark, level, title) {
      var st = load(course);
      if (mark) st.m[key] = [mark, Date.now(), level || "", (title || "").slice(0, 90)];
      else delete st.m[key];
      var t = today();
      if (mark && st.days[st.days.length - 1] !== t) {
        st.days.push(t);
        if (st.days.length > 400) st.days = st.days.slice(-400);
      }
      return save(course, st);
    },
    clear: function (course) {
      try { localStorage.removeItem(PREFIX + course); return true; } catch (e) { return false; }
    },
    streak: streak
  };

  /* ======================================================= lesson side == */
  function lessonId() {
    try { return new URLSearchParams(location.search).get("id"); } catch (e) { return null; }
  }

  function drillKey(lid, d) { return lid + "#" + (d.id || "").replace(/^d/, ""); }

  function paint(d, mark) {
    d.classList.remove("mk-s", "mk-k", "mk-m");
    if (mark) d.classList.add("mk-" + mark);
    Array.prototype.forEach.call(d.querySelectorAll(".mk"), function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.mark === mark));
    });
  }

  function wire(root) {
    var course = EC.course && EC.course.id, lid = lessonId();
    var drills = Array.prototype.slice.call((root || document).querySelectorAll(".drill"));
    if (!course || !lid || !drills.length) return;

    var st = load(course);
    drills.forEach(function (d) {
      var r = st.m[drillKey(lid, d)];
      paint(d, r ? r[0] : null);
    });

    var bar = document.querySelector(".drill-bar");
    var tallyEl = null, reviewBtn = null, reviewing = false;
    if (bar) {
      var box = document.createElement("span");
      box.className = "drill-marks";
      box.innerHTML = '<span class="drill-bar-c" id="mk-tally"></span>' +
        '<button class="drill-btn" type="button" id="mk-review" aria-pressed="false">Review</button>';
      var sp = bar.querySelector(".sp");
      bar.insertBefore(box, sp ? sp.nextSibling : null);
      tallyEl = box.querySelector("#mk-tally");
      reviewBtn = box.querySelector("#mk-review");
      reviewBtn.addEventListener("click", function () {
        reviewing = !reviewing;
        reviewBtn.setAttribute("aria-pressed", String(reviewing));
        drills.forEach(function (d) {
          d.classList.toggle("mk-hidden", reviewing && !(d.classList.contains("mk-k") || d.classList.contains("mk-m")));
        });
      });
    }

    function tally() {
      if (!tallyEl) return;
      var c = { s: 0, k: 0, m: 0 };
      drills.forEach(function (d) {
        if (d.classList.contains("mk-s")) c.s++;
        else if (d.classList.contains("mk-k")) c.k++;
        else if (d.classList.contains("mk-m")) c.m++;
      });
      tallyEl.innerHTML = "<b>" + c.s + "</b> solved · <b>" + c.k + "</b> shaky · <b>" + c.m + "</b> missed";
      reviewBtn.innerHTML = "Review <b>" + (c.k + c.m) + "</b>";
      reviewBtn.disabled = !(c.k + c.m) && !reviewing;
    }
    tally();

    (root || document).addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest(".mk");
      if (!b) return;
      var d = b.closest(".drill");
      if (!d) return;
      var cur = d.classList.contains("mk-" + b.dataset.mark) ? null : b.dataset.mark;   // a second click clears
      var q = d.querySelector(".drill-q");
      EC.marks.set(course, drillKey(lid, d), cur, d.dataset.level, q ? q.textContent : "");
      paint(d, cur);
      tally();
    });

    // A link from the review queue names one problem: open it there.
    if (location.hash) {
      var target = document.getElementById(location.hash.slice(1));
      if (target && target.classList.contains("drill")) {
        target.open = true;
        setTimeout(function () { target.scrollIntoView({ block: "start" }); }, 60);
      }
    }
  }

  if (EC.initDrills) {
    var orig = EC.initDrills;
    EC.initDrills = function (root) { orig(root); wire(root); };
  }

  /* ======================================================= course side == */
  function renderPanel() {
    var anchor = document.getElementById("curriculum");
    if (!anchor || !EC.course || document.getElementById("lesson-body")) return;
    var C = EC.course, st = load(C.id), keys = Object.keys(st.m);
    if (!keys.length) return;

    var esc = EC.esc;
    var c = { s: 0, k: 0, m: 0 }, byLevel = {}, byLesson = {}, queue = [];
    LEVELS.concat([""]).forEach(function (l) { byLevel[l] = { s: 0, k: 0, m: 0 }; });
    keys.forEach(function (k) {
      var r = st.m[k], mark = r[0], lid = k.split("#")[0];
      c[mark]++;
      (byLevel[r[2]] || byLevel[""])[mark]++;
      var bl = byLesson[lid] || (byLesson[lid] = { s: 0, k: 0, m: 0 });
      bl[mark]++;
      if (mark !== "s") queue.push({ key: k, lid: lid, n: k.split("#")[1], mark: mark, at: r[1], title: r[3], level: r[2] });
    });

    // Missed before shaky, then oldest first: the longer ago a problem went
    // wrong, the more a fresh attempt tells you.
    queue.sort(function (a, b) { return (a.mark === b.mark ? 0 : a.mark === "m" ? -1 : 1) || a.at - b.at; });

    var weak = Object.keys(byLesson).map(function (lid) {
      var b = byLesson[lid], n = b.s + b.k + b.m;
      return { lid: lid, b: b, n: n, score: (2 * b.m + b.k) / n };
    }).filter(function (w) { return w.b.k + w.b.m > 0; })
      .sort(function (a, b) { return b.score - a.score || (b.b.m + b.b.k) - (a.b.m + a.b.k); }).slice(0, 5);

    function lessonLink(lid, hash, text) {
      var l = C.lessonById[lid];
      return '<a href="' + (l ? EC.lessonHref(l) : "lesson.html?id=" + encodeURIComponent(lid)) + (hash || "") + '">' + text + "</a>";
    }

    var days = streak(st.days);
    var html =
      '<div class="sec-kicker">Your practice</div>' +
      '<div class="sec-h"><h2>What you have marked</h2><span class="sp"></span>' +
      '<button class="ghost-btn" id="mk-clear" type="button">Clear my record</button></div>' +
      '<p class="sec-lede">Kept in this browser only. Mark a problem after you compare your attempt with the answer; ' +
      "a problem leaves the review queue when you mark it Solved.</p>" +
      '<div class="pr-stats">' +
        '<div class="pr-stat mk-s"><b>' + c.s + "</b><span>solved</span></div>" +
        '<div class="pr-stat mk-k"><b>' + c.k + "</b><span>shaky</span></div>" +
        '<div class="pr-stat mk-m"><b>' + c.m + "</b><span>missed</span></div>" +
        '<div class="pr-stat"><b>' + days + "</b><span>day streak</span></div>" +
        '<div class="pr-stat"><b>' + st.days.length + "</b><span>days practised</span></div>" +
      "</div>" +
      '<div class="pr-grid">' +
        '<div class="pr-card"><h3>By level</h3><table class="pr-tbl"><thead><tr><th>Level</th><th>Solved</th><th>Shaky</th><th>Missed</th></tr></thead><tbody>' +
          LEVELS.concat([""]).filter(function (l) { var b = byLevel[l]; return b.s + b.k + b.m; }).map(function (l) {
            var b = byLevel[l];
            return "<tr><td>" + (l ? '<span class="drill-lv lv-' + l + '">' + l + "</span>" : "unlevelled") + "</td><td>" + b.s + "</td><td>" + b.k + "</td><td>" + b.m + "</td></tr>";
          }).join("") +
        "</tbody></table></div>" +
        '<div class="pr-card"><h3>Weakest sets</h3>' +
          (weak.length ? '<ol class="pr-list">' + weak.map(function (w) {
            var l = C.lessonById[w.lid];
            return "<li>" + lessonLink(w.lid, "", esc(l ? l.title : w.lid)) +
              '<span class="pr-meta">' + w.b.m + " missed · " + w.b.k + " shaky of " + w.n + " marked</span></li>";
          }).join("") + "</ol>"
            : '<p class="pr-none">Nothing marked Shaky or Missed yet.</p>') +
        "</div>" +
      "</div>" +
      '<div class="pr-card pr-wide"><h3>Review queue <span class="pr-meta">' + queue.length + " problem" + (queue.length === 1 ? "" : "s") + "</span></h3>" +
        (queue.length ? '<ol class="pr-list pr-queue">' + queue.slice(0, 15).map(function (q) {
          return '<li><span class="pr-tag mk-' + q.mark + '">' + NAMES[q.mark] + "</span>" +
            lessonLink(q.lid, "#d" + encodeURIComponent(q.n), esc(q.title || ("Problem " + q.n))) +
            (q.level ? '<span class="drill-lv lv-' + q.level + '">' + q.level + "</span>" : "") + "</li>";
        }).join("") + "</ol>" +
          (queue.length > 15 ? '<p class="pr-meta">and ' + (queue.length - 15) + " more; clear the first ones to bring them up.</p>" : "") +
          '<p class="pr-tip">Retry each one from a blank editor before opening the answer. If you miss the same problem twice, go back to the lesson that teaches its pattern before trying again.</p>'
          : '<p class="pr-none">Empty: everything you marked is Solved.</p>') +
      "</div>";

    var sec = document.createElement("section");
    sec.className = "sec";
    sec.id = "my-practice";
    sec.innerHTML = html;
    anchor.parentNode.insertBefore(sec, anchor);
    document.getElementById("mk-clear").addEventListener("click", function () {
      if (window.confirm("Clear every Solved, Shaky and Missed mark for this course? This cannot be undone.")) {
        EC.marks.clear(C.id);
        sec.remove();
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", renderPanel);
  else setTimeout(renderPanel, 0);
})();
