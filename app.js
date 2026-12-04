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
  categoryPills: document.getElementById("category-pills"),
  themeToggle: document.getElementById("theme-toggle"),
  sentinel: null,
};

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

    state.dates.forEach((d) => {
      const opt = document.createElement("option");
      opt.value = d.date;
      opt.textContent = `${formatDayLabel(d.date)} (${d.count})`;
      els.archiveSelect.appendChild(opt);
    });
  } catch (e) {
    console.warn("Archivio date non ancora disponibile:", e);
  }

  els.archiveSelect.addEventListener("change", async (e) => {
    const dateVal = e.target.value;
    if (!dateVal) {
      await loadLatest();
    } else {
      await loadArchiveDate(dateVal);
    }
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
