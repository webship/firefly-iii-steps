'use strict';

// Shared helpers for the step files of this pack.
//
// Not a step file: it registers no step definitions and no hooks. It holds the
// plumbing the steps use and that a project can require for its own steps: the
// wait budget, the users registry and the session cache, the sign-in form, the
// guided tours, the forms of the site (a label per field, a "Store new ..."
// button), the delete pages, the site's own JSON API through the signed-in
// session (to find a record by its name), and the kinds of records.
//
// The site is made of server-rendered pages; some lists are drawn by the page
// from the site's API after it loads (the accounts, the categories), and the
// transaction form is a page component. A step waits on what a person waits on
// (a link in the list, a notice, the next page) and never sleeps.
//
// Everything builds on webship-js's own helpers (`friendly`, `gotoUrl`,
// `clickLocator`, `fillLocator`, `ifShown`, `eventually`, `waitBudget`) so the
// steps wait and fail the way the core webship-js steps do. Every wait length
// comes from the configuration (`worldParameters.timeouts`, the pack's
// `worldParameters.fireflyIii`), never from a time written here.

const webship = require('webship-js/tests/step-definitions/webship');

const {
  friendly, isTimeout, waitBudget, gotoUrl, clickLocator, fillLocator, ifShown,
} = webship;

/**
 * The per-assertion wait budget: `minWaitTime.page` from cucumber.js, at least
 * webship-js's `waitBudget(world, 'step')` (`WEBSHIP_WAIT_STEP`, then
 * `worldParameters.timeouts.step`; the pack's cucumber.js sets 15 seconds).
 */
function budget(world) {
  return Math.max((world && world.minWaitTime && world.minWaitTime.page) || 0, waitBudget(world, 'step'));
}

/**
 * How long a page may take to come (a page opened, the page a form leads to, a
 * download): webship-js's `waitBudget(world, 'page')` (`WEBSHIP_WAIT_PAGE`,
 * then `worldParameters.timeouts.page`, 30 seconds by default).
 */
function pageWait(world) {
  return waitBudget(world, 'page');
}

/**
 * How long a page is watched for its guided tour after it opens (ms):
 * `FIREFLY_TOUR_WAIT`, then `worldParameters.fireflyIii.tourWait`, then
 * webship-js's `waitBudget(world, 'lookup')`. The pack's cucumber.js sets 1200:
 * the tour shows a moment after the page loads, or not at all.
 */
function tourWait(world) {
  const own = Number(process.env.FIREFLY_TOUR_WAIT)
    || Number(world && world.parameters && world.parameters.fireflyIii && world.parameters.fireflyIii.tourWait);
  return own > 0 ? own : waitBudget(world, 'lookup');
}

/** White space collapsed and trimmed. */
function clean(text) {
  return String(text === null || text === undefined ? '' : text).replace(/\s+/g, ' ').trim();
}

/** A list for an error message: `"a", "b", "c"` or `(none)`. */
function listed(values) {
  const items = [...new Set((values || []).map(clean).filter(Boolean))];
  return items.length ? items.map((item) => `"${item}"`).join(', ') : '(none)';
}

/** The site root without a trailing slash. */
function siteRoot(world) {
  return String(world.launchUrl || (world.parameters && world.parameters.launchUrl) || '').replace(/\/+$/, '');
}

/** An address of the site: `siteUrl(world, '/budgets')`. */
function siteUrl(world, path) {
  return `${siteRoot(world)}/${String(path || '').replace(/^\/+/, '')}`;
}

/**
 * Wait until `read()` gives a value `check()` accepts, and return it, with
 * webship-js's `eventually`, within `timeout` ms (the budget by default); fail
 * with `explain(lastValue)` (a friendly error in the step's own words) when the
 * wait runs out. webship-js's `eventually` reads an error of `read` as "not
 * yet", so what it throws is the wait running out. A read must not wait for an
 * element: it runs inside the wait.
 */
async function eventually(world, read, check, explain, timeout) {
  let value;
  try {
    return await webship.eventually(world, async () => { value = await read(); return value; }, check, { timeout: timeout || budget(world) });
  } catch (error) {
    throw explain(value);
  }
}

/** Let a wait run out quietly when the step then checks what the page shows in its own words; any other error stands. */
function timeoutIsFine(error) {
  if (!isTimeout(error)) throw error;
  return null;
}

