# Resume — Roger Lefort

Single-page static CV rendered with D3 v3, published by GitHub Pages.
Live at <https://resume.cyclingscientist.com/>.

## Running locally

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py            # http://127.0.0.1:5000
```

`app.py` also runs under gunicorn exactly as it does in production:

```sh
gunicorn app:app
```

## Layout

```
app.py                  Flask app for Heroku: serves index.html and the JSON
Procfile                web: gunicorn app:app
.python-version         Python pinned for the Heroku build
index.html              the whole page (Flask renders it as a template)
static/css/resume.css   all custom styling; Bootstrap 4 comes from a CDN
static/js/timeline.js   D3 career timeline + the Experience/Education sections
static/js/skills.js     D3 skill-tag cloud
static/js/publications.js  publication cards, from static/data/publications.json
static/js/disclosure.js    show/hide widgets (replaces Bootstrap's collapse)
static/js/strava.js        cycling totals block in Online Presence
fetch_publications.py   regenerates publications.json from PubMed
fetch_strava.py         regenerates strava.json from the Strava API
publications.config.json which papers to fetch and which to display
static/data/*.json      the CV content — edit these, not the markup
static/images/          every image the page uses
static/fonts/           Glyphicons Halflings (icons in the timeline)
```

## Editing the CV

Career entries and skills are **data**, not markup:

- `static/data/timeline.json` — one object per role or degree.
  `type` must be `experience`, `education`, or `other`; those map to the
  Experience, Education, and Continuing Education sections.
  `glyph` is a Glyphicons name (`star`, `education`, `stats`).
  Leave `enddate` as `""` for an ongoing role — the timeline reads that as
  "Present" and extends the scale to today.
- `static/data/skills.json` — groups of skill names rendered as the tag cloud.
  Each group key must match the `id` of its heading in `index.html`
  (`neuroscience`, `datascience`, `programming`), which is what makes hovering a
  heading highlight that group's tags. A skill may appear under several groups.
  The `general` group has no heading and simply renders without a hover source.
  Keys beginning with `_` are treated as comments and skipped.

Portfolio cards are still hand-written in `index.html`.

## Publications

`static/data/publications.json` is generated — do not hand-edit it:

```sh
python3 fetch_publications.py             # rebuild from PubMed
python3 fetch_publications.py --check     # show what would change, write nothing
python3 fetch_publications.py --discover  # list new PubMed hits not yet included
```

It uses only the standard library, so it adds nothing to `requirements.txt`, and
it runs at build time — the deployed site never calls NCBI. Set `NCBI_API_KEY`
to raise the rate limit.

Everything the query finds is stored in `publications.json`; **`visible_pmids` in
`publications.config.json` controls which ones the page shows.** There are
currently 13 tracked and 8 displayed — move a PMID into `visible_pmids` to
surface one of the hidden five.

Searching `Lefort R[Author]` alone returns ~74 papers belonging to at least four
different researchers, so the query in the config narrows by Columbia
affiliation, subject terms and known co-authors. If a wrong paper ever slips in,
add its PMID to `exclude_pmids`. Preprints (which PubMed does not index) live in
the `extra` list.

## Deployment

GitHub Pages publishes `master` as it is. The page reads its data straight from
`static/data/`, so it needs no server.

Heroku still serves the same page at <https://www.thecyclingscientist.com/>. It
builds from the GitHub repo too, so **pushing to `master` redeploys both
sites**. Verify locally first.


## Strava

The Strava profile widget the page used to embed stopped working on 2026-01-20,
when Strava broke embedded widgets site-wide. Club widgets were restored a month
later; the athlete-level ones (`activity-summary`, `latest-rides`) were not, and
still redirect to a login page with `x-frame-options: SAMEORIGIN`, so browsers
refuse to frame them. Strava published no deprecation notice, so the original
iframe is kept commented out in `index.html` in case it comes back.

In its place, `fetch_strava.py` pulls totals from the documented API at build
time:

```sh
export STRAVA_CLIENT_ID=... STRAVA_CLIENT_SECRET=... STRAVA_REFRESH_TOKEN=...
python3 fetch_strava.py --check    # print totals, write nothing
python3 fetch_strava.py            # write static/data/strava.json
```

Credentials are read from the environment or a local `.env` (gitignored) and
never reach the browser — the committed JSON holds only aggregate totals. The
same variables under the bare names `CLIENT_ID` / `CLIENT_SECRET` /
`REFRESH_TOKEN` (as used by the my-strava project) are accepted as a fallback.

Only totals are fetched, never activity names or GPS traces: activity titles
routinely leak home and workplace locations.

If `static/data/strava.json` does not exist the block simply does not render.

**Strava rotates refresh tokens.** If a run reports a new one, update the
environment variable or the next run will fail.
