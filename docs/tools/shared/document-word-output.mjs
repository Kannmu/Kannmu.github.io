const mime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const wordNamespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const packageNamespace = 'http://schemas.openxmlformats.org/package/2006';
const officeRelations = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const xmlDeclaration = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const contentTypes = `<Types xmlns="${packageNamespace}/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`;
const relation = (kind, target) => `<Relationships xmlns="${packageNamespace}/relationships">
  <Relationship Id="rId1" Type="${officeRelations}/${kind}" Target="${target}"/>
</Relationships>`;
const styles = `<w:styles xmlns:w="${wordNamespace}">
  <w:style w:type="paragraph" w:default="1" w:styleId="Normal">
    <w:name w:val="Normal"/><w:qFormat/>
  </w:style>
  ${[32, 28, 26, 24, 22, 22, 22, 22, 22].map((size, index) => {
    const level = index + 1;
    return `<w:style w:type="paragraph" w:styleId="Heading${level}">
      <w:name w:val="heading ${level}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>
      <w:uiPriority w:val="9"/><w:qFormat/>
      <w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="${index}"/></w:pPr>
      <w:rPr><w:b/><w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr>
    </w:style>`;
  }).join('')}
</w:styles>`;

const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const invalidXml = /[^\u0009\u000a\u000d\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu;
function paragraphXml({ text, level }) {
  const properties = level ? `<w:pPr><w:pStyle w:val="Heading${level}"/></w:pPr>` : '';
  if (!text) return properties ? `<w:p>${properties}</w:p>` : '<w:p/>';
  const run = text.replace(invalidXml, '\uFFFD').split(/([\t\n])/).map(chunk => {
    if (chunk === '\t') return '<w:tab/>';
    if (chunk === '\n') return '<w:br/>';
    return chunk ? `<w:t xml:space="preserve">${chunk.replace(/[&<>]/g, ch => entities[ch])}</w:t>` : '';
  }).join('');
  return `<w:p>${properties}<w:r>${run}</w:r></w:p>`;
}

const encoder = new TextEncoder();
const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = (value >>> 1) ^ (value & 1 ? 0xedb88320 : 0);
  return value;
});
function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return (crc ^ 0xffffffff) >>> 0;
}

function zipHeader(size, words, dwords) {
  const bytes = new Uint8Array(size), view = new DataView(bytes.buffer);
  for (const [offset, value] of words) view.setUint16(offset, value, true);
  for (const [offset, value] of dwords) view.setUint32(offset, value, true);
  return bytes;
}

// A ZIP32 with stored XML parts keeps export synchronous. Names are fixed by the package.
function packageWordParts(entries) {
  const parts = [], directory = [];
  let offset = 0, directorySize = 0;
  for (const [name, xml] of entries) {
    const label = encoder.encode(name);
    const data = encoder.encode(xmlDeclaration + xml);
    const length = data.length, nameLength = label.length, checksum = crc32(data);
    const local = zipHeader(30, [[4, 20], [12, 33], [26, nameLength]],
      [[0, 0x04034b50], [14, checksum], [18, length], [22, length]]);
    const entry = zipHeader(46, [[4, 20], [6, 20], [14, 33], [28, nameLength]],
      [[0, 0x02014b50], [16, checksum], [20, length], [24, length], [42, offset]]);
    parts.push(local, label, data);
    directory.push(entry, label);
    offset += local.length + nameLength + length;
    directorySize += entry.length + nameLength;
    if (offset + directorySize + 22 > 0xffffffff) throw new RangeError('tooLarge');
  }
  const end = zipHeader(22, [[8, entries.length], [10, entries.length]],
    [[0, 0x06054b50], [12, directorySize], [16, offset]]);
  return new Blob([...parts, ...directory, end], { type: mime });
}

export function writeWordDocument(paragraphs) {
  const body = [];
  for (const paragraph of paragraphs) body.push(paragraphXml(paragraph));
  return packageWordParts([
    ['[Content_Types].xml', contentTypes],
    ['_rels/.rels', relation('officeDocument', 'word/document.xml')],
    ['word/document.xml', `<w:document xmlns:w="${wordNamespace}"><w:body>${body.join('')}</w:body></w:document>`],
    ['word/_rels/document.xml.rels', relation('styles', 'styles.xml')],
    ['word/styles.xml', styles],
  ]);
}
