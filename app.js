// Configurazione invio proposte via Web3Forms
const FEEDBACK_CONFIG = {
  web3formsKey: "72954fd7-1e39-4fbd-b3f9-a8331400e508",
  githubRepo: "Zanna1970/CAF_Wire",
};

const SOURCE_COLORS = {
  "Ministero del Lavoro": 2,
  "OCST \u00b7 Frontalieri": 7,
  "VareseNews \u00b7 Frontalieri": 8,
  "FISCOeTASSE": 9,
  "Lavoro e Diritti": 10,
  "PMI.it": 11,
};

function getSourceColorIndex(sourceName) {
  if (sourceName.startsWith("Agenzia Entrate")) return 0;
  if (sourceName.startsWith("INPS")) return 3;
  if (Object.prototype.hasOwnProperty.call(SOURCE_COLORS, sourceName)) {
    return SOURCE_COLORS[sourceName];
  }
  let hash = 0;
  for (let i = 0; i < sourceName.length; i++) {
    hash = (hash * 31 + sourceName.charCodeAt(i)) >>> 0;
  }
  return hash % 12;
}

const FAV_KEY = "caf-wire-favorites";

function loadFavoritesFromStorage() {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

const state = {
  sections: [],
  loadedIds: new Set(),
  favorites: loadFavoritesFromStorage(),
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
  favCount: document.getElementById("fav-count"),
  sentinel: null,
};

function saveFavorites() {
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(state.favorites));
  } catch (e) {
    console.warn("Impossibile salvare i preferiti:", e);
  }
  updateFavCount();
}

function isFavorite(id) {
  return state.favorites.some((item) => item.id === id);
}

function updateFavCount() {
  if (els.favCount) {
    els.favCount.textContent = String(state.favorites.length);
  }
}

function toggleFavorite(art, btnEl) {
  const exists = isFavorite(art.id);
  if (exists) {
    state.favorites = state.favorites.filter((item) => item.id !== art.id);
  } else {
    state.favorites.unshift({
      id: art.id,
      title: art.title,
      url: art.url,
      summary: art.summary || "",
      image: art.image || "",
      source: art.source,
      category: art.category,
      published_at: art.published_at,
      date: art.date,
    });
  }
  saveFavorites();

  if (state.selectedCategory === "Preferiti") {
    populateSourceFilter();
    renderArticles();
  } else if (btnEl) {
    const saved = !exists;
    btnEl.classList.toggle("saved", saved);
    btnEl.textContent = saved ? "\u2605 Salvata" : "\u2606 Salva";
    btnEl.setAttribute("aria-pressed", String(saved));
  }
}

function initAboutModal() {
  const openBtn = document.getElementById("open-about");
  const closeBtn = document.getElementById("close-about");
  const modal = document.getElementById("about-modal");

  if (!openBtn || !modal) return;

  openBtn.addEventListener("click", () => {
    modal.hidden = false;
  });

  if (closeBtn) {
    closeBtn.addEventListener("click", () => {
      modal.hidden = true;
    });
  }

  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.hidden = true;
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) modal.hidden = true;
  });
}

