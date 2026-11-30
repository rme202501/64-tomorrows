# 64 Tomorrows

CS1710 final project by **Henry Mattoni, Ryan Eto and Luke Tan**.

Your weather app shows one number. Behind it are 64 forecasts from Google's WeatherNext 3 AI model, and they
often disagree. *64 Tomorrows* is a scrollytelling data story, for a general audience, about what that one
number leaves out and when the disagreement matters. It is set in Harvard Yard and New England.

- **Website:** https://rme202501.github.io/64-tomorrows/ (opens the story at `/story/`)
- **Code repository:** https://github.com/rme202501/64-tomorrows
- **Data:** see [DATA.md](DATA.md) for the source, cleaning steps and every data field.

## What's in this zip

```
README.md                  this file
DATA.md                    data source, cleaning steps, field descriptions
requirements.txt           Python packages for the data pipeline
site/                      the website (what GitHub Pages serves)
  index.html               redirects to story/
  story/
    index.html             page shell, chapter sections, library imports
    css/                   one stylesheet per chapter, plus story.css (shared layout and type)
    js/                    all JavaScript (ES modules, described below)
    data/                  processed data the page loads (see DATA.md)
pipeline/
  fetch_wn3_stats.py       downloads WeatherNext 3 ensemble statistics, cropped to New England
  build_story_data.py      turns the raw NetCDF into site/story/data/
data/raw/
  20261103_12hr_01_preds.nc   the raw WeatherNext 3 data the story is built from
```

The process book and the video are submitted next to this folder in the same zip.

## Run the website

The page uses ES modules and loads data with `fetch`, so it has to be served over HTTP. Opening `index.html`
from disk won't work. Any static server works, for example:

```bash
python3 -m http.server 8000 --directory site
# then open http://localhost:8000/story/
```

You need an internet connection, because the libraries and fonts load from CDNs. Chrome, Edge, Firefox and
Safari all work. The 3D scenes need WebGL. On a phone the layout adapts, but the desktop version is the main
experience. Scroll (or use arrow keys) to move through the story. The dots on the right jump between
chapters.

## Rebuild the data (optional)

The processed data is already in `site/story/data/`. To rebuild it from the raw NetCDF in this zip
(Python 3.11+):

```bash
pip install -r requirements.txt
python3 pipeline/build_story_data.py data/raw/20261103_12hr_01_preds.nc   # writes site/story/data/
```

This reproduces the shipped files byte for byte. The member reconstruction uses a fixed random seed.

To download the raw file again from Google's bucket, you need a Google Cloud login
(`gcloud auth application-default login`). The bucket is public and free. The script writes to
`data/wn3/` and streams about 60 GB, but only keeps the cropped 83 MB:

```bash
python3 pipeline/fetch_wn3_stats.py --run 20261103_12hr_01_preds --max-lead 360 \
  --vars "temperature_2m:mean,p10,p25,p50,p75,p90;total_precipitation_1hr:mean,p10,p25,p50,p75,p90;wind_speed_10m:mean,p10,p25,p50,p75,p90;total_cloud_cover:mean,p50;surface_solar_radiation_downwards_1hr:mean;u_component_of_wind_10m:mean;v_component_of_wind_10m:mean;dewpoint_temperature_2m:mean"
```

## Libraries

Website (loaded from CDNs in `site/story/index.html`, nothing to install):

| Library | Version | Used for |
| --- | --- | --- |
| [D3](https://d3js.org) | 7.9.0 | scales, axes, shapes, SVG charts, map projection |
| [topojson-client](https://github.com/topojson/topojson-client) | 3.1.0 | state and coastline outlines for the map |
| [GSAP + ScrollTrigger](https://gsap.com) | 3.12.5 | maps scroll position to chapter progress, tweens |
| [Three.js](https://threejs.org) | 0.160.0 | the 3D Harvard Yard and the 3D New England map |
| Google Fonts | - | Instrument Serif, Inter Tight, JetBrains Mono |

The map outlines in `site/story/data/geo/` come from the `us-atlas` and `world-atlas` TopoJSON packages.

Data pipeline (Python, `requirements.txt`): numpy, pandas, xarray, netCDF4, zarr, obstore and dask.

## How the code is organized

`site/story/js/main.js` is the entry point. It loads the data (`data.js`), creates the shared 3D world, and
mounts the chapters in order. As you scroll, it gives each chapter its progress from 0 to 1. Every chapter is
one module in `js/chapters/` that follows the same small contract (`mount`, `update`, `enter`, `leave`),
documented at the top of `main.js`. Shared helpers are in `util.js` (math, easing, color scales, date
formatting, the scroll lock that holds the page while an animation plays).

| # | Chapter | Module | Helpers |
| --- | --- | --- | --- |
| 1 | 64 Tomorrows (title, 3D Harvard Yard) | `chapters/hero.js` | `world/` (Three.js scene, campus, sky, HUD) |
| 2 | Your weather app | `chapters/phone.js` | `phone/` |
| 3 | 64 forecasts (one app splits into 64) | `chapters/grid64.js` | `phone/` |
| 4 | The spread grows | `chapters/spread.js` | `spread/chart.js` |
| 5 | Why it happens (butterfly effect) | `chapters/why.js` | `why/lorenz.js` |
| 6 | Wind | `chapters/wind.js` | `spread/windscene.js` |
| 7 | One number | `chapters/lying.js` | |
| 8 | A whole curve (probability distributions) | `chapters/pdfs.js` | `pdfs/common.js` |
| 9 | Simulate the weather (ball drop) | `chapters/plinko.js` | |
| 10 | The Northeast (uncertainty map) | `chapters/northeast.js` | `northeast/` (terrain, shaders, geo) |
| 11 | Do you care? | `chapters/care.js` | |
| 12 | Walking to class (jacket decision) | `chapters/jacket.js` | `decide/yard.js`, `decide/common.js` |
| 13 | A lawn party (long-range planning) | `chapters/party.js` | `decide/partyScene.js`, `decide/common.js` |
| 14 | Takeaways, credits, butterfly-effect explorer | `chapters/finale.js` | `chaos/explorer.js` |

The 64 forecast tracks shown for Harvard Yard are reconstructed from the published ensemble percentiles,
because the raw members aren't public. DATA.md explains how. The lawn-party chapter uses synthetic weather,
and the page says so.
