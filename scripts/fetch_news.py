import hashlib
import json
import re
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path
from time import mktime
from urllib.parse import urljoin
from zoneinfo import ZoneInfo

import feedparser
import requests
from bs4 import BeautifulSoup

ROME_TZ = ZoneInfo("Europe/Rome")
DATA_DIR = Path("data")
ARCHIVE_DIR = DATA_DIR / "archive"

IT_MONTHS = {
    "gennaio": 1, "febbraio": 2, "marzo": 3, "aprile": 4,
    "maggio": 5, "giugno": 6, "luglio": 7, "agosto": 8,
    "settembre": 9, "ottobre": 10, "novembre": 11, "dicembre": 12,
}

FEEDS = [
    # Frontalieri · Ticino & Italia (tutte gratuite)
    {
        "name": "VareseNews \u00b7 Frontalieri",
        "url": "https://www.varesenews.it/feed/",
        "category": "Frontalieri",
        "max_items": 10,
        "frontalieri_filter": True,
    },
    {
        "name": "Frontalieri \u00b7 Ticino & Svizzera",
        "url": "https://news.google.com/rss/search?q=(frontalieri+OR+frontaliere)+(fisco+OR+tasse+OR+%22imposta+alla+fonte%22+OR+ristorni+OR+LPP+OR+pilastro+OR+telelavoro+OR+%22tassa+salute%22+OR+figli+OR+OCST)&hl=it&gl=CH&ceid=CH:it",
        "category": "Frontalieri",
        "max_items": 12,
        "google_news": True,
        "max_age_days": 45,
        "frontalieri_filter": True,
    },
    {
        "name": "Frontalieri \u00b7 Italia & Confine",
        "url": "https://news.google.com/rss/search?q=(frontalieri+OR+frontaliere)+(Svizzera+OR+Ticino)+(fisco+OR+730+OR+INPS+OR+NASPI+OR+franchigia+OR+%22tassa+salute%22+OR+ristorni+OR+pensione+OR+telelavoro)&hl=it&gl=IT&ceid=IT:it",
        "category": "Frontalieri",
        "max_items": 12,
        "google_news": True,
        "max_age_days": 45,
        "frontalieri_filter": True,
    },

    # Agenzia delle Entrate (Sito Ufficiale - filtrata sui servizi CAF)
    {
        "name": "Agenzia Entrate \u00b7 News",
        "url": "https://www.agenziaentrate.gov.it/portale/c/portal/rss/entrate?idrss=79b071d0-a537-4a3d-86cc-7a7d5a36f2a9",
        "category": "Agenzia Entrate",
        "max_items": 15,
        "caf_filter": True,
    },
    {
        "name": "Agenzia Entrate \u00b7 Normativa e Prassi",
        "url": "https://www.agenziaentrate.gov.it/portale/c/portal/rss/entrate?idrss=0753fcb1-1a42-4f8c-f40d-02793c6aefb4",
        "category": "Agenzia Entrate",
        "max_items": 15,
        "caf_filter": True,
    },

    # INPS & Ministero del Lavoro (Siti Ufficiali - filtrati sui servizi CAF)
    {
        "name": "INPS \u00b7 News",
        "url": "https://www.inps.it/it/it.rss.news.xml",
        "category": "INPS & Lavoro",
        "max_items": 15,
        "caf_filter": True,
    },
    {
        "name": "INPS \u00b7 Circolari",
        "url": "https://www.inps.it/it/it.rss.circolari.xml",
        "category": "INPS & Lavoro",
        "max_items": 15,
        "caf_filter": True,
    },
    {
        "name": "INPS \u00b7 Messaggi",
        "url": "https://www.inps.it/it/it.rss.messaggi.xml",
        "category": "INPS & Lavoro",
        "max_items": 15,
        "caf_filter": True,
    },
    {
        "name": "INPS \u00b7 Comunicati",
        "url": "https://www.inps.it/it/it.rss.comunicati.xml",
        "category": "INPS & Lavoro",
        "max_items": 12,
        "caf_filter": True,
    },
    {
        "name": "Ministero del Lavoro",
        "url": "https://www.lavoro.gov.it/_layouts/15/Lavoro.Web/AppPages/RSS",
        "category": "INPS & Lavoro",
        "max_items": 12,
        "caf_filter": True,
    },

    # Fisco & Prassi (solo testate 100% gratuite, filtrate sui servizi CAF)
    {
        "name": "FISCOeTASSE",
        "url": "https://www.fiscoetasse.com/feed",
        "category": "Fisco & Prassi",
        "max_items": 15,
        "caf_filter": True,
    },
    {
        "name": "Lavoro e Diritti",
        "url": "https://www.lavoroediritti.com/feed",
        "category": "Fisco & Prassi",
        "max_items": 15,
        "caf_filter": True,
    },
    {
        "name": "PMI.it",
        "url": "https://www.pmi.it/feed",
        "category": "Fisco & Prassi",
        "max_items": 15,
        "caf_filter": True,
    },
]

