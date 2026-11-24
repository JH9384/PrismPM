// Verbena's booking page. The model decides everything: the services and their lengths, the opening hours, which
// times are free, and every refusal. This file sends a command with the bookings the model last answered, and shows
// what comes back. No rule lives here (R1).
//
// The protocol, one request and one answer, both plain text:
//   request  <command>\n<bookings>
//   command  menu | list | free <service> <stylist> <day> | book <service> <stylist> <day> <HH:MM> <name> | cancel <n>
//   answer   ok menu, then a line per service, stylist and day
//            ok bookings=<n> booked=<half-hours>[ at=<n>]\n<bookings>      (list, book, cancel)
//            ok free <HH:MM> ...   or   ok closed                           (free)
//            or one refusal sentence, and then the bookings are unchanged.
//   bookings one line each, in the model's order: <stylist><day><HHMM><service> <name>, digits naming the menu's rows
const { invoke } = globalThis.prism;
const { ui } = globalThis;
const { h } = ui;

const $ = (id) => document.getElementById(id);
const pounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
const KEY = 'prism-booking-state';

// Which step a refusal belongs to: the model's registered refusal sentences, matched exactly.
const PLACE = {
  'Unknown service.': 'service',
  'Unknown stylist.': 'stylist',
  'Unknown day.': 'day',
  'The salon is closed that day.': 'day',
  'Choose a time on the half-hour, like 10:30.': 'time',
  'That time is outside opening hours.': 'time',
  'That service would run past closing.': 'time',
  'That stylist is already booked then.': 'time',
  'A booking needs a name.': 'name',
  'The name is too long.': 'name',
};
const PLACES = ['service', 'stylist', 'day', 'time', 'name'];

const menu = { services: [], stylists: [], days: [] }; // what the model offers, in its order
let state = ''; // the bookings the model last answered, sent back with every request
let pending = 0; // the booking the cancel dialog asks about
let asked = 0; // the latest request for free times; an older answer is dropped

const remember = (text) => { try { localStorage.setItem(KEY, text); } catch { /* storage is optional */ } };
const recall = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const send = (command) => invoke(state ? `${command}\n${state}` : command);
const picked = (name) => document.querySelector(`input[name=${name}]:checked`)?.value ?? '';
const named = (rows, word) => rows.find((row) => row.word === word);

// The menu: one line per service, stylist and day, as the model wrote them.
function readMenu(answer) {
  for (const line of answer.split('\n').slice(1)) {
    const [kind, word, ...rest] = line.split(' ');
    if (kind === 'service') menu.services.push({ word, minutes: rest[0], price: pounds.format(Number(rest[1])), title: rest.slice(2).join(' ') });
    if (kind === 'stylist') { const [name, role] = rest.join(' ').split(': '); menu.stylists.push({ word, name, role }); }
    if (kind === 'day') { const closed = rest[0] === 'closed'; menu.days.push({ word, closed, hours: closed ? 'Closed' : `${rest[0]} to ${rest[1]}`, title: rest.slice(closed ? 1 : 2).join(' ') }); }
  }
}

// One option as a card: a radio in its label, a title and a quiet second line.
function choice(name, value, title, line) {
  const input = h('input', { type: 'radio', name, value });
  return h('label', { slot: 'choice' }, input, h('span', { class: 'font-medium' }, title), line ? h('span', { class: 'text-muted-foreground' }, line) : null);
}

function drawMenu() {
  $('service').replaceChildren(...menu.services.map((s) => choice('service', s.word, s.title, `${s.minutes} min · ${s.price}`)));
  $('stylist').replaceChildren(...menu.stylists.map((s) => choice('stylist', s.word, s.name, s.role)));
  $('day').replaceChildren(...menu.days.map((d) => choice('day', d.word, d.title, d.hours)));
  $('hours').replaceChildren(...menu.days.map((d) => {
    const hours = h('td', { 'data-align': 'end' }, d.hours);
    hours.classList.add(d.closed ? 'text-muted-foreground' : 'tabular-nums');
    return h('tr', null, h('td', { class: 'font-medium' }, d.title), hours);
  }));
}

