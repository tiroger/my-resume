#!/usr/bin/env python3
"""Rebuild static/data/strava.json from the Strava API.

Same shape as fetch_publications.py: a *build-time* tool. It writes a JSON file
that gets committed, so the deployed site never calls Strava, holds no
credentials, and does not break when Strava changes anything.

    python3 fetch_strava.py           # rewrite static/data/strava.json
    python3 fetch_strava.py --check   # show what would change, write nothing

Credentials come from the environment, never from a file in this repo:

    STRAVA_CLIENT_ID / STRAVA_CLIENT_SECRET / STRAVA_REFRESH_TOKEN

The bare names used by the my-strava project (CLIENT_ID, CLIENT_SECRET,
REFRESH_TOKEN) are accepted as a fallback. For local runs you can put them in a
.env file beside this script -- .env is gitignored.

Only aggregate totals are written. Activity names and GPS data are deliberately
not fetched: activity titles routinely leak home and workplace locations, which
is not something to publish on a resume.

Standard library only, so nothing is added to requirements.txt.
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import date

API = "https://www.strava.com/api/v3"
TOKEN_URL = "https://www.strava.com/oauth/token"
HERE = os.path.dirname(os.path.abspath(__file__))
OUTPUT = os.path.join(HERE, "static", "data", "strava.json")
USER_AGENT = "my-resume build script (https://resume.cyclingscientist.com/)"


def load_dotenv():
    """Read a local .env if present. Never committed; see .gitignore."""
    path = os.path.join(HERE, ".env")
    if not os.path.isfile(path):
        return
    with open(path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, _, value = line.partition("=")
            os.environ.setdefault(key.strip(), value.strip().strip("'\""))


def credential(*names):
    for name in names:
        value = os.environ.get(name)
        if value:
            return value
    raise SystemExit(
        "Missing Strava credentials. Set STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET\n"
        "and STRAVA_REFRESH_TOKEN in the environment or in a local .env file.\n"
        "(The bare CLIENT_ID / CLIENT_SECRET / REFRESH_TOKEN names also work.)"
    )


def post(url, payload):
    data = urllib.parse.urlencode(payload).encode()
    req = urllib.request.Request(url, data=data, headers={"User-Agent": USER_AGENT})
    # NOTE: no verify=False here. The my-strava project disables TLS verification
    # on this exact call, which sends the client secret and refresh token over a
    # connection whose certificate is never checked.
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as exc:
        raise SystemExit(f"Strava auth failed ({exc.code}): {exc.read().decode()[:200]}")
    except urllib.error.URLError as exc:
        raise SystemExit(f"Could not reach Strava: {exc}")


def get(path, token):
    req = urllib.request.Request(
        API + path,
        headers={"Authorization": "Bearer " + token, "User-Agent": USER_AGENT},
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.load(resp)
    except urllib.error.HTTPError as exc:
        raise SystemExit(f"Strava API {path} failed ({exc.code}): "
                         f"{exc.read().decode()[:200]}")


def access_token():
    """Exchange the long-lived refresh token for a short-lived access token."""
    body = post(TOKEN_URL, {
        "client_id": credential("STRAVA_CLIENT_ID", "CLIENT_ID"),
        "client_secret": credential("STRAVA_CLIENT_SECRET", "CLIENT_SECRET"),
        "refresh_token": credential("STRAVA_REFRESH_TOKEN", "REFRESH_TOKEN"),
        "grant_type": "refresh_token",
    })
    if "access_token" not in body:
        raise SystemExit(f"No access_token in Strava response: {body}")
    # Strava rotates refresh tokens; warn if the stored one is now stale.
    new_refresh = body.get("refresh_token")
    current = os.environ.get("STRAVA_REFRESH_TOKEN") or os.environ.get("REFRESH_TOKEN")
    if new_refresh and current and new_refresh != current:
        print("  NOTE: Strava issued a new refresh token. Update "
              "STRAVA_REFRESH_TOKEN or the next run will fail.", file=sys.stderr)
    return body["access_token"]


def totals(block):
    """Strava returns metres and seconds; store display-ready numbers too."""
    if not block:
        return None
    metres = block.get("distance", 0) or 0
    seconds = block.get("moving_time", 0) or 0
    return {
        "count": block.get("count", 0),
        "distance_km": round(metres / 1000, 1),
        "distance_mi": round(metres / 1609.344, 1),
        "elevation_m": round(block.get("total_elevation_gain", 0) or 0),
        "elevation_ft": round((block.get("total_elevation_gain", 0) or 0) * 3.28084),
        "moving_hours": round(seconds / 3600, 1),
    }


def build():
    token = access_token()
    athlete = get("/athlete", token)
    stats = get(f"/athletes/{athlete['id']}/stats", token)

    return {
        "generated": date.today().isoformat(),
        "source": "Strava API v3",
        "athlete_id": athlete["id"],
        "profile_url": f"https://www.strava.com/athletes/{athlete['id']}",
        "ride": {
            "recent": totals(stats.get("recent_ride_totals")),   # trailing 4 weeks
            "ytd": totals(stats.get("ytd_ride_totals")),
            "all_time": totals(stats.get("all_ride_totals")),
        },
        "run": {
            "recent": totals(stats.get("recent_run_totals")),
            "ytd": totals(stats.get("ytd_run_totals")),
            "all_time": totals(stats.get("all_run_totals")),
        },
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true",
                    help="report what would change without writing")
    args = ap.parse_args()

    load_dotenv()
    fresh = build()

    ride, run = fresh["ride"], fresh["run"]
    print(f"athlete {fresh['athlete_id']}")
    for label, block in (("ride", ride), ("run", run)):
        ytd, alltime = block["ytd"], block["all_time"]
        if ytd:
            print(f"  {label:5s} YTD      {ytd['distance_mi']:>9,.1f} mi  "
                  f"{ytd['elevation_ft']:>8,} ft  {ytd['count']:>4} activities")
        if alltime:
            print(f"  {label:5s} all time {alltime['distance_mi']:>9,.1f} mi  "
                  f"{alltime['elevation_ft']:>8,} ft  {alltime['count']:>4} activities")

    if args.check:
        print("\n--check: nothing written.")
        return 0

    if not (ride["all_time"] or run["all_time"]):
        raise SystemExit("Refusing to write: Strava returned no totals.")

    os.makedirs(os.path.dirname(OUTPUT), exist_ok=True)
    with open(OUTPUT, "w", encoding="utf-8") as fh:
        json.dump(fresh, fh, indent=2)
        fh.write("\n")
    print(f"\nwrote {os.path.relpath(OUTPUT, HERE)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
