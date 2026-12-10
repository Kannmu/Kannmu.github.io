import { catalogDocument, sections } from '../../lib/catalog.js';

export function getStaticPaths() {
  return [...sections, 'api'].map(section => ({
    params: { section }, props: { section: section === 'api' ? 'tools' : section },
  }));
}

export function GET({ props, site }) {
  return Response.json(catalogDocument(props.section, site));
}
