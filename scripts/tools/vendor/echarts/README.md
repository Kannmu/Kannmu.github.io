# Shared ECharts line chart module

`public/tools/shared/echarts/line.mjs` is a self-hosted ECharts bundle for time series. It exports `init` with line, grid, tooltip, mark line, and canvas rendering registered. Pages can import it without loading a third-party CDN or bundling ECharts again.

Rebuild from this directory with `npm ci` and `npm run build`. When bumping ECharts or its dependencies, also refresh the upstream license and notice files in the public directory. The bundled module is generated; change `line.mjs` here to register additional components.
