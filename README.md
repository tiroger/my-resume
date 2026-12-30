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
static/js/unfurl.js     a job unfurling from its timeline bar
static/js/skills.js     the printed skills list, and the coffee the languages order
static/js/paper.js      the traditional two-page resume, for printing
static/js/publications.js  publication cards, from static/data/publications.json
static/js/disclosure.js    cards that slide open over the page
static/js/cycling.js       cycling widget in Online Presence
static/js/dividers.js      section dividers, drawn as a voltage trace
fetch_publications.py   regenerates publications.json from PubMed
fetch_cycling.py        regenerates cycling.json from WindChaser
publications.config.json which papers to fetch and which to display
static/data/*.json      the CV content — edit these, not the markup
static/images/          every image the page uses
static/fonts/           Glyphicons Halflings (no longer used)
```

## Editing the CV

Career entries and skills are **data**, not markup:

- `static/data/timeline.json` — one object per role or degree.
  `type` must be `experience`, `education`, or `other`; those map to the
  Experience, Education, and Continuing Education sections.
  `glyph` is left over from the old entry icons and is ignored.
  `skills` maps each skill to the exact words in `description` that show it in
  use; pointing at a bar on the timeline unfurls them.
  `paper` is the shorter wording for the printed resume.
  Leave `enddate` as `""` for an ongoing role — the timeline reads that as
  "Present" and extends the scale to today.
- `static/data/resume.json` — the rest of the printed resume: summary, skills,
  projects, and which publications to list. `paper.js` starts a new page when one
  is full, so check that it still fits on two after adding to it.
- `static/data/skills.json` — groups of skill names, listed in full when the page
  is printed without the resume (if `paper.js` fails to load its data). Keys beginning with `_` are treated as comments and skipped.
  The languages and coffee shown on screen are in `index.html`.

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

## Cycling widget

`static/data/cycling.json` holds one row per riding day since 2012: miles
outdoors and indoors, number of rides, and feet climbed. Do not hand-edit it:

```sh
python3 fetch_cycling.py --check   # print the totals, write nothing
python3 fetch_cycling.py           # rewrite static/data/cycling.json
```

The rides come from [WindChaser](https://windchaser.io/training), which syncs
them from Strava, so no Strava credentials are needed. The script reads the
activity list out of that page; if the page's format changes, it stops with an
error and leaves the existing file alone. Only daily totals are kept, never
activity names, times or routes.

The widget is a snapshot: it counts the year up to the day the script last ran,
and compares it with last year up to the same date. Re-run the script and push
to bring it up to date. If the file does not exist the widget does not render.
