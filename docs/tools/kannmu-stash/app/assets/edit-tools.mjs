import * as textTools from '../../../shared/text-clean.mjs';
import { parseColor, colorFormats, tuneColor } from '../../../shared/color-values.mjs';
import { parseDelimited, parseJsonTable, parseMarkdownTable, tableAs } from '../../../shared/table-format.mjs';
import { decodeUtf8Base64, encodeUtf8Base64, formatJsonText } from '../../../shared/text-codec.mjs';
import { cleanTrackingUrl, composeUrlQuery, decodeUrl, encodeUrl, mapUrlLines, markdownLinks, parseHttpUrl, readUrlQuery } from '../../../shared/url-tools.mjs';
import { codeLanguage, textLimit, urlLines } from './model.mjs';
import { make, optionMenu, smallTable } from './dom.mjs';

export const formats = [['markdown', 'Markdown'], ['tsv', 'TSV'], ['csv', 'CSV'], ['json', 'JSON']];

export function parseTable(text, format, headers = true) {
  const parsed = format === 'markdown' ? parseMarkdownTable(text) : format === 'json' ? parseJsonTable(text) : null;
  if (format === 'csv' || format === 'tsv') {
    const rows = parseDelimited(text, format === 'csv' ? ',' : '\t');
    return rows ? { rows, headers, format } : null;
  }
  return parsed ? { ...parsed, format } : null;
}

