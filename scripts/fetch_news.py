import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from time import mktime
from zoneinfo import ZoneInfo

import feedparser
import requests
from bs4 import BeautifulSoup

ROME_TZ = ZoneInfo("Europe/Rome")
DATA_DIR = Path("data")
ARCHIVE_DIR = DATA_DIR / "archive"

FEEDS = [
    {
        "name": "Agenzia Entrate \u00b7 News",
        "url": "https://www.agenziaentrate.gov.it/portale/c/portal/rss/entrate?idrss=79b071d0-a537-4a3d-86cc-7a7d5a36f2a9",
        "category": "Agenzia Entrate",
        "max_items": 15,
        "noise_only": True,
    },
    {
        "name": "Agenzia Entrate \u00b7 Normativa e Prassi",
        "url": "https://www.agenziaentrate.gov.it/portale/c/portal/rss/entrate?idrss=0753fcb1-1a42-4f8c-f40d-02793c6aefb4",
        "category": "Agenzia Entrate",
        "max_items": 15,
        "noise_only": True,
    },
    {
        "name": "INPS \u00b7 News",
        "url": "https://www.inps.it/it/it.rss.news.xml",
        "category": "INPS & Lavoro",
        "max_items": 15,
        "noise_only": True,
    },
    {
        "name": "INPS \u00b7 Circolari",
        "url": "https://www.inps.it/it/it.rss.circolari.xml",
        "category": "INPS & Lavoro",
        "max_items": 15,
        "noise_only": True,
    },
    {
        "name": "INPS \u00b7 Messaggi",
        "url": "https://www.inps.it/it/it.rss.messaggi.xml",
        "category": "INPS & Lavoro",
        "max_items": 15,
        "noise_only": True,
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
    {
        "name": "IPSOA \u00b7 Fisco",
        "url": "https://www.ipsoa.it/RSS-Feeds/Fisco.aspx",
        "category": "Fisco & Prassi",
        "max_items": 15,
        "noise_only": True,
    },
    {
        "name": "IPSOA \u00b7 Lavoro",
        "url": "https://www.ipsoa.it/RSS-Feeds/Lavoro.aspx",
        "category": "Fisco & Prassi",
        "max_items": 12,
        "caf_filter": True,
    },
    {
        "name": "FISCOeTASSE",
        "url": "https://www.fiscoetasse.com/feed",
        "category": "Fisco & Prassi",
        "max_items": 15,
        "caf_filter": True,
    },
    {
        "name": "Il Sole 24 Ore \u00b7 Norme e Tributi",
        "url": "https://www.ilsole24ore.com/rss/norme-e-tributi.xml",
        "category": "Fisco & Prassi",
        "max_items": 15,
        "caf_filter": True,
    },
]

INTERNAL_OR_OFFTOPIC = re.compile(
    r"\b(bando di gara|procedura aperta|procedura negoziata|affidamento del servizio|"
    r"brokeraggio assicurativo|elenco cig|appalto|soggiorni invernali|soggiorni estivi|"
    r"case del maestro|omicidio|omicidi|ergastolo|delitto|rapina|aggressione|"
    r"incidente stradale|calciomercato)\b",
    re.IGNORECASE,
)

CAF_KEYWORDS = re.compile(
    r"\b(730|modello 730|modello redditi|redditi|precompilata|certificazione unica|cu\b|"
    r"isee|dsu|red|icric|iclav|accas|imu|tari|tasi|catasto|visura|catastale|"
    r"successione|successioni|donazione|locazione|locazioni|affitto|affitti|"
    r"cedolare secca|canone concordato|irpef|detrazione|detrazioni|deduzione|deduzioni|"
    r"bonus|assegno unico|assegno di inclusione|adi\b|sfl\b|naspi|dis-coll|discoll|"
    r"pensione|pensioni|ape sociale|opzione donna|quota 103|invalidit\u00e0|legge 104|"
    r"caregiver|f24|ravvedimento|scadenza|scadenze|proroga|circolare|risoluzione|"
    r"provvedimento|interpello|agenzia delle entrate|inps|caf|intermediari|"
    r"visto di conformit\u00e0|rottamazione|cartella|cartelle|riscossione|forfettario|"
    r"partita iva|familiari a carico|spese sanitarie|ristrutturazione|ecobonus|"
    r"superbonus|sismabonus|bonus mobili|welfare|fringe benefit|lavoro domestico|"
    r"colf|badanti|tredicesima|legge di bilancio|manovra|aliquota|aliquote)\b",
    re.IGNORECASE,
)

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36"
}


def is_relevant(title: str, summary: str, caf_filter: bool = False) -> bool:
    text = f"{title} {summary}"
    if INTERNAL_OR_OFFTOPIC.search(text):
        return False
    if caf_filter and not CAF_KEYWORDS.search(text):
        return False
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


def main():
    ARCHIVE_DIR.mkdir(parents=True, exist_ok=True)
    now_rome = datetime.now(ROME_TZ)
    fetched_articles = []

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
        for entry in parsed.entries:
            if count >= feed_cfg["max_items"]:
                break

            title = clean_html(entry.get("title", ""), max_len=210)
            link = (entry.get("link") or "").strip()
            if not title or not link:
                continue

            raw_summary = entry.get("summary") or ""
            if not raw_summary and entry.get("content"):
                raw_summary = entry["content"][0].get("value", "")
            summary = clean_html(raw_summary, max_len=260)

            if not is_relevant(title, summary, caf_filter=bool(feed_cfg.get("caf_filter"))):
                continue

            pub_dt = parse_date(entry)
            if pub_dt > now_rome + timedelta(hours=2):
                pub_dt = now_rome

            article = {
                "id": make_id(link, title),
                "title": title,
                "url": link,
                "summary": summary,
                "image": extract_image(entry),
                "source": feed_cfg["name"],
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
        merged_map = {item["id"]: item for item in existing.get("articles", [])}
        for item in new_items:
            merged_map[item["id"]] = item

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

    for idx, fpath in enumerate(archive_files):
        day_data = load_json(fpath, {})
        d_str = day_data.get("date") or fpath.stem
        arts = day_data.get("articles", [])
        if not arts:
            continue

        dates_index.append({"date": d_str, "count": len(arts)})
        if idx < 3:
            all_recent.extend(arts)

    unique_recent = {a["id"]: a for a in all_recent}
    latest_sorted = sorted(unique_recent.values(), key=lambda x: x["published_at"], reverse=True)[:90]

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