function initFeedbackModal() {
  const openBtn = document.getElementById("open-feedback");
  const closeBtn = document.getElementById("close-feedback");
  const modal = document.getElementById("feedback-modal");
  const form = document.getElementById("feedback-form");
  const statusEl = document.getElementById("fb-status");
  const submitBtn = document.getElementById("fb-submit");

  if (!openBtn || !modal || !form) return;

  function openModal() {
    statusEl.hidden = true;
    statusEl.className = "form-feedback";
    modal.hidden = false;
    document.getElementById("fb-message")?.focus();
  }

  function closeModal() {
    modal.hidden = true;
  }

  openBtn.addEventListener("click", openModal);
  if (closeBtn) closeBtn.addEventListener("click", closeModal);

  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !modal.hidden) closeModal();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const type = document.getElementById("fb-type").value;
    const author = document.getElementById("fb-author").value.trim() || "Anonimo";
    const message = document.getElementById("fb-message").value.trim();
    if (!message) return;

    if (FEEDBACK_CONFIG.web3formsKey) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Invio...";
      statusEl.hidden = true;

      try {
        const res = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            access_key: FEEDBACK_CONFIG.web3formsKey,
            subject: `[Caf Wire] ${type}`,
            from_name: `Caf Wire (${author})`,
            tipo: type,
            autore: author,
            message,
          }),
        });
        const data = await res.json();
        if (data.success) {
          statusEl.textContent = "Grazie! Il tuo messaggio \u00e8 stato inviato correttamente.";
          statusEl.className = "form-feedback";
          statusEl.hidden = false;
          form.reset();
        } else {
          throw new Error(data.message || "Errore durante l'invio");
        }
      } catch (err) {
        statusEl.textContent = "Errore nell'invio. Puoi riprovare o usare il link GitHub qui sotto.";
        statusEl.className = "form-feedback error";
        statusEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Invia messaggio";
      }
      return;
    }

    const title = encodeURIComponent(`[${type}] Proposta da ${author}`);
    const body = encodeURIComponent(`**Tipo:** ${type}\n**Autore:** ${author}\n\n**Dettagli / Link fonte:**\n${message}`);
    const url = `https://github.com/${FEEDBACK_CONFIG.githubRepo}/issues/new?title=${title}&body=${body}`;
    window.open(url, "_blank", "noopener,noreferrer");
    closeModal();
  });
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

function formatDayParts(dateStr) {
  if (!dateStr) return { day: "--", month: "", weekday: "", tag: "" };
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const day = String(d).padStart(2, "0");
  const month = new Intl.DateTimeFormat("it-IT", { month: "short" })
    .format(dt)
    .replace(".", "")
    .toUpperCase();
  const weekday = new Intl.DateTimeFormat("it-IT", { weekday: "long" }).format(dt);

  const now = new Date();
  const todayStr = now.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  const yesterdayStr = yest.toLocaleDateString("sv-SE", { timeZone: "Europe/Rome" });

  let tag = "";
  if (dateStr === todayStr) tag = "Oggi";
  else if (dateStr === yesterdayStr) tag = "Ieri";

  return { day, month: `${month} ${y}`, weekday, tag };
}

function getArticleDateKey(art) {
  if (art.date) return art.date;
  if (art.published_at) return art.published_at.slice(0, 10);
  return "Senza data";
}

function groupArticlesByDate(articles) {
  const map = new Map();
  articles.forEach((art) => {
    const key = getArticleDateKey(art);
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(art);
  });
  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([date, items]) => ({ date, articles: items }));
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
  const pool = state.selectedCategory === "Preferiti" ? state.favorites : getAllLoadedArticles();
  const sources = [...new Set(pool.map((a) => a.source))].sort();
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
  if (
    state.selectedCategory !== "Tutte" &&
    state.selectedCategory !== "Preferiti" &&
    art.category !== state.selectedCategory
  ) {
    return false;
  }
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
  badge.dataset.color = String(getSourceColorIndex(art.source));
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

  const saved = isFavorite(art.id);
  const favBtn = document.createElement("button");
  favBtn.type = "button";
  favBtn.className = saved ? "fav-btn saved" : "fav-btn";
  favBtn.textContent = saved ? "\u2605 Salvata" : "\u2606 Salva";
  favBtn.setAttribute("aria-pressed", String(saved));
  favBtn.title = saved ? "Rimuovi dai preferiti" : "Aggiungi ai preferiti";
  favBtn.addEventListener("click", () => toggleFavorite(art, favBtn));

  actions.append(readLink, favBtn);
  body.append(meta, h2, summary, actions);
  card.appendChild(body);
  return card;
}

