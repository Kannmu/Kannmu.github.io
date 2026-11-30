const metrics = ['high_c', 'low_c', 'rain_days'];
const number = value => value.toFixed(1);

function init(root) {
  const monthSelect = root.querySelector('#ctw-month');
  const cityA = root.querySelector('#ctw-city-1');
  const cityB = root.querySelector('#ctw-city-2');
  const sortSelect = root.querySelector('#ctw-sort');
  const cards = [...root.querySelectorAll('[data-ctw-card]')];
  const headings = [...root.querySelectorAll('[data-ctw-col]')];
  const tbody = root.querySelector('tbody');
  const cities = [...tbody.rows].map(row => ({
    id: row.dataset.ctwCity,
    name: row.cells[0].textContent,
    months: JSON.parse(row.dataset.ctwMonths),
    row,
  }));
  const cityById = new Map(cities.map(city => [city.id, city]));
  const monthHeading = root.querySelector('#ctw-result-heading');
  const tableMonth = root.querySelector('[data-ctw-table-month]');

  let previousMonth;
  let previousSort;

  function render() {
    const month = Number(monthSelect.value) - 1;
    const monthName = monthSelect.selectedOptions[0].textContent;
    const selected = [cityById.get(cityA.value), cityById.get(cityB.value)];
    const stats = city => city.months[month];
    monthHeading.textContent = monthName;
    tableMonth.textContent = monthName;

    cards.forEach((card, i) => {
      card.querySelector('[data-ctw-name]').textContent = selected[i].name;
      for (const metric of metrics) {
        card.querySelector(`[data-ctw-value="${metric}"]`).textContent = number(stats(selected[i])[metric]);
      }
    });
    for (const edge of root.querySelectorAll('[data-ctw-edge]')) {
      const key = edge.dataset.ctwEdge;
      const delta = stats(selected[0])[key] - stats(selected[1])[key];
      if (delta === 0) {
        edge.textContent = root.dataset.tie;
      } else {
        const label = document.createElement('span');
        const unit = key === 'high_c' ? '°C' : root.dataset.days;
        label.textContent = `(−${number(Math.abs(delta))} ${unit})`;
        edge.replaceChildren(`${selected[delta < 0 ? 0 : 1].name} `, label);
      }
    }

    const [metric, direction] = sortSelect.value.split(':');
    if (previousSort !== sortSelect.value) {
      for (const heading of headings) {
        if (heading.dataset.ctwCol === metric) {
          heading.setAttribute('aria-sort', direction === 'desc' ? 'descending' : 'ascending');
        } else {
          heading.removeAttribute('aria-sort');
        }
      }
    }
    if (month !== previousMonth) {
      for (const city of cities) {
        for (const key of metrics) {
          city.row.querySelector(`[data-ctw-value="${key}"]`).textContent = number(stats(city)[key]);
        }
        city.row.querySelector('meter').value = stats(city).rain_days;
      }
    }
    if (previousSort !== sortSelect.value || (metric !== 'name' && month !== previousMonth)) {
      // Stable sorting preserves the snapshot's name order for equal values.
      const ranked = metric === 'name' ? cities : [...cities].sort((a, b) =>
        (stats(a)[metric] - stats(b)[metric]) * (direction === 'desc' ? -1 : 1));
      tbody.append(...ranked.map(({ row }) => row));
    }
    for (const city of cities) city.row.classList.toggle('ctw-selected', selected.includes(city));
    previousMonth = month;
    previousSort = sortSelect.value;
  }

  for (const input of [monthSelect, cityA, cityB, sortSelect]) {
    input.addEventListener('change', render);
    input.disabled = false;
  }
  render();
}

const root = document.querySelector('[data-ctw]');
if (root) init(root);
