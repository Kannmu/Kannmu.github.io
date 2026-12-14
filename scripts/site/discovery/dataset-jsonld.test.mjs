import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';

const site = process.env.AGENT_DISCOVERY_SITE_DIR;
const origin = 'https://kannmu.com';
const baseurl = process.env.AGENT_DISCOVERY_BASEURL ?? '';
const tools = {
  research: ['conference-proceedings', 'journal-apc-compare', 'journal-output-trends', 'oa-journal-finder', 'paper-status-lookup'],
  life: ['china-holiday-planner', 'china-photo-light', 'china-trip-weather', 'met-chinese-art', 'rmb-trip-fx'],
};
const https = value => typeof value === 'string' && value.startsWith('https://') && value.length > 8;
const text = path => readFileSync(resolve(site, `.${path}`), 'utf8');

for (const [family, ids] of Object.entries(tools)) {
  test(`${family} publishes exactly one localized Dataset per page with the original metadata shape`, { skip: !site }, () => {
    for (const id of ids) {
      const route = `/tools/${id}/`;
      const download = route + 'data.json';
      const snapshot = JSON.parse(text(download));
      const sources = [...new Set(snapshot.sources.map(item => item.url.trim()).filter(https))];
      const familyFields = {};
      const license = snapshot.sources.map(item => item.license_url?.trim()).find(https);
      if (license) familyFields.license = license;
      if (family === 'research') {
        familyFields.identifier = id;
        familyFields.dateModified = snapshot.updated_at.trim();
      } else {
        const start = snapshot.coverage_start?.trim();
        const end = snapshot.coverage_end?.trim();
        if (start && end) familyFields.temporalCoverage = start === end ? start : `${start}/${end}`;
        const ownLicense = snapshot.license_url?.trim();
        if (https(ownLicense)) familyFields.license = ownLicense;
      }
      const names = new Set();
      for (const [lang, suffix] of [['en', ''], ['zh-CN', 'zh/']]) {
        const page = route + suffix;
        const matches = text(page + 'index.html').matchAll(/<script\b[^>]*\btype="application\/ld\+json"[^>]*>([\s\S]*?)<\/script\s*>/gi);
        const datasets = [];
        for (const [, body] of matches) {
          const parsed = JSON.parse(body);
          if (parsed['@type'] !== 'Dataset') continue;
          assert.ok(!body.includes('<'), `${page}: escape the raw-text script context`);
          datasets.push(parsed);
        }
        assert.equal(datasets.length, 1, page);
        const [{ name, description, ...fields }] = datasets;
        assert.ok(name.trim() && description.trim(), page);
        assert.ok(description.length <= 200, `${page}: Dataset description is too long`);
        names.add(name);
        assert.deepEqual(fields, {
          '@context': 'https://schema.org',
          '@type': 'Dataset',
          inLanguage: lang,
          url: origin + baseurl + page,
          creator: { '@type': 'Person', name: 'Linhan Fan', url: 'https://kannmu.com/about/' },
          ...(sources.length && { isBasedOn: sources }),
          ...familyFields,
          distribution: { '@type': 'DataDownload', encodingFormat: 'application/json', contentUrl: origin + baseurl + download },
        }, page);
      }
      assert.equal(names.size, 2, `${id}: Dataset names should be localized`);
    }
  });
}
