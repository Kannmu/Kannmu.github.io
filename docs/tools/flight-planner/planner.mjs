export const RADII = Object.freeze([0, 100, 200, 350]);
export const CURRENCIES = Object.freeze('USD CNY HKD EUR GBP JPY KRW SGD AUD CAD INR TWD NZD CHF MXN BRL AED THB'.split(' '));
export const AIRPORT_LIMIT = 8;

// Curated metro definitions take precedence over the airport's physical municipality.
// A city without a scheduled airport has no exact matches; it can still search by radius.
const METROS = [
  ['nanjing', 'Nanjing', '南京', 'CN', 32.0617, 118.7778, 'NKG'],
  ['suzhou', 'Suzhou', '苏州', 'CN', 31.2989, 120.5853, '', 'SZV|姑苏'],
  ['changzhou', 'Changzhou', '常州', 'CN', 31.8112, 119.9741, 'CZX'],
  ['wuxi', 'Wuxi', '无锡', 'CN', 31.4912, 120.3119, 'WUX'],
  ['yangzhou', 'Yangzhou', '扬州', 'CN', 32.394, 119.413, 'YTY', 'Taizhou|泰州'],
  ['hefei', 'Hefei', '合肥', 'CN', 31.821, 117.227, 'HFE'],
  ['nantong', 'Nantong', '南通', 'CN', 31.98, 120.894, 'NTG'],
  ['wuhu', 'Wuhu', '芜湖', 'CN', 31.353, 118.433, 'WHA', 'Xuancheng|宣城'],
  ['shanghai', 'Shanghai', '上海', 'CN', 31.2304, 121.4737, 'SHA PVG'],
  ['hangzhou', 'Hangzhou', '杭州', 'CN', 30.2741, 120.1551, 'HGH'],
  ['ningbo', 'Ningbo', '宁波', 'CN', 29.8683, 121.544, 'NGB'],
  ['shenzhen', 'Shenzhen', '深圳', 'CN', 22.5431, 114.0579, 'SZX'],
  ['guangzhou', 'Guangzhou', '广州', 'CN', 23.1291, 113.2644, 'CAN', 'Canton'],
  ['hong-kong', 'Hong Kong', '香港', 'HK', 22.3193, 114.1694, 'HKG'],
  ['macao', 'Macao', '澳门', 'MO', 22.1987, 113.5439, 'MFM', 'Macau'],
  ['zhuhai', 'Zhuhai', '珠海', 'CN', 22.2707, 113.5767, 'ZUH'],
  ['foshan', 'Foshan', '佛山', 'CN', 23.0215, 113.1214, 'FUO'],
  ['huizhou', 'Huizhou', '惠州', 'CN', 23.1115, 114.4162, 'HUZ'],
  ['beijing', 'Beijing', '北京', 'CN', 39.9042, 116.4074, 'PEK PKX', 'Peking|BJS'],
  ['tianjin', 'Tianjin', '天津', 'CN', 39.125, 117.191, 'TSN'],
  ['chengdu', 'Chengdu', '成都', 'CN', 30.5728, 104.0668, 'CTU TFU'],
  ['chongqing', 'Chongqing', '重庆', 'CN', 29.563, 106.5516, 'CKG'],
  ['kunming', 'Kunming', '昆明', 'CN', 25.0389, 102.7183, 'KMG'],
  ['xian', "Xi'an", '西安', 'CN', 34.3416, 108.9398, 'XIY', 'Xian'],
  ['wuhan', 'Wuhan', '武汉', 'CN', 30.5928, 114.3055, 'WUH'],
  ['changsha', 'Changsha', '长沙', 'CN', 28.228, 112.938, 'CSX'],
  ['qingdao', 'Qingdao', '青岛', 'CN', 36.0671, 120.3826, 'TAO'],
  ['xiamen', 'Xiamen', '厦门', 'CN', 24.4798, 118.0894, 'XMN'],
  ['fuzhou', 'Fuzhou', '福州', 'CN', 26.0745, 119.2965, 'FOC'],
  ['zhengzhou', 'Zhengzhou', '郑州', 'CN', 34.7466, 113.6254, 'CGO'],
  ['jinan', 'Jinan', '济南', 'CN', 36.6512, 117.1201, 'TNA'],
  ['dalian', 'Dalian', '大连', 'CN', 38.914, 121.6147, 'DLC'],
  ['shenyang', 'Shenyang', '沈阳', 'CN', 41.8057, 123.4315, 'SHE'],
  ['harbin', 'Harbin', '哈尔滨', 'CN', 45.8038, 126.535, 'HRB'],
  ['nanning', 'Nanning', '南宁', 'CN', 22.817, 108.3665, 'NNG'],
  ['guiyang', 'Guiyang', '贵阳', 'CN', 26.647, 106.63, 'KWE'],
  ['haikou', 'Haikou', '海口', 'CN', 20.044, 110.1999, 'HAK'],
  ['sanya', 'Sanya', '三亚', 'CN', 18.2528, 109.5119, 'SYX'],
  ['urumqi', 'Ürümqi', '乌鲁木齐', 'CN', 43.8266, 87.6168, 'URC', 'Urumqi'],
  ['lhasa', 'Lhasa', '拉萨', 'CN', 29.652, 91.1721, 'LXA'],
  ['taipei', 'Taipei', '台北', 'TW', 25.033, 121.5654, 'TPE TSA', '臺北|Taoyuan|桃园'],
  ['tokyo', 'Tokyo', '东京', 'JP', 35.6762, 139.6503, 'HND NRT', 'TYO'],
  ['osaka', 'Osaka', '大阪', 'JP', 34.6937, 135.5022, 'KIX ITM', 'OSA'],
  ['nagoya', 'Nagoya', '名古屋', 'JP', 35.1815, 136.9066, 'NGO NKM'],
  ['seoul', 'Seoul', '首尔', 'KR', 37.5665, 126.978, 'ICN GMP', 'SEL|Incheon|仁川'],
  ['singapore', 'Singapore', '新加坡', 'SG', 1.3521, 103.8198, 'SIN XSP'],
  ['bangkok', 'Bangkok', '曼谷', 'TH', 13.7563, 100.5018, 'BKK DMK'],
  ['kuala-lumpur', 'Kuala Lumpur', '吉隆坡', 'MY', 3.139, 101.6869, 'KUL SZB'],
  ['jakarta', 'Jakarta', '雅加达', 'ID', -6.2088, 106.8456, 'CGK HLP', 'JKT'],
  ['manila', 'Manila', '马尼拉', 'PH', 14.5995, 120.9842, 'MNL'],
  ['hanoi', 'Hanoi', '河内', 'VN', 21.0278, 105.8342, 'HAN'],
  ['ho-chi-minh-city', 'Ho Chi Minh City', '胡志明市', 'VN', 10.8231, 106.6297, 'SGN', 'Saigon|西贡'],
  ['delhi', 'Delhi', '德里', 'IN', 28.6139, 77.209, 'DEL', 'New Delhi|新德里'],
  ['mumbai', 'Mumbai', '孟买', 'IN', 19.076, 72.8777, 'BOM', 'Bombay'],
  ['dubai', 'Dubai', '迪拜', 'AE', 25.2048, 55.2708, 'DXB DWC'],
  ['istanbul', 'Istanbul', '伊斯坦布尔', 'TR', 41.0082, 28.9784, 'IST SAW'],
  ['doha', 'Doha', '多哈', 'QA', 25.2854, 51.531, 'DOH'],
  ['new-york', 'New York', '纽约', 'US', 40.7128, -74.006, 'JFK LGA EWR', 'NYC|New York City|纽约市'],
  ['los-angeles', 'Los Angeles', '洛杉矶', 'US', 34.0522, -118.2437, 'LAX'],
  ['san-francisco', 'San Francisco', '旧金山', 'US', 37.7749, -122.4194, 'SFO', 'SF|三藩市'],
  ['chicago', 'Chicago', '芝加哥', 'US', 41.8781, -87.6298, 'ORD MDW', 'CHI'],
  ['washington', 'Washington, DC', '华盛顿', 'US', 38.9072, -77.0369, 'DCA IAD', 'WAS|Washington DC|华盛顿特区'],
  ['boston', 'Boston', '波士顿', 'US', 42.3601, -71.0589, 'BOS'],
  ['seattle', 'Seattle', '西雅图', 'US', 47.6062, -122.3321, 'SEA'],
  ['miami', 'Miami', '迈阿密', 'US', 25.7617, -80.1918, 'MIA'],
  ['houston', 'Houston', '休斯敦', 'US', 29.7604, -95.3698, 'IAH HOU', '休斯顿'],
  ['dallas', 'Dallas', '达拉斯', 'US', 32.7767, -96.797, 'DFW DAL'],
  ['atlanta', 'Atlanta', '亚特兰大', 'US', 33.749, -84.388, 'ATL'],
  ['toronto', 'Toronto', '多伦多', 'CA', 43.6532, -79.3832, 'YYZ YTZ', 'YTO'],
  ['vancouver', 'Vancouver', '温哥华', 'CA', 49.2827, -123.1207, 'YVR'],
  ['mexico-city', 'Mexico City', '墨西哥城', 'MX', 19.4326, -99.1332, 'MEX NLU', 'Ciudad de México'],
  ['london', 'London', '伦敦', 'GB', 51.5072, -0.1276, 'LHR LGW LCY STN LTN', 'LON'],
  ['paris', 'Paris', '巴黎', 'FR', 48.8566, 2.3522, 'CDG ORY', 'PAR'],
  ['rome', 'Rome', '罗马', 'IT', 41.9028, 12.4964, 'FCO CIA', 'ROM|Roma'],
  ['milan', 'Milan', '米兰', 'IT', 45.4642, 9.19, 'MXP LIN', 'MIL|Milano'],
  ['berlin', 'Berlin', '柏林', 'DE', 52.52, 13.405, 'BER'],
  ['frankfurt', 'Frankfurt', '法兰克福', 'DE', 50.1109, 8.6821, 'FRA'],
  ['amsterdam', 'Amsterdam', '阿姆斯特丹', 'NL', 52.3676, 4.9041, 'AMS'],
  ['madrid', 'Madrid', '马德里', 'ES', 40.4168, -3.7038, 'MAD'],
  ['barcelona', 'Barcelona', '巴塞罗那', 'ES', 41.3874, 2.1686, 'BCN'],
  ['moscow', 'Moscow', '莫斯科', 'RU', 55.7558, 37.6173, 'SVO DME VKO ZIA', 'MOW'],
  ['sydney', 'Sydney', '悉尼', 'AU', -33.8688, 151.2093, 'SYD'],
  ['melbourne', 'Melbourne', '墨尔本', 'AU', -37.8136, 144.9631, 'MEL AVV'],
  ['auckland', 'Auckland', '奥克兰', 'NZ', -36.8509, 174.7645, 'AKL'],
  ['sao-paulo', 'São Paulo', '圣保罗', 'BR', -23.5505, -46.6333, 'GRU CGH', 'SAO|Sao Paulo'],
  ['rio-de-janeiro', 'Rio de Janeiro', '里约热内卢', 'BR', -22.9068, -43.1729, 'GIG SDU', 'RIO'],
  ['buenos-aires', 'Buenos Aires', '布宜诺斯艾利斯', 'AR', -34.6037, -58.3816, 'EZE AEP', 'BUE'],
  ['cairo', 'Cairo', '开罗', 'EG', 30.0444, 31.2357, 'CAI SPX'],
  ['johannesburg', 'Johannesburg', '约翰内斯堡', 'ZA', -26.2041, 28.0473, 'JNB HLA'],
  ['nairobi', 'Nairobi', '内罗毕', 'KE', -1.2921, 36.8219, 'NBO WIL'],
];

