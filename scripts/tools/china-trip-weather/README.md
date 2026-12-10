# China Travel Weather

The [English page](../../../public/tools/china-trip-weather/index.html) and [Simplified Chinese page](../../../public/tools/china-trip-weather/zh/index.html) render the July Guiyang/Chongqing comparison and all 16 cities from the [checked-in snapshot](../../../src/data/site/china_trip_weather.json). Switching the month, cities or sort order uses the same data embedded in the rendered table. The page makes no browser-side weather API calls. [JSON](../../../public/tools/china-trip-weather/data.json) and [citation notes](../../../public/tools/china-trip-weather/llms.txt) are published by Astro.

## Source and aggregation

- [NASA POWER Daily point API](https://power.larc.nasa.gov/docs/services/api/temporal/daily/), POWER [Data Release 10](https://power.larc.nasa.gov/docs/release-guide/) series. The response supplies the exact service version, recorded with the UTC access date in `upstream`. The [NASA POWER open-data release](https://registry.opendata.aws/nasa-power/) lists [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); the [NASA referencing guide](https://power.larc.nasa.gov/docs/referencing/) explains project and service citation. The dataset contains the original full-window URL for every city.
- The API returns [MERRA-2 meteorological grid](https://power.larc.nasa.gov/docs/methodology/data/sources_meteorology/) estimates (0.5° latitude by 0.625° longitude) at the supplied representative city coordinates. It uses NASA POWER local solar time, a longitude-based day definition. `T2M_MAX` and `T2M_MIN` are 2 m daily extremes in °C. Their means pool all days of the specified calendar month, including leap days. A wet day has `PRECTOTCORR` ≥ 1 mm/day (corrected precipitation, including snow as water equivalent); monthly rainy days are the count across the sample divided by 10. Figures display one decimal. The inputs are aggregated and relabeled for travel; these are historical monthly averages, not daily predictions.

## Refresh and checks

Run from the repository root using Python 3.10+ (standard library only):

```sh
python scripts/tools/china-trip-weather/refresh.py
python scripts/tools/china-trip-weather/refresh.py --check
python -m unittest discover -s scripts/tools/china-trip-weather
node --check public/tools/china-trip-weather/weather.mjs
```

The seed covers 2016-01-01 to 2025-12-31. A year becomes eligible on July 1 UTC of the following year, leaving six months for the near-real-time extension to be replaced by MERRA-2. `as_of` is the last day sampled, not the date downloaded. Each rollover collects one complete 10-year response per city with at most two concurrent requests. A current snapshot returns without HTTP requests; `--check` only reads and validates local JSON. HTTP or schema errors, provisional source markers, fill values or a missing day fail the run without replacing the prior snapshot. Only a complete, validated set replaces it atomically.
