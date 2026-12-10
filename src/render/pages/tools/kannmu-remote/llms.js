export default function renderPagesToolsKannmuRemoteLlmsTxt({ site } = {}) {
  let remote;
  remote = site.data?.kannmu_remote;
  return `# Kannmu Remote

> Read-only development preview for a Windows host and a browser controller. It does not pair devices, begin a session, transfer screens, inject input, or download a host.

- English: ${new URL('/tools/kannmu-remote/', site.url).href}
- 简体中文: ${new URL('/tools/kannmu-remote/zh/', site.url).href}
- Status date: ${remote?.status_date ?? ''} UTC
- Stage: ${remote?.stage ?? ''}
- Connection available: ${remote?.connection_available ?? ''}
- Host download available: ${remote?.host_download_available ?? ''}
- Host download status: ${new URL('/tools/kannmu-remote/', site.url).href}#host-download (English), ${new URL('/tools/kannmu-remote/zh/', site.url).href}#host-download (简体中文). These are status sections, not package URLs.
- Local hardware lab evidence only: clean-network baseline passed = ${remote?.local_evidence?.baseline_passed ?? ''}; 3% loss + 30 ms delay profile passed = ${remote?.local_evidence?.loss_3_percent_passed ?? ''}; 5% loss continuity = ${remote?.local_evidence?.loss_5_percent_continuity_seconds ?? ''} seconds; AVC fallback passed = ${remote?.local_evidence?.avc_fallback_passed ?? ''}.

The local results do not indicate that the project passed release acceptance. This page exposes no dataset, query parameters, WebMCP action, credentials, or public installer. Deployment, release updates, interactive control and audio are outside the current public page.
`;
}
