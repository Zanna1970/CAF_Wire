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

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let width = 0;
  let height = 0;
  let orbs = [];
  let t = 0;
  const mouse = { x: -999, y: -999 };

  const darkPalette = [
    "59, 130, 246",   // blu
    "56, 189, 248",   // ciano
    "16, 185, 129",   // smeraldo
    "139, 92, 246",   // viola tenue
  ];

  const lightPalette = [
    "37, 99, 235",    // blu
    "14, 165, 233",   // azzurro
    "5, 150, 105",    // verde acqua
    "99, 102, 241",   // indaco
  ];

  function buildOrbs() {
    const count = Math.max(24, Math.min(44, Math.floor((width * height) / 38000)));
    orbs = [];
    for (let i = 0; i < count; i++) {
      const layer = Math.random(); // 0 = lontano/grande, 1 = vicino/piccolo
      const r = layer < 0.35 ? 55 + Math.random() * 55 : layer < 0.75 ? 28 + Math.random() * 34 : 14 + Math.random() * 18;
      orbs.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r,
        vy: -(0.18 + layer * 0.38),
        swayAmp: 0.18 + Math.random() * 0.35,
        swaySpeed: 0.008 + Math.random() * 0.012,
        phase: Math.random() * Math.PI * 2,
        colorIdx: i % 4,
        softOnly: layer < 0.35, // le sfere lontane sono piu sfocate senza bordo
        baseAlpha: layer < 0.35 ? 0.14 : layer < 0.75 ? 0.22 : 0.28,
      });
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildOrbs();
  }

  window.addEventListener("mousemove", (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });

  document.addEventListener("mouseleave", () => {
    mouse.x = -999;
    mouse.y = -999;
  });

  function draw() {
    if (width === 0 || height === 0) {
      requestAnimationFrame(draw);
      return;
    }

    ctx.clearRect(0, 0, width, height);
    const isDark = document.documentElement.getAttribute("data-theme") !== "light";
    const palette = isDark ? darkPalette : lightPalette;

    if (!reduceMotion) {
      t += 1;
    }

    ctx.save();
    ctx.globalCompositeOperation = isDark ? "screen" : "source-over";

    // Alone soffuso intorno al cursore
    if (mouse.x > 0 && mouse.y > 0) {
      const mGrad = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 200);
      mGrad.addColorStop(0, isDark ? "rgba(56, 189, 248, 0.12)" : "rgba(37, 99, 235, 0.08)");
      mGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = mGrad;
      ctx.beginPath();
      ctx.arc(mouse.x, mouse.y, 200, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < orbs.length; i++) {
      const orb = orbs[i];

      if (!reduceMotion) {
        orb.y += orb.vy;
        orb.x += Math.sin(t * orb.swaySpeed + orb.phase) * orb.swayAmp;

        // Spinta morbida quando passa il cursore
        if (mouse.x > 0 && mouse.y > 0) {
          const dx = orb.x - mouse.x;
          const dy = orb.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          const limit = 160 + orb.r * 0.5;
          if (dist < limit && dist > 1) {
            const push = (1 - dist / limit) * 1.1;
            orb.x += (dx / dist) * push;
            orb.y += (dy / dist) * push;
          }
        }

        if (orb.y < -orb.r - 20) {
          orb.y = height + orb.r + 20;
          orb.x = Math.random() * width;
        }
        if (orb.x < -orb.r - 20) orb.x = width + orb.r + 20;
        if (orb.x > width + orb.r + 20) orb.x = -orb.r - 20;
      }

      const rgb = palette[orb.colorIdx];
      const pulse = 0.85 + 0.15 * Math.sin(t * 0.02 + orb.phase);
      const alpha = orb.baseAlpha * pulse * (isDark ? 1 : 0.72);

      const grad = ctx.createRadialGradient(orb.x, orb.y, orb.r * 0.08, orb.x, orb.y, orb.r);
      if (orb.softOnly) {
        grad.addColorStop(0, `rgba(${rgb}, ${alpha * 0.85})`);
        grad.addColorStop(0.55, `rgba(${rgb}, ${alpha * 0.35})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
      } else {
        // Anello morbido tipico dell'effetto bokeh fotografico
        grad.addColorStop(0, `rgba(${rgb}, ${alpha * 0.42})`);
        grad.addColorStop(0.68, `rgba(${rgb}, ${alpha * 0.28})`);
        grad.addColorStop(0.86, `rgba(${rgb}, ${alpha * 0.78})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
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