const ZH_AIRPORT = {
  NKG: '南京禄口', CZX: '常州奔牛', WUX: '苏南硕放', YTY: '扬州泰州', HFE: '合肥新桥', WHA: '芜湖宣州', NTG: '南通兴东',
  PVG: '上海浦东', SHA: '上海虹桥', HGH: '杭州萧山', NGB: '宁波栎社', SZX: '深圳宝安', CAN: '广州白云', HKG: '香港国际',
  MFM: '澳门国际', ZUH: '珠海金湾', HUZ: '惠州平潭', FUO: '佛山沙堤', PEK: '北京首都', PKX: '北京大兴', CTU: '成都双流', TFU: '成都天府',
  TSA: '台北松山', TPE: '桃园国际', HND: '东京羽田', NRT: '东京成田', KIX: '大阪关西', ITM: '大阪伊丹', ICN: '首尔仁川', GMP: '首尔金浦',
  SIN: '新加坡樟宜', JFK: '纽约肯尼迪', LGA: '纽约拉瓜迪亚', EWR: '纽瓦克自由', LAX: '洛杉矶国际', SFO: '旧金山国际',
  LHR: '伦敦希思罗', LGW: '伦敦盖特威克', STN: '伦敦斯坦斯特德', CDG: '巴黎戴高乐', ORY: '巴黎奥利', SYD: '悉尼金斯福德·史密斯',
};