function createDaySectionElement(dateStr, articles) {
  const section = document.createElement("section");
  section.className = "day-section";

  const aside = document.createElement("aside");
  aside.className = "day-aside";
  const sticky = document.createElement("div");
  sticky.className = "day-sticky-card";

  const parts = formatDayParts(dateStr);
  if (parts.tag) {
    const tagEl = document.createElement("span");
    tagEl.className = "day-rel-tag";
    tagEl.textContent = parts.tag;
    sticky.appendChild(tagEl);
  }

  const numEl = document.createElement("span");
  numEl.className = "day-num";
  numEl.textContent = parts.day;

  const monthEl = document.createElement("span");
  monthEl.className = "day-month";
  monthEl.textContent = parts.month;

  const weekdayEl = document.createElement("span");
  weekdayEl.className = "day-weekday";
  weekdayEl.textContent = parts.weekday;

  sticky.append(numEl, monthEl, weekdayEl);
  aside.appendChild(sticky);

  const cardsWrap = document.createElement("div");
  cardsWrap.className = "day-cards";
  articles.forEach((art) => {
    cardsWrap.appendChild(createCardElement(art));
  });

  section.append(aside, cardsWrap);
  return section;
}

function updateSentinel() {
  if (!els.sentinel) return;

  if (state.selectedCategory === "Preferiti") {
    els.sentinel.style.display = "none";
    return;
  }

  els.sentinel.style.display = "flex";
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
  els.grid.innerHTML = "";

  if (state.selectedCategory === "Preferiti") {
    const filteredFavs = state.favorites.filter(matchesFilters);
    els.statusBar.textContent = `Preferiti salvati: ${filteredFavs.length} su ${state.favorites.length}`;

    if (filteredFavs.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent =
        state.favorites.length === 0
          ? "Non hai ancora salvato nessuna notizia. Premi \u00ab\u2606 Salva\u00bb su una notizia per aggiungerla ai tuoi preferiti."
          : "Nessun preferito trovato con i filtri selezionati.";
      els.grid.appendChild(empty);
    } else {
      groupArticlesByDate(filteredFavs).forEach((sec) => {
        els.grid.appendChild(createDaySectionElement(sec.date, sec.articles));
      });
    }

    updateSentinel();
    return;
  }

  const totalAvailable = getAllLoadedArticles().length;
  let totalVisible = 0;

  state.sections.forEach((sec) => {
    const filtered = sec.articles.filter(matchesFilters);
    if (filtered.length === 0) return;

    els.grid.appendChild(createDaySectionElement(sec.date, filtered));
    totalVisible += filtered.length;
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
  if (state.selectedCategory === "Preferiti") return;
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

      const existingSec = state.sections.find((s) => s.date === dateEntry.date);
      if (existingSec) {
        existingSec.articles.push(...fresh);
      } else {
        state.sections.push({
          date: dateEntry.date,
          articles: fresh,
        });
      }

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
  state.sections = groupArticlesByDate(arts);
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
  state.sections = [{ date: dateStr, articles: arts }];
  state.loadedIds = new Set(arts.map((a) => a.id));

  const idx = state.dates.findIndex((d) => d.date === dateStr);
  state.nextDateIndex = idx >= 0 ? idx + 1 : state.dates.length;

  populateSourceFilter();
  renderArticles();
}

function updateThemeUI(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  // Mostra il tema verso cui si passa al clic
  els.themeToggle.textContent = theme === "dark" ? "Light" : "Dark";
}

async function init() {
  initAboutModal();
  initFeedbackModal();

  const sentinel = document.createElement("div");
  sentinel.id = "scroll-sentinel";
  sentinel.className = "scroll-sentinel";
  els.grid.insertAdjacentElement("afterend", sentinel);
  els.sentinel = sentinel;

  const savedTheme = localStorage.getItem("caf-wire-theme") || "dark";
  updateThemeUI(savedTheme);
  updateFavCount();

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
    if (state.selectedCategory === "Preferiti") {
      state.selectedCategory = "Tutte";
      els.categoryPills.querySelectorAll(".pill").forEach((p) => {
        p.classList.toggle("active", p.dataset.category === "Tutte");
      });
    }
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
      populateSourceFilter();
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
