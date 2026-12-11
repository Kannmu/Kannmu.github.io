export default function renderPagesToolsCameraPricesCatalogJson({ site } = {}) {
  return `${JSON.stringify(site.data?.camera_models ?? null) ?? ''}`;
}
