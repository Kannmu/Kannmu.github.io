import renderToolGuideHtml from '../../tool-guide.js';
import renderUiIconHtml from '../../ui-icon.js';
import { entriesOf, escapeHtml } from '../../../lib/format.js';
export default function renderStaticToolsShellsKannmuRemoteHtml({ page, site } = {}) {
  let copy, gate_fields, gate_key, gate_label, gates, remote;
  let output = '';
  remote = site.data?.kannmu_remote;
  output += `
`;
  copy = remote?.copy?.[page.lang];
  output += `
<div class="kr-overview" data-remote-stage="${escapeHtml(remote?.stage)}">
  <header class="kt-title kr-title">
    <h1>${escapeHtml(copy?.title)}</h1>
    <p>${escapeHtml(copy?.intro)}</p>
    <a class="kt-button kr-download-link" id="host-download-link" href="#host-download">${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'download',
      },
    )}${escapeHtml(copy?.host_download_link)}</a>
  </header>
  <section class="kt-panel kr-availability">
    ${renderUiIconHtml(
      {
        site,
      },
      {
        name: 'shield',
      },
    )}
    <div>
      <h2>${escapeHtml(copy?.availability)}</h2>
      <p>${escapeHtml(copy?.availability_detail)}</p>
    </div>
  </section>
  <section class="kt-panel kr-download" data-host-download-available="${escapeHtml(remote?.host_download_available)}">
    <h2 id="host-download" tabindex="-1">${escapeHtml(copy?.host_download_heading)}</h2>
    <p><strong>${escapeHtml(copy?.host_download_status)}</strong></p>
    <p>${escapeHtml(copy?.host_download_detail)}</p>
  </section>
  <section class="kr-roles">
    <h2>${escapeHtml(copy?.roles)}</h2>
    <div class="kr-role-grid">
      <section class="kt-panel kr-role">
        ${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'layout-grid',
          },
        )}
        <div>
          <h3>${escapeHtml(copy?.host)}</h3>
          <p>${escapeHtml(copy?.host_detail)}</p>
        </div>
      </section>
      <section class="kt-panel kr-role">
        ${renderUiIconHtml(
          {
            site,
          },
          {
            name: 'globe',
          },
        )}
        <div>
          <h3>${escapeHtml(copy?.controller)}</h3>
          <p>${escapeHtml(copy?.controller_detail)}</p>
        </div>
      </section>
    </div>
  </section>
  <section class="kt-panel kr-validation">
    <h2>${escapeHtml(copy?.validation)}</h2>
    <p class="kr-lab">${escapeHtml(copy?.local_tests)} <time datetime="${escapeHtml(remote?.status_date)}">${escapeHtml(remote?.status_date)}</time></p>
    <dl class="kr-metric">
      <dt>${escapeHtml(copy?.continuity)}</dt>
      <dd>${remote?.local_evidence?.loss_5_percent_continuity_seconds ?? ''}</dd>
    </dl>
    `;
  gates = 'loss_3_percent_passed:moderate_loss,avc_fallback_passed:fallback,baseline_passed:open_gate'
    .split(',')
    .filter(Boolean);
  output += `
    <ul class="kr-checks" role="list">
      `;
  const items1 = entriesOf(gates);
  for (const gate of items1) {
    output += `
        `;
    gate_fields = String(gate ?? '')
      .split(':')
      .filter(Boolean);
    output += `
        `;
    gate_label = gate_fields?.[1];
    output += `
        `;
    gate_key = gate_fields?.[0];
    output += `
        ${
          remote?.local_evidence?.[gate_key]
            ? `
          <li>${renderUiIconHtml(
            {
              site,
            },
            {
              name: 'check',
            },
          )}${escapeHtml(copy?.[gate_label])} <strong>${escapeHtml(copy?.pass)}</strong></li>
        `
            : `
          <li class="kr-open">${renderUiIconHtml(
            {
              site,
            },
            {
              name: 'clock',
            },
          )}${escapeHtml(copy?.[gate_label])} <strong>${escapeHtml(copy?.not_passed)}</strong></li>
        `
        }
      `;
  }
  output += `
    </ul>
    <p>${escapeHtml(copy?.pending)}</p>
  </section>
</div>
${renderToolGuideHtml({
  page,
  site,
})}
`;
  return output;
}