function codeBody(value) {
  return /^(`{3,}|~{3,})[^\r\n]*\r?\n([\s\S]*?)\r?\n\1\s*$/.exec(value.trim())?.[2] ?? value;
}

export function tablePayload(table, format) { return tableAs(format, table.rows, table.headers); }

export function editorTools({ type, container, t, button, value, originalValue, currentTable, apply, copy, download, notice }) {
  const toolbar = make('div', 'stash-editor-tools');
  const panel = make('div', 'stash-tool-panel');
  container.append(toolbar, panel);
  let readOnly = false, updatePanel = () => {};
  const run = action => async event => {
    try { await action(event); }
    catch (error) { notice(error.message, true); }
  };
  const add = (label, labelZh, action, editable = true) => {
    const control = button(t(label, labelZh), run(action));
    if (editable) control.dataset.mutation = '';
    toolbar.append(control);
    return control;
  };
  const transform = (en, zh, fn) => add(en, zh, () => apply(fn(value())));

  if (type === 'text') {
    transform('Restore paragraphs', '还原自然段落', textTools.restorePdfLineBreaks);
    transform('Join as one paragraph', '合并为单段', value => textTools.restorePdfLineBreaks(value, 'single'));
    transform('Remove Markdown', '去 Markdown', textTools.markdownToPlain);
    transform('Remove blank lines', '去空行', textTools.stripBlankLines);
    transform('Trim lines', '去首尾空格', textTools.trimLines);
    transform('Unique lines', '行去重', textTools.uniqueLines);
    transform('Sort A–Z', '升序', textTools.sortLines);
    transform('Sort Z–A', '降序', value => textTools.sortLines(value, true));
    transform('Half-width punctuation', '半角标点', textTools.convertPunctuation);
    transform('Full-width punctuation', '全角标点', value => textTools.convertPunctuation(value, false));
    add('Clean and copy', '清洗并复制', event => {
      const next = textTools.cleanText(value());
      if (!readOnly) apply(next);
      return copy(next, event.currentTarget);
    }, false);
  }
  if (type === 'code') {
    const json = spaces => value => {
      try { return formatJsonText(codeBody(value), spaces, textLimit); }
      catch (error) {
        if (error.message === 'text-limit') throw new Error(t('Formatted text exceeds the 4 MiB limit.', '格式化结果超过 4 MiB 上限。'));
        throw new Error(t('Invalid JSON. Check the syntax and try again.', 'JSON 格式有误，请检查语法后重试。'));
      }
    };
    transform('JSON 2 spaces', 'JSON 2 空格', json(2));
    transform('JSON 4 spaces', 'JSON 4 空格', json(4));
    transform('Minify JSON', '压缩 JSON', json(0));
    transform('Base64 encode', 'Base64 编码', encodeUtf8Base64);
    transform('Base64 decode', 'Base64 解码', value => {
      try { return decodeUtf8Base64(value); }
      catch { throw new Error(t('The input is not Base64-encoded UTF-8 text.', '请输入有效的 Base64 编码 UTF-8 文本。')); }
    });
    transform('Escape string', '字符串转义', JSON.stringify);
    transform('Unescape string', '字符串反转义', value => {
      try { const text = JSON.parse(value.startsWith('"') ? value : `"${value}"`); if (typeof text === 'string') return text; }
      catch { /* Show the same validation message for either accepted representation. */ }
      throw new Error(t('The string contains an invalid escape.', '字符串包含无效的转义序列。'));
    });
    add('Copy code block', '复制 Markdown 代码块', event => {
      const text = codeBody(value());
      let length = 3;
      for (const match of text.matchAll(/`+/g)) length = Math.max(length, match[0].length + 1);
      const ticks = '`'.repeat(length);
      const language = (codeLanguage(value()) || codeLanguage(text)).toLowerCase().replace(/[^\w#+-]/g, '');
      return copy(`${ticks}${language === 'code' ? '' : language}\n${text}\n${ticks}`, event.currentTarget);
    }, false);
  }
  if (type === 'url') {
    transform('Remove tracking', '净化链接', cleanTrackingUrl);
    transform('URL encode', 'URL 编码', value => mapUrlLines(value, encodeUrl));
    transform('URL decode', 'URL 解码', value => mapUrlLines(value, decodeUrl));
    add('Copy Markdown links', '复制 Markdown 链接', event => copy(markdownLinks(value()), event.currentTarget), false);
    add('Query parameters', '编辑查询参数', () => { kind = kind === 'query' ? '' : 'query'; updatePanel(); }, false);
    add('QR code', '二维码', () => { kind = kind === 'qr' ? '' : 'qr'; updatePanel(); }, false);
    let kind = '', qrJob = 0, lineIndex = 0;
    updatePanel = () => {
      const job = ++qrJob;
      panel.replaceChildren();
      if (!kind) return;
      const urls = urlLines(value());
      lineIndex = Math.min(Math.max(0, urls.length - 1), lineIndex);
      const url = urls[lineIndex];
      const parsed = parseHttpUrl(url ?? '');
      if (!parsed) { panel.append(make('p', '', t('Enter a valid HTTP or HTTPS link.', '请输入有效的 HTTP 或 HTTPS 链接。'))); return; }
      if (urls.length > 1) panel.append(optionMenu(t('Link to use', '选择链接'), urls.map((line, index) => [index, line]), lineIndex, index => { lineIndex = Number(index); updatePanel(); }));
      if (kind === 'qr') {
        const canvas = make('canvas', 'stash-qr');
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', t('QR code for selected link', '所选链接的二维码'));
        canvas.hidden = true;
        const save = button(t('Download PNG', '下载 PNG'), () => canvas.toBlob(blob => { if (blob) download(blob, 'link-qr.png'); }), { symbol: 'download' });
        save.hidden = true;
        panel.append(canvas, save);
        import('../../../shared/qr-code.mjs').then(({ renderQr }) => {
          if (job !== qrJob || !panel.isConnected) return;
          renderQr(canvas, parsed.href);
          canvas.hidden = save.hidden = false;
        }).catch(error => { if (job === qrJob && panel.isConnected) notice(error instanceof RangeError ? t('This link is too long for a QR code.', '链接过长，无法生成二维码。') : t('Could not generate the QR code.', '无法生成二维码。'), true); });
        return;
      }
      const query = readUrlQuery(url);
      if (!query?.params.length) { panel.append(make('p', '', t('This link has no query parameters.', '此链接没有查询参数。'))); return; }
      for (const [index, param] of query.params.entries()) {
        const row = make('div', 'stash-query-row');
        const enabled = make('input'), key = make('input'), field = make('input');
        enabled.type = 'checkbox'; enabled.checked = param.enabled;
        key.type = field.type = 'text'; key.value = param.key; field.value = param.value;
        enabled.setAttribute('aria-label', t(`Enable parameter ${index + 1}`, `启用参数 ${index + 1}`));
        key.setAttribute('aria-label', t(`Parameter ${index + 1} name`, `参数 ${index + 1} 名称`));
        field.setAttribute('aria-label', t(`Parameter ${index + 1} value`, `参数 ${index + 1} 值`));
        for (const input of [enabled, key, field]) {
          input.disabled = readOnly;
          input.addEventListener('input', () => {
            Object.assign(param, { key: key.value, value: field.value, enabled: enabled.checked });
            const next = composeUrlQuery(query);
            const lines = value().split(/(\r\n|\r|\n)/);
            const nonempty = lines.map((line, i) => i % 2 === 0 && line.trim() ? i : -1).filter(i => i >= 0);
            lines[nonempty[lineIndex]] = next;
            apply(lines.join(''), undefined, { keepPanel: true, group: 'query' });
          });
        }
        row.append(enabled, key, field);
        panel.append(row);
      }
    };
  }
  if (type === 'table') {
    const table = () => {
      const data = currentTable();
      if (!data?.rows.length) throw new Error(t('Enter a valid table first.', '请先输入有效的表格数据。'));
      return data;
    };
    const replace = (data, format = data.format) => apply(tablePayload(data, format), { ...data, format });
    for (const [format, label] of formats) add(label, label, () => replace(table(), format));
    add('Remove empty rows', '去全空行', () => { const data = table(); replace({ ...data, rows: data.rows.filter(row => row.some(cell => cell.trim())) }); });
    add('Trim cells', '清理单元格空格', () => { const data = table(); replace({ ...data, rows: data.rows.map(row => row.map(cell => cell.trim())) }); });
    const header = add('First row is header', '首行作表头', () => { const data = table(); replace({ ...data, headers: !data.headers }); });
    updatePanel = () => {
      panel.replaceChildren();
      const data = currentTable();
      header.setAttribute('aria-pressed', String(Boolean(data?.headers)));
      if (!data?.rows.length) return;
      const scroll = make('div', 'kt-table-scroll stash-table-scroll');
      scroll.tabIndex = 0;
      scroll.append(smallTable(data, { maxRows: 8, maxCols: 12, title: t('Table preview', '表格预览') }));
      panel.append(scroll);
    };
  }
  if (type === 'color') {
    for (const format of ['hex', 'rgb', 'hsl']) add(`Copy ${format.toUpperCase()}`, `复制 ${format.toUpperCase()}`, event => {
      const color = parseColor(value());
      if (!color) throw new Error(t('Enter a valid color value.', '请输入有效的颜色值。'));
      const next = colorFormats(color)[format];
      if (!readOnly) apply(next);
      return copy(next, event.currentTarget);
    }, false);
    const pair = make('div', 'stash-color-pair');
    const sample = label => {
      const section = make('div');
      const swatch = make('span', 'stash-swatch');
      const readout = make('output');
      section.append(make('div', '', label), swatch, readout);
      pair.append(section);
      return color => { swatch.style.backgroundColor = color ? colorFormats(color).rgb : ''; readout.textContent = color ? colorFormats(color).hex : '—'; };
    };
    const source = sample(t('Original color', '原色')), current = sample(t('Current color', '当前颜色'));
    const slider = (text, min, max) => {
      const label = make('label', 'stash-slider', text);
      const input = make('input'); input.type = 'range'; input.min = min; input.max = max; input.step = '1';
      label.append(input); panel.append(label);
      return input;
    };
    panel.append(pair);
    const brightness = slider(t('Brightness', '亮度'), -100, 100);
    const alpha = slider(t('Alpha', '透明度'), 0, 100);
    let base;
    for (const slider of [brightness, alpha]) slider.addEventListener('input', () => {
      if (!base) return;
      const color = tuneColor(base, Number(brightness.value) / 100, Number(alpha.value) / 100);
      apply(colorFormats(color).rgb, undefined, { keepPanel: true, group: 'color' });
      current(color);
    });
    updatePanel = () => {
      base = parseColor(value());
      source(parseColor(originalValue())); current(base);
      brightness.value = '0'; alpha.value = String((base?.a ?? 1) * 100);
      brightness.disabled = alpha.disabled = readOnly || !base;
    };
  }
  return (original, keepPanel = false) => {
    readOnly = original;
    for (const control of toolbar.querySelectorAll('[data-mutation]')) control.disabled = original;
    if (!keepPanel) updatePanel();
  };
}