const fold = (text) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const rad = Math.PI / 180;

export function distanceKm(a, b) {
  const sineLat = Math.sin((b.lat - a.lat) * rad / 2);
  const sineLon = Math.sin((b.lon - a.lon) * rad / 2);
  const metric = sineLat ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * sineLon ** 2;
  return 12742.0176 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, metric))));
}

export function createIndex(data) {
  const places = new Map();
  const codes = new Map();
  const airports = data.airports.map(([code, name, municipality, lat, lon, country, tier]) => {
    const airport = { id: `airport:${code}`, kind: 'airport', code, name, municipality, lat, lon, country, tier, zh: ZH_AIRPORT[code], codes: [code] };
    codes.set(code, airport);
    places.set(airport.id, airport);
    return airport;
  });
  const cities = [];
  const addCity = (slug, name, zh, country, lat, lon, cityCodes, aliases = []) => {
    const id = `city:${slug}`;
    const tier = Math.max(0, ...cityCodes.map((code) => codes.get(code).tier));
    const city = { id, kind: 'city', name, zh, country, lat, lon, codes: cityCodes, aliases, tier };
    cities.push(city);
    places.set(id, city);
    for (const code of cityCodes) codes.get(code).city = city;
  };
  for (const [slug, name, zh, country, lat, lon, list, aliases = ''] of METROS) {
    addCity(slug, name, zh, country, lat, lon, list.split(' ').filter((code) => codes.has(code)), aliases.split('|').filter(Boolean));
  }
  const municipalities = new Map();
  for (const airport of [...airports].sort((a, b) => b.tier - a.tier || a.code.localeCompare(b.code))) {
    if (airport.city || !airport.municipality) continue;
    const key = `${airport.country}/${fold(airport.municipality)}`;
    const clusters = municipalities.get(key) ?? [];
    const nearby = clusters.find((cluster) => distanceKm(airport, cluster[0]) <= 65);
    if (nearby) nearby.push(airport);
    else clusters.push([airport]);
    municipalities.set(key, clusters);
  }
  for (const clusters of municipalities.values()) {
    for (const cluster of clusters) {
      const { code, municipality, country, lat, lon } = cluster[0];
      addCity(code.toLowerCase(), municipality, undefined, country, lat, lon, cluster.map((airport) => airport.code));
    }
  }
  const entries = [...cities, ...airports].map((place) => {
    const names = [place.name, place.zh, place.municipality, place.city?.name, place.city?.zh, ...(place.aliases ?? [])].filter(Boolean).map(fold);
    return { place, names, airportCode: place.code?.toLowerCase() ?? '', cityCodes: place.kind === 'city' ? place.codes.map((code) => code.toLowerCase()) : [] };
  });
  return { places, codes, airports, entries };
}

