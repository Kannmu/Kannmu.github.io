export const cleanSeed = value => String(value ?? '').trim().slice(0, 48).replace(/[\ud800-\udbff]$/, '')
  .replace(/[\ud800-\udfff]/gu, '\ufffd').trimEnd() || 'lantern-court';