REMOVED_SOURCES = {
    "IPSOA \u00b7 Fisco",
    "IPSOA \u00b7 Lavoro",
    "Il Sole 24 Ore \u00b7 Norme e Tributi",
}

# Esclude bandi, gare, temi solo societari, telefonia/tariffe, sport e cronaca
STRICT_EXCLUDE = re.compile(
    r"\b(bando di gara|procedura aperta|procedura negoziata|affidamento del servizio|"
    r"brokeraggio assicurativo|elenco cig|appalto|soggiorni invernali|soggiorni estivi|"
    r"case del maestro|borse di studio|concorso pubblico|concorsi pubblici|"
    r"cassa integrazione|cigo|cigs|fondo di solidariet\u00e0|fondi di solidariet\u00e0|"
    r"transfer pricing|consolidato fiscale|fusione societaria|scissione|dogane|accise|"
    r"marittimi|pescatori|aziende agricole|omicidio|omicidi|ergastolo|delitto|rapina|"
    r"incidente stradale|allarme bomba|traffico in tilt|code al valico|"
    r"telefonia|tariffe|tariffa|giga|5g|sim dati|esim|iliad|vodafone|windtre|fastweb|"
    r"postemobile|kena|very mobile|coopvoce|smartphone|smartwatch|fibra ottica|banda larga|"
    r"pay tv|offerte mobile|offerte telefonia|migliori tariffe|a confronto|"
    r"conto corrente|conti correnti|carta di credito|carte di credito|rc auto|bollo auto|"
    r"calcio|calciomercato|calciatore|calciatori|basket|pallacanestro|cestista|openjobmetis|"
    r"hockey|ciclismo|ciclista|gran fondo|tennis|volley|pallavolo|nuoto|atletica|podismo|"
    r"maratona|formula 1|motogp|serie a|serie b|serie c|serie d|champions league|"
    r"campionato|classifica|playoff|playout|derby|allenatore|stadio|palazzetto|"
    r"lugano fc|fc lugano|hc lugano|ambr\u00ec|varese calcio|pallacanestro varese|"
    r"torneo|trofeo|medaglia|podio|coppa italia|gol|rigore|partita|sport|sportivo|sportiva|nba)\b",
    re.IGNORECASE,
)

# Acronimi CAF solo maiuscoli per evitare falsi positivi
CAF_ACRONYMS = re.compile(r"\b(?:RED|CU|DSU|ISEE|IMU|TARI|ADI|SFL|RLI|SPID|CAF|NASPI)\b")

# Tutti gli ambiti operativi CAF
CAF_SERVICES_KEYWORDS = re.compile(
    r"\b(730|modello 730|modello redditi|redditi pf|dichiarazione dei redditi|precompilata|"
    r"certificazione unica|irpef|detrazione|detrazioni|deduzione|deduzioni|"
    r"familiari a carico|spese sanitarie|ristrutturazione|ecobonus|superbonus|sismabonus|"
    r"bonus mobili|barriere architettoniche|bonus casa|forfettario|regime forfettario|"
    r"apertura partita iva|lavoratori autonomi|contenzioso tributario|cartella esattoriale|"
    r"cartelle esattoriali|rottamazione|definizione agevolata|avviso bonario|controllo formale|"
    r"f24|ravvedimento|visto di conformit\u00e0|isee|dsu|bonus sociali|bonus sociale|bonus bollette|"
    r"carta dedicata a te|assegno di inclusione|supporto per la formazione|campagna red|modello red|"
    r"icric|iclav|accas|acc\.as|assegno unico|bonus nido|bonus nuovi nati|assegno sociale|"
    r"invalidit\u00e0 civile|legge 104|caregiver|pensione|pensioni|ape sociale|opzione donna|dis-coll|"
    r"imu|tari|cedolare secca|canone concordato|contratto di locazione|contratti di locazione|"
    r"locazione|locazioni|affitti brevi|modello rli|catasto|visura|visure|voltura|volture|"
    r"variazione immobiliare|prima casa|successione|successioni|lavoro domestico|"
    r"colf|badante|badanti|baby sitter|governanti|spid|firma elettronica|"
    r"assistenza fiscale|frontalieri|frontaliere)\b",
    re.IGNORECASE,
)

