import renderCatalogEntryHtml from '../catalog-entry.js';
import renderToolPathHtml from '../tool-path.js';
import renderUiIconHtml from '../ui-icon.js';
import { entriesOf, escapeHtml, fallback, sizeOf } from '../../lib/format.js';
export default function renderSiteContentDatasetsHtml({ page, site } = {}) {
  let catalog_item,
    catalog_item_copy,
    catalog_item_section,
    catalog_item_updated,
    data_base,
    datasets,
    description,
    directory,
    entries,
    name,
    tool_url,
    zh;
  let output = '';
  zh = false;
  directory = '/tools/';
  if (page.lang === 'zh-CN') {
    zh = true;
    directory = '/zh/tools/';
  }
  datasets = (site.data?.tools?.tools ?? []).filter((entry) => entry?.machine?.data != null);
  output += `<div class="shell toolbox">
  <header class="toolbox-heading" id="sp-tools-index">
    <div>
      <h1>${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'download',
        },
      )}${zh ? `公开数据下载` : `Public Datasets`}</h1>
    </div>
    <dl class="toolbox-summary"><div><dt>${zh ? `数据集` : `Datasets`}</dt><dd>${sizeOf(datasets) ?? ''}</dd></div></dl>
  </header>
  <nav class="toolbox-bar" aria-label="${zh ? `数据目录` : `Dataset navigation`}">
    <div class="toolbox-filters">
      <a class="toolbox-filter" href="${directory ?? ''}">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'layout-grid',
        },
      )}${zh ? `全部工具` : `All tools`}</a>
      <a class="toolbox-filter" href="${site.tool_catalog_path ?? ''}">${renderUiIconHtml(
        {
          site,
        },
        {
          name: 'code',
        },
      )}${zh ? `目录（JSON）` : `Catalog JSON`}</a>
    </div>
  </nav>

  `;
  const items1 = entriesOf(site.data?.tools?.groups);
  for (const group of items1) {
    entries = (datasets ?? []).filter((item) => item?.group === group?.id);
    if (sizeOf(entries) === 0) {
      continue;
    }
    output += `<section class="toolbox-group" aria-labelledby="dataset-group-${group?.id ?? ''}">
      <header class="toolbox-group-head">
        ${renderUiIconHtml(
          {
            site,
          },
          {
            name: group?.icon,
          },
        )}
        <h2 id="dataset-group-${group?.id ?? ''}">${zh ? `${escapeHtml(group?.name)}` : `${escapeHtml(group?.en)}`}</h2>
        <span>${sizeOf(entries) ?? ''}</span>
      </header>
      <ul class="toolbox-grid" role="list">
        `;
    const items2 = entriesOf(entries);
    for (const tool of items2) {
      tool_url = '';
      tool_url += `${renderToolPathHtml(
        {
          site,
        },
        {
          tool: tool,
          lang: page.lang,
        },
      )}`;
      data_base = '';
      data_base += `${renderToolPathHtml(
        {
          site,
        },
        {
          tool: tool,
          lang: 'en',
        },
      )}`;
      ({ catalog_item, catalog_item_copy, catalog_item_section, catalog_item_updated } = renderCatalogEntryHtml(
        {
          site,
        },
        {
          entry: tool,
          section: 'tools',
        },
      ));
      if (zh) {
        name = fallback(catalog_item_copy?.zh?.name, tool?.name);
        description = fallback(catalog_item_copy?.zh?.description, tool?.description);
      } else {
        name = fallback(catalog_item_copy?.name, tool?.name);
        description = tool?.machine?.summary;
      }
      output += `<li class="toolbox-card" id="dataset-${tool?.id ?? ''}" data-dataset-id="${tool?.id ?? ''}">
            <h3><a class="toolbox-open" href="${escapeHtml(tool_url)}">${escapeHtml(name)}${renderUiIconHtml(
              {
                site,
              },
              {
                name: 'arrow-up-right',
              },
            )}</a></h3>
            <p>${escapeHtml(description)}</p>
            <div class="toolbox-card-foot toolbox-downloads">
              ${
                tool?.machine?.overview
                  ? `<a class="toolbox-note" href="${escapeHtml(String(data_base ?? '') + String(tool?.machine?.overview ?? ''))}" aria-label="${escapeHtml(name)}: ${zh ? `数据摘要` : `Data summary`}">${renderUiIconHtml(
                      {
                        site,
                      },
                      {
                        name: 'list-tree',
                      },
                    )}${zh ? `摘要` : `Summary`}</a>`
                  : ''
              }
              <a class="toolbox-note" href="${escapeHtml(String(data_base ?? '') + String(tool?.machine?.data ?? ''))}" aria-label="${escapeHtml(name)}: ${zh ? `完整 JSON` : `Full JSON`}">${renderUiIconHtml(
                {
                  site,
                },
                {
                  name: 'code',
                },
              )}JSON</a>
              ${
                tool?.machine?.csv
                  ? `<a class="toolbox-note" href="${escapeHtml(String(data_base ?? '') + String(tool?.machine?.csv ?? ''))}" aria-label="${escapeHtml(name)} · CSV" download>${renderUiIconHtml(
                      {
                        site,
                      },
                      {
                        name: 'download',
                      },
                    )}CSV</a>`
                  : ''
              }
              ${
                tool?.machine?.context
                  ? `<a class="toolbox-note" href="${escapeHtml(String(data_base ?? '') + String(tool?.machine?.context ?? ''))}" aria-label="${escapeHtml(name)} · ${zh ? `引用指南` : `Citation guide`}">${renderUiIconHtml(
                      {
                        site,
                      },
                      {
                        name: 'book-open',
                      },
                    )}${zh ? `引用指南` : `Citation guide`}</a>`
                  : ''
              }
            </div>
          </li>
        `;
    }
    output += `</ul>
    </section>
  `;
  }
  output += `</div>
`;
  return output;
}
