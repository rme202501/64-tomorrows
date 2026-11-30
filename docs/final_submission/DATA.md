# Data

All weather data comes from **Google WeatherNext 3**, an AI weather model that makes a 64-member ensemble
forecast. We use the forecast made on **2026-11-03 12:00 UTC** (run `20261103_12hr_01_preds`), out to 15 days.

Source: the public statistics bucket
`gs://weathernext3_statistics_spatial/weathernext_3_0_0_statistics/zarr/2026_to_present/`. It does not store
the 64 raw members, only per-gridpoint statistics of them: the ensemble mean and the 10th, 25th, 50th, 75th
and 90th percentiles (p10-p90).

There are two layers of data:

1. `data/raw/20261103_12hr_01_preds.nc`: the raw download, cropped to New England.
2. `site/story/data/`: the processed files the website loads, built from (1) by `pipeline/build_story_data.py`.

The story's lawn-party chapter uses synthetic weather, generated in `site/story/js/chapters/party.js` and
labeled "Synthetic data" on screen. The butterfly-effect explorer simulates the Lorenz system in the browser.
Every other number on the site comes from the files below.

## 1. Raw data: `data/raw/20261103_12hr_01_preds.nc`

NetCDF, 83 MB, made by `pipeline/fetch_wn3_stats.py`.

The only cleaning in this step is spatial cropping. Each stored chunk is a global field. We download it, crop
it to the box below, and throw the rest away.

| Dimension | Size | Values |
| --- | --- | --- |
| `lead_time` | 120 | hours after the run start: hourly 1-48 h, 3-hourly to 168 h, 6-hourly to 360 h |
| `lat` | 81 | 40.0 to 48.0 °N, 0.1° steps |
| `lon` | 141 | -80.0 to -66.0 °E, 0.1° steps |

Every variable has shape `(lead_time, lat, lon)` and is float32, in the model's native SI units. The suffix
says which ensemble statistic it is (`mean`, or `p10`, `p25`, `p50`, `p75`, `p90` for percentiles).

| Variable | Statistics | Units | Meaning |
| --- | --- | --- | --- |
| `temperature_2m_*` | mean, p10-p90 | K | air temperature 2 m above ground |
| `total_precipitation_1hr_*` | mean, p10-p90 | m (per hour) | rain/snow water that fell in the past hour |
| `wind_speed_10m_*` | mean, p10-p90 | m/s | wind speed 10 m above ground |
| `total_cloud_cover_*` | mean, p50 | fraction 0-1 | share of the sky covered by cloud |
| `surface_solar_radiation_downwards_1hr_mean` | mean | J/m² (per hour) | sunlight reaching the ground in the past hour |
| `u_component_of_wind_10m_mean` | mean | m/s | eastward wind at 10 m |
| `v_component_of_wind_10m_mean` | mean | m/s | northward wind at 10 m |
| `dewpoint_temperature_2m_mean` | mean | K | dew point at 2 m |

Global attributes: `run` (run name), `init_time` (forecast start, UTC), `source` (bucket path).

## 2. Processed data: `site/story/data/`

`build_story_data.py` turns the raw file into these. Cleaning and processing steps:

- **Units.** Temperature K → °F. Precipitation m → mm/h, negative values clipped to 0. Wind m/s → mph. Cloud
  fraction → %. Solar J/m² per hour → W/m².
- **Point extraction.** Harvard Yard (42.3744 °N, -71.1169 °E) is matched to the nearest grid point
  (42.4 °N, -71.1 °E).
- **Monotone quantiles.** If a stored percentile is ever below the one before it, it is raised to match, so
  p10 ≤ p25 ≤ ... ≤ p90 before members are built.
- **64 reconstructed members.** The raw members aren't public, so we rebuild 64 plausible ones from the
  percentiles. At each lead time, the percentile curve is interpolated in normal-score space and read off at the
  64 evenly spaced percentiles (k + 0.5)/64. Past p10 and p90 the curve is extended with the end slopes. This
  reproduces the stored percentiles exactly. To give each member a smooth track through time, members are ranked
  by 64 random AR(1) paths (30 h time scale, fixed seed 64). The website says these are reconstructed, not raw.
- **Daily summaries.** Hours are grouped by local day (America/New_York).
- **Regional grids.** Every second grid point is kept (0.2°, 41 x 71 points). Values are packed as 16-bit
  integers to keep the files small.

