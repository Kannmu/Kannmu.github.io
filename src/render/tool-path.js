import { fallback } from '../lib/format.js';
export default function renderToolPathHtml({ site } = {}, props = {}) {
  let default_tool_path, local_tool, tool, tool_link, tool_section_path;
  tool = props.tool;
  tool_section_path = String('/' + String(fallback(props.section, 'tools') ?? '')) + '/';
  default_tool_path = String(String(tool_section_path ?? '') + String(tool?.id ?? '')) + '/';
  tool_link = fallback(tool?.url, default_tool_path);
  if (props.lang === 'zh-CN') {
    if (props.section === 'gyms') {
      local_tool = ((site.pages ?? []).filter((item) => item?.gym_id === tool?.id) ?? []).filter(
        (item) => item?.lang === 'zh-CN',
      )?.[0];
    } else if (props.section === 'games') {
      local_tool = ((site.pages ?? []).filter((item) => item?.game_id === tool?.id) ?? []).filter(
        (item) => item?.lang === 'zh-CN',
      )?.[0];
    } else {
      local_tool = ((site.pages ?? []).filter((item) => item?.tool_id === tool?.id) ?? []).filter(
        (item) => item?.lang === 'zh-CN',
      )?.[0];
      if (!local_tool) {
        local_tool = ((site.pages ?? []).filter((item) => item?.tool_en === tool_link) ?? []).filter(
          (item) => item?.lang === 'zh-CN',
        )?.[0];
      }
    }
    if (local_tool && local_tool?.noindex !== true) {
      tool_link = local_tool?.url;
    } else {
      tool_link = fallback(tool?.localized_urls?.[props.lang], tool_link);
    }
  }
  return `${tool_link ?? ''}`;
}