// A line of the bookings, read against the menu.
function read(line) {
  return { stylist: menu.stylists[Number(line[0])], day: menu.days[Number(line[1])], time: `${line.slice(2, 4)}:${line.slice(4, 6)}`, service: menu.services[Number(line[6])], name: line.slice(8) };
}
const lines = () => (state ? state.split('\n') : []);
const span = (halfHours) => { const hours = Math.floor(halfHours / 2); return `${hours ? `${hours} h` : ''}${hours && halfHours % 2 ? ' ' : ''}${halfHours % 2 ? '30 min' : ''}`; };

// Take an `ok bookings=…` answer: keep its bookings and draw them.
function accept(answer) {
  const cut = answer.indexOf('\n');
  const figures = Object.fromEntries(answer.slice(0, cut).split(' ').slice(1).map((w) => w.split('=')));
  state = answer.slice(cut + 1);
  remember(state);
  const items = lines().map((line, i) => {
    const b = read(line);
    // The icon is named with dataset.icon and a literal, where the build finds it and compiles it into prism.css.
    const cross = h('span', { slot: 'icon', 'aria-hidden': 'true' });
    cross.dataset.icon = 'x';
    const cancel = h('button', {
      slot: 'button', variant: 'ghost', size: 'icon', type: 'button', 'data-open': 'cancel-dialog', 'data-tooltip': 'Cancel',
      'aria-label': `Cancel ${b.service.title} for ${b.name}, ${b.day.title} at ${b.time}`,
      onclick: () => { pending = i + 1; $('cancel-text').textContent = `${b.service.title} with ${b.stylist.name}, ${b.day.title} at ${b.time}, for ${b.name}. The time becomes free at once.`; },
    }, cross);
    return h('li', { slot: 'item', variant: 'outline' },
      h('div', { slot: 'item-media' }, h('span', { slot: 'avatar', 'data-name': b.stylist.name, 'aria-hidden': 'true' })),
      h('div', { slot: 'item-content' },
        h('div', { slot: 'item-title' }, `${b.day.title} ${b.time} · ${b.name}`),
        h('p', { slot: 'item-description' }, `${b.service.title} with ${b.stylist.name}`)),
      h('div', { slot: 'item-actions' }, cancel));
  });
  const count = Number(figures.bookings);
  $('booking-list').replaceChildren(...items);
  $('booking-list').hidden = count === 0;
  $('bookings-empty').hidden = count !== 0;
  $('bookings-loading').hidden = true;
  $('bookings-description').textContent = count === 0 ? 'This week' : `${count} this week, ${span(Number(figures.booked))} in the chair`;
  $('count').textContent = String(count);
  $('count').setAttribute('aria-label', `${count} booked`);
  $('count').hidden = count === 0;
  $('main').removeAttribute('aria-busy');
  return figures;
}

// Refusals: show the model's own words under the step they concern, and clear them on the next try.
function showError(name, words) {
  const control = $(name);
  const error = $(`${name}-error`);
  $(`${name}-field`).toggleAttribute('data-invalid', true);
  control.setAttribute('aria-invalid', 'true');
  control.setAttribute('aria-describedby', `${name}-error`);
  error.textContent = words;
  error.setAttribute('role', 'alert');
  error.hidden = false;
}
function clearError(name) {
  const field = $(`${name}-field`);
  if (!field.hasAttribute('data-invalid')) return;
  field.removeAttribute('data-invalid');
  $(name).removeAttribute('aria-invalid');
  if ($(`${name}-hint`) && name === 'name') $(name).setAttribute('aria-describedby', 'name-hint'); else $(name).removeAttribute('aria-describedby');
  $(`${name}-error`).hidden = true;
}
function refused(words) {
  const place = PLACE[words];
  if (place) { showError(place, words); return; }
  $('book-alert-text').textContent = words;
  $('book-alert').hidden = false;
}
function failed(error) {
  $('failure-text').textContent = error && error.message ? error.message : String(error);
  $('failure').hidden = false;
  $('main').removeAttribute('aria-busy');
}

