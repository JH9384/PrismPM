// The budget page. The model decides every figure and every refusal; this file sends it a command and the state it
// last answered, and shows what comes back. No rule lives here (R1).
//
// The protocol, one request and one answer, both plain text:
//   request  <command>\n<state>     command: show | add <euros> <category> [<description>] | remove <n> | budget <euros>
//   answer   ok <within|over> budget=<c> spent=<c> left=<c> over=<c> food=<c> home=<c> travel=<c> fun=<c>\n<state>
//            or one refusal sentence, and then the state is unchanged.
//   state    <budget cents>, then one line per expense: <cents> <category>[ <description>]
// A request with no state starts from the model's own first month.
const { invoke } = globalThis.prism;
const { ui } = globalThis;
const { h } = ui;

const $ = (id) => document.getElementById(id);
const euros = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' });
const money = (cents) => euros.format(cents / 100);
const NAMES = { food: 'Food', home: 'Home', travel: 'Travel', fun: 'Fun' };
const ICONS = { food: 'utensils', home: 'house', travel: 'plane', fun: 'sparkles' };
const KEY = 'prism-budget-state';

// Which control a refusal belongs to: the model's registered refusal sentences, matched exactly.
const FIELD_OF = {
  'An expense is more than zero.': 'amount',
  'Write it in euros, like 12.50.': 'amount',
  'Keep it under a million euros.': 'amount',
  'Unknown category: choose food, home, travel or fun.': 'category',
  'The description is too long.': 'description',
};

let state = null; // the model's last state, sent back with every request
let pending = 0; // the expense the remove dialog asks about

const remember = (text) => { try { localStorage.setItem(KEY, text); } catch { /* storage is optional */ } };
const recall = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

// Ask the model. An `ok` answer moves the page to its state and redraws; a refusal comes back as { refusal }.
async function ask(command) {
  const answer = await invoke(state === null ? command : `${command}\n${state}`);
  if (!answer.startsWith('ok ')) return { refusal: answer };
  const cut = answer.indexOf('\n');
  state = answer.slice(cut + 1);
  remember(state);
  draw(answer.slice(0, cut));
  return { ok: true };
}

function draw(summary) {
  const words = summary.split(' ');
  const over = words[1] === 'over';
  const f = Object.fromEntries(words.slice(2).map((w) => { const [k, v] = w.split('='); return [k, Number(v)]; }));
  $('stat-budget').textContent = money(f.budget);
  $('stat-spent').textContent = money(f.spent);
  $('stat-left').textContent = money(over ? f.over : f.left);
  $('stat-left-label').textContent = over ? 'Over by' : 'Left';
  $('stat-left-note').textContent = over ? 'More than the budget allows' : 'Until the budget is spent';
  $('stat-left').classList.toggle('text-destructive', over);
  $('over-badge').hidden = !over;
  $('within-badge').hidden = over;
  const used = $('used');
  used.max = Math.max(f.budget, 1);
  used.value = Math.min(f.spent, f.budget);
  used.setAttribute('aria-valuetext', `${money(f.spent)} of ${money(f.budget)}`);

  const cats = ['food', 'home', 'travel', 'fun'];
  const chart = $('chart');
  chart.dataset.values = cats.map((c) => `${NAMES[c]}:${f[c] / 100}`).join(',');
  chart.setAttribute('aria-label', `Spending by category: ${cats.map((c) => `${NAMES[c]} ${money(f[c])}`).join(', ')}`);
  chart.hidden = f.spent === 0;
  $('chart-empty').hidden = f.spent !== 0;

  const lines = state.split('\n').slice(1);
  const rows = lines.map((line, i) => {
    const [cents, category, ...rest] = line.split(' ');
    const description = rest.join(' ');
    const label = description || NAMES[category];
    const remove = h('button', {
      slot: 'button', variant: 'ghost', size: 'icon', type: 'button', 'data-open': 'remove-dialog',
      'aria-label': `Remove ${label}, ${money(Number(cents))}`, 'data-tooltip': 'Remove',
      onclick: () => { pending = i + 1; $('remove-text').textContent = `${label}, ${money(Number(cents))} in ${NAMES[category].toLowerCase()}. The totals change at once.`; },
    });
    remove.append(h('span', { slot: 'icon', 'data-icon': 'trash-2', 'aria-hidden': 'true' }));
    // One shadcn item per expense: the category's icon, what it was and its category, then the amount and Remove.
    return h('div', { slot: 'item', role: 'listitem', 'data-size': 'sm' },
      h('div', { slot: 'item-media', 'data-variant': 'icon' }, h('span', { slot: 'icon', 'data-icon': ICONS[category], 'aria-hidden': 'true' })),
      h('div', { slot: 'item-content' },
        h('div', { slot: 'item-title', class: description ? '' : 'text-muted-foreground' }, description || 'No description'),
        h('p', { slot: 'item-description' }, NAMES[category])),
      h('div', { slot: 'item-actions' }, h('span', { class: 'font-medium tabular-nums' }, money(Number(cents))), remove));
  });
  $('rows').replaceChildren(...rows);
  $('rows').hidden = rows.length === 0;
  $('list-empty').hidden = rows.length !== 0;
  $('count-badge').textContent = rows.length === 1 ? '1 expense' : `${rows.length} expenses`;
  $('list-description').textContent = rows.length === 0 ? 'This month, oldest first' : `${rows.length} this month, oldest first`;
  $('main').removeAttribute('aria-busy');
}

