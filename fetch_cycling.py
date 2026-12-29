#!/usr/bin/env python3
"""Rebuild static/data/cycling.json from WindChaser.

Same shape as fetch_publications.py: a *build-time* tool. It writes a JSON file
that gets committed, so the deployed page never depends on WindChaser or Strava.

    python3 fetch_cycling.py           # rewrite static/data/cycling.json
    python3 fetch_cycling.py --check   # show the totals, write nothing

WindChaser syncs every activity from Strava and shows them on its public
Training page, so this needs no credentials. It has no JSON endpoint with both
climbing and indoor rides, so the activity list is read out of the page itself.
If that page's format changes, this stops with an error and leaves the existing
file alone.

Only daily totals are written: no activity names, times, routes or places.

Standard library only, so nothing is added to requirements.txt.
"""

import argparse
import json
import os
import re
import sys
import urllib.error
import urllib.request
from datetime import date

SOURCE = "https://windchaser.io/training"
HERE = os.path.dirname(os.path.abspath(__file__))
OUTPUT = os.path.join(HERE, "static", "data", "cycling.json")


def fetch_page():
    req = urllib.request.Request(SOURCE, headers={"User-Agent": "cycling-widget-build"})
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            return resp.read().decode("utf-8")
    except urllib.error.URLError as exc:
        raise SystemExit(f"Could not read {SOURCE}: {exc}")


def parse_activities(html):
    """The activity list from the data Next.js embeds in the page."""
    chunks = re.findall(r'self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)', html)
    payload = "".join(json.loads(chunk) for chunk in chunks)
    marker = '"activities":'
    start = payload.find(marker + "[")
    if start == -1:
        raise SystemExit("No activity list found; has the WindChaser page changed?")
    activities, _ = json.JSONDecoder().raw_decode(payload, start + len(marker))
    return activities


def day_index(day):
    """Day of a leap year, so a date has the same index in every year."""
    return date(2024, day.month, day.day).timetuple().tm_yday - 1


def daily_totals(activities):
    """{year: [[day, outdoor miles, indoor miles, rides, feet climbed], ...]}"""
    years = {}
    for activity in activities:
        if "Ride" not in activity["type"]:
            continue
        day = date.fromisoformat(activity["date"][:10])
        row = years.setdefault(day.year, {}).setdefault(day_index(day), [0, 0, 0, 0])
        row[1 if activity["type"] == "VirtualRide" else 0] += activity["distance"]
        row[2] += 1
        row[3] += activity["total_elevation_gain"]
    return {
        str(year): [[day, round(out, 1), round(indoor, 1), rides, round(feet, 1)]
                    for day, (out, indoor, rides, feet) in sorted(days.items())]
        for year, days in sorted(years.items())
    }


def ride_count(data):
    return sum(row[3] for rows in data["years"].values() for row in rows)


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true",
                    help="show the totals without writing")
    args = ap.parse_args()

    fresh = {
        "generated": date.today().isoformat(),
        "source": SOURCE,
        "columns": ["day", "outdoor_mi", "indoor_mi", "rides", "elevation_ft"],
        "years": daily_totals(parse_activities(fetch_page())),
    }
    if not fresh["years"]:
        raise SystemExit("Refusing to write: no rides found.")

    for year, rows in fresh["years"].items():
        print(f"  {year}  {sum(r[1] + r[2] for r in rows):>7,.0f} mi  "
              f"{sum(r[4] for r in rows):>8,.0f} ft  {sum(r[3] for r in rows):>4} rides")

    try:
        with open(OUTPUT, encoding="utf-8") as fh:
            before = ride_count(json.load(fh))
    except FileNotFoundError:
        before = 0
    now = ride_count(fresh)
    print(f"\n{now} rides ({now - before:+d})")

    if args.check:
        print("--check: nothing written.")
        return 0

    # a few rides can be deleted on Strava; losing many means a partial read
    if now < before * 0.98:
        raise SystemExit("Refusing to write: far fewer rides than last time.")

    with open(OUTPUT, "w", encoding="utf-8") as fh:
        json.dump(fresh, fh, separators=(",", ":"))
        fh.write("\n")
    print(f"wrote {os.path.relpath(OUTPUT, HERE)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