// The free times for the service, stylist and day chosen: only what the model lists.
async function showTimes() {
  const service = picked('service'), stylist = picked('stylist'), day = picked('day');
  const mine = asked += 1;
  clearError('time');
  if (!service || !stylist || !day) {
    $('time-hint').hidden = false;
    $('time').hidden = true;
    $('time-empty').hidden = true;
    return;
  }
  let answer;
  try { answer = await send(`free ${service} ${stylist} ${day}`); } catch (error) { failed(error); return; }
  if (mine !== asked) return;
  const times = answer.startsWith('ok free') ? answer.split(' ').slice(2) : [];
  const kept = picked('time');
  $('time-hint').hidden = true;
  $('time').replaceChildren(...times.map((t) => { const c = choice('time', t, t, null); c.classList.add('text-center', 'tabular-nums'); if (t === kept) c.firstChild.checked = true; return c; }));
  $('time').hidden = times.length === 0;
  $('time-empty').hidden = times.length !== 0 || !answer.startsWith('ok ');
  if (answer === 'ok closed') {
    $('time-empty-title').textContent = `Closed on ${named(menu.days, day).title}`;
    $('time-empty-text').textContent = 'Pick another day to see its free times.';
  } else if (times.length === 0 && answer.startsWith('ok ')) {
    $('time-empty-title').textContent = `No free times on ${named(menu.days, day).title}`;
    $('time-empty-text').textContent = `${named(menu.stylists, stylist).name} has no room for it that day. Try another day or stylist.`;
  } else if (!answer.startsWith('ok ')) {
    showError(PLACE[answer] ?? 'time', answer);
  }
}

for (const name of ['service', 'stylist', 'day']) $(name).addEventListener('change', () => { clearError(name); showTimes(); });
$('time').addEventListener('change', () => clearError('time'));
$('name').addEventListener('input', () => clearError('name'));

async function busy(button, work) {
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try { return await work(); } catch (error) { failed(error); return null; } finally { button.disabled = false; button.removeAttribute('aria-busy'); }
}

// Confirm: send what is chosen, as it is. The model says what is missing or not allowed.
$('book').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('confirm');
  if (button.disabled) return;
  for (const name of PLACES) clearError(name);
  $('book-alert').hidden = true;
  $('booked').hidden = true;
  const answer = await busy(button, () => send(`book ${picked('service')} ${picked('stylist')} ${picked('day')} ${picked('time')} ${$('name').value.trim()}`));
  if (answer === null) return;
  if (!answer.startsWith('ok ')) { refused(answer); return; }
  const figures = accept(answer);
  const b = read(lines()[Number(figures.at) - 1]);
  $('booked-title').textContent = `Booked: ${b.service.title} with ${b.stylist.name}`;
  $('booked-text').textContent = `${b.day.title} at ${b.time}, ${b.service.minutes} min, ${b.service.price}, under the name ${b.name}.`;
  $('booked').hidden = false;
  $('name').value = '';
  await showTimes();
});

// Cancel a booking, after the dialog confirms it.
$('cancel-confirm').addEventListener('click', async () => {
  const answer = await busy($('cancel-confirm'), () => send(`cancel ${pending}`));
  $('cancel-dialog').close();
  if (answer === null) return;
  if (!answer.startsWith('ok ')) { ui.toast(answer, { variant: 'destructive' }); return; }
  accept(answer);
  $('booked').hidden = true;
  ui.toast('Booking cancelled');
  await showTimes();
});

// The landing screen's buttons go to a section of this page.
for (const link of document.querySelectorAll('[data-go]')) {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    $(link.dataset.go).scrollIntoView({ behavior: ui.reduced() ? 'auto' : 'smooth', block: 'start' });
  });
}

// The first answers: the menu, then the bookings this browser kept, if the model accepts them, or an empty book.
(async () => {
  try {
    readMenu(await invoke('menu'));
    drawMenu();
    state = recall() ?? '';
    let answer = await send('list');
    if (!answer.startsWith('ok ')) { state = ''; answer = await send('list'); }
    accept(answer);
  } catch (error) {
    failed(error);
  }
})();
