import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import data from '../../../public/tools/flight-planner/airports.json' with { type: 'json' };
import { placeAirportLabels } from '../../../public/tools/flight-planner/globe-labels.mjs';
import { AIRPORT_LIMIT, createIndex, distanceKm, externalSearch, fareKey, findPlaces, getPlan, localDate, sortByFare, validFare } from '../../../public/tools/flight-planner/planner.mjs';

const index = createIndex(data);
const city = (name) => `city:${name}`;
const airport = (code) => `airport:${code}`;
const pairId = ({ from, to }) => `${from}-${to}`;

test('local index contains only unique, sorted, located IATA airports', () => {
  const codes = data.airports.map(([code, name, , lat, lon, country, tier]) => {
    assert.match(code, /^[A-Z]{3}$/);
    assert.ok(name);
    assert.ok(Math.abs(lat) <= 90 && Math.abs(lon) <= 180);
    assert.match(country, /^[A-Z]{2}$/);
    assert.ok([1, 2, 3].includes(tier));
    return code;
  });
  assert.equal(codes.length, 4008);
  assert.deepEqual([...new Set(codes)].sort(), codes);
  assert.ok(new Set(index.airports.map(({ country }) => country)).size >= 220);
});

test('Chinese and English city aliases and exact IATA have separate selections', () => {
  for (const [query, id] of [['南京', city('nanjing')], ['nanjing', city('nanjing')], ['纽约市', city('new-york')], ['NYC', city('new-york')], ['nkg', airport('NKG')], ['深圳', city('shenzhen')], ['苏州', city('suzhou')], ['São Paulo', city('sao-paulo')]]) {
    assert.equal(findPlaces(index, query)[0]?.id, id, query);
  }
});

test('Nanjing to New York includes all exact metro airports but does not duplicate them', () => {
  const plan = getPlan(index, city('nanjing'), city('new-york'), 200);
  assert.deepEqual(plan.exact.map(pairId), ['NKG-EWR', 'NKG-JFK', 'NKG-LGA']);
  const pairs = [...plan.exact, ...plan.nearby].map(pairId);
  assert.equal(pairs.length, new Set(pairs).size);
  assert.ok(plan.nearby.some(({ from, to }) => from !== 'NKG' && to === 'JFK'));
  assert.ok(plan.nearby.some(({ from, to }) => from === 'NKG' && !['EWR', 'JFK', 'LGA'].includes(to)));
  assert.ok(plan.origins.length <= AIRPORT_LIMIT && plan.destinations.length <= AIRPORT_LIMIT);
  assert.deepEqual(getPlan(index, airport('NKG'), airport('JFK'), 0), {
    exact: [{ from: 'NKG', to: 'JFK', fromKm: 0, toKm: 0 }], nearby: [],
    origins: [{ code: 'NKG', km: 0, exact: true }], destinations: [{ code: 'JFK', km: 0, exact: true }],
  });
});

test('regional search tests both ends across administrative boundaries', () => {
  const plan = getPlan(index, city('nanjing'), city('shenzhen'), 200);
  const pairs = new Set(plan.nearby.map(pairId));
  assert.deepEqual(plan.exact.map(pairId), ['NKG-SZX']);
  for (const pair of ['CZX-SZX', 'WUX-SZX', 'NKG-HKG', 'NKG-CAN', 'CZX-HKG', 'CZX-CAN']) assert.ok(pairs.has(pair), pair);
  const smaller = getPlan(index, city('nanjing'), city('shenzhen'), 100);
  assert.ok(!smaller.nearby.some(({ to }) => to === 'CAN'));
  const noCityAirport = getPlan(index, city('suzhou'), city('shenzhen'), 200);
  assert.equal(noCityAirport.exact.length, 0);
  assert.ok(noCityAirport.nearby.some(({ from, to }) => from === 'WUX' && to === 'SZX'));
  assert.equal(getPlan(index, city('nanjing'), airport('NKG'), 200), null);
  assert.equal(getPlan(index, city('no-match'), city('nanjing'), 200), null);
  assert.equal(getPlan(index, city('new-york'), city('nanjing'), -1), null);
  assert.ok(distanceKm({ lat: 0, lon: 179.9 }, { lat: 0, lon: -179.9 }) < 23);
});

