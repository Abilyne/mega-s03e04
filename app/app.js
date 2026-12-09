import { ack, fetchIncidents } from './api.js';

const list = document.querySelector('[data-testid="incident-list"]');
const template = document.querySelector('#incident');
const loader = document.querySelector('[data-testid="loader"]');
const empty = document.querySelector('[data-testid="empty"]');
const refreshError = document.querySelector('#refresh-error');
const rows = new Map();
const acknowledged = new Set();
const locale = navigator.languages[0] || navigator.language;
const region = new Intl.Locale(locale).maximize().region;
const euRegions = new Set('AT BE BG HR CY CZ DE DK EE ES FI FR GR HU IE IT LT LU LV MT NL PL PT RO SE SI SK'.split(' '));
const date = new Intl.DateTimeFormat(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
const clock = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' });

function localTime(instant) {
  if (euRegions.has(region)) {
    const parts = Object.fromEntries(date.formatToParts(instant).map(({ type, value }) => [type, value]));
    return `${parts.day}/${parts.month}/${parts.year}, ${clock.format(instant)}`;
  }
  return `${date.format(instant)}, ${clock.format(instant)}`;
}

function showAcked(row) {
  row.querySelector('button').hidden = true;
  row.querySelector('[data-testid="acked"]').hidden = false;
}

function makeRow(id) {
  const row = template.content.firstElementChild.cloneNode(true);
  row.dataset.id = id;
  row.querySelector('.id').textContent = id;
  const button = row.querySelector('button');
  button.setAttribute('aria-label', `Ack ${id}`);
  button.addEventListener('click', async () => {
    const status = row.querySelector('small');
    status.textContent = '';
    button.disabled = true;
    try {
      await ack(id);
      acknowledged.add(id);
      showAcked(row);
    } catch {
      status.textContent = 'Ack failed. Try again.';
      button.disabled = false;
    }
  });
  if (acknowledged.has(id)) showAcked(row);
  return row;
}

function render(incidents) {
  const current = new Set(incidents.map(incident => incident.id));
  for (const [id, row] of rows) {
    if (!current.has(id)) {
      row.remove();
      rows.delete(id);
    }
  }
  const sorted = [...incidents].sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt));
  for (const [index, incident] of sorted.entries()) {
    const row = rows.get(incident.id) || makeRow(incident.id);
    rows.set(incident.id, row);
    row.querySelector('.sev').textContent = incident.severity;
    row.dataset.severity = incident.severity;
    row.querySelector('h2').textContent = incident.summary;
    row.querySelector('.service').textContent = `${incident.service} · ${incident.region}`;
    const time = row.querySelector('time');
    time.dateTime = incident.openedAt;
    time.textContent = localTime(new Date(incident.openedAt));
    if (list.children[index] !== row) list.insertBefore(row, list.children[index] || null);
  }
  empty.hidden = sorted.length > 0;
  loader.remove();
}

let fetching = false;
async function refresh() {
  if (fetching) return;
  fetching = true;
  try {
    const page = await fetchIncidents();
    render(page.incidents);
    refreshError.textContent = '';
  } catch {
    refreshError.textContent = 'Could not load incidents. Retrying…';
  } finally {
    fetching = false;
  }
}

refresh();
setInterval(refresh, 2000);
