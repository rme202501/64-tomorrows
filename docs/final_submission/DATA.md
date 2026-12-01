# Data

All the weather data comes from Google WeatherNext 3, an AI weather model. Every forecast it makes is really 64
forecasts (an "ensemble"), each started from slightly different conditions, and how much they disagree is what the
whole story is about. We use the forecast it made on November 3, 2026 at 12:00 UTC (run `20261103_12hr_01_preds`),
which goes out 15 days.

We pull it from Google's public statistics bucket,
`gs://weathernext3_statistics_spatial/weathernext_3_0_0_statistics/zarr/2026_to_present/`. One catch: the bucket
doesn't have the 64 forecasts themselves, only summaries of them at each grid point. That's the ensemble mean and
the 10th, 25th, 50th, 75th and 90th percentiles (p10 through p90). So if p10 is 40° and p90 is 55°, about 1 in
10 of the forecasts are colder than 40° and about 1 in 10 are warmer than 55°.

The data comes in two layers:

1. `data/raw/20261103_12hr_01_preds.nc` is the raw download, cut down to New England.
2. `site/story/data/` has the processed files the website actually loads. `pipeline/build_story_data.py` makes
   them from (1).

Pretty much every number on the site comes from these files. There are two exceptions. The lawn party chapter uses
made-up weather (generated in `site/story/js/chapters/party.js`, and the page labels it "Synthetic data"), and the
butterfly-effect explorer runs the Lorenz equations live in the browser.

## 1. Raw data: `data/raw/20261103_12hr_01_preds.nc`

This is an 83 MB NetCDF file made by `pipeline/fetch_wn3_stats.py`.

The only cleaning here is cropping. The bucket stores each field for the whole globe, so the script downloads one
piece at a time, cuts out the box below, and throws away the rest.

| Dimension | Size | Values |
| --- | --- | --- |
| `lead_time` | 120 | hours after the forecast starts: every hour up to 48 h, every 3 hours up to 168 h, every 6 hours up to 360 h |
| `lat` | 81 | 40.0 °N to 48.0 °N, every 0.1° |
| `lon` | 141 | 80.0 °W to 66.0 °W (stored as -80.0 to -66.0), every 0.1° |

Every variable has shape `(lead_time, lat, lon)`, is float32, and is in the model's own SI units. The suffix
says which summary it is: `mean`, or a percentile (`p10`, `p25`, `p50`, `p75`, `p90`).

| Variable | Summaries | Units | Meaning |
| --- | --- | --- | --- |
| `temperature_2m_*` | mean, p10-p90 | K | air temperature 2 m above the ground |
| `total_precipitation_1hr_*` | mean, p10-p90 | m (per hour) | rain or snow (as water) that fell in the last hour |
| `wind_speed_10m_*` | mean, p10-p90 | m/s | wind speed 10 m above the ground |
| `total_cloud_cover_*` | mean, p50 | fraction 0-1 | how much of the sky is covered by cloud |
| `surface_solar_radiation_downwards_1hr_mean` | mean | J/m² (per hour) | sunlight reaching the ground in the last hour |
| `u_component_of_wind_10m_mean` | mean | m/s | eastward part of the wind at 10 m |
| `v_component_of_wind_10m_mean` | mean | m/s | northward part of the wind at 10 m |
| `dewpoint_temperature_2m_mean` | mean | K | dew point at 2 m |

The file also has three global attributes: `run` (the run name), `init_time` (when the forecast starts, in UTC)
and `source` (the bucket path).

## 2. Processed data: `site/story/data/`

`build_story_data.py` does these steps to get from the raw file to what the site uses:

- Converts units to what people actually read on a weather app: K to °F, precipitation m to mm/h (with any
  negative values set to 0), wind m/s to mph, cloud fraction to %, and solar J/m² per hour to W/m².
- Picks out Harvard Yard (42.3744 °N, 71.1169 °W) by taking the nearest grid point, which is 42.4 °N, 71.1 °W.
- Makes sure the percentiles are in order. If a stored percentile ever comes out below the one before it, it gets
  raised to match, so p10 ≤ p25 ≤ ... ≤ p90.
- Rebuilds 64 forecasts from the percentiles. Since Google doesn't publish the real 64, we make 64 that match the
  percentiles exactly. At each hour, we draw a smooth curve through p10-p90 (in normal-score space, and extended
  past p10 and p90 with the slope at each end) and read off 64 evenly spaced values, one at each percentile
  (k + 0.5)/64. Then, so each forecast line moves smoothly over time instead of jumping around, we decide which
  forecast gets which value by ranking 64 random wandering paths (an AR(1) process with a 30-hour time scale and a
  fixed seed of 64). The site says these are reconstructed and not Google's raw forecasts.