// Field errors: show the model's own words under the control they concern, and clear them on the next try.
function showError(name, words) {
  const field = $(`${name}-field`);
  const control = $(name);
  const error = $(`${name}-error`);
  field.toggleAttribute('data-invalid', true);
  // A choice group is a fieldset: it names its error, and its radios stay as they are.
  if (control.tagName !== 'FIELDSET') control.setAttribute('aria-invalid', 'true');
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
  const hint = $(`${name}-hint`);
  if (hint) $(name).setAttribute('aria-describedby', `${name}-hint`); else $(name).removeAttribute('aria-describedby');
  $(`${name}-error`).hidden = true;
}
for (const name of ['amount', 'category', 'description', 'budget']) $(name).addEventListener('input', () => clearError(name));

function failed(error) {
  $('failure-text').textContent = error && error.message ? error.message : String(error);
  $('failure').hidden = false;
}

async function busy(button, work) {
  button.disabled = true;
  button.setAttribute('aria-busy', 'true');
  try { return await work(); } catch (error) { failed(error); return null; } finally { button.disabled = false; button.removeAttribute('aria-busy'); }
}

// Add an expense.
$('add-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('add-button');
  if (button.disabled) return;
  for (const name of ['amount', 'category', 'description']) clearError(name);
  $('add-alert').hidden = true;
  const amount = $('amount').value.trim();
  const category = document.querySelector('input[name=category]:checked').value;
  const description = $('description').value.trim();
  const result = await busy(button, () => ask(`add ${amount} ${category}${description ? ` ${description}` : ''}`));
  if (!result) return;
  if (result.refusal) {
    const field = FIELD_OF[result.refusal];
    if (field) showError(field, result.refusal);
    else { $('add-alert-text').textContent = result.refusal; $('add-alert').hidden = false; }
    return;
  }
  ui.toast(`Added ${description || NAMES[category]}`, { variant: 'success' });
  $('amount').value = '';
  $('description').value = '';
  $('amount').focus();
});

// The eyebrow names the month the person is in; the model keeps no calendar.
$('month').textContent = new Intl.DateTimeFormat('en-IE', { month: 'long', year: 'numeric' }).format(new Date());

$('start').addEventListener('click', () => $('amount').focus());

// Remove an expense, after the dialog confirms it.
$('remove-confirm').addEventListener('click', async () => {
  const button = $('remove-confirm');
  const result = await busy(button, () => ask(`remove ${pending}`));
  $('remove-dialog').close();
  if (!result) return;
  if (result.refusal) ui.toast(result.refusal, { variant: 'destructive' });
  else ui.toast('Expense removed');
});

// Set the budget.
$('open-budget').addEventListener('click', () => {
  clearError('budget');
  const cents = Number(state ? state.split('\n')[0] : 0);
  $('budget').value = cents ? String(cents / 100) : '';
});
$('budget-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = $('budget-save');
  clearError('budget');
  const result = await busy(button, () => ask(`budget ${$('budget').value.trim()}`));
  if (!result) return;
  if (result.refusal) { showError('budget', result.refusal); return; }
  $('budget-dialog').close();
  ui.toast(`Budget set to ${$('stat-budget').textContent}`, { variant: 'success' });
});

// The first answer: the month this browser kept, if the model accepts it, or the model's own first month.
(async () => {
  try {
    const kept = recall();
    if (kept) {
      state = kept;
      const result = await ask('show');
      if (result.ok) return;
    }
    state = null;
    await ask('show');
  } catch (error) {
    failed(error);
  }
})();
