import { choice, date, snapshotAction } from '../shared/data-query.mjs';
import { createCopyFeedback } from '../shared/copy-feedback.mjs';
import { citiesById } from './cities.mjs';
import { chinaToday, clockMinute, compassPoint, DAY_MINUTES, isCivilDate, minuteClock, OFFSET, photoDay, positionAtMinute } from './light.mjs';

const DEFAULT_CITY = 'beijing';

export function readPlan(url, fallbackDate) {
  const params = new URL(url).searchParams;
  const city = params.get('city');
  const date = params.get('date');
  return { city: citiesById.has(city) ? city : DEFAULT_CITY, date: isCivilDate(date) ? date : fallbackDate };
}

export function planLink(url, { city, date }) {
  const link = new URL(url);
  link.searchParams.set('city', city);
  link.searchParams.set('date', date);
  return link.href;
}

export function timeline(day) {
  return {
    day: [day.sunrise.time, day.sunset.time],
    'am-gold': day.golden.morning,
    'pm-gold': day.golden.evening,
    'am-blue': day.blue.morning,
    'pm-blue': day.blue.evening,
  };
}

const fractionOfDay = (minute) => `${100 * minute / DAY_MINUTES}%`;

export function positionLabel(position, minute, directions) {
  const azimuth = Math.round(position.azimuth_deg * 10) / 10 % 360;
  const altitude = Math.round(position.altitude_deg * 10) / 10;
  const height = `${altitude > 0 ? '+' : ''}${String(altitude).replace('-', '−')}°`;
  return `${minuteClock(minute)} · ${height} · ${azimuth}° ${directions[compassPoint(azimuth)]}`;
}