/**
 * Wait for the page to finish loading. A load that does not end in time is
 * let go: the step then reads what the page shows and fails in its own words.
 */
async function loaded(world) {
  await world.page.waitForLoadState('load', { timeout: pageWait(world) }).catch(timeoutIsFine);
}

/**
 * Close the guided tour of the page when it shows (a dialog with "Close Tour",
 * once per page and account, sometimes a moment after the page loads). It
 * covers the page and takes every click, so a step closes it first. With
 * `wait`, the page is watched for it for the tour length (`tourWait`);
 * without, only a tour already open is closed (the page was watched when it
 * opened).
 */
async function closeTour(world, { wait = 0 } = {}) {
  const page = world.page;
  const button = page.locator('.shepherd-element').getByRole('button', { name: 'Close Tour' });
  if (!wait && !(await button.filter({ visible: true }).count())) return;
  await ifShown(button, tourWait(world), async (shown) => {
    await clickLocator(page, shown, 'Close Tour', { world });
    try {
      await page.locator('.shepherd-element').filter({ visible: true }).first().waitFor({ state: 'hidden', timeout: waitBudget(world, 'lookup') });
    } catch (error) {
      if (!isTimeout(error)) throw error;
      throw friendly({ message: `The guided tour of ${page.url()} did not close.`, hint: 'Its "Close Tour" button was pressed; the tour covers the page and takes every click.' });
    }
  });
}

/**
 * Open a page of the site with webship-js's `gotoUrl` (a friendly error when
 * the site is down, one more load after a network change) and wait for it to
 * load; the guided tour is closed. A load the site interrupts with a
 * navigation of its own (a redirect drawn by the page) is let go: the page it
 * goes to is the page (webship/webship-js#792).
 */
async function open(world, path, { tour = true } = {}) {
  const url = /^https?:/.test(path) ? path : siteUrl(world, path);
  try {
    await gotoUrl(world.page, url);
  } catch (error) {
    if (!/interrupted by another navigation|net::ERR_ABORTED|NS_BINDING_ABORTED/i.test(String((error && error.message) || ''))) throw error;
  }
  await loaded(world);
  if (tour) await closeTour(world, { wait: true });
}

/**
 * Click a located element with webship-js's `clickLocator` and wait for the
 * page it leads to (a new document in the main frame: a form sent, a link
 * followed), then for it to load. Returns whether a page came within the page
 * length; the step then checks where it is, in its own words.
 */
async function clickToPage(world, locator, name) {
  const page = world.page;
  const navigated = page.waitForEvent('framenavigated', { predicate: (frame) => frame === page.mainFrame(), timeout: pageWait(world) })
    .then(() => true, (error) => { timeoutIsFine(error); return false; });
  await clickLocator(page, locator, name, { world });
  const came = await navigated;
  if (came) await loaded(world);
  return came;
}

/** The notices of the page (`.alert`), white space collapsed. */
async function notices(world) {
  const texts = await world.page.locator('.alert').filter({ visible: true }).allInnerTexts();
  return texts.map(clean).filter(Boolean);
}

// ---------------------------------------------------------------------------
// Accounts and sessions
// ---------------------------------------------------------------------------

/**
 * An account of the users registry (`worldParameters.users`), by its handle,
 * with webship-js's `resolveUser` (`WEBSHIP_USER_<HANDLE>_USERNAME` and
 * `_PASSWORD` win; an unknown handle lists the handles there are). The site
 * signs in by email address: the entry's `email`, or a username that is one.
 */
function resolveUser(world, handle) {
  const user = webship.resolveUser(world, handle);
  const entry = { email: user.email || (/@/.test(String(user.username || '')) ? user.username : ''), password: user.password };
  if (!entry.email || !entry.password) {
    throw friendly({
      message: `The user "${handle}" has no ${entry.password ? 'email address' : 'password'} in the users registry.`,
      hint: `Set worldParameters.users.${handle}.email and .password in cucumber.js (the site signs in by email address).`,
    });
  }
  return { handle, email: entry.email, password: entry.password };
}

const SESSIONS = new Map();

/** Session reuse is on unless `worldParameters.reuseSessions` is false. */
function reuseSessions(world) {
  return !(world.parameters && world.parameters.reuseSessions === false);
}

const LOGIN_HINT = 'The sign-in form is at /login: the fields "Email address" and "Password", the "Remember me" box and the "Sign in" button. Check launchUrl in cucumber.js.';