### `story.json`: Harvard Yard time series

| Field | Type | Meaning |
| --- | --- | --- |
| `meta.run`, `meta.init_time` | string | run name; forecast start (ISO 8601, UTC) |
| `meta.tz` | string | time zone used for local hours and days (`America/New_York`) |
| `meta.place`, `meta.lat`, `meta.lon` | string, number | the target location |
| `meta.grid_lat`, `meta.grid_lon` | number | the grid point actually used |
| `meta.n_members` | int | 64 |
| `meta.units` | object | `t2m` °F, `wind` mph, `precip` mm/h, `cloud` % |
| `meta.max_lead_h` | int | last lead time, 360 h |
| `meta.note` | string | says the members are reconstructed |
| `leads_h` | int[120] | lead time of each step, in hours after `init_time` |
| `valid` | string[120] | time each step is valid for (ISO 8601, UTC) |
| `local_hour` | int[120] | local hour of day (0-23) of each step |
| `series.<var>.<stat>` | number[120] | the stored statistics at Harvard Yard. `<var>`: `t2m` (°F), `precip` (mm/h), `wind` (mph), `cloud` (%), `solar` (W/m²), `d2m` dew point (°F), `u10`/`v10` wind components (mph). `<stat>`: `mean`, `p10`, `p25`, `p50`, `p75`, `p90`, whichever exist for that variable (see the raw table) |
| `members.t2m` | number[64][120] | the 64 reconstructed temperature tracks, °F |
| `members.precip` | number[64][120] | 64 reconstructed precipitation tracks, mm/h |
| `members.wind` | number[64][120] | 64 reconstructed wind tracks, mph |
| `spread.t2m_p10_p90` | number[120] | p90 - p10 temperature, °F (the "spread" shown on the site) |
| `spread.t2m_min_max` | number[120] | warmest - coldest reconstructed member, °F |
| `spread.wind_p10_p90` | number[120] | p90 - p10 wind, mph |
| `spread.precip_p10_p90` | number[120] | p90 - p10 precipitation, mm/h |
| `daily[]` | object[16] | one entry per local calendar day, fields below |

`daily[]` entries:

| Field | Type | Meaning |
| --- | --- | --- |
| `date`, `dow` | string | local date (`YYYY-MM-DD`) and weekday (`Tue`) |
| `lead_days` | int | days after the forecast's first day (0 = that day) |
| `hours_covered` | number | how many hours of that day the forecast covers |
| `complete` | bool | true if the forecast covers at least 20 h of the day, from 6 am or earlier to 6 pm or later |
| `high`, `low` | number[64] | each member's daily high and low, °F |
| `precip_total` | number[64] | each member's daily total precipitation, mm |
| `wind_max` | number[64] | each member's strongest wind of the day, mph |
| `cloud_mean` | number | mean cloud cover over the day, % |
| `high_p50`, `low_p50` | number | daily high and low of the median forecast, °F (the "app number") |

### `ne_meta.json` and `ne_<field>.bin`: New England maps

`ne_meta.json`:

| Field | Meaning |
| --- | --- |
| `leads_h`, `valid` | same as in `story.json` |
| `lat` | 41 latitudes, 40.0 to 48.0 °N |
| `lon` | 71 longitudes, -80.0 to -66.0 °E |
| `fields.<name>.shape` | `[120, 41, 71]` = (lead, lat, lon) |
| `fields.<name>.scale`, `.offset` | decoding: value = raw × scale + offset |
| `fields.<name>.min`, `.max` | value range of the field |

Each `ne_<name>.bin` is a flat array of 16-bit little-endian signed integers in (lead, lat, lon) order.
`-32768` means no data.

| File | Meaning | Units |
| --- | --- | --- |
| `ne_t2m_spread.bin` | p90 - p10 temperature: how much the 64 forecasts disagree | °F |
| `ne_t2m_p50.bin` | median temperature | °F |
| `ne_precip_p90.bin` | 90th-percentile hourly precipitation (the wet-case scenario) | mm/h |

### `geo/`: map outlines

`states-10m.json` (US states) and `countries-50m.json` (land) are TopoJSON from the `us-atlas` and
`world-atlas` packages (Natural Earth / US Census data). They are only used to draw the outlines on the
New England map.
