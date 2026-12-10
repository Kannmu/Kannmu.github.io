# China photo light data

Run from the repository root with Node (no installation or network needed):

```sh
node scripts/tools/china-photo-light/refresh.mjs --as-of 2026-11-01
node scripts/tools/china-photo-light/refresh.mjs
node scripts/tools/china-photo-light/refresh.mjs --check
node --test scripts/tools/china-photo-light/light.test.mjs scripts/tools/china-photo-light/ui.test.mjs
```

`--as-of` seeds a specified Asia/Shanghai month start. Without it, refresh selects the current Beijing-time month. Identical output is not rewritten; a daily invocation only updates the snapshot when the month rolls or the inputs change. `--check` reads the saved reference month unless explicitly given `--as-of`, verifies the SunCalc source and license hashes, then compares the whole canonical snapshot against local recomputation. Only the snapshot needs updating for a routine roll.

The public `data.json` is schema 1. `dates` is the list of sampled month starts; the coverage bounds are inclusive and do not imply a daily series. Read `days[date][city_id]` for the sunrise/sunset clock value and bearing, morning/evening windows and rounded daylight minutes. Clocks can be combined with their `date` and `utc_offset` (`+08:00`) without consulting the machine's local zone. The browser calculates dates from 1992 through 2099, using the same inputs and algorithm as the collector.

The WGS84 city points are from [GeoNames cities5000](https://www.geonames.org/export/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Each row links to its source record. [SunCalc 1.9.0](https://github.com/mourner/suncalc/tree/6bc2757074c1e5eaa2389aa2ab36806f04c6d2a0) is vendored unmodified; its original [BSD-2-Clause license](../../../public/tools/china-photo-light/vendor/LICENSE.txt) is published beside the package source. The source archive was checked against the npm registry SHA-512 integrity before extraction.