/** Who is signed in: the email address the profile page names, or '' for a visitor (the profile page is opened). */
async function signedInAs(world) {
  await open(world, '/profile');
  const page = world.page;
  if (/\/login\/?$/.test(new URL(page.url()).pathname)) return '';
  const title = await page.title();
  const match = /^(\S+@\S+) »/.exec(title);
  return match ? match[1] : '';
}

/** The refusal of the sign-in page, or ''. */
async function loginError(world) {
  return world.page.evaluate(() => {
    const el = document.querySelector('.login-box .alert, .login-card-body .alert, form .invalid-feedback, .alert-danger');
    return el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
  });
}

/**
 * Send the sign-in form with an email address and a password; returns the
 * refusal of the page ('' when the site took the login and left the page).
 */
async function submitLogin(world, { email, password }) {
  const page = world.page;
  await open(world, '/login', { tour: false });
  const field = page.getByPlaceholder('Email address');
  await field.waitFor({ state: 'visible', timeout: budget(world) }).catch((error) => {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: `No sign-in form at ${page.url()}.`, hint: LOGIN_HINT });
  });
  await fillLocator(page, field, email, 'Email address');
  await fillLocator(page, page.getByPlaceholder('Password', { exact: true }), password, 'Password');
  // The form is sent to the server, which answers with a page: the dashboard, or the sign-in page with its refusal.
  await clickToPage(world, page.getByRole('button', { name: 'Sign in' }), 'Sign in');
  return /\/login\/?$/.test(new URL(page.url()).pathname) ? (await loginError(world)) || 'the sign-in page came back' : '';
}

/** Forget the cached session of the scenario. */
function forgetSession(world) {
  if (world.__fiSessionKey) SESSIONS.delete(world.__fiSessionKey);
  world.__fiSessionKey = null;
}

/**
 * Log in as an account of the users registry: the session of an earlier login
 * of the run is taken over when it still holds, otherwise the sign-in form is
 * used.
 */
async function logInAs(world, handle, { form = false } = {}) {
  const user = resolveUser(world, handle);
  const key = `${siteRoot(world)}|${user.email}`;
  const context = world.page.context();
  if (!form && reuseSessions(world) && SESSIONS.has(key)) {
    await context.clearCookies();
    await context.addCookies(SESSIONS.get(key));
    if ((await signedInAs(world)) === user.email) {
      world.__fiSessionKey = key;
      return user;
    }
    SESSIONS.delete(key);
  }
  await context.clearCookies();
  const refusal = await submitLogin(world, user);
  if (refusal) {
    throw friendly({
      message: `Could not log in as "${handle}" (${user.email}): ${refusal}`,
      hint: 'Check the email address and the password of the account in worldParameters.users, and that the build of the site made the account (ACCOUNTS_ONLY=1 .github/scripts/build-ddev-site.sh makes them again).',
    });
  }
  await closeTour(world, { wait: true });
  if (reuseSessions(world)) {
    SESSIONS.set(key, await context.cookies());
    world.__fiSessionKey = key;
  }
  return user;
}

// ---------------------------------------------------------------------------
// The site's JSON API, through the signed-in session
// ---------------------------------------------------------------------------

/**
 * Call the site's JSON API as the page itself does: with the session's cookies
 * and the page's CSRF token. Opens the dashboard first when the page is not a
 * page of the site. Returns the parsed answer.
 */
async function api(world, path, { method = 'GET' } = {}) {
  const page = world.page;
  const onSite = page.url().startsWith(siteRoot(world)) && (await page.locator('meta[name="csrf-token"]').count());
  if (!onSite) await open(world, '/');
  const answer = await page.evaluate(async ({ path, method }) => {
    const token = document.querySelector('meta[name="csrf-token"]');
    const response = await fetch(path, {
      method,
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': token ? token.content : '' },
    });
    const text = await response.text();
    let json = null;
    try { json = JSON.parse(text); } catch { json = null; }
    return { status: response.status, json, text: text.slice(0, 300) };
  }, { path, method });
  if (answer.status === 401) {
    throw friendly({ message: `The site's API refused ${path}: nobody is signed in.`, hint: 'Log in first (I am a logged in user with the "..." user).' });
  }
  if (answer.status >= 400) throw friendly({ message: `The site's API answered ${answer.status} for ${method} ${path}: ${answer.text}`, hint: 'Check the site log (ddev logs).' });
  return answer.json;
}