const settings = { depart: '2027-01-18', returnDate: '2027-01-29', adults: 2, currency: 'CNY', nonstop: true };
test('direct browser links preserve itinerary and omit market and credentials', () => {
  const url = new URL(externalSearch({ from: 'NKG', to: 'JFK' }, settings));
  assert.equal(url.origin, 'https://www.skyscanner.com');
  assert.equal(url.pathname, '/transport/flights/nkg/jfk/270118/270129/');
  assert.deepEqual(Object.fromEntries(url.searchParams), { adultsv2: '2', cabinclass: 'economy', preferdirects: 'true', outboundaltsenabled: 'false', inboundaltsenabled: 'false' });
  const nearby = new URL(externalSearch({ from: 'CZX', to: 'CAN' }, { ...settings, returnDate: '' }, true));
  assert.equal(nearby.pathname, '/transport/flights/czx/can/270118/');
  assert.equal(nearby.searchParams.get('outboundaltsenabled'), 'true');
  assert.equal(nearby.searchParams.get('inboundaltsenabled'), 'true');
  assert.equal(localDate(1, new Date(2026, 11, 31, 23, 45)), '2027-01-01');
});

test('saved totals sort numerically and are scoped to the exact query context', () => {
  const pairs = getPlan(index, city('nanjing'), city('new-york'), 0).exact;
  const fares = new Map([[fareKey(pairs[0], settings), 9200], [fareKey(pairs[2], settings), 8500]]);
  assert.deepEqual(sortByFare(pairs, settings, fares).map(pairId), ['NKG-LGA', 'NKG-EWR', 'NKG-JFK']);
  for (const variation of [{ currency: 'USD' }, { returnDate: '' }, { depart: '2027-01-19' }, { adults: 1 }, { nonstop: false }]) {
    assert.deepEqual(sortByFare(pairs, { ...settings, ...variation }, fares), pairs);
  }
  for (const price of [null, NaN, Infinity, -1, 0, '200']) assert.equal(validFare(price), false);
});

const point = (code, x, y, tier = 2) => ({ airport: { code, tier }, x, y });
const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('close-up airport labels fit the viewport without covering airport dots or map controls', () => {
  const points = [point('JFK', 160, 88, 3), point('LGA', 170, 80, 3), point('TEB', 105, 67), point('EWR', 97, 85, 3), point('SWF', 143, 14)];
  const avoid = [{ x: 0, y: 0, w: 90, h: 38 }, { x: 298, y: 42, w: 22, h: 96 }];
  const labels = placeAirportLabels(points, { width: 320, height: 160, avoid, measure: () => 72 });
  assert.ok(labels.length >= 4);
  const spread = points.map(({ airport }, i) => point(airport.code, 158, 20 + i * 30));
  assert.equal(placeAirportLabels(spread, { width: 320, height: 160, avoid, measure: () => 72 }).length, spread.length);
  for (const [i, label] of labels.entries()) {
    assert.ok(label.x >= 6 && label.y >= 6 && label.x + label.w <= 314 && label.y + label.h <= 154);
    for (const rect of [...avoid, ...labels.slice(i + 1)]) assert.ok(!overlaps(label, rect));
    for (const { x, y } of points) assert.ok(!overlaps(label, { x: x - 5, y: y - 5, w: 10, h: 10 }));
  }
});

test('a crowded viewport keeps the larger airport first and hides labels that cannot fit', () => {
  const points = [point('TNY', 145, 32, 1), point('BIG', 145, 32, 3)];
  const labels = placeAirportLabels(points, {
    width: 300, height: 50,
    avoid: [{ x: 0, y: 0, w: 127, h: 50 }, { x: -80, y: 0, w: 10, h: 50 }],
    measure: () => 80,
  });
  assert.deepEqual(labels.map(({ airport }) => airport.code), ['BIG']);
  assert.equal(labels[0].side, 'right');
});

test('selected endpoints take precedence over unselected markers', () => {
  const points = [point('BIG', 65, 32, 3), point('SEL', 65, 32, 1)];
  const [label] = placeAirportLabels(points, { width: 220, height: 50, endpoints: new Map([['SEL', 'from']]), measure: () => 80 });
  assert.equal(label.endpoint, 'from');
  assert.equal(label.airport.code, 'SEL');
});

test('long names are flagged for a full-name hover on narrow screens', () => {
  const labels = placeAirportLabels([point('LHR', 28, 50)], { width: 210, height: 95, measure: () => 380 });
  assert.equal(labels.length, 1);
  assert.equal(labels[0].clipped, true);
});
