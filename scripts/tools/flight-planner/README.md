# Flight Planner

The tool is a static Jekyll page with English and Simplified Chinese entry points. It reuses the standalone tool layout, icons, storage, and the site's vendored Three.js. No Worker, flight service credentials, or server-side geolocation are required.

```sh
node --test scripts/tools/flight-planner/planner.test.mjs
node scripts/tools/cli.mjs check
```

Build the Jekyll site and open `/tools/flight-planner/` or `/tools/flight-planner/zh/`. Choose Nanjing and Shenzhen to exercise regional alternatives like `CZX-CAN` and `WUX-HKG`; choose New York to exercise multi-airport exact matches. Flight links are opened on demand as regular browser navigation, matching a public [Skyscanner day-view link](https://developers.skyscanner.net/docs/flights-live-prices/overview#how-we-use-it-at-skyscanner). Price inputs record the whole itinerary total for the selected number of adults in the chosen record currency. Currency is scoped to the comparison, not a conversion or an override of Skyscanner settings.

The [data builder](build-data.py) regenerates the airport snapshot and the local map texture from pinned public-domain [OurAirports](https://ourairports.com/data/) and [Natural Earth](https://www.naturalearthdata.com/) inputs. Install Pillow 11.0.0 with libwebp 1.4.0 and run `python -B scripts/tools/flight-planner/build-data.py --check` to compare a fresh generation with the released bytes. To update the snapshot, review the upstream revisions, verify their hashes, and run the generator without `--check`.
