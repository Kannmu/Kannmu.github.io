// GeoNames populated-place points, WGS84, as listed in cities5000 (CC BY 4.0).
// The last column resolves to https://www.geonames.org/<id>/.
export const cities = [
  ['beijing', 'Beijing', '北京', 39.9075, 116.39723, 1816670],
  ['shanghai', 'Shanghai', '上海', 31.22222, 121.45806, 1796236],
  ['guangzhou', 'Guangzhou', '广州', 23.11667, 113.25, 1809858],
  ['shenzhen', 'Shenzhen', '深圳', 22.54554, 114.0683, 1795565],
  ['hangzhou', 'Hangzhou', '杭州', 30.29365, 120.16142, 1808926],
  ['xiamen', 'Xiamen', '厦门', 24.47979, 118.08187, 1790645],
  ['chengdu', 'Chengdu', '成都', 30.66667, 104.06667, 1815286],
  ['chongqing', 'Chongqing', '重庆', 29.56026, 106.55771, 1814906],
  ['harbin', 'Harbin', '哈尔滨', 45.75, 126.65, 2037013],
  ['kunming', 'Kunming', '昆明', 25.03889, 102.71833, 1804651],
  ['dali', 'Dali', '大理', 25.58474, 100.21229, 1814093],
  ['lijiang', 'Lijiang', '丽江', 26.86879, 100.22072, 1813253],
  ['sanya', 'Sanya', '三亚', 18.25435, 109.50947, 1796556],
  ['lhasa', 'Lhasa', '拉萨', 29.65, 91.1, 1280737],
  ['urumqi', 'Urumqi', '乌鲁木齐', 43.80096, 87.60046, 1529102],
  ['xian', "Xi'an", '西安', 34.25833, 108.92861, 1790630],
  ['nanjing', 'Nanjing', '南京', 32.06167, 118.77778, 1799962],
  ['wuhan', 'Wuhan', '武汉', 30.58333, 114.26667, 1791247],
  ['changsha', 'Changsha', '长沙', 28.19874, 112.97087, 1815577],
  ['qingdao', 'Qingdao', '青岛', 36.06488, 120.38042, 1797929],
  ['guilin', 'Guilin', '桂林', 25.28022, 110.29639, 1809498],
  ['suzhou', 'Suzhou', '苏州', 31.30408, 120.59538, 1886760],
  ['dunhuang', 'Dunhuang', '敦煌', 40.16667, 94.68333, 1529531],
].map(([id, en, zh, latitude, longitude, geonames_id]) => ({
  id, en, zh, latitude, longitude, geonames_id,
  point_source: `https://www.geonames.org/${geonames_id}/`,
}));

export const citiesById = new Map(cities.map((city) => [city.id, city]));
