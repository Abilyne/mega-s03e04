import { ack, fetchIncidents } from './api.js';

const list = document.querySelector('[data-testid="incident-list"]');
const template = document.querySelector('#incident');
const loader = document.querySelector('[data-testid="loader"]');
const empty = document.querySelector('[data-testid="empty"]');
const refreshError = document.querySelector('#refresh-error');
const displayed = new Set();
const newBar = document.querySelector('[data-testid="new-bar"]');
const pending = new Map();
let loaded = false;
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
  const mark = document.createElement('span');
  mark.dataset.testid = 'acked';
  mark.textContent = 'Acked';
  row.querySelector('button').replaceWith(mark);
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
      showAcked(row);
    } catch {
      status.textContent = 'Ack failed. Try again.';
      button.disabled = false;
    }
  });
  return row;
}

// The API returns a newest-first snapshot. Publish each row only once,
// even if several polls repeat it before the operator opens the queue.
function reveal(incidents) {
  const sorted = [...incidents].sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt));
  const batch = document.createDocumentFragment();
  for (const incident of sorted) {
    const row = makeRow(incident.id);
    displayed.add(incident.id);
    row.querySelector('.sev').textContent = incident.severity;
    row.dataset.severity = incident.severity;
    row.querySelector('h2').textContent = incident.summary;
    row.querySelector('.service').textContent = `${incident.service} · ${incident.region}`;
    const time = row.querySelector('time');
    time.dateTime = incident.openedAt;
    time.textContent = localTime(new Date(incident.openedAt));
    batch.append(row);
  }
  list.prepend(batch);
  empty.hidden = displayed.size > 0;
}

function receive(incidents) {
  if (!loaded) {
    reveal(incidents);
    loader.remove();
    loaded = true;
    return;
  }
  for (const incident of incidents) {
    if (!displayed.has(incident.id)) pending.set(incident.id, incident);
  }
  if (pending.size) {
    newBar.textContent = `${pending.size} new`;
    newBar.hidden = false;
  }
}

newBar.addEventListener('click', () => {
  reveal(pending.values());
  pending.clear();
  newBar.hidden = true;
});

let fetching = false;
async function refresh() {
  if (fetching) return;
  fetching = true;
  try {
    const page = await fetchIncidents();
    receive(page.incidents);
    refreshError.textContent = '';
  } catch {
    refreshError.textContent = 'Could not load incidents. Retrying…';
  } finally {
    fetching = false;
  }
}

refresh();
setInterval(refresh, 2000);