# Per i frontalieri servono sia il tema frontalieri che il contesto fiscale/lavorativo
FRONTALIERI_CORE = re.compile(
    r"\b(frontalieri|frontaliere|frontalierato|imposta alla fonte|"
    r"tassa salute|tassa sulla salute|ocst|ristorni)\b",
    re.IGNORECASE,
)

FRONTALIERI_FISCAL = re.compile(
    r"\b(fisco|fiscale|fiscali|tasse|tassa|tassazione|imposta|imposte|imposizione|"
    r"irpef|730|redditi|franchigia|ristorni|lpp|secondo pilastro|ii pilastro|avs|"
    r"pensione|pensioni|naspi|ladi|disoccupazione|telelavoro|smart working|figli a carico|"
    r"deduzioni|detrazioni|decreto omnibus|vecchi frontalieri|nuovi frontalieri|"
    r"scambio automatico|accordo|accordi|ocst|inps|agenzia delle entrate|sindacato|stipendio|busta paga)\b",
    re.IGNORECASE,
)

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
}


def normalize_title(title: str) -> str:
    no_accents = "".join(
        ch for ch in unicodedata.normalize("NFKD", title.lower()) if not unicodedata.combining(ch)
    )
    return re.sub(r"[^a-z0-9]+", "", no_accents)


def is_relevant(title: str, summary: str, caf_filter: bool = False, frontalieri_filter: bool = False) -> bool:
    text = f"{title} {summary}"
    if STRICT_EXCLUDE.search(text):
        return False
    if frontalieri_filter:
        return bool(FRONTALIERI_CORE.search(text) and FRONTALIERI_FISCAL.search(text))
    if caf_filter:
        return bool(CAF_ACRONYMS.search(text) or CAF_SERVICES_KEYWORDS.search(text))
    return True


def clean_html(raw_html: str, max_len: int = 280) -> str:
    if not raw_html:
        return ""
    soup = BeautifulSoup(raw_html, "html.parser")
    text = soup.get_text(separator=" ", strip=True)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > max_len:
        text = text[: max_len - 3].rsplit(" ", 1)[0] + "..."
    return text


def extract_image(entry) -> str:
    for key in ("media_content", "media_thumbnail"):
        media = entry.get(key)
        if isinstance(media, list) and media:
            url = media[0].get("url", "")
            if url.startswith("http"):
                return url
    for enc in entry.get("enclosures", []):
        if enc.get("type", "").startswith("image/") and enc.get("href", "").startswith("http"):
            return enc["href"]
    html_parts = []
    if entry.get("summary"):
        html_parts.append(entry["summary"])
    for c in entry.get("content", []):
        html_parts.append(c.get("value", ""))
    for part in html_parts:
        soup = BeautifulSoup(part, "html.parser")
        img = soup.find("img")
        if img and img.get("src", "").startswith("http"):
            return img["src"]
    return ""


def parse_date(entry) -> datetime:
    for field in ("published_parsed", "updated_parsed"):
        parsed = entry.get(field)
        if parsed:
            dt_utc = datetime.fromtimestamp(mktime(parsed), tz=timezone.utc)
            return dt_utc.astimezone(ROME_TZ)
    return datetime.now(ROME_TZ)


def parse_italian_date(text: str) -> datetime | None:
    m = re.search(
        r"\b(\d{1,2})\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+(\d{4})\b",
        text,
        re.IGNORECASE,
    )
    if not m:
        return None
    day = int(m.group(1))
    month = IT_MONTHS[m.group(2).lower()]
    year = int(m.group(3))
    return datetime(year, month, day, 9, 0, tzinfo=ROME_TZ)


def make_id(url: str, title: str) -> str:
    base = (url or title).encode("utf-8")
    return hashlib.sha256(base).hexdigest()[:16]


def load_json(path: Path, default):
    if path.exists():
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            return default
    return default


def save_json(path: Path, payload) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")