export const placeName = (place, lang) => (lang === 'zh-CN' && place?.zh) || place?.name || '';

export function findPlaces(index, text, limit = 8) {
  const query = fold(text).slice(0, 90);
  if (!query) return [];
  const matches = [];
  for (const { place, names, airportCode, cityCodes } of index.entries) {
    let score = 0;
    if (airportCode === query) score = 120;
    else if (names.includes(query)) score = 100;
    else if (cityCodes.includes(query)) score = 92;
    else if (names.some((name) => name.startsWith(query))) score = 80;
    else if (airportCode.startsWith(query)) score = 74;
    else if (names.some((name) => name.includes(query))) score = 58;
    if (score) matches.push({ score: score + (place.kind === 'city' ? 5 : 0) + place.tier, place });
  }
  return matches.sort((a, b) => b.score - a.score || a.place.name.localeCompare(b.place.name)).slice(0, limit).map(({ place }) => place);
}

function candidates(index, place, radius) {
  const exact = place.codes.map((code) => ({ code, km: 0, exact: true })).slice(0, AIRPORT_LIMIT);
  if (!radius || exact.length === AIRPORT_LIMIT) return exact;
  const exclude = new Set(place.codes);
  const alternatives = [];
  for (const airport of index.airports) {
    if (exclude.has(airport.code)) continue;
    const km = distanceKm(place, airport);
    // Favor larger scheduled airports while keeping the user's radius as a hard limit.
    if (km <= radius) alternatives.push({ code: airport.code, km, rank: km + 38 * (3 - airport.tier) });
  }
  alternatives.sort((a, b) => a.rank - b.rank || a.code.localeCompare(b.code));
  const shortlist = alternatives.slice(0, AIRPORT_LIMIT - exact.length).sort((a, b) => a.km - b.km || a.code.localeCompare(b.code));
  return exact.concat(shortlist.map(({ code, km }) => ({ code, km: Math.round(km), exact: false })));
}

