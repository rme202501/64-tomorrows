#!/usr/bin/env bash
# Assemble the CS1710 final submission folder (code, data, README) in submission/64-tomorrows/.
# The process book and video are added by hand before zipping.
set -euo pipefail
cd "$(dirname "$0")/.."

RUN=20261103_12hr_01_preds
OUT=submission/64-tomorrows
rm -rf "$OUT"
mkdir -p "$OUT/site" "$OUT/pipeline" "$OUT/data/raw"

cp docs/final_submission/README.md docs/final_submission/DATA.md "$OUT/"
printf "numpy>=1.26\npandas>=2.1\nxarray>=2025.1\nnetCDF4>=1.7\nzarr>=3.0\nobstore>=0.6\ndask>=2025.1\n" > "$OUT/requirements.txt"
cp site/index.html "$OUT/site/"
cp -R site/story "$OUT/site/"
cp pipeline/fetch_wn3_stats.py pipeline/build_story_data.py "$OUT/pipeline/"
cp "data/wn3/$RUN.nc" "$OUT/data/raw/"
find "$OUT" -name .DS_Store -delete

du -sh "$OUT"