def fetch_ocst_frontalieri(now_rome: datetime) -> list[dict]:
    base_url = "https://www.ocst.ch/frontalieri/news-frontalieri"
    rss_url = f"{base_url}?format=feed&type=rss"
    items = []

    print("Scaricamento: OCST \u00b7 Frontalieri...")
    try:
        resp_rss = requests.get(rss_url, headers=HEADERS, timeout=20)
        if resp_rss.status_code == 200 and "<rss" in resp_rss.text[:400].lower():
            parsed = feedparser.parse(resp_rss.content)
            for entry in parsed.entries[:10]:
                title = clean_html(entry.get("title", ""), max_len=210)
                link = (entry.get("link") or "").strip()
                if not title or not link:
                    continue
                summary = clean_html(entry.get("summary") or "", max_len=260)
                pub_dt = parse_date(entry)
                if pub_dt > now_rome + timedelta(hours=2):
                    pub_dt = now_rome
                items.append({
                    "id": make_id(link, title),
                    "title": title,
                    "url": link,
                    "summary": summary,
                    "image": extract_image(entry),
                    "source": "OCST \u00b7 Frontalieri",
                    "category": "Frontalieri",
                    "published_at": pub_dt.isoformat(),
                    "date": pub_dt.strftime("%Y-%m-%d"),
                })
            if items:
                return items
    except Exception as exc:
        print(f"  [!] OCST RSS non disponibile ({exc}), passo a lettura pagina...")

    try:
        resp = requests.get(base_url, headers=HEADERS, timeout=25)
        resp.raise_for_status()
        soup = BeautifulSoup(resp.text, "html.parser")
        seen_links = set()

        for a in soup.find_all("a", href=True):
            href = a["href"].strip()
            if "/frontalieri/news-frontalieri/" not in href:
                continue
            if "?" in href or href.rstrip("/") == "/frontalieri/news-frontalieri":
                continue

            title = clean_html(a.get_text(" ", strip=True), max_len=210)
            if not title or len(title) < 12 or title.lower().startswith("leggi tutto"):
                continue

            full_url = urljoin("https://www.ocst.ch", href)
            if full_url in seen_links:
                continue
            seen_links.add(full_url)

            container = a.find_parent(["article", "div", "section"]) or a.parent
            block_text = container.get_text(" ", strip=True) if container else ""
            pub_dt = parse_italian_date(block_text) or now_rome
            if pub_dt > now_rome + timedelta(hours=2):
                pub_dt = now_rome

            summary = ""
            if container:
                for p in container.find_all("p"):
                    p_txt = clean_html(p.get_text(" ", strip=True), max_len=260)
                    if len(p_txt) > 35 and p_txt != title:
                        summary = p_txt
                        break

            items.append({
                "id": make_id(full_url, title),
                "title": title,
                "url": full_url,
                "summary": summary,
                "image": "",
                "source": "OCST \u00b7 Frontalieri",
                "category": "Frontalieri",
                "published_at": pub_dt.isoformat(),
                "date": pub_dt.strftime("%Y-%m-%d"),
            })
            if len(items) >= 10:
                break
    except Exception as exc:
        print(f"  [!] Errore su OCST Frontalieri: {exc}")

    return items