export function getPlan(index, fromId, toId, radius) {
  const from = index.places.get(fromId);
  const to = index.places.get(toId);
  if (!from || !to || from === to || !RADII.includes(radius)) return null;
  if (from.codes.length === 1 && to.codes.length === 1 && from.codes[0] === to.codes[0]) return null;
  const origins = candidates(index, from, radius);
  const destinations = candidates(index, to, radius);
  const exact = [];
  const nearby = [];
  for (const origin of origins) {
    for (const destination of destinations) {
      if (origin.code === destination.code) continue;
      (origin.exact && destination.exact ? exact : nearby).push({ from: origin.code, to: destination.code, fromKm: origin.km, toKm: destination.km });
    }
  }
  const sort = (a, b) => (a.fromKm + a.toKm) - (b.fromKm + b.toKm) || a.from.localeCompare(b.from) || a.to.localeCompare(b.to);
  return { origins, destinations, exact: exact.sort(sort), nearby: nearby.sort(sort) };
}

export function localDate(offset = 0, today = new Date()) {
  const date = new Date(today);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + offset);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-');
}

export function externalSearch(pair, { depart, returnDate, adults, nonstop }, nearby = false) {
  const day = (value) => value.slice(2).replaceAll('-', '');
  const dates = day(depart) + (returnDate ? `/${day(returnDate)}` : '');
  const url = new URL(`https://www.skyscanner.com/transport/flights/${pair.from.toLowerCase()}/${pair.to.toLowerCase()}/${dates}/`);
  url.search = new URLSearchParams({ adultsv2: adults, cabinclass: 'economy', preferdirects: String(nonstop), outboundaltsenabled: String(nearby), inboundaltsenabled: String(nearby) });
  return url.href;
}

export function fareKey(pair, { depart, returnDate, adults, currency, nonstop }) {
  return [pair.from, pair.to, depart, returnDate, adults, currency, Number(nonstop)].join('|');
}

export const validFare = (price) => typeof price === 'number' && Number.isFinite(price) && price > 0 && price <= 1e9;

export function sortByFare(pairs, settings, fares) {
  const priceFor = (pair) => {
    const price = fares.get(fareKey(pair, settings));
    return validFare(price) ? price : Infinity;
  };
  return [...pairs].sort((a, b) => priceFor(a) - priceFor(b));
}
