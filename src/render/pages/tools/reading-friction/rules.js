export default function renderPagesToolsReadingFrictionRulesJson({ site } = {}) {
  return `${JSON.stringify(site.data?.reading_friction ?? null) ?? ''}
`;
}