function boot(root) {
  snapshotAction({
    name: 'kannmu_china_photo_light_plan', description: 'Calculate sunrise, sunset, and morning and evening golden and blue hours for a Chinese city and date (Asia/Shanghai).',
    params: { city: choice(citiesById.keys()), date: { ...date, description: 'Local date in YYYY-MM-DD format, between 1992 and 2099.' } },
    fields: { city: 70, date: 10, timeZone: 20, sunrise: 5, sunset: 5, sunriseBearing: 'number', sunsetBearing: 'number', daylightMinutes: 'integer',
      morningGoldenStart: 5, morningGoldenEnd: 5, eveningGoldenStart: 5, eveningGoldenEnd: 5,
      morningBlueStart: 5, morningBlueEnd: 5, eveningBlueStart: 5, eveningBlueEnd: 5 },
    calculate({ city, date }) {
      const day = photoDay(citiesById.get(city), date);
      const bands = timeline(day);
      return { city, date, timeZone: 'Asia/Shanghai', sunrise: day.sunrise.time, sunset: day.sunset.time,
        sunriseBearing: day.sunrise.azimuth_deg, sunsetBearing: day.sunset.azimuth_deg, daylightMinutes: day.daylight_minutes,
        morningGoldenStart: bands['am-gold'][0], morningGoldenEnd: bands['am-gold'][1],
        eveningGoldenStart: bands['pm-gold'][0], eveningGoldenEnd: bands['pm-gold'][1],
        morningBlueStart: bands['am-blue'][0], morningBlueEnd: bands['am-blue'][1],
        eveningBlueStart: bands['pm-blue'][0], eveningBlueEnd: bands['pm-blue'][1] };
    },
  });
  const pick = (selector) => root.querySelector(selector);
  const value = (key) => pick(`[data-val="${key}"]`);
  const { labels: copy, above, below } = JSON.parse(pick('[data-copy]').textContent);
  const form = pick('[data-form]');
  const cityField = pick('#photo-city');
  const dateField = pick('#photo-date');
  const timeField = pick('#photo-time');
  const shareFeedback = createCopyFeedback({
    status: pick('[data-status]'), field: pick('[data-share-field]'), copied: copy.copied,
  });
  const cursor = pick('[data-cursor]');
  const altLanguage = document.querySelector('[data-tool-language]');
  const today = () => {
    const date = chinaToday();
    return isCivilDate(date) ? date : root.dataset.exampleDate;
  };
  let active;

  function renderPosition() {
    const minute = timeField.valueAsNumber;
    const position = positionAtMinute(citiesById.get(active.city), active.date, minute);
    const label = positionLabel(position, minute, copy.direction);
    value('position').textContent = label;
    const height = Math.round(position.altitude_deg * 10) / 10;
    const bearing = Math.round(position.azimuth_deg * 10) / 10 % 360;
    const words = { time: minuteClock(minute), height: `${Math.abs(height)}°`, bearing: `${bearing}° ${copy.direction[compassPoint(bearing)]}` };
    timeField.setAttribute('aria-valuetext', (height < 0 ? below : above).replace(/\{(\w+)\}/g, (_, key) => words[key]));
    cursor.style.setProperty('--cursor', fractionOfDay(minute));
    pick('[data-cursor-arrow]').style.setProperty('--bearing', `${position.azimuth_deg}deg`);
  }

  function render(plan, syncURL = true) {
    active = plan;
    const city = citiesById.get(plan.city);
    const { date } = plan;
    const day = photoDay(city, date);
    cityField.value = city.id;
    dateField.value = date;
    dateField.setCustomValidity('');
    shareFeedback.reset();
    value('city').textContent = city[root.dataset.locale];
    value('plan-date').textContent = date;
    value('plan-date').dateTime = date;
    for (const key of ['sunrise', 'sunset']) {
      const event = day[key];
      value(key).textContent = event.time;
      value(key).dateTime = `${date}T${event.time}:00${OFFSET}`;
      value(`${key}-dir`).textContent = `${event.azimuth_deg}° ${copy.direction[event.compass]}`;
    }
    pick('[data-sunset-arrow]').style.setProperty('--bearing', `${day.sunset.azimuth_deg}deg`);
    for (const [kind, record] of Object.entries({ gold: day.golden, blue: day.blue })) {
      value(`morning-${kind}`).textContent = record.morning.join('–');
      value(`evening-${kind}`).textContent = record.evening.join('–');
    }
    const hours = Math.floor(day.daylight_minutes / 60);
    value('daylight').textContent = `${hours} ${copy.hour_unit} ${day.daylight_minutes % 60} ${copy.minute_unit}`;
    for (const [key, [from, to]] of Object.entries(timeline(day))) {
      const band = pick(`[data-band="${key}"]`);
      band.style.setProperty('--lo', fractionOfDay(clockMinute(from)));
      band.style.setProperty('--hi', fractionOfDay(clockMinute(to)));
    }
    timeField.value = clockMinute(day.sunset.time);
    renderPosition();

    if (syncURL) history.replaceState(history.state, '', planLink(location.href, active));
    if (altLanguage) altLanguage.href = planLink(altLanguage.href, active);
  }

  function update(showValidation = true) {
    if (!isCivilDate(dateField.value)) {
      dateField.setCustomValidity(copy.invalid_date);
      if (showValidation) dateField.reportValidity();
      return false;
    }
    render({ city: cityField.value, date: dateField.value });
    return true;
  }

  render(readPlan(location.href, today()), false);
  form.hidden = pick('[data-scrub]').hidden = cursor.hidden = false;
  pick('[data-example]').hidden = true;
  form.addEventListener('submit', (event) => { event.preventDefault(); update(); });
  cityField.addEventListener('change', () => update(false));
  dateField.addEventListener('input', () => dateField.setCustomValidity(''));
  dateField.addEventListener('change', () => update());
  timeField.addEventListener('input', renderPosition);
  pick('[data-today]').addEventListener('click', () => render({ city: cityField.value, date: today() }));
  pick('[data-share]').addEventListener('click', () => {
    if ((cityField.value !== active.city || dateField.value !== active.date) && !update()) return;
    shareFeedback.copy(planLink(location.href, active));
  });
  window.addEventListener('popstate', () => render(readPlan(location.href, today()), false));
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('[data-photo]');
  if (root) boot(root);
}
