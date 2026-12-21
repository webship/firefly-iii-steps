'use strict';

// Transactions: withdrawals, deposits and transfers on the transaction form
// (a page component: the account fields suggest the accounts as a person types),
// split transactions, the transaction's own page, the lists of a period, and
// the delete page. A name the account fields do not know makes a new expense
// account (withdrawal) or revenue account (deposit), as the site does: a
// scenario deletes those too.

const { When, Then } = require('@cucumber/cucumber');
const {
  friendly, isTimeout, waitBudget, clickLocator, fillLocator, ifShown,
} = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  pageWait,
  timeoutIsFine,
  loaded,
  clean,
  listed,
  open,
  notices,
  eventually,
  apiAll,
  deleteAt,
  closeTour,
  money,
} = require('./firefly-helpers');

/** Type into an account field of the transaction form and take the suggestion of that exact name, when there is one. */
async function pickAccount(world, field, name) {
  const page = world.page;
  const input = page.locator(field);
  await clickLocator(page, input, field, { world });
  await fillLocator(page, input, name, field);
  const suggestion = page.locator('.dropdown-menu.show a.dropdown-item').filter({ hasText: new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( \\(|\\s*$)`) });
  // A name the site knows comes as a suggestion; a new one does not (the site makes the account).
  const taken = await ifShown(suggestion, waitBudget(world, 'lookup'), (shown) => clickLocator(page, shown, name, { world }));
  if (!taken) await page.keyboard.press('Escape');
  const value = await input.inputValue();
  if (clean(value) !== clean(name)) throw friendly({ message: `The account field ${field} holds "${value}" instead of "${name}".`, hint: 'Name the account as the site lists it.' });
}

/** Open the transaction form of a type and wait for its first part. */
async function openForm(world, type) {
  await open(world, `/transactions/create/${type}`);
  await world.page.locator('#description_0').waitFor({ state: 'visible', timeout: budget(world) }).catch((error) => {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: `The ${type} form did not show at ${world.page.url()}.`, hint: 'The transaction form is a page component: check the site log (ddev logs) and the browser console.' });
  });
  await closeTour(world, { wait: true });
}

/** Send the transaction form and wait for the transaction's page; fails with the form's own errors. */
async function submitForm(world, what) {
  const page = world.page;
  await closeTour(world);
  const shown = page.waitForURL(/\/transactions\/show\//, { timeout: pageWait(world) }).catch(timeoutIsFine);
  await clickLocator(page, page.locator('main').getByRole('button', { name: 'Submit', exact: true }), 'Submit', { world });
  await shown;
  if (!/\/transactions\/show\//.test(page.url())) {
    const errors = await page.locator('main .invalid-feedback, main .text-danger, .alert-danger').filter({ visible: true }).allInnerTexts();
    throw friendly({ message: `The site did not record ${what}: ${listed(errors)} (${page.url()}).`, hint: 'Check the accounts (as the site lists them) and the amounts (plain numbers: "12.50").' });
  }
  await loaded(world);
  await closeTour(world, { wait: true });
}

/** The transaction groups of the signed-in account with a description (or a split's title): [{ id, title, parts }]. */
async function groupsNamed(world, description) {
  const data = await apiAll(world, '/api/v1/transactions?type=all&start=2000-01-01&end=2100-12-31');
  return data.map((g) => ({
    id: String(g.id),
    title: clean(g.attributes.group_title || ''),
    parts: (g.attributes.transactions || []).map((t) => ({ description: clean(t.description), amount: t.amount, category: t.category_name || '', source: t.source_name, destination: t.destination_name })),
  })).filter((g) => g.title === description || g.parts.some((p) => p.description === description));
}

/** The one transaction group with a description; fails when there is none. */
async function oneGroup(world, description) {
  const found = await groupsNamed(world, description);
  if (!found.length) throw friendly({ message: `The signed-in account has no transaction "${description}".`, hint: 'Record it first, and name it by its description (or, for a split transaction, by its title).' });
  return found[0];
}

/**
 * Record a withdrawal (from an asset account to an expense account), a deposit
 * (from a revenue account into an asset account) or a transfer (between two
 * asset accounts) on the transaction form, dated today. An account the site
 * does not know yet is made by the site (an expense or a revenue account).
 *
 * Example #1: When I record a withdrawal "Webship test Lunch" of "12.50" from "Everyday account" to "Webship test Corner shop"
 * Example #2: When we record a deposit "Webship test Salary" of "1000" from "Webship test Employer" to "Everyday account"
 * Example #3: And I record a transfer "Webship test Saving up" of "100" from "Everyday account" to "Everyday account savings account"
 * Example #4: When I record a withdrawal "Webship test Bus ticket" of "2.80" from "Cash wallet" to "Webship test City buses"
 * Example #5: When I record a deposit "Webship test Gift" of "50" from "Webship test Family" to "Cash wallet"
 */
When(/^(I |we )*record a (withdrawal|deposit|transfer) "([^"]*)" of "([^"]*)" from "([^"]*)" to "([^"]*)"$/, async function (pronounCase, type, description, amount, source, destination) {
  await openForm(this, type);
  const page = this.page;
  await fillLocator(page, page.locator('#description_0'), description, 'Description');
  await pickAccount(this, '#source_0', source);
  await pickAccount(this, '#dest_0', destination);
  await fillLocator(page, page.locator('#amount_0'), amount, 'Amount');
  await submitForm(this, `the ${type} "${description}"`);
});

/**
 * Record a split withdrawal (one asset account pays several expense
 * accounts) or a split deposit (several revenue accounts pay into one asset
 * account): the title of the whole, and a row per part (description, amount,
 * and the other account: "to" for a withdrawal, "from" for a deposit).
 *
 * Example #1: When I record a split withdrawal "Webship test Weekly shop" from "Everyday account" with these parts:
 *   | description       | amount | to                  |
 *   | Webship test Bread | 3.20   | Webship test Bakery |
 *   | Webship test Milk  | 1.80   | Webship test Dairy  |
 * Example #2: When we record a split deposit "Webship test Side jobs" into "Everyday account" with these parts:
 *   | description          | amount | from                  |
 *   | Webship test Tutoring | 40     | Webship test Pupils   |
 *   | Webship test Repairs  | 25     | Webship test Neighbor |
 * Example #3: And I record a split withdrawal "Webship test Trip" from "Cash wallet" with these parts:
 *   | description       | amount | to                 |
 *   | Webship test Taxi | 15     | Webship test Taxis |
 *   | Webship test Food | 9.50   | Webship test Diner |
 * Example #4: When I record a split withdrawal "Webship test Bills" from "Everyday account" with these parts:
 *   | description        | amount | to                   |
 *   | Webship test Water | 20     | Webship test Utility |
 *   | Webship test Power | 35     | Webship test Utility |
 * Example #5: When I record a split deposit "Webship test Refunds" into "Cash wallet" with these parts:
 *   | description        | amount | from               |
 *   | Webship test Shoes | 30     | Webship test Store |
 *   | Webship test Book  | 12     | Webship test Store |
 */
When(/^(I |we )*record a split (withdrawal|deposit) "([^"]*)" (from|into) "([^"]*)" with these parts:$/, async function (pronounCase, type, title, direction, account, table) {
  const rows = table.hashes();
  if (rows.length < 2) throw friendly({ message: `A split ${type} needs two parts or more; the table has ${rows.length}.`, hint: 'Give a row per part: | description | amount | to | (withdrawal) or | description | amount | from | (deposit).' });
  const other = type === 'withdrawal' ? 'to' : 'from';
  if (rows.some((r) => !r.description || !r.amount || !r[other])) throw friendly({ message: `Each part needs a description, an amount and "${other}".`, hint: `The columns are | description | amount | ${other} |.` });
  await openForm(this, type);
  const page = this.page;
  for (let i = 1; i < rows.length; i += 1) {
    await clickLocator(page, page.getByRole('button', { name: 'Add another split' }), 'Add another split', { world: this });
    await page.locator(`#description_${i}`).waitFor({ state: 'attached', timeout: budget(this) });
  }
  await fillLocator(page, page.locator('#group-title').first(), title, 'Split transaction title');
  for (let i = 0; i < rows.length; i += 1) {
    if (i > 0) await clickLocator(page, page.locator('main').getByText(`Split #${i + 1}`, { exact: true }), `Split #${i + 1}`, { world: this });
    await fillLocator(page, page.locator(`#description_${i}`), rows[i].description, 'Description');
    if (type === 'withdrawal') {
      if (i === 0) await pickAccount(this, '#source_0', account);
      await pickAccount(this, `#dest_${i}`, rows[i].to);
    } else {
      await pickAccount(this, `#source_${i}`, rows[i].from);
      if (i === 0) await pickAccount(this, '#dest_0', account);
    }
    await fillLocator(page, page.locator(`#amount_${i}`), rows[i].amount, 'Amount');
  }
  await submitForm(this, `the split ${type} "${title}"`);
});

/**
 * Assert what a transaction moves, on its own page: the amount from one
 * account to the other ("Everyday account → -€12.50 → Corner shop"). The sign
 * the site puts before a withdrawal's amount is not part of the check.
 *
 * Example #1: Then the transaction "Webship test Lunch" should move "€12.50" from "Everyday account" to "Webship test Corner shop"
 * Example #2: Then the transaction "Webship test Salary" should move "€1,000.00" from "Webship test Employer" to "Everyday account"
 * Example #3: And the transaction "Webship test Saving up" should move "€100.00" from "Everyday account" to "Everyday account savings account"
 * Example #4: Then the transaction "Webship test Bread" should move "€3.20" from "Everyday account" to "Webship test Bakery"
 * Example #5: And the transaction "Webship test Milk" should move "€1.80" from "Everyday account" to "Webship test Dairy"
 */
Then(/^the transaction "([^"]*)" should move "([^"]*)" from "([^"]*)" to "([^"]*)"$/, async function (description, amount, source, destination) {
  const group = await oneGroup(this, description);
  await open(this, `/transactions/show/${group.id}`);
  const page = this.page;
  const text = clean(money(await page.locator('main').innerText()));
  const wanted = money(amount).replace(/^-/, '');
  const pattern = new RegExp(`${source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} → -?${wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} → ${destination.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
  if (!pattern.test(text)) {
    const moves = text.match(/[^→]{1,60} → -?€[\d.,]+ → [^→]{1,60}/g) || [];
    throw friendly({ message: `Expected the transaction "${description}" to move "${wanted}" from "${source}" to "${destination}"; its page shows ${listed(moves)}.`, hint: 'Write the amount as the site does ("€12.50") and the accounts as it lists them.' });
  }
});

/**
 * Assert the number of parts of a split transaction, on its own page ("1 / 2",
 * "2 / 2").
 *
 * Example #1: Then the transaction "Webship test Weekly shop" should have 2 parts
 * Example #2: Then the transaction "Webship test Side jobs" should have 2 parts
 * Example #3: And the transaction "Webship test Trip" should have 2 parts
 * Example #4: Then the transaction "Webship test Bills" should have 2 parts
 * Example #5: Then the transaction "Webship test Lunch" should have 1 part
 */
Then(/^the transaction "([^"]*)" should have (\d+) parts?$/, async function (description, count) {
  const group = await oneGroup(this, description);
  await open(this, `/transactions/show/${group.id}`);
  const text = clean(await this.page.locator('main').innerText());
  const splits = (text.match(/\b(\d+) \/ (\d+)\b/g) || []).map((s) => Number(s.split('/')[1]));
  const parts = splits.length ? Math.max(...splits) : 1;
  if (parts !== Number(count)) throw friendly({ message: `Expected the transaction "${description}" to have ${count} part(s); its page shows ${parts}.`, hint: 'A split transaction shows each part as "n / total" on its page.' });
});

/**
 * Assert the category of a transaction (of each of its parts), as the site
 * keeps it: set on the form, or by a rule when the transaction was recorded.
 *
 * Example #1: Then the transaction "Webship test lunch at work" should be in the category "Webship test Eating out"
 * Example #2: Then the transaction "Webship test Lunch" should not be in the category "Webship test Eating out"
 * Example #3: And the transaction "Webship test Bread" should be in the category "Webship test Groceries"
 * Example #4: Then the transaction "Webship test Bus ticket" should not be in the category "Webship test Eating out"
 * Example #5: And the transaction "Webship test lunch on Friday" should be in the category "Webship test Eating out"
 */
Then(/^the transaction "([^"]*)" should( not)* be in the category "([^"]*)"$/, async function (description, notCase, category) {
  const group = await oneGroup(this, description);
  const cats = group.parts.map((p) => p.category);
  const inIt = cats.every((c) => c === category);
  if (!notCase && !inIt) throw friendly({ message: `Expected the transaction "${description}" to be in the category "${category}"; it is in ${listed(cats.map((c) => c || '(no category)'))}.`, hint: 'A rule sets it when the transaction is recorded ("When a transaction is created"), if its trigger matches.' });
  if (notCase && cats.includes(category)) throw friendly({ message: `Expected the transaction "${description}" not to be in the category "${category}", but it is.`, hint: 'Check the rules of the account: one may set it.' });
});

/**
 * Assert that the list of the withdrawals, the deposits or the transfers of
 * the current period shows (or does not show) a transaction by its
 * description.
 *
 * Example #1: Then the withdrawals of this period should list "Webship test Lunch"
 * Example #2: Then the deposits of this period should list "Webship test Salary"
 * Example #3: And the transfers of this period should list "Webship test Saving up"
 * Example #4: Then the withdrawals of this period should not list "Webship test Lunch"
 * Example #5: And the deposits of this period should not list "Webship test Salary"
 */
Then(/^the (withdrawals|deposits|transfers) of this period should( not)* list "([^"]*)"$/, async function (list, notCase, description) {
  const path = { withdrawals: 'withdrawal', deposits: 'deposit', transfers: 'transfers' }[list];
  await open(this, `/transactions/${path}`);
  const page = this.page;
  const read = () => page.locator('main table a').allInnerTexts().then((all) => all.map(clean));
  if (!notCase) {
    await eventually(this, read, (all) => Array.isArray(all) && all.includes(description), (all) => friendly({ message: `Expected the ${list} of this period (${page.url()}) to list "${description}"; it lists ${listed(Array.isArray(all) ? all.filter((t) => t.length > 2).slice(0, 30) : [])}.`, hint: 'The list shows the current period only (a month by default).' }));
  } else if ((await read()).includes(description)) {
    throw friendly({ message: `Expected the ${list} of this period not to list "${description}", but they do.`, hint: 'Delete it first (I delete the transaction "..." for good).' });
  }
});

/**
 * Remove a transaction (all its parts) on its delete page, with "Delete
 * permanently". The accounts the site made for it stay: delete them too.
 *
 * Example #1: When I delete the transaction "Webship test Lunch" for good
 * Example #2: When we delete the transaction "Webship test Weekly shop" for good
 * Example #3: And I delete the transaction "Webship test Salary" for good
 * Example #4: Then I delete the transaction "Webship test Saving up" for good
 * Example #5: When I delete the transaction "Webship test lunch at work" for good
 */
When(/^(I |we )*delete the transaction "([^"]*)" for good$/, async function (pronounCase, description) {
  const group = await oneGroup(this, description);
  const shown = await deleteAt(this, `/transactions/delete/${group.id}`, `the transaction "${description}"`);
  if (!shown.some((t) => /^Success!/.test(t))) throw friendly({ message: `The site did not confirm the deletion of the transaction "${description}": ${listed(shown)}.`, hint: 'Check the site log (ddev logs).' });
});

module.exports = { groupsNamed };
