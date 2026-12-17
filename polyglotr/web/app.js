/* PolyglotR Offline Study Studio — 100% Vanilla JS, Zero CDN */
(function () {
  "use strict";

  const state = {
    portable: false,
    notebook: null,
    flashcards: [],
    fcIndex: 0,
    fcFlipped: false,
    sessionId: null,
    currentItem: null,
    selectedChoice: null,
    itemCount: 0,
    localResponses: [],
    localInterviews: [],
    selfRating: 7.0,
    learnerName: "Alex",
  };

  function $(id) {
    return document.getElementById(id);
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // ---- Local IRT fallback for single-file portable HTML bundles ----
  const SCALE_THETA = [-2.5, -1.0, -0.25, 0.8, 1.5, 2.5];
  const SCALE_SCORE = [0, 2, 4, 6, 8, 10];

  function prob3pl(theta, a, b, c) {
    return c + (1 - c) / (1 + Math.exp(-a * (theta - b)));
  }

  function eapLocal(resps) {
    const grid = [];
    for (let i = 0; i <= 160; i++) grid.push(Math.round((-4 + 0.05 * i) * 100) / 100);
    const lp = grid.map((t) => {
      const z = t / 1.25;
      let val = -0.5 * z * z;
      for (const r of resps) {
        const p = Math.min(1 - 1e-9, Math.max(1e-9, prob3pl(t, r.a, r.b, r.c)));
        val += r.score * Math.log(p) + (1 - r.score) * Math.log(1 - p);
      }
      return val;
    });
    const maxLp = Math.max(...lp);
    const w = lp.map((x) => Math.exp(x - maxLp));
    const sumW = w.reduce((a, b) => a + b, 0);
    const nw = w.map((x) => x / sumW);
    const mean = grid.reduce((acc, t, i) => acc + t * nw[i], 0);
    const variance = grid.reduce((acc, t, i) => acc + (t - mean) ** 2 * nw[i], 0);
    return { theta: Math.round(mean * 1000) / 1000, se: Math.round(Math.sqrt(variance) * 1000) / 1000 };
  }

  function score10Local(theta) {
    if (theta <= SCALE_THETA[0]) return 0;
    if (theta >= SCALE_THETA[5]) return 10;
    for (let i = 0; i < 5; i++) {
      if (theta <= SCALE_THETA[i + 1]) {
        const v = SCALE_SCORE[i] + ((theta - SCALE_THETA[i]) / (SCALE_THETA[i + 1] - SCALE_THETA[i])) * 2;
        return Math.floor(v * 10 + 0.5) / 10;
      }
    }
    return 10;
  }

  // ---- Tab navigation ----
  function initTabs() {
    document.querySelectorAll(".tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.getAttribute("data-tab");
        document.querySelectorAll(".tab").forEach((b) => {
          b.classList.toggle("active", b === btn);
          b.setAttribute("aria-selected", b === btn ? "true" : "false");
        });
        document.querySelectorAll(".panel").forEach((p) => {
          p.classList.toggle("active", p.id === "tab-" + target);
        });
        if (target === "team") refreshTeam();
      });
    });
  }

  // ---- Rendering ----
  function renderNotebook(data) {
    state.notebook = data;
    const pack = (data && data.study_pack) || {};
    state.flashcards = pack.flashcards || [];
    state.fcIndex = 0;
    state.fcFlipped = false;

    renderSources(data && data.sources ? data.sources : []);
    renderConceptGraph(pack.concept_graph || { nodes: [], edges: [] });
    renderStudyGuide(pack);
    renderFlashcard();
  }

  function renderSources(sources) {
    const el = $("sources-list");
    if (!sources.length) {
      el.innerHTML = '<p class="muted">No sources ingested yet. Paste Markdown above or run <code>polyglotr serve &lt;path&gt;</code>.</p>';
      return;
    }
    const items = [];
    for (const doc of sources) {
      for (const ch of (doc.chunks || []).slice(0, 20)) {
        const cit = ch.provenance ? ch.provenance.citation : doc.source_file;
        items.push(
          `<div class="list-item">
            <div><strong>${esc(ch.heading)}</strong> <span class="badge">${esc(ch.kind)}</span></div>
            <p>${esc(ch.text)}</p>
            <div class="citation">${esc(cit)}</div>
          </div>`
        );
      }
    }
    el.innerHTML = items.join("");
  }

  function renderConceptGraph(graph) {
    const svg = $("concept-svg");
    const nodes = (graph.nodes || []).slice(0, 18);
    const edges = graph.edges || [];
    if (!nodes.length) {
      svg.innerHTML = '<text x="360" y="210" text-anchor="middle" fill="#94a3b8">No concepts extracted yet.</text>';
      return;
    }
    const cx = 360, cy = 210, r = 155;
    const pos = {};
    nodes.forEach((n, i) => {
      const ang = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
      pos[n.id] = { x: cx + r * Math.cos(ang), y: cy + r * Math.sin(ang), node: n };
    });

    const parts = [];
    for (const e of edges) {
      const a = pos[e.source], b = pos[e.target];
      if (!a || !b) continue;
      parts.push(
        `<line x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="#475569" stroke-width="${Math.min(4, 1 + (e.weight || 1) * 0.5)}" />`
      );
    }
    nodes.forEach((n, idx) => {
      const p = pos[n.id];
      const fill = n.kind === "symbol" ? "#34d399" : "#38bdf8";
      parts.push(
        `<g class="graph-node" data-idx="${idx}" style="cursor:pointer;">
          <circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="16" fill="${fill}" opacity="0.9"></circle>
          <text x="${p.x.toFixed(1)}" y="${(p.y + 28).toFixed(1)}" text-anchor="middle" fill="#e2e8f0" font-size="11">${esc(n.label.slice(0, 18))}</text>
        </g>`
      );
    });
    svg.innerHTML = parts.join("");
    svg.querySelectorAll(".graph-node").forEach((g) => {
      g.addEventListener("click", () => {
        const node = nodes[Number(g.getAttribute("data-idx"))];
        const cit = node.provenance ? node.provenance.citation : "n/a";
        $("node-inspector").innerHTML = `
          <h3>${esc(node.label)}</h3>
          <p><strong>Kind:</strong> ${esc(node.kind)}</p>
          <p><strong>Weight:</strong> ${esc(node.weight)}</p>
          <p class="citation">${esc(cit)}</p>
        `;
      });
    });
  }

  function renderStudyGuide(pack) {
    const sumEl = $("summary-list");
    const bullets = pack.summary || [];
    sumEl.innerHTML = bullets.length
      ? bullets.map((b) => `<li>${esc(b.text)} <div class="citation">${esc(b.provenance.citation)}</div></li>`).join("")
      : '<li class="muted">No summary bullets generated yet.</li>';

    const idEl = $("idioms-list");
    const idioms = pack.cross_language_idioms || [];
    idEl.innerHTML = idioms.length
      ? idioms.map((id) => {
          const langs = Object.entries(id.examples || {})
            .map(([l, exs]) => `<div><strong>${esc(l.toUpperCase())}:</strong> <code>${esc(exs[0].signature)}</code></div>`)
            .join("");
          return `<div class="list-item"><strong>${esc(id.concept)}</strong><p class="muted">${esc(id.description)}</p>${langs}</div>`;
        }).join("")
      : '<p class="muted">Ingest a multi-language repo (Python, R, SAS, SQL, JS, C/C++) to compare idioms.</p>';

    const scEl = $("script-list");
    const script = pack.study_script || [];
    scEl.innerHTML = script.length
      ? script.map((t) => `<div class="turn ${t.speaker === "Expert" ? "expert" : ""}"><strong>${esc(t.speaker)}:</strong> ${esc(t.line)}</div>`).join("")
      : '<p class="muted">No study script generated yet.</p>';
  }

  function renderFlashcard() {
    const total = state.flashcards.length;
    $("fc-counter").textContent = total ? `${state.fcIndex + 1} / ${total}` : "0 / 0";
    if (!total) {
      $("fc-category").textContent = "";
      $("fc-content").textContent = "No flashcards loaded yet.";
      $("fc-citation").textContent = "";
      return;
    }
    const card = state.flashcards[state.fcIndex % total];
    $("fc-category").textContent = `${card.category} (${state.fcFlipped ? "Answer" : "Prompt"})`;
    $("fc-content").textContent = state.fcFlipped ? card.back : card.front;
    $("fc-citation").textContent = card.provenance ? card.provenance.citation || "" : "";
  }

  // ---- API / Actions ----
  async function apiJson(url, opts) {
    const res = await fetch(url, opts);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function doIngest() {
    const md = $("ingest-md").value.trim();
    const title = $("ingest-title").value.trim() || "Study Notes";
    if (!md) {
      $("ingest-status").textContent = "Please enter Markdown content first.";
      return;
    }
    if (state.portable) {
      $("ingest-status").textContent = "Portable bundle is read-only; run `polyglotr serve` for live ingestion.";
      return;
    }
    const payload = await apiJson("/api/ingest", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title, markdown: md, source_file: "inline_notes.md" }),
    });
    renderNotebook(payload);
    $("ingest-status").textContent = `Compiled ${payload.study_pack.flashcards.length} flashcards and ${payload.items.length} quiz items.`;
  }

  async function doSearch() {
    const q = $("search-input").value.trim();
    const box = $("search-results");
    if (!q) {
      box.innerHTML = "";
      return;
    }
    if (state.portable) {
      const ql = q.toLowerCase();
      const hits = [];
      for (const d of (state.notebook && state.notebook.sources) || []) {
        for (const c of d.chunks || []) {
          if (c.text.toLowerCase().includes(ql)) hits.push({ text: c.text, score: 1.0, meta: { provenance: c.provenance } });
        }
      }
      box.innerHTML = hits.length
        ? hits.slice(0, 6).map((h) => `<div class="list-item">${esc(h.text)}<div class="citation">${esc(h.meta.provenance.citation)}</div></div>`).join("")
        : '<p class="muted">No local matches.</p>';
      return;
    }
    const data = await apiJson(`/api/search?q=${encodeURIComponent(q)}`);
    box.innerHTML = (data.results || []).length
      ? data.results.map((r) => `<div class="list-item"><strong>BM25 ${r.score.toFixed(2)}</strong>: ${esc(r.text)}<div class="citation">${esc(r.meta.provenance.citation)}</div></div>`).join("")
      : '<p class="muted">No BM25 matches found.</p>';
  }

  // ---- Adaptive Quiz ----
  async function startQuiz() {
    state.learnerName = $("quiz-learner").value.trim() || "Alex";
    const team = $("quiz-team").value.trim() || "Core";
    state.selfRating = Number($("quiz-self-rating").value || 7.0);
    state.itemCount = 0;
    state.localResponses = [];

    const items = (state.notebook && state.notebook.items) || [];
    if (!items.length) {
      alert("No quiz items available. Ingest a document with definitions or code first.");
      return;
    }
    const cats = [...new Set(items.map((it) => it.category_id))];
    const selfRatings = {};
    cats.forEach((c) => { selfRatings[c] = state.selfRating; });

    if (state.portable) {
      state.sessionId = "portable-session";
    } else {
      const sess = await apiJson("/api/exam/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ learner_name: state.learnerName, team, self_ratings: selfRatings }),
      });
      state.sessionId = sess.session_id;
    }

    $("quiz-setup").classList.add("hidden");
    $("quiz-report").classList.add("hidden");
    $("quiz-active").classList.remove("hidden");
    await loadNextItem();
  }

  async function loadNextItem() {
    state.selectedChoice = null;
    $("quiz-feedback").classList.add("hidden");
    $("btn-quiz-next").classList.add("hidden");

    let item = null;
    if (state.portable) {
      const asked = new Set(state.localResponses.map((r) => r.itemId));
      item = (state.notebook.items || []).find((it) => !asked.has(it.id)) || null;
      if (item) item = { ...item, current_theta: state.localResponses.length ? eapLocal(state.localResponses).theta : 0.0 };
    } else {
      const res = await apiJson("/api/exam/next", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: state.sessionId }),
      });
      item = res.item;
    }

    if (!item) {
      await finishQuiz();
      return;
    }

    state.currentItem = item;
    state.itemCount += 1;
    $("quiz-progress").textContent = `Item ${state.itemCount} (${item.difficulty})`;
    $("quiz-theta").textContent = `Theta: ${(item.current_theta || 0).toFixed(3)}`;
    $("quiz-prompt").textContent = item.prompt;

    const codeEl = $("quiz-code");
    if (item.code) {
      codeEl.textContent = item.code;
      codeEl.classList.remove("hidden");
    } else {
      codeEl.classList.add("hidden");
    }

    const optsEl = $("quiz-options");
    optsEl.innerHTML = (item.options || [])
      .map((opt, idx) => `<button type="button" class="opt-btn" data-idx="${idx}">${String.fromCharCode(65 + idx)}. ${esc(opt)}</button>`)
      .join("");
    optsEl.querySelectorAll(".opt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedChoice = Number(btn.getAttribute("data-idx"));
        optsEl.querySelectorAll(".opt-btn").forEach((b) => b.classList.toggle("selected", b === btn));
      });
    });
  }

  async function submitQuizAnswer(dontKnow) {
    if (!state.currentItem) return;
    if (!dontKnow && state.selectedChoice === null) return;
    const conf = dontKnow ? 0.0 : Number($("quiz-confidence").value) / 100.0;
    const response = dontKnow ? { dontKnow: true } : { choice: state.selectedChoice };

    let res;
    if (state.portable) {
      const score = !dontKnow && state.selectedChoice === state.currentItem.answer ? 1.0 : 0.0;
      state.localResponses.push({
        itemId: state.currentItem.id,
        category_id: state.currentItem.category_id,
        a: state.currentItem.irt_a || 1.2,
        b: state.currentItem.irt_b || 0.0,
        c: state.currentItem.irt_c || 0.25,
        score,
        confidence: conf,
        dont_know: dontKnow,
      });
      const est = eapLocal(state.localResponses);
      res = {
        score,
        correct: score >= 0.999,
        staked_score: dontKnow ? 0 : (score === 1 ? 1 : -1),
        brier: Math.round((conf - score) ** 2 * 1000) / 1000,
        explanation: state.currentItem.explanation || "",
        theta: est.theta,
      };
    } else {
      res = await apiJson("/api/exam/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: state.sessionId,
          item_id: state.currentItem.id,
          response,
          confidence: conf,
        }),
      });
    }

    $("quiz-theta").textContent = `Theta: ${Number(res.theta).toFixed(3)}`;
    const fb = $("quiz-feedback");
    fb.className = "feedback" + (res.correct || dontKnow ? "" : " wrong");
    fb.innerHTML = `<strong>${dontKnow ? "Honest Pass (0 penalty)" : res.correct ? "Correct!" : "Incorrect"}</strong> ` +
      `&middot; Staked: ${res.staked_score} &middot; Brier: ${res.brier}<p>${esc(res.explanation)}</p>`;
    fb.classList.remove("hidden");
    $("btn-quiz-next").classList.remove("hidden");
  }

  async function finishQuiz() {
    let profile;
    if (state.portable) {
      const est = eapLocal(state.localResponses);
      const sc = score10Local(est.theta);
      profile = {
        categories: {
          overall: {
            n: state.localResponses.length,
            score: sc,
            selfRating: state.selfRating,
            gap: Math.round((state.selfRating - sc) * 10) / 10,
            levelName: "Portable",
          },
        },
        calibration: { label: "Offline Portable", mean_brier: 0, ece: 0 },
        gap_verdict: Math.abs(state.selfRating - sc) <= 1 ? "Reality-aligned" : "Calibration gap detected",
      };
    } else {
      const fin = await apiJson("/api/exam/finish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: state.sessionId }),
      });
      profile = fin.profile;
    }

    $("quiz-active").classList.add("hidden");
    $("quiz-report").classList.remove("hidden");
    $("report-summary").textContent =
      `Calibration: ${profile.calibration.label} | Brier: ${profile.calibration.mean_brier} | Verdict: ${profile.gap_verdict}`;

    renderGapChart(profile.categories || {});
    const rows = Object.entries(profile.categories || {})
      .map(([cat, c]) => `<tr><td>${esc(cat)}</td><td>${c.n}</td><td>${c.score}</td><td>${c.selfRating ?? "-"}</td><td>${c.gap ?? "-"}</td><td>${esc(c.levelName)}</td></tr>`)
      .join("");
    $("report-table").innerHTML =
      `<table><thead><tr><th>Category</th><th>Items</th><th>Demonstrated</th><th>Predicted</th><th>Gap</th><th>Level</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function renderGapChart(categories) {
    const svg = $("gap-chart");
    const entries = Object.entries(categories);
    if (!entries.length) {
      svg.innerHTML = "";
      return;
    }
    const parts = ['<text x="16" y="22" fill="#94a3b8" font-size="12">Predicted (amber) vs Demonstrated (cyan) — 0 to 10 Scale</text>'];
    entries.slice(0, 6).forEach(([cat, c], idx) => {
      const y = 42 + idx * 32;
      const demW = Math.max(4, (Number(c.score || 0) / 10) * 420);
      const preW = Math.max(4, (Number(c.selfRating || 0) / 10) * 420);
      parts.push(`<text x="16" y="${y + 12}" fill="#e2e8f0" font-size="11">${esc(cat.slice(0, 16))}</text>`);
      parts.push(`<rect x="150" y="${y}" width="${preW.toFixed(1)}" height="9" rx="3" fill="#fbbf24" />`);
      parts.push(`<rect x="150" y="${y + 11}" width="${demW.toFixed(1)}" height="9" rx="3" fill="#38bdf8" />`);
      parts.push(`<text x="585" y="${y + 14}" fill="#e2e8f0" font-size="11">${c.score}/10</text>`);
    });
    svg.innerHTML = parts.join("");
  }

  // ---- Team & Interview Dashboard ----
  async function refreshTeam() {
    if (state.portable) {
      $("cohort-summary").innerHTML = '<p class="muted">Team cohort SQLite aggregation runs in local server mode.</p>';
      renderInterviews(state.localInterviews);
      return;
    }
    const cohort = await apiJson("/api/team/cohort");
    const cats = Object.entries(cohort.by_category || {});
    $("cohort-summary").innerHTML = cats.length
      ? cats.map(([cid, info]) => `<div class="list-item"><strong>${esc(cid)}</strong>: mean ${info.mean_score}/10 (${esc(info.level_name)}, n=${info.n_learners}, gap=${info.mean_gap ?? "-"})</div>`).join("")
      : '<p class="muted">No finished sessions recorded yet.</p>';

    const ivs = await apiJson("/api/team/interviews");
    renderInterviews(ivs.interviews || []);
  }

  function renderInterviews(list) {
    $("interviews-list").innerHTML = list.length
      ? list.map((iv) => `<div class="list-item"><strong>${esc(iv.candidate)}</strong> (${esc(iv.status)}) — Score: ${iv.score ?? "-"}/10</div>`).join("")
      : '<p class="muted">No interviews recorded yet.</p>';
  }

  async function saveInterview() {
    const candidate = $("iv-candidate").value.trim();
    if (!candidate) return;
    const interviewers = $("iv-interviewers").value.trim();
    const rating = Number($("iv-score").value || 0);
    if (state.portable) {
      state.localInterviews.unshift({ candidate, status: "finished", score: Math.round(rating * 20) / 10 });
      renderInterviews(state.localInterviews);
      return;
    }
    await apiJson("/api/team/interviews", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        candidate,
        interviewers,
        grades: [{ score: rating }],
        plan: [{ id: "Q1" }],
        finished: true,
      }),
    });
    $("iv-candidate").value = "";
    await refreshTeam();
  }

  async function boot() {
    initTabs();

    $("btn-ingest").addEventListener("click", doIngest);
    $("btn-search").addEventListener("click", doSearch);
    $("btn-fc-flip").addEventListener("click", () => { state.fcFlipped = !state.fcFlipped; renderFlashcard(); });
    $("fc-card").addEventListener("click", () => { state.fcFlipped = !state.fcFlipped; renderFlashcard(); });
    $("btn-fc-again").addEventListener("click", () => { state.fcFlipped = false; state.fcIndex = (state.fcIndex + 1) % Math.max(state.flashcards.length, 1); renderFlashcard(); });
    $("btn-fc-good").addEventListener("click", () => { state.fcFlipped = false; state.fcIndex = (state.fcIndex + 1) % Math.max(state.flashcards.length, 1); renderFlashcard(); });

    $("quiz-confidence").addEventListener("input", (e) => { $("quiz-conf-label").textContent = `${e.target.value}%`; });
    $("btn-quiz-start").addEventListener("click", startQuiz);
    $("btn-quiz-submit").addEventListener("click", () => submitQuizAnswer(false));
    $("btn-quiz-dk").addEventListener("click", () => submitQuizAnswer(true));
    $("btn-quiz-next").addEventListener("click", loadNextItem);
    $("btn-quiz-finish").addEventListener("click", finishQuiz);

    $("btn-refresh-team").addEventListener("click", refreshTeam);
    $("btn-iv-save").addEventListener("click", saveInterview);
    $("btn-export-html").addEventListener("click", () => {
      if (!state.portable) window.open("/api/export/html", "_blank");
    });

    const embedded = $("polyglotr-bundle");
    if (embedded && embedded.textContent.trim()) {
      state.portable = true;
      $("mode-badge").textContent = "Portable Single-File Bundle";
      renderNotebook(JSON.parse(embedded.textContent));
    } else {
      try {
        const data = await apiJson("/api/notebook");
        renderNotebook(data);
      } catch (_err) {
        renderNotebook({ study_pack: {}, items: [], sources: [] });
      }
    }
  }

  document.addEventListener("DOMContentLoaded", boot);
})();
