#!/usr/bin/env python3
"""Rebuild static/data/publications.json from PubMed.

This is a *build-time* tool, not part of the running site: it writes a JSON file
that gets committed, so the deployed app never depends on NCBI being reachable.

    python3 fetch_publications.py            # rewrite static/data/publications.json
    python3 fetch_publications.py --check    # show what would change, write nothing
    python3 fetch_publications.py --discover # list PubMed hits not yet included

"Lefort R" alone matches at least four different researchers (a physical chemist,
a disaster-medicine physician, an acoustics researcher...), so the query in
publications.config.json narrows by affiliation, topic and known co-authors.
Anything it still gets wrong is handled by the exclude/extra lists in that file.

Only the standard library is used, so this adds nothing to requirements.txt.
Set NCBI_API_KEY to raise the NCBI rate limit from 3 to 10 requests/second.
"""

import argparse
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date

EUTILS = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils"
HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG = os.path.join(HERE, "publications.config.json")
OUTPUT = os.path.join(HERE, "static", "data", "publications.json")
USER_AGENT = "my-resume build script (https://resume.cyclingscientist.com/)"

MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
          "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def _get(path, **params):
    """One E-utilities call, with the polite delay NCBI asks for."""
    key = os.environ.get("NCBI_API_KEY")
    if key:
        params["api_key"] = key
    url = f"{EUTILS}/{path}?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(req, timeout=45) as resp:
            body = resp.read()
    except urllib.error.URLError as exc:
        raise SystemExit(f"NCBI request failed ({path}): {exc}")
    time.sleep(0.11 if key else 0.36)
    return body


def search(query):
    """PMIDs matching the configured query, newest first."""
    data = json.loads(_get("esearch.fcgi", db="pubmed", term=query,
                           retmode="json", retmax=500, sort="pub_date"))
    return data["esearchresult"]["idlist"]


def _text(node, path):
    found = node.find(path)
    return "".join(found.itertext()).strip() if found is not None else ""


def _citation(journal, year, month, volume, issue, pages):
    """Rebuild the 'Neurobiol Dis. 2022 Aug;170:105752' house style."""
    head = f"{journal}." if journal else ""
    when = " ".join(p for p in (year, month) if p)
    where = volume
    if issue:
        where += f"({issue})"
    if pages:
        where = f"{where}:{pages}" if where else pages
    out = f"{head} {when}".strip()
    return f"{out};{where}" if where else out


def parse_articles(xml_bytes):
    """Turn an efetch PubmedArticleSet into our record shape."""
    root = ET.fromstring(xml_bytes)
    records = []
    for art in root.findall(".//PubmedArticle"):
        # IMPORTANT: never use .// here. A PubmedArticle contains a ReferenceList,
        # and every reference carries its own PMID/DOI/AuthorList. A descendant
        # search happily returns a *cited paper's* DOI, which is exactly how you
        # end up publishing a link to somebody else's article.
        citation_node = art.find("MedlineCitation")
        article = citation_node.find("Article") if citation_node is not None else None
        if article is None:
            continue

        pmid = _text(citation_node, "PMID")

        authors = []
        for a in article.findall("AuthorList/Author"):
            last, initials = _text(a, "LastName"), _text(a, "Initials")
            if last:
                authors.append(f"{last} {initials}".strip())
            elif _text(a, "CollectiveName"):
                authors.append(_text(a, "CollectiveName"))

        # abstracts are sometimes split into labelled sections
        chunks = []
        for ab in article.findall("Abstract/AbstractText"):
            body = "".join(ab.itertext()).strip()
            if not body:
                continue
            label = ab.get("Label")
            chunks.append(f"{label}: {body}" if label else body)

        doi = ""
        id_list = art.find("PubmedData/ArticleIdList")
        if id_list is not None:
            for aid in id_list.findall("ArticleId"):
                if aid.get("IdType") == "doi":
                    doi = (aid.text or "").strip()
                    break
        if not doi:  # some records only carry it as an ELocationID
            el = article.find("ELocationID[@EIdType='doi']")
            if el is not None:
                doi = (el.text or "").strip()

        journal_node = article.find("Journal")
        issue_node = journal_node.find("JournalIssue") if journal_node is not None else None
        pub_date = issue_node.find("PubDate") if issue_node is not None else None
        year = _text(pub_date, "Year") if pub_date is not None else ""
        month = _text(pub_date, "Month") if pub_date is not None else ""
        if not year and pub_date is not None:  # e.g. MedlineDate "2015 Mar-Apr"
            year, month = _text(pub_date, "MedlineDate")[:4], ""
        if month.isdigit():
            month = MONTHS[int(month) - 1]

        journal = (_text(journal_node, "ISOAbbreviation")
                   or _text(journal_node, "Title")) if journal_node is not None else ""
        volume = _text(issue_node, "Volume") if issue_node is not None else ""
        issue = _text(issue_node, "Issue") if issue_node is not None else ""
        pages = _text(article, "Pagination/MedlinePgn")

        records.append({
            "id": f"pmid{pmid}",
            "pmid": pmid,
            "title": _text(article, "ArticleTitle"),
            "authors": ", ".join(authors),
            "journal": journal,
            "citation": _citation(journal, year, month, volume, issue, pages),
            "year": int(year) if year.isdigit() else 0,
            "doi": doi,
            "url": f"https://doi.org/{doi}" if doi
                   else f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
            "abstract": " ".join(chunks),
        })
    return records