/** Every page of a list of the API (`data` of each page), for a path with or without a query. */
async function apiAll(world, path) {
  const out = [];
  for (let page = 1; page < 50; page += 1) {
    const json = await api(world, `${path}${path.includes('?') ? '&' : '?'}limit=200&page=${page}`);
    const data = (json && json.data) || [];
    out.push(...data);
    const pages = json && json.meta && json.meta.pagination && json.meta.pagination.total_pages;
    if (!pages || page >= pages) break;
  }
  return out;
}

// ---------------------------------------------------------------------------
// The kinds of records
// ---------------------------------------------------------------------------

/**
 * The kinds of records a person keeps on the site, by the words a step uses:
 * the page that makes one, its "Store new ..." button, the list that shows
 * them, the API list to find one by its name, and the delete page.
 */
const KINDS = {
  'asset account': { create: '/accounts/create/asset', store: 'Store new asset account', index: '/accounts/asset', api: '/api/v1/accounts?type=asset', attr: 'name', del: '/accounts/delete/' },
  'expense account': { create: '/accounts/create/expense', store: 'Store new expense account', index: '/accounts/expense', api: '/api/v1/accounts?type=expense', attr: 'name', del: '/accounts/delete/' },
  'revenue account': { create: '/accounts/create/revenue', store: 'Store new revenue account', index: '/accounts/revenue', api: '/api/v1/accounts?type=revenue', attr: 'name', del: '/accounts/delete/' },
  budget: { create: '/budgets/create', store: 'Store new budget', index: '/budgets', api: '/api/v1/budgets', attr: 'name', del: '/budgets/delete/' },
  category: { create: '/categories/create', store: 'Store new category', index: '/categories', api: '/api/v1/categories', attr: 'name', del: '/categories/delete/' },
  tag: { create: '/tags/create', store: 'Store new tag', index: '/tags', api: '/api/v1/tags', attr: 'tag', del: '/tags/delete/', field: 'Tag' },
  subscription: { create: '/subscriptions/create', store: 'Store new subscription', index: '/subscriptions', api: '/api/v1/bills', attr: 'name', del: '/subscriptions/delete/' },
  'piggy bank': { create: '/piggy-banks/create', store: 'Store new piggy bank', index: '/piggy-banks', api: '/api/v1/piggy-banks', attr: 'name', del: '/piggy-banks/delete/' },
  'rule group': { create: '/rule-groups/create', store: 'Store new rule group', index: '/rules', api: '/api/v1/rule-groups', attr: 'title', del: '/rule-groups/delete/', field: 'Title' },
  rule: { create: '/rules/create', store: 'Store new rule', index: '/rules', api: '/api/v1/rules', attr: 'title', del: '/rules/delete/', field: 'Title' },
  'recurring transaction': { create: '/recurring/create', store: 'Store recurring transaction', index: '/recurring', api: '/api/v1/recurrences', attr: 'title', del: '/recurring/delete/', field: 'Title' },
};

/** A kind by its words; fails with the known kinds. */
function kindOf(words) {
  const kind = KINDS[String(words).toLowerCase()];
  if (!kind) throw friendly({ message: `"${words}" is not a kind of record this pack knows.`, hint: `Known kinds: ${Object.keys(KINDS).join(', ')}.` });
  return kind;
}

/** The records of a kind the signed-in account holds: [{ id, name }]. */
async function recordsOf(world, words) {
  const kind = kindOf(words);
  const data = await apiAll(world, kind.api);
  return data.map((item) => ({ id: String(item.id), name: clean(item.attributes && item.attributes[kind.attr]) }));
}

/** The id of the record of a kind with a name, or null. */
async function findRecord(world, words, name) {
  const all = await recordsOf(world, words);
  const found = all.find((r) => r.name === name);
  return found ? found.id : null;
}

// ---------------------------------------------------------------------------
// The forms of the site
// ---------------------------------------------------------------------------

/**
 * A field of the page's form by the text of its label (exactly, white space
 * collapsed; a trailing "*" is ignored). Fails with the labels the form has.
 */
