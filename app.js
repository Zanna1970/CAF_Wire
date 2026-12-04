const state = {
  sections: [],
  loadedIds: new Set(),
  dates: [],
  nextDateIndex: 0,
  isLoadingMore: false,
  loadToken: 0,
  selectedCategory: "Tutte",
  selectedSource: "Tutte",
  searchQuery: "",
};

const els = {
  grid: document.getElementById("news-grid"),
  statusBar: document.getElementById("status-bar"),
  lastUpdated: document.getElementById("last-updated"),
  archiveSelect: document.getElementById("archive-select"),
  sourceFilter: document.getElementById("source-filter"),
  searchInput: document.getElementById("search-input"),
  btnYesterday: document.getElementById("btn-yesterday"),
  dateTabs: document.getElementById("date-tabs"),
  categoryPills: document.getElementById("category-pills"),
  themeToggle: document.getElementById("theme-toggle"),
  sentinel: null,
};

function initAmbientParticles() {
  const canvas = document.getElementById("bg-canvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Offscreen canvas ridotto per ottenere una sfumatura setosa da aurora reale a 60fps
  const off = document.createElement("canvas");
  const offCtx = off.getContext("2d");
  if (!offCtx) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let width = 0;
  let height = 0;
  let ow = 0;
  let oh = 0;
  let t = 0;

  const targetMouse = { x: -999, y: -999 };
  const smoothMouse = { x: -999, y: -999 };

  const ribbons = [
    {
      baseY: 0.26,
      thickness: 0.34,
      amp1: 0.08,
      amp2: 0.045,
      freq1: 0.015,
      freq2: 0.032,
      speed1: 0.012,
      speed2: 0.018,
      phase: 0.0,
      dark: ["rgba(16,185,129,0)", "rgba(16,185,129,0.42)", "rgba(34,211,238,0.28)", "rgba(59,130,246,0)"],
      light: ["rgba(16,185,129,0)", "rgba(16,185,129,0.22)", "rgba(14,165,233,0.16)", "rgba(37,99,235,0)"],
    },
    {
      baseY: 0.45,
      thickness: 0.38,
      amp1: 0.09,
      amp2: 0.05,
      freq1: 0.012,
      freq2: 0.027,
      speed1: 0.009,
      speed2: 0.015,
      phase: 1.7,
      dark: ["rgba(56,189,248,0)", "rgba(56,189,248,0.36)", "rgba(59,130,246,0.26)", "rgba(139,92,246,0)"],
      light: ["rgba(14,165,233,0)", "rgba(14,165,233,0.20)", "rgba(37,99,235,0.14)", "rgba(124,58,237,0)"],
    },
    {
      baseY: 0.64,
      thickness: 0.35,
      amp1: 0.085,
      amp2: 0.04,
      freq1: 0.017,
      freq2: 0.029,
      speed1: 0.011,
      speed2: 0.014,
      phase: 3.3,
      dark: ["rgba(139,92,246,0)", "rgba(139,92,246,0.30)", "rgba(16,185,129,0.24)", "rgba(16,185,129,0)"],
      light: ["rgba(124,58,237,0)", "rgba(124,58,237,0.16)", "rgba(5,150,105,0.14)", "rgba(5,150,105,0)"],
    },
    {
      baseY: 0.82,
      thickness: 0.32,
      amp1: 0.07,
      amp2: 0.04,
      freq1: 0.014,
      freq2: 0.025,
      speed1: 0.010,
      speed2: 0.016,
      phase: 4.8,
      dark: ["rgba(52,211,153,0)", "rgba(52,211,153,0.30)", "rgba(37,99,235,0.22)", "rgba(37,99,235,0)"],
      light: ["rgba(5,150,105,0)", "rgba(5,150,105,0.18)", "rgba(37,99,235,0.12)", "rgba(37,99,235,0)"],
    },
  ];

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ow = Math.max(180, Math.floor(width / 6));
    oh = Math.max(120, Math.floor(height / 6));
    off.width = ow;
    off.height = oh;
  }

  window.addEventListener("mousemove", (e) => {
    targetMouse.x = e.clientX;
    targetMouse.y = e.clientY;
    if (smoothMouse.x < 0) {
      smoothMouse.x = e.clientX;
      smoothMouse.y = e.clientY;
    }
  });

  document.addEventListener("mouseleave", () => {
    targetMouse.x = -999;
    targetMouse.y = -999;
  });

  function draw() {
    if (width === 0 || height === 0 || ow === 0 || oh === 0) {
      requestAnimationFrame(draw);
      return;
    }

    if (!reduceMotion) {
      t += 1;
      if (targetMouse.x > 0) {
        smoothMouse.x += (targetMouse.x - smoothMouse.x) * 0.07;
        smoothMouse.y += (targetMouse.y - smoothMouse.y) * 0.07;
      } else {
        smoothMouse.x = -999;
        smoothMouse.y = -999;
      }
    }

    const isDark = document.documentElement.getAttribute("data-theme") !== "light";
    offCtx.clearRect(0, 0, ow, oh);
    offCtx.globalCompositeOperation = isDark ? "screen" : "source-over";

    const mx = smoothMouse.x > 0 ? (smoothMouse.x / width) * ow : -999;
    const my = smoothMouse.y > 0 ? (smoothMouse.y / height) * oh : -999;
    const step = 6;

    for (let r = 0; r < ribbons.length; r++) {
      const rb = ribbons[r];
      const colors = isDark ? rb.dark : rb.light;
      const topPts = [];
      const botPts = [];
      let minTop = oh;
      let maxBot = 0;

      for (let x = 0; x <= ow + step; x += step) {
        const wave =
          Math.sin(x * rb.freq1 + t * rb.speed1 + rb.phase) * (oh * rb.amp1) +
          Math.cos(x * rb.freq2 - t * rb.speed2 + rb.phase * 0.7) * (oh * rb.amp2);

        const swell = 0.75 + 0.35 * Math.sin(x * 0.021 - t * 0.013 + rb.phase);
        const halfH = oh * rb.thickness * 0.5 * swell;

        let centerY = oh * rb.baseY + wave;

        if (mx > 0 && my > 0) {
          const dx = x - mx;
          const dy = centerY - my;
          const dist = Math.hypot(dx, dy);
          const radius = ow * 0.28;
          if (dist < radius) {
            const pull = Math.sin((1 - dist / radius) * Math.PI * 0.5);
            centerY += (my - centerY) * 0.25 * pull;
          }
        }

        const yt = centerY - halfH;
        const yb = centerY + halfH;
        if (yt < minTop) minTop = yt;
        if (yb > maxBot) maxBot = yb;
        topPts.push({ x, y: yt });
        botPts.push({ x, y: yb });
      }

      const grad = offCtx.createLinearGradient(0, minTop, 0, maxBot);
      grad.addColorStop(0, colors[0]);
      grad.addColorStop(0.35, colors[1]);
      grad.addColorStop(0.68, colors[2]);
      grad.addColorStop(1, colors[3]);

      offCtx.beginPath();
      offCtx.moveTo(topPts[0].x, topPts[0].y);
      for (let i = 1; i < topPts.length; i++) {
        offCtx.lineTo(topPts[i].x, topPts[i].y);
      }
      for (let i = botPts.length - 1; i >= 0; i--) {
        offCtx.lineTo(botPts[i].x, botPts[i].y);
      }
      offCtx.closePath();
      offCtx.fillStyle = grad;
      offCtx.fill();

      // Fasci verticali luminosi tipici dell'aurora boreale
      for (let i = 0; i < topPts.length; i += 2) {
        const tp = topPts[i];
        const bp = botPts[i];
        const shimmer = 0.5 + 0.5 * Math.sin(tp.x * 0.14 + t * 0.028 + r);
        if (shimmer < 0.35) continue;

        const rayGrad = offCtx.createLinearGradient(tp.x, tp.y, tp.x, bp.y);
        rayGrad.addColorStop(0, "rgba(0,0,0,0)");
        rayGrad.addColorStop(0.45, colors[1]);
        rayGrad.addColorStop(1, "rgba(0,0,0,0)");

        offCtx.beginPath();
        offCtx.moveTo(tp.x, tp.y);
        offCtx.lineTo(tp.x, bp.y);
        offCtx.strokeStyle = rayGrad;
        offCtx.globalAlpha = shimmer * (isDark ? 0.32 : 0.22);
        offCtx.lineWidth = 4;
        offCtx.stroke();
      }
      offCtx.globalAlpha = 1;
    }

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(off, 0, 0, width, height);

    // Velo luminoso soffuso che segue il puntatore
    if (smoothMouse.x > 0 && smoothMouse.y > 0) {
      const mGrad = ctx.createRadialGradient(smoothMouse.x, smoothMouse.y, 0, smoothMouse.x, smoothMouse.y, 260);
      mGrad.addColorStop(0, isDark ? "rgba(52, 211, 153, 0.16)" : "rgba(16, 185, 129, 0.10)");
      mGrad.addColorStop(0.5, isDark ? "rgba(56, 189, 248, 0.07)" : "rgba(37, 99, 235, 0.05)");
      mGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.arc(smoothMouse.x, smoothMouse.y, 260, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (!reduceMotion) {
      requestAnimationFrame(draw);
    }
  }

  resize();
  window.addEventListener("resize", resize);
  draw();
}

function formatItalianDateTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Intl.DateTimeFormat("it-IT", {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(d);
}

function formatDayLabel(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat("it-IT", {
    weekday: "long", day: "2-digit", month: "long", year: "numeric",
  }).format(dt);
}

function getYesterdayStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
}

async function fetchJson(path) {
  const res = await fetch(`${path}?v=${Date.now()}`);
  if (!res.ok) throw new Error(`Impossibile caricare ${path}`);
  return res.json();
}

function getAllLoadedArticles() {
  return state.sections.flatMap((s) => s.articles);
}

function populateSourceFilter() {
  const allArticles = getAllLoadedArticles();
  const sources = [...new Set(allArticles.map((a) => a.source))].sort();
  const prev = state.selectedSource;
  els.sourceFilter.innerHTML = '<option value="Tutte">Tutte le fonti</option>';
  sources.forEach((src) => {
    const opt = document.createElement("option");
    opt.value = src;
    opt.textContent = src;
    els.sourceFilter.appendChild(opt);
  });
  els.sourceFilter.value = sources.includes(prev) ? prev : "Tutte";
  state.selectedSource = els.sourceFilter.value;
}

function matchesFilters(art) {
  if (state.selectedCategory !== "Tutte" && art.category !== state.selectedCategory) return false;
  if (state.selectedSource !== "Tutte" && art.source !== state.selectedSource) return false;
  const q = state.searchQuery.trim().toLowerCase();
  if (q) {
    const hay = `${art.title} ${art.summary} ${art.source}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function createCardElement(art) {
  const card = document.createElement("article");
  card.className = "card";

  if (art.image) {
    const img = document.createElement("img");
    img.className = "card-img";
    img.src = art.image;
    img.alt = art.title;
    img.loading = "lazy";
    img.onerror = () => img.remove();
    card.appendChild(img);
  }

  const body = document.createElement("div");
  body.className = "card-body";

  const meta = document.createElement("div");
  meta.className = "card-meta";
  const badge = document.createElement("span");
  badge.className = "source-badge";
  badge.textContent = art.source;
  const time = document.createElement("time");
  time.textContent = formatItalianDateTime(art.published_at);
  meta.append(badge, time);

  const h2 = document.createElement("h2");
  h2.className = "card-title";
  const link = document.createElement("a");
  link.href = art.url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = art.title;
  h2.appendChild(link);

  const summary = document.createElement("p");
  summary.className = "card-summary";
  summary.textContent = art.summary || "Clicca per consultare la circolare o l'articolo completo.";

  const actions = document.createElement("div");
  actions.className = "card-actions";
  const readLink = document.createElement("a");
  readLink.href = art.url;
  readLink.target = "_blank";
  readLink.rel = "noopener noreferrer";
  readLink.textContent = "Apri documento / articolo \u2192";
  actions.append(readLink);

  body.append(meta, h2, summary, actions);
  card.appendChild(body);
  return card;
}

function updateSentinel() {
  if (!els.sentinel) return;
  els.sentinel.innerHTML = "";
  if (state.dates.length === 0) return;

  if (state.isLoadingMore) {
    els.sentinel.textContent = "Caricamento notizie del giorno precedente...";
    return;
  }

  if (state.nextDateIndex >= state.dates.length) {
    els.sentinel.textContent = "Hai raggiunto l'inizio dell'archivio.";
    return;
  }

  const nextDate = state.dates[state.nextDateIndex];
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "load-more-btn";
  btn.textContent = `Carica ${formatDayLabel(nextDate.date)} (${nextDate.count})`;
  btn.addEventListener("click", () => loadNextArchiveDays());
  els.sentinel.appendChild(btn);
}

function renderArticles() {
  const totalAvailable = getAllLoadedArticles().length;
  let totalVisible = 0;
  els.grid.innerHTML = "";

  state.sections.forEach((sec) => {
    const filtered = sec.articles.filter(matchesFilters);
    if (filtered.length === 0) return;

    if (sec.label) {
      const divider = document.createElement("div");
      divider.className = "day-divider";
      divider.textContent = sec.label;
      els.grid.appendChild(divider);
    }

    filtered.forEach((art) => {
      els.grid.appendChild(createCardElement(art));
      totalVisible++;
    });
  });

  els.statusBar.textContent = `Visualizzate ${totalVisible} notizie su ${totalAvailable} caricate`;

  if (totalVisible === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "Nessuna notizia trovata con i filtri selezionati nei giorni caricati.";
    els.grid.appendChild(empty);
  }

  updateSentinel();
}

async function loadNextArchiveDays() {
  if (state.isLoadingMore || state.nextDateIndex >= state.dates.length) return;

  const token = state.loadToken;
  state.isLoadingMore = true;
  updateSentinel();

  let addedVisible = 0;
  let checkedDays = 0;

  try {
    while (state.nextDateIndex < state.dates.length && checkedDays < 3 && addedVisible === 0) {
      const dateEntry = state.dates[state.nextDateIndex];
      state.nextDateIndex++;

      const data = await fetchJson(`data/archive/${dateEntry.date}.json`);
      if (token !== state.loadToken) return;

      const fresh = (data.articles || []).filter((art) => !state.loadedIds.has(art.id));
      if (fresh.length === 0) continue;

      checkedDays++;
      fresh.forEach((art) => state.loadedIds.add(art.id));
      state.sections.push({
        date: dateEntry.date,
        label: formatDayLabel(dateEntry.date),
        articles: fresh,
      });

      addedVisible += fresh.filter(matchesFilters).length;
    }

    if (token !== state.loadToken) return;
    populateSourceFilter();
    renderArticles();
  } catch (err) {
    console.warn("Errore caricamento giorno precedente:", err);
  } finally {
    if (token === state.loadToken) {
      state.isLoadingMore = false;
      updateSentinel();
    }
  }
}

async function loadLatest() {
  const token = ++state.loadToken;
  state.isLoadingMore = false;
  const data = await fetchJson("data/latest.json");
  if (token !== state.loadToken) return;

  const arts = data.articles || [];
  state.sections = [{ date: null, label: null, articles: arts }];
  state.loadedIds = new Set(arts.map((a) => a.id));
  state.nextDateIndex = 0;

  els.lastUpdated.textContent = `Aggiornato: ${formatItalianDateTime(data.updated_at)}`;
  populateSourceFilter();
  renderArticles();
}

async function loadArchiveDate(dateStr) {
  const token = ++state.loadToken;
  state.isLoadingMore = false;
  const data = await fetchJson(`data/archive/${dateStr}.json`);
  if (token !== state.loadToken) return;

  const arts = data.articles || [];
  state.sections = [{ date: dateStr, label: formatDayLabel(dateStr), articles: arts }];
  state.loadedIds = new Set(arts.map((a) => a.id));

  const idx = state.dates.findIndex((d) => d.date === dateStr);
  state.nextDateIndex = idx >= 0 ? idx + 1 : state.dates.length;

  populateSourceFilter();
  renderArticles();
}

function updateThemeUI(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  els.themeToggle.textContent = theme === "dark" ? "Dark" : "Light";
}

async function init() {
  initAmbientParticles();

  const sentinel = document.createElement("div");
  sentinel.id = "scroll-sentinel";
  sentinel.className = "scroll-sentinel";
  els.grid.insertAdjacentElement("afterend", sentinel);
  els.sentinel = sentinel;

  const savedTheme = localStorage.getItem("caf-wire-theme") || "dark";
  updateThemeUI(savedTheme);

  const brandHome = document.getElementById("brand-home");
  if (brandHome) {
    brandHome.addEventListener("click", async (e) => {
      e.preventDefault();
      state.selectedCategory = "Tutte";
      state.selectedSource = "Tutte";
      state.searchQuery = "";
      els.searchInput.value = "";
      els.sourceFilter.value = "Tutte";
      els.archiveSelect.value = "";

      els.dateTabs.querySelectorAll(".tab-btn").forEach((b) => {
        b.classList.toggle("active", b.dataset.mode === "latest");
      });
      els.categoryPills.querySelectorAll(".pill").forEach((p) => {
        p.classList.toggle("active", p.dataset.category === "Tutte");
      });

      await loadLatest();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  els.themeToggle.addEventListener("click", () => {
    const curr = document.documentElement.getAttribute("data-theme");
    const next = curr === "dark" ? "light" : "dark";
    localStorage.setItem("caf-wire-theme", next);
    updateThemeUI(next);
  });

  try {
    const datesData = await fetchJson("data/dates.json");
    state.dates = datesData.dates || [];

    const yesterdayStr = getYesterdayStr();
    const hasYesterday = state.dates.some((d) => d.date === yesterdayStr);
    if (hasYesterday) {
      els.btnYesterday.disabled = false;
      els.btnYesterday.dataset.date = yesterdayStr;
    } else if (state.dates.length > 1) {
      els.btnYesterday.disabled = false;
      els.btnYesterday.dataset.date = state.dates[1].date;
    }

    state.dates.forEach((d) => {
      const opt = document.createElement("option");
      opt.value = d.date;
      opt.textContent = `${formatDayLabel(d.date)} (${d.count})`;
      els.archiveSelect.appendChild(opt);
    });
  } catch (e) {
    console.warn("Archivio date non ancora disponibile:", e);
  }

  els.dateTabs.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      els.dateTabs.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      els.archiveSelect.value = "";
      if (btn.dataset.mode === "latest") {
        await loadLatest();
      } else if (btn.dataset.date) {
        await loadArchiveDate(btn.dataset.date);
      }
    });
  });

  els.archiveSelect.addEventListener("change", async (e) => {
    const dateVal = e.target.value;
    if (!dateVal) return;
    els.dateTabs.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    await loadArchiveDate(dateVal);
  });

  els.categoryPills.querySelectorAll(".pill").forEach((pill) => {
    pill.addEventListener("click", () => {
      els.categoryPills.querySelectorAll(".pill").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      state.selectedCategory = pill.dataset.category;
      renderArticles();
    });
  });

  els.sourceFilter.addEventListener("change", (e) => {
    state.selectedSource = e.target.value;
    renderArticles();
  });

  els.searchInput.addEventListener("input", (e) => {
    state.searchQuery = e.target.value;
    renderArticles();
  });

  try {
    await loadLatest();
  } catch (err) {
    els.grid.innerHTML = `<div class="empty-state">Nessun dato trovato. Avvia prima la GitHub Action o esegui <code>python scripts/fetch_news.py</code>.</div>`;
  }

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          loadNextArchiveDays();
        }
      },
      { rootMargin: "240px" }
    );
    observer.observe(sentinel);
  }
}

init();