def fetch(pmids):
    """Full metadata for a list of PMIDs, in batches NCBI is happy with."""
    out = []
    for i in range(0, len(pmids), 100):
        batch = pmids[i:i + 100]
        out.extend(parse_articles(_get("efetch.fcgi", db="pubmed",
                                       id=",".join(batch), retmode="xml")))
    return out


def load_config():
    with open(CONFIG, encoding="utf-8") as fh:
        return json.load(fh)


def build(cfg):
    exclude = set(cfg.get("exclude_pmids", []))
    pmids = [p for p in search(cfg["query"]) if p not in exclude]
    records = fetch(pmids) if pmids else []

    # hand-maintained entries PubMed does not index (preprints, book chapters)
    records.extend(cfg.get("extra", []))

    # Everything found stays in the file; visible_pmids controls what the page
    # renders. That keeps the full record discoverable without changing the
    # "Select Publications" section. An empty/absent list means show everything.
    visible = set(cfg.get("visible_pmids") or [])
    for rec in records:
        if "visible" not in rec:
            rec["visible"] = (not visible) or (rec.get("pmid") in visible)

    records.sort(key=lambda r: (-r.get("year", 0), r.get("title", "")))
    shown = sum(1 for r in records if r["visible"])
    return {
        "generated": date.today().isoformat(),
        "source": "NCBI PubMed E-utilities",
        "query": cfg["query"],
        "count": len(records),
        "visible_count": shown,
        "publications": records,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true",
                    help="report changes without writing")
    ap.add_argument("--discover", action="store_true",
                    help="list PubMed hits not currently included, then exit")
    args = ap.parse_args()

    cfg = load_config()

    if args.discover:
        known = set(cfg.get("exclude_pmids", []))
        try:
            with open(OUTPUT, encoding="utf-8") as fh:
                known |= {p.get("pmid") for p in json.load(fh)["publications"]}
        except FileNotFoundError:
            pass
        new = [p for p in search(cfg["query"]) if p not in known]
        if not new:
            print("No new PubMed records; publications.json is up to date.")
            return 0
        print(f"{len(new)} record(s) not currently included:\n")
        for rec in fetch(new):
            print(f"  {rec['pmid']}  {rec['year']}  {rec['journal']}")
            print(f"      {rec['title']}")
            print(f"      {rec['authors'][:100]}\n")
        print("Re-run without --discover to include them, or add unwanted PMIDs "
              "to exclude_pmids in publications.config.json.")
        return 0

    fresh = build(cfg)

    try:
        with open(OUTPUT, encoding="utf-8") as fh:
            current = json.load(fh)
    except (FileNotFoundError, json.JSONDecodeError):
        current = {"publications": []}

    # diff on "id", not "pmid" -- preprints have no pmid
    old_ids = {p.get("id") for p in current.get("publications", [])}
    fresh_by_id = {p["id"]: p for p in fresh["publications"]}
    added = sorted(set(fresh_by_id) - old_ids)
    removed = sorted(old_ids - set(fresh_by_id))

    print(f"{fresh['count']} publications tracked, "
          f"{fresh['visible_count']} shown on the page "
          f"({len(added)} added, {len(removed)} removed)")
    for pid in added:
        rec = fresh_by_id[pid]
        print(f"  + {rec['year']}  {rec['title'][:70]}")
    for pid in removed:
        print(f"  - {pid}")
    hidden = [p for p in fresh["publications"] if not p["visible"]]
    if hidden:
        print(f"\n  {len(hidden)} tracked but hidden "
              f"(add the pmid to visible_pmids to show):")
        for rec in hidden:
            print(f"    {rec['pmid']}  {rec['year']}  {rec['title'][:62]}")

    if args.check:
        print("\n--check: nothing written.")
        return 1 if (added or removed) else 0

    if not fresh["publications"]:
        raise SystemExit("Refusing to write an empty publication list.")

    os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
    with open(OUTPUT, "w", encoding="utf-8") as fh:
        json.dump(fresh, fh, indent=2, ensure_ascii=False)
        fh.write("\n")
    print(f"\nwrote {os.path.relpath(OUTPUT, HERE)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