async function fieldByLabel(world, label) {
  const page = world.page;
  const id = await page.evaluate((wanted) => {
    const norm = (t) => String(t || '').replace(/\s+/g, ' ').replace(/\s*\*$/, '').trim();
    const labels = [...document.querySelectorAll('main label, form label')].filter((l) => l.offsetParent !== null || l.getClientRects().length);
    const hit = labels.find((l) => norm(l.textContent) === wanted && l.htmlFor);
    return hit ? hit.htmlFor : null;
  }, clean(label));
  if (id) return page.locator(`[id="${id}"]`);
  const known = await page.locator('main label').filter({ visible: true }).allInnerTexts();
  throw friendly({ message: `No field "${label}" on ${page.url()}. Fields: ${listed(known)}.`, hint: 'Name the field by its label as the page shows it ("Name", "Opening balance").' });
}

/** Set a field found by its label: a text, a number or a date is typed, a list takes the option by its text, a box takes yes or no. */
async function setField(world, label, value) {
  const field = await fieldByLabel(world, label);
  const info = await field.evaluate((el) => ({ tag: el.tagName.toLowerCase(), type: el.type, multiple: !!el.multiple, options: el.options ? [...el.options].map((o) => o.text.trim()) : [] }));
  if (info.tag === 'select') {
    const wanted = String(value).split(/\s*;\s*/).filter(Boolean);
    const missing = wanted.filter((w) => !info.options.includes(w));
    if (missing.length) throw friendly({ message: `The list "${label}" has no option ${listed(missing)}. Options: ${listed(info.options)}.`, hint: 'Name the option as the list shows it.' });
    await field.selectOption(wanted.map((w) => ({ label: w })), { timeout: waitBudget(world, 'lookup') });
  } else if (info.type === 'checkbox') {
    await webship.setChecked(field, /^(yes|on|true|checked|1)$/i.test(String(value)), { timeout: waitBudget(world, 'lookup') });
  } else {
    await fillLocator(world.page, field, String(value), label);
  }
}

/**
 * Press a button of the page's form and wait for the next page; returns the
 * notices it shows. A refusal of the site (an error notice, the same form
 * again) fails with the site's own words.
 */
async function sendForm(world, button) {
  const page = world.page;
  await closeTour(world);
  const before = page.url();
  const target = page.locator('main').getByRole('button', { name: button, exact: true });
  if (!(await target.count())) {
    const names = await page.locator('main button, main input[type=submit]').filter({ visible: true }).evaluateAll((els) => els.map((el) => (el.textContent || el.value || '').trim()).filter(Boolean));
    throw friendly({ message: `No button "${button}" on ${page.url()}. Buttons: ${listed(names)}.`, hint: 'Open the form first.' });
  }
  await clickToPage(world, target.first(), button);
  const shown = await notices(world);
  const refused = shown.find((t) => /^There (is one error|are \d+ errors)|^Error/i.test(t));
  if (refused || page.url() === before) {
    const errors = await page.locator('main .text-danger, main .invalid-feedback').filter({ visible: true }).allInnerTexts();
    throw friendly({ message: `The site did not take the form (${page.url()}): ${refused || listed(errors)}`, hint: 'Check the values the form needs (the notice above names them).' });
  }
  await closeTour(world);
  return shown;
}

/**
 * Open a record's delete page and press "Delete permanently"; returns the
 * notice the site shows after it.
 */
async function deleteAt(world, path, what) {
  const page = world.page;
  await open(world, path);
  const button = page.locator('main').getByRole('button', { name: 'Delete permanently' });
  if (!(await button.count())) throw friendly({ message: `The delete page of ${what} (${page.url()}) has no "Delete permanently" button.`, hint: 'Check that the record belongs to the signed-in account.' });
  await clickToPage(world, button, 'Delete permanently');
  return notices(world);
}

/** The amount as the site writes it: "€1,500.00" from "1500" with the euro sign. */
function money(text) {
  return clean(text).replace(/​/g, '');
}

module.exports = {
  budget,
  pageWait,
  tourWait,
  timeoutIsFine,
  loaded,
  clickToPage,
  clean,
  listed,
  siteRoot,
  siteUrl,
  eventually,
  closeTour,
  open,
  notices,
  resolveUser,
  SESSIONS,
  LOGIN_HINT,
  signedInAs,
  loginError,
  submitLogin,
  forgetSession,
  logInAs,
  api,
  apiAll,
  KINDS,
  kindOf,
  recordsOf,
  findRecord,
  fieldByLabel,
  setField,
  sendForm,
  deleteAt,
  money,
};