- Groups hours into days using local time (America/New_York) for the daily highs, lows and totals.
- Shrinks the New England maps by keeping every other grid point (0.2° spacing, 41 x 71 points) and packing
  the values into 16-bit integers so the files stay small.

### `story.json`: the Harvard Yard time series

| Field | Type | Meaning |
| --- | --- | --- |
| `meta.run`, `meta.init_time` | string | run name, and when the forecast starts (ISO 8601, UTC) |
| `meta.tz` | string | time zone used for local hours and days (`America/New_York`) |
| `meta.place`, `meta.lat`, `meta.lon` | string, number | the place we're forecasting for |
| `meta.grid_lat`, `meta.grid_lon` | number | the grid point we actually used |
| `meta.n_members` | int | 64 |
| `meta.units` | object | `t2m` °F, `wind` mph, `precip` mm/h, `cloud` % |
| `meta.max_lead_h` | int | how far out the forecast goes, 360 h |
| `meta.note` | string | a note that the 64 forecasts are reconstructed |
| `leads_h` | int[120] | hours after `init_time` for each step |
| `valid` | string[120] | the time each step is for (ISO 8601, UTC) |
| `local_hour` | int[120] | local hour of the day (0-23) for each step |
| `series.<var>.<stat>` | number[120] | the stored summaries at Harvard Yard. `<var>` is `t2m` (°F), `precip` (mm/h), `wind` (mph), `cloud` (%), `solar` (W/m²), `d2m` dew point (°F), or `u10`/`v10` wind components (mph). `<stat>` is `mean`, `p10`, `p25`, `p50`, `p75` or `p90`, whichever ones exist for that variable (see the raw table) |
| `members.t2m` | number[64][120] | the 64 rebuilt temperature forecasts, °F |
| `members.precip` | number[64][120] | the 64 rebuilt precipitation forecasts, mm/h |
| `members.wind` | number[64][120] | the 64 rebuilt wind forecasts, mph |
| `spread.t2m_p10_p90` | number[120] | p90 minus p10 temperature, °F (this is the "spread" on the site) |
| `spread.t2m_min_max` | number[120] | warmest minus coldest rebuilt forecast, °F |
| `spread.wind_p10_p90` | number[120] | p90 minus p10 wind, mph |
| `spread.precip_p10_p90` | number[120] | p90 minus p10 precipitation, mm/h |
| `daily[]` | object[16] | one entry per local day, fields below |

Each `daily[]` entry:

| Field | Type | Meaning |
| --- | --- | --- |
| `date`, `dow` | string | local date (`YYYY-MM-DD`) and day of the week (`Tue`) |
| `lead_days` | int | days after the forecast's first day (0 = that same day) |
| `hours_covered` | number | how many hours of that day the forecast covers |
| `complete` | bool | true if the forecast covers at least 20 hours of the day, starting by 6 am and going to 6 pm or later |
| `high`, `low` | number[64] | each forecast's high and low for the day, °F |
| `precip_total` | number[64] | each forecast's total precipitation for the day, mm |
| `wind_max` | number[64] | each forecast's strongest wind of the day, mph |
| `cloud_mean` | number | average cloud cover over the day, % |
| `high_p50`, `low_p50` | number | high and low of the median forecast, °F (basically the number your app would show) |

### `ne_meta.json` and `ne_<field>.bin`: the New England maps

`ne_meta.json`:

| Field | Meaning |
| --- | --- |
| `leads_h`, `valid` | same as in `story.json` |
| `lat` | 41 latitudes, 40.0 °N to 48.0 °N |
| `lon` | 71 longitudes, 80.0 °W to 66.0 °W (stored as negative numbers) |
| `fields.<name>.shape` | `[120, 41, 71]`, i.e. (lead, lat, lon) |
| `fields.<name>.scale`, `.offset` | to decode: value = stored number × scale + offset |
| `fields.<name>.min`, `.max` | smallest and largest value in the field |

Each `ne_<name>.bin` is one long array of 16-bit little-endian signed integers in (lead, lat, lon) order. A
value of `-32768` means there's no data there.

| File | Meaning | Units |
| --- | --- | --- |
| `ne_t2m_spread.bin` | p90 minus p10 temperature, i.e. how much the 64 forecasts disagree | °F |
| `ne_t2m_p50.bin` | median temperature | °F |
| `ne_precip_p90.bin` | 90th percentile of hourly precipitation (the wetter end of the forecasts) | mm/h |

### `geo/`: map outlines

`states-10m.json` (US states) and `countries-50m.json` (land) are TopoJSON files from the `us-atlas` and
`world-atlas` packages, which are built from US Census and Natural Earth data. We only use them to draw the
outlines on the New England map.
