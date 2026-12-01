# 64 Tomorrows

CS1710 final project by Henry Mattoni, Ryan Eto and Luke Tan. A scrollytelling data story about the 64
forecasts behind your weather app's one number, built on Google WeatherNext 3 ensemble data for Harvard Yard
and New England.

- Live site: https://rme202501.github.io/64-tomorrows/ (redirects to `/story/`)
- Earlier prototype page and dashboards: https://rme202501.github.io/64-tomorrows/prototype/

## Layout

| Path | What |
| --- | --- |
| `site/story/` | the final data story (HTML, CSS, ES modules, processed data) |
| `site/prototype/` | Prototype V1/V2 scrollytelling page, extra views and the two dashboards (Milestones 5-7) |
| `site/index.html` | redirects the root URL to the story |
| `pipeline/` | data download and processing scripts |
| `docs/` | process book material, prototype write-up, screenshots, Q&A prep |
| `docs/final_submission/` | the submission README and the data field descriptions ([DATA.md](docs/final_submission/DATA.md)) |
| `scripts/make_submission.sh` | assembles the submission folder in `submission/64-tomorrows/` |
| `forecast_uncertainty_grid.py`, `figures/` | early exploratory sketch (synthetic data) |

GitHub Pages deploys `site/` on every push to `main` (`.github/workflows/pages.yml`).

## Run the site

```bash
python3 -m http.server 8000 --directory site
# open http://localhost:8000/story/   (or /prototype/)
```

## Data pipeline

Raw data comes from the free WeatherNext 3 statistics bucket (needs `gcloud auth application-default login`).
Downloads are cropped to New England and cached under `data/wn3/.cache/`, so they resume after an interruption.

```bash
pip install -r requirements.txt

# Final story (see docs/final_submission/README.md for the exact --vars list)
python3 pipeline/fetch_wn3_stats.py --run 20261103_12hr_01_preds --max-lead 360 --vars "..."
python3 pipeline/build_story_data.py data/wn3/20261103_12hr_01_preds.nc      # -> site/story/data/

# Prototype page
python3 pipeline/fetch_wn3_stats.py --run 20261007_12hr_01_preds
python3 pipeline/fetch_time_machine.py 20261007_12hr_01_preds --n 10
python3 pipeline/fetch_storm.py 20261007_12hr_01_preds
python3 pipeline/build_web_data.py data/wn3/20261007_12hr_01_preds.nc        # -> site/prototype/data/
python3 pipeline/build_extras.py 20261007_12hr_01_preds
```

`pipeline/fetch_dashboard.py <log>` is a small terminal progress view for a running download.

## Submission

```bash
scripts/make_submission.sh    # -> submission/64-tomorrows/ and submission/64-tomorrows.zip
```

It packs the story code, the raw and processed data, README, DATA.md and the video. Any PDF dropped in
`submission/` (the process book) goes in too.