def main():
    ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)
    now_rome = datetime.now(ROME_TZ)
    fetched_articles = []
    seen_titles = set()

    for ocst_art in fetch_ocst_frontalieri(now_rome):
        norm = normalize_title(ocst_art["title"])
        if norm and norm not in seen_titles:
            seen_titles.add(norm)
            fetched_articles.append(ocst_art)

    for feed_cfg in FEEDS:
        print(f"Scaricamento: {feed_cfg['name']}...")
        try:
            resp = requests.get(feed_cfg["url"], headers=HEADERS, timeout=25)
            resp.raise_for_status()
            parsed = feedparser.parse(resp.content)
        except Exception as exc:
            print(f"  [!] Errore su {feed_cfg['name']}: {exc}")
            continue

        count = 0
        is_gnews = bool(feed_cfg.get("google_news"))
        max_age_days = feed_cfg.get("max_age_days")

        entries = parsed.entries
        if is_gnews:
            entries = sorted(entries, key=parse_date, reverse=True)

        for entry in entries:
            if count >= feed_cfg["max_items"]:
                break

            title = clean_html(entry.get("title", ""), max_len=210)
            link = (entry.get("link") or "").strip()
            if not title or not link:
                continue

            source_name = feed_cfg["name"]
            if is_gnews:
                publisher = (entry.get("source") or {}).get("title", "").strip()
                if publisher:
                    source_name = publisher
                    suffix = f" - {publisher}"
                    if title.endswith(suffix):
                        title = title[: -len(suffix)].strip()

            raw_summary = entry.get("summary") or ""
            if not raw_summary and entry.get("content"):
                raw_summary = entry["content"][0].get("value", "")
            summary = "" if is_gnews else clean_html(raw_summary, max_len=260)

            if not is_relevant(
                title,
                summary,
                caf_filter=bool(feed_cfg.get("caf_filter")),
                frontalieri_filter=bool(feed_cfg.get("frontalieri_filter")),
            ):
                continue

            norm = normalize_title(title)
            if not norm or norm in seen_titles:
                continue
            seen_titles.add(norm)

            pub_dt = parse_date(entry)
            if pub_dt > now_rome + timedelta(hours=2):
                pub_dt = now_rome

            if max_age_days and (now_rome - pub_dt).days > max_age_days:
                continue

            article = {
                "id": make_id(link, title),
                "title": title,
                "url": link,
                "summary": summary,
                "image": "" if is_gnews else extract_image(entry),
                "source": source_name,
                "category": feed_cfg["category"],
                "published_at": pub_dt.isoformat(),
                "date": pub_dt.strftime("%Y-%m-%d"),
            }
            fetched_articles.append(article)
            count += 1

    by_date = {}
    for art in fetched_articles:
        by_date.setdefault(art["date"], []).append(art)

    for date_str, new_items in by_date.items():
        archive_file = ARCHIVE_DIR / f"{date_str}.json"
        existing = load_json(archive_file, {"date": date_str, "articles": []})
        merged_map = {}
        merged_titles = set()

        # Inserisce prima i nuovi (gia deduplicati), poi integra i vecchi non duplicati
        for item in new_items:
            n_t = normalize_title(item.get("title", ""))
            merged_map[item["id"]] = item
            if n_t:
                merged_titles.add(n_t)

        for item in existing.get("articles", []):
            n_t = normalize_title(item.get("title", ""))
            if item["id"] in merged_map or (n_t and n_t in merged_titles):
                continue
            merged_map[item["id"]] = item
            if n_t:
                merged_titles.add(n_t)

        merged_list = sorted(merged_map.values(), key=lambda x: x["published_at"], reverse=True)
        save_json(
            archive_file,
            {
                "date": date_str,
                "updated_at": now_rome.isoformat(),
                "count": len(merged_list),
                "articles": merged_list,
            },
        )

    archive_files = sorted(ARCHIVE_DIR.glob("*.json"), reverse=True)
    dates_index = []
    all_recent = []
    frontalieri_extra = []

    for idx, fpath in enumerate(archive_files):
        day_data = load_json(fpath, {})
        d_str = day_data.get("date") or fpath.stem
        arts = day_data.get("articles", [])
        if not arts:
            continue

        cleaned_arts = []
        day_seen_titles = set()
        changed = False
        for a in arts:
            if a.get("source") in REMOVED_SOURCES:
                changed = True
                continue
            if a.get("category") == "Frontalieri":
                if a.get("source") != "OCST \u00b7 Frontalieri" and not is_relevant(
                    a.get("title", ""), a.get("summary", ""), frontalieri_filter=True
                ):
                    changed = True
                    continue
            else:
                if not is_relevant(a.get("title", ""), a.get("summary", ""), caf_filter=True):
                    changed = True
                    continue

            n_t = normalize_title(a.get("title", ""))
            if n_t and n_t in day_seen_titles:
                changed = True
                continue
            if n_t:
                day_seen_titles.add(n_t)
            cleaned_arts.append(a)

        if changed:
            arts = cleaned_arts
            day_data["articles"] = arts
            day_data["count"] = len(arts)
            day_data["updated_at"] = now_rome.isoformat()
            save_json(fpath, day_data)

        if not arts:
            continue

        dates_index.append({"date": d_str, "count": len(arts)})
        if idx < 4:
            all_recent.extend(arts)
        elif idx < 20:
            frontalieri_extra.extend([a for a in arts if a.get("category") == "Frontalieri"])

    unique_recent = {}
    recent_titles = set()
    for a in sorted(all_recent, key=lambda x: x["published_at"], reverse=True):
        n_t = normalize_title(a.get("title", ""))
        if a["id"] in unique_recent or (n_t and n_t in recent_titles):
            continue
        unique_recent[a["id"]] = a
        if n_t:
            recent_titles.add(n_t)

    for f_art in sorted(frontalieri_extra, key=lambda x: x["published_at"], reverse=True)[:12]:
        n_t = normalize_title(f_art.get("title", ""))
        if f_art["id"] in unique_recent or (n_t and n_t in recent_titles):
            continue
        unique_recent[f_art["id"]] = f_art
        if n_t:
            recent_titles.add(n_t)

    latest_sorted = sorted(unique_recent.values(), key=lambda x: x["published_at"], reverse=True)[:100]

    save_json(
        DATA_DIR / "latest.json",
        {"updated_at": now_rome.isoformat(), "count": len(latest_sorted), "articles": latest_sorted},
    )
    save_json(
        DATA_DIR / "dates.json",
        {"updated_at": now_rome.isoformat(), "dates": dates_index},
    )
    print(f"Completato! Salvate {len(latest_sorted)} notizie recenti e {len(dates_index)} giorni in archivio.")


if __name__ == "__main__":
    main()
