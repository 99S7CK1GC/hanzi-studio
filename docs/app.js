(function () {
  const data = window.HANZI_DATA || { strokes: [], units: [] };
  const SVG_NS = "http://www.w3.org/2000/svg";
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const svg = document.getElementById("tianzige-svg");
  const ghostLayer = document.getElementById("ghost-layer");
  const demoLayer = document.getElementById("demo-layer");
  const drawLayer = document.getElementById("draw-layer");
  const picker = document.getElementById("char-picker");
  const demoCharEl = document.getElementById("demo-char");
  const demoPinyinEl = document.getElementById("demo-pinyin");
  const demoMeaningEl = document.getElementById("demo-meaning");
  const btnAnimate = document.getElementById("btn-animate");
  const btnClear = document.getElementById("btn-clear");

  let activeChar = data.strokes[0] || null;
  let activeAnimToken = 0;
  let currentPath = null;

  function toPathD(pts) {
    if (!pts || pts.length === 0) return "";
    return pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0]} ${p[1]}`).join(" ");
  }

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    return el;
  }

  function clearLayers() {
    demoLayer.innerHTML = "";
    drawLayer.innerHTML = "";
  }

  function renderCharacter(spec) {
    activeChar = spec;
    activeAnimToken += 1;
    ghostLayer.innerHTML = "";
    clearLayers();

    demoCharEl.textContent = spec.hanzi;
    demoPinyinEl.textContent = spec.pinyin;
    demoMeaningEl.textContent = `${spec.meaning} · ${spec.strokes.length} strokes`;

    spec.strokes.forEach((pts, idx) => {
      ghostLayer.appendChild(svgEl("path", { d: toPathD(pts), class: "stroke-ghost" }));
      if (idx === 0 && pts[0]) {
        ghostLayer.appendChild(
          svgEl("circle", { cx: pts[0][0], cy: pts[0][1], r: 22, class: "stroke-start-dot" }),
        );
      }
    });

    Array.from(picker.querySelectorAll(".char-pill")).forEach((btn) => {
      const isAct = btn.dataset.hanzi === spec.hanzi;
      btn.classList.toggle("active", isAct);
      btn.setAttribute("aria-selected", String(isAct));
    });
  }

  async function animateStrokes() {
    if (!activeChar) return;
    const token = ++activeAnimToken;
    demoLayer.innerHTML = "";

    for (const pts of activeChar.strokes) {
      if (token !== activeAnimToken) return;
      const path = svgEl("path", { d: toPathD(pts), class: "stroke-demo" });
      demoLayer.appendChild(path);

      if (reducedMotion) continue;

      const len = path.getTotalLength();
      path.style.strokeDasharray = `${len}`;
      path.style.strokeDashoffset = `${len}`;
      path.getBoundingClientRect();
      path.style.transition = "stroke-dashoffset 420ms cubic-bezier(0.22, 1, 0.36, 1)";
      path.style.strokeDashoffset = "0";

      await new Promise((r) => setTimeout(r, 460));
    }
  }

  function clientToSvg(evt) {
    const rect = svg.getBoundingClientRect();
    const x = ((evt.clientX - rect.left) / rect.width) * 1000;
    const y = ((evt.clientY - rect.top) / rect.height) * 1000;
    return [Math.round(x * 10) / 10, Math.round(y * 10) / 10];
  }

  if (svg) {
    svg.addEventListener("pointerdown", (evt) => {
      evt.preventDefault();
      svg.setPointerCapture(evt.pointerId);
      const [x, y] = clientToSvg(evt);
      currentPath = svgEl("path", { d: `M${x} ${y}`, class: "stroke-draw" });
      drawLayer.appendChild(currentPath);
    });

    svg.addEventListener("pointermove", (evt) => {
      if (!currentPath) return;
      const [x, y] = clientToSvg(evt);
      currentPath.setAttribute("d", `${currentPath.getAttribute("d")} L${x} ${y}`);
    });

    const endDraw = () => {
      currentPath = null;
    };
    svg.addEventListener("pointerup", endDraw);
    svg.addEventListener("pointercancel", endDraw);
  }

  if (picker && data.strokes.length > 0) {
    data.strokes.forEach((spec) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "char-pill";
      btn.setAttribute("role", "tab");
      btn.dataset.hanzi = spec.hanzi;
      btn.textContent = spec.hanzi;
      btn.addEventListener("click", () => {
        renderCharacter(spec);
        void animateStrokes();
      });
      picker.appendChild(btn);
    });
    renderCharacter(data.strokes[0]);
    if (!reducedMotion) {
      setTimeout(() => void animateStrokes(), 320);
    }
  }

  btnAnimate?.addEventListener("click", () => void animateStrokes());
  btnClear?.addEventListener("click", () => {
    activeAnimToken += 1;
    clearLayers();
  });

  // Curriculum renderer
  const unitsGrid = document.getElementById("units-grid");
  const filterBtns = Array.from(document.querySelectorAll(".filter-btn"));

  function renderUnits(filter) {
    if (!unitsGrid) return;
    unitsGrid.innerHTML = "";
    const list =
      filter === "all" ? data.units : data.units.filter((u) => u.pack === filter);

    list.forEach((unit) => {
      const card = document.createElement("article");
      card.className = "unit-card";

      const top = document.createElement("div");
      top.className = "unit-card-top";

      const info = document.createElement("div");
      const h3 = document.createElement("h3");
      h3.textContent = unit.title;
      const p = document.createElement("p");
      p.textContent = unit.subtitle;
      info.append(h3, p);

      const badge = document.createElement("span");
      badge.className = unit.pack === "Baseline" ? "badge badge-muted" : "badge";
      badge.textContent = unit.pack;

      top.append(info, badge);

      const words = document.createElement("div");
      words.className = "word-chips";
      unit.words.forEach((w) => {
        const chip = document.createElement("span");
        chip.className = "word-chip";
        chip.title = w.m;

        const zh = document.createElement("span");
        zh.className = "zh";
        zh.textContent = w.h;

        const py = document.createElement("span");
        const primaryTone = w.t && w.t[0] ? w.t[0] : 5;
        py.className = `py t${primaryTone}`;
        py.textContent = w.p;

        chip.append(zh, py);
        words.appendChild(chip);
      });

      card.append(top, words);
      unitsGrid.appendChild(card);
    });
  }

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterBtns.forEach((b) => {
        const act = b === btn;
        b.classList.toggle("active", act);
        b.setAttribute("aria-selected", String(act));
      });
      renderUnits(btn.dataset.filter || "all");
    });
  });

  renderUnits("all");

  // Copy build commands
  const copyBtn = document.getElementById("btn-copy-cmd");
  const buildCmd = document.getElementById("build-cmd");
  copyBtn?.addEventListener("click", async () => {
    if (!buildCmd) return;
    try {
      await navigator.clipboard.writeText(buildCmd.textContent || "");
      copyBtn.textContent = "Copied!";
      setTimeout(() => {
        copyBtn.textContent = "Copy commands";
      }, 1600);
    } catch {
      copyBtn.textContent = "Copy failed";
    }
  });

  // Live hydrate latest OTA manifest info (graceful fallback if offline)
  fetch("https://raw.githubusercontent.com/99S7CK1GC/hanzi-studio/main/content/manifest.json", {
    cache: "no-store",
  })
    .then((res) => (res.ok ? res.json() : null))
    .then((manifest) => {
      if (!manifest || !Array.isArray(manifest.packs) || manifest.packs.length === 0) return;
      const latest = manifest.packs[manifest.packs.length - 1];
      const statusEl = document.getElementById("manifest-status");
      if (statusEl) {
        statusEl.textContent = "";
        const label = document.createElement("span");
        label.append("Live manifest: ");
        const strong = document.createElement("strong");
        strong.textContent = `${String(latest.id || "pack")} v${String(latest.version || "0.0.0")}`;
        label.append(strong);
        label.append(` · updated ${String(manifest.updated_at || "recently")}`);
        statusEl.appendChild(label);
      }
      const extraUnits = manifest.packs.reduce((s, p) => s + (p.units || 0), 0);
      const extraItems = manifest.packs.reduce((s, p) => s + (p.items || 0), 0);
      const extraStrokes = manifest.packs.reduce((s, p) => s + (p.stroke_chars || 0), 0);
      const uEl = document.getElementById("fact-units");
      const iEl = document.getElementById("fact-items");
      const sEl = document.getElementById("fact-strokes");
      if (uEl) uEl.textContent = String(4 + extraUnits);
      if (iEl) iEl.textContent = `${24 + extraItems} words`;
      if (sEl) sEl.textContent = `${12 + extraStrokes} chars`;
    })
    .catch(() => {});
})();
