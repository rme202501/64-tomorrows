# 64 Tomorrows

CS1710 final project by Henry Mattoni, Ryan Eto and Luke Tan.

On Tuesday, November 3, your weather app would've said Saturday the 14th was going to have a high of 48°. Google's
WeatherNext 3 AI model actually made 64 forecasts for that day, and they ranged all the way from 37° to 68°. The
app just shows you one number from the middle. 64 Tomorrows is a scrollytelling story about that gap, for anyone
who checks a weather app, set in Harvard Yard and around New England. We walk through why the forecasts spread
out, how fast they do it, and when you should actually care (a jacket on the walk to class, usually not; an
outdoor party next week, maybe).

- Website: https://rme202501.github.io/64-tomorrows/ (it opens the story at `/story/`)
- Code: https://github.com/rme202501/64-tomorrows
- Video: `64_tomorrows_video.mp4` (1:45, narrated walkthrough)
- Data: [DATA.md](DATA.md) has where the data comes from, how we cleaned it, and what every field means

## What's in here

```
README.md                  this file
DATA.md                    data source, cleaning steps, field descriptions
64_tomorrows_video.mp4     the 2-minute narrated walkthrough
requirements.txt           Python packages for the data pipeline
site/                      the website, same as what GitHub Pages serves
  index.html               redirects to story/
  story/
    index.html             page shell and library imports
    css/                   one stylesheet per chapter, plus story.css for shared layout and type
    js/                    all the JavaScript (ES modules, see below)
    data/                  the processed data the page loads (see DATA.md)
pipeline/
  fetch_wn3_stats.py       downloads WeatherNext 3 ensemble statistics, cropped to New England
  build_story_data.py      turns the raw NetCDF into site/story/data/
data/raw/
  20261103_12hr_01_preds.nc   the raw WeatherNext 3 data the story is built from
```

## Running the website

The page uses ES modules and loads its data with `fetch`, so opening `index.html` straight from the folder won't
work. You'll need to serve it over HTTP. From this folder:

```bash
python3 -m http.server 8000 --directory site
# then open http://localhost:8000/story/
```

You'll also need internet, since the libraries and fonts come from CDNs. It works in Chrome, Edge, Firefox and
Safari (the 3D scenes need WebGL). It does run on phones, but it's really built for a laptop screen. Scroll or use
the arrow keys to move through it, and the dots on the right jump between chapters.

## Rebuilding the data

You don't need to do this, since the processed data is already in `site/story/data/`. But if you want to check
it, you can rebuild everything from the raw NetCDF in this zip (Python 3.11+):

```bash
pip install -r requirements.txt
python3 pipeline/build_story_data.py data/raw/20261103_12hr_01_preds.nc   # writes site/story/data/
```

This gives back the exact same files, byte for byte (the member reconstruction uses a fixed random seed).

Downloading the raw file again from Google is slower. The bucket is public and free, but you need a Google Cloud
login (`gcloud auth application-default login`). The script streams about 60 GB, crops each piece to New England
as it goes and only keeps the 83 MB that's left. The `--vars` list below is what gets you the exact same file as the
one in `data/raw/` (the script's defaults grab a slightly different set):

```bash
python3 pipeline/fetch_wn3_stats.py --run 20261103_12hr_01_preds --max-lead 360 \
  --vars "temperature_2m:mean,p10,p25,p50,p75,p90;total_precipitation_1hr:mean,p10,p25,p50,p75,p90;wind_speed_10m:mean,p10,p25,p50,p75,p90;total_cloud_cover:mean,p50;surface_solar_radiation_downwards_1hr:mean;u_component_of_wind_10m:mean;v_component_of_wind_10m:mean;dewpoint_temperature_2m:mean"
```

It saves to `data/wn3/20261103_12hr_01_preds.nc`, so point `build_story_data.py` at that path instead.

## Libraries

On the website, everything loads from CDNs in `site/story/index.html`, so there's nothing to install:

| Library | Version | What we use it for |
| --- | --- | --- |
| [D3](https://d3js.org) | 7.9.0 | scales, axes, shapes, the SVG charts, drawing map outlines |
| [topojson-client](https://github.com/topojson/topojson-client) | 3.1.0 | state and coastline outlines on the map |
| [GSAP + ScrollTrigger](https://gsap.com) | 3.12.5 | turning scroll position into chapter progress, tweens |
| [Three.js](https://threejs.org) | 0.160.0 | the 3D Harvard Yard and the 3D New England map |
| Google Fonts | - | Instrument Serif, Inter Tight, JetBrains Mono |

The map outlines in `site/story/data/geo/` come from the `us-atlas` and `world-atlas` TopoJSON packages.

For the data pipeline (`requirements.txt`) we use numpy, pandas, xarray, netCDF4, zarr, obstore and dask.

## How the code is laid out

`site/story/js/main.js` is where everything starts. It loads the data (`data.js`), sets up the shared 3D world
and mounts the chapters in order. As you scroll, each chapter gets told how far through it you are, from 0 to 1.
Every chapter is its own module in `js/chapters/` with the same few functions (`mount`, `update`, `enter`,
`leave`), and the top of `main.js` explains how they fit together. Shared helpers live in `util.js`: math,
easing, color scales, date formatting, and the scroll lock that holds the page still while an animation plays.

| # | Chapter | Module | Main helpers |
| --- | --- | --- | --- |
| 1 | 64 Tomorrows (title, 3D Harvard Yard) | `chapters/hero.js` | `world/` (Three.js scene, campus, sky, HUD) |
| 2 | Your weather app | `chapters/phone.js` | `phone/` |
| 3 | 64 forecasts (one app splits into 64) | `chapters/grid64.js` | `phone/` |
| 4 | The spread grows | `chapters/spread.js` | `spread/chart.js` |
| 5 | Why it happens (the butterfly effect) | `chapters/why.js` | `why/lorenz.js` |
| 6 | Wind | `chapters/wind.js` | `spread/windscene.js` |
| 7 | One number | `chapters/lying.js` | |
| 8 | A whole curve (probability distributions) | `chapters/pdfs.js` | `pdfs/common.js` |
| 9 | Simulate the weather (ball drop) | `chapters/plinko.js` | |
| 10 | The Northeast (uncertainty map) | `chapters/northeast.js` | `northeast/` (terrain, shaders, geo) |
| 11 | Do you care? | `chapters/care.js` | |
| 12 | Walking to class (jacket decision) | `chapters/jacket.js` | `decide/yard.js`, `decide/common.js` |
| 13 | A lawn party (planning ahead) | `chapters/party.js` | `decide/partyScene.js`, `decide/common.js` |
| 14 | Takeaways, credits, butterfly-effect explorer | `chapters/finale.js` | `chaos/explorer.js` |

Two things to know about the data on screen. Google doesn't publish the 64 raw forecasts, only percentiles of
them, so the 64 Harvard Yard forecast lines are rebuilt from those percentiles (DATA.md has how). And the lawn
party chapter uses made-up weather, because the real forecast for that afternoon was dry and wouldn't have shown
much. The page labels it as synthetic.
