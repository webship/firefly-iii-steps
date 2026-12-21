'use strict';

// The records a person keeps: asset, expense and revenue accounts, budgets,
// categories, tags, subscriptions, piggy banks, rule groups, rules and
// recurring transactions. Each is made on its own form (a label per field, a
// "Store new ..." button), shown in its list, and removed on its delete page
// ("Delete permanently"). What a scenario makes, it removes.

const { When, Then } = require('@cucumber/cucumber');
const { friendly, smartSettle } = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  clean,
  listed,
  open,
  notices,
  eventually,
  kindOf,
  findRecord,
  recordsOf,
  setField,
  sendForm,
  deleteAt,
  money,
} = require('./firefly-helpers');

const KINDS_PLURAL = {
  'asset accounts': 'asset account',
  'expense accounts': 'expense account',
  'revenue accounts': 'revenue account',
  budgets: 'budget',
  categories: 'category',
  tags: 'tag',
  subscriptions: 'subscription',
  'piggy banks': 'piggy bank',
  'rule groups': 'rule group',
  rules: 'rule',
  'recurring transactions': 'recurring transaction',
};

/** Open the form of a kind, give it its name and the fields of a table, and send it. Returns the notices, or throws the refusal. */
async function create(world, words, name, rows) {
  const kind = kindOf(words);
  await open(world, kind.create);
  await setField(world, kind.field || 'Name', name);
  for (const [label, value] of rows || []) await setField(world, label, value);
  return sendForm(world, kind.store);
}

/** The rows of a two-column data table (field | value), the header row left out when it says "field". */
function pairs(table) {
  const rows = table ? table.raw() : [];
  return rows.filter((r, i) => !(i === 0 && /^field$/i.test(clean(r[0])))).map((r) => [clean(r[0]), r[1] === undefined ? '' : String(r[1]).trim()]);
}

/**
 * Make a record on its form with only its name (or title): an account, a
 * budget, a category, a tag, a rule group. The step fails with the site's own
 * refusal when the form is not taken.
 *
 * Example #1: When I create the category "Webship test Groceries"
 * Example #2: When we create the budget "Webship test Food"
 * Example #3: And I create the tag "Webship test Holiday"
 * Example #4: When I create the expense account "Webship test Corner shop"
 * Example #5: When I create the rule group "Webship test Sorting"
 */
When(/^(I |we )*create the (asset account|expense account|revenue account|budget|category|tag|subscription|piggy bank|rule group|rule|recurring transaction) "([^"]*)"$/, async function (pronounCase, words, name) {
  await create(this, words, name, []);
});

/**
 * Make a record on its form with its name and the fields of a table (the
 * label of a field as the form shows it, and its value: a text, a number, a
 * date as YYYY-MM-DD, an option of a list by its text — several joined by
 * ";" — or yes/no for a box).
 *
 * Example #1: When I create the asset account "Webship test Travel fund" with:
 *   | Opening balance      | 250        |
 *   | Opening balance date | 2026-01-01 |
 * Example #2: When I create the subscription "Webship test Gym" with:
 *   | Minimum amount | 25      |
 *   | Maximum amount | 30      |
 *   | Repeats        | monthly |
 * Example #3: When we create the piggy bank "Webship test Holiday" with:
 *   | Target amount      | 300              |
 *   | Save on account(s) | Everyday account |
 * Example #4: And I create the revenue account "Webship test Employer" with:
 *   | Notes | Made-up employer |
 * Example #5: When I create the category "Webship test Eating out" with:
 *   | Notes | Lunch and dinner |
 */
When(/^(I |we )*create the (asset account|expense account|revenue account|budget|category|tag|subscription|piggy bank|rule group|rule|recurring transaction) "([^"]*)" with:$/, async function (pronounCase, words, name, table) {
  await create(this, words, name, pairs(table));
});

/**
 * Send the form of a record with its name and the fields of a table, when the
 * site is expected to refuse it: the refusal is kept for the next step.
 *
 * Example #1: When I try to create the asset account "Webship test No date" with:
 *   | Opening balance | 250 |
 * Example #2: When we try to create the piggy bank "Webship test No target" with:
 *   | Target amount | -5 |
 * Example #3: And I try to create the subscription "Webship test Odd" with:
 *   | Minimum amount | 30 |
 *   | Maximum amount | 10 |
 * Example #4: When I try to create the asset account "Webship test Empty" with:
 *   | Opening balance | 10 |
 * Example #5: When I try to create the subscription "Webship test No amount" with:
 *   | Minimum amount | 0 |
 */
When(/^(I |we )*try to create the (asset account|expense account|revenue account|budget|category|tag|subscription|piggy bank|rule group|rule|recurring transaction) "([^"]*)" with:$/, async function (pronounCase, words, name, table) {
  this.__fiFormRefusal = '';
  try {
    await create(this, words, name, pairs(table));
  } catch (err) {
    this.__fiFormRefusal = clean(err && err.message);
  }
});

/**
 * Assert the refusal of the last form a scenario tried to send: the site's
 * notice names what is missing or wrong.
 *
 * Example #1: Then the form should be refused with "The opening balance date field is required"
 * Example #2: Then the form should be refused with "is required when opening balance is present"
 * Example #3: And the form should be refused with "There is one error"
 * Example #4: Then the form should be refused with "opening balance date"
 * Example #5: And the form should be refused with "required"
 */
Then(/^the form should be refused with "([^"]*)"$/, async function (expected) {
  const refusal = this.__fiFormRefusal || '';
  if (!refusal.includes(expected)) {
    throw friendly({ message: `Expected the form to be refused with "${expected}", found ${refusal ? `"${refusal}"` : 'no refusal (the site took the form)'}.`, hint: 'Send the form first with "I try to create the ... with:".' });
  }
});

/**
 * Assert the notice the site shows after the last action: "Success! ..." with
 * a text in it.
 *
 * Example #1: Then the site should confirm "Stored new category"
 * Example #2: Then the site should confirm "Deleted budget \"Webship test Food\""
 * Example #3: And the site should confirm "has been created"
 * Example #4: Then the site should confirm "Successfully created new transaction"
 * Example #5: And the site should confirm "Added €50.00"
 */
Then(/^the site should confirm "((?:[^"\\]|\\.)*)"$/, async function (expected) {
  const wanted = expected.replace(/\\"/g, '"');
  const shown = await eventually(this, () => notices(this), (all) => Array.isArray(all) && all.some((t) => /^Success!/.test(t) && t.includes(wanted)),
    (all) => friendly({ message: `Expected the site to confirm "${wanted}"; its notices: ${listed(Array.isArray(all) ? all : [])} (${this.page.url()}).`, hint: 'The notice "Success! ..." shows on the page the site goes to after a form is taken.' }));
  return shown;
});

/**
 * Assert that the list of a kind shows (or does not show) a record by its
 * name. The lists of accounts and categories are drawn by the page after it
 * loads: the step waits for them.
 *
 * Example #1: Then the list of categories should show "Webship test Groceries"
 * Example #2: Then the list of asset accounts should show "Everyday account"
 * Example #3: And the list of budgets should not show "Webship test Food"
 * Example #4: Then the list of piggy banks should show "Webship test Holiday"
 * Example #5: Then the list of recurring transactions should not show "Webship test Streaming plan"
 */
Then(/^the list of (asset accounts|expense accounts|revenue accounts|budgets|categories|tags|subscriptions|piggy banks|rule groups|rules|recurring transactions) should (show|not show) "([^"]*)"$/, async function (plural, outcome, name) {
  const kind = kindOf(KINDS_PLURAL[plural]);
  await open(this, kind.index);
  const page = this.page;
  // One read of what is there now (evaluateAll does not wait for an element): it runs inside a wait.
  const read = () => page.locator('main').evaluateAll((mains, wanted) => {
    const main = mains[0];
    if (!main) return { has: false, sample: [] };
    const texts = [...main.querySelectorAll('a, td, h3, .card-title, strong, span')].map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim());
    return { has: texts.some((t) => t === wanted || t.startsWith(`${wanted} (`)), sample: texts.filter((t) => t.length > 2 && t.length < 60).slice(0, 40) };
  }, name);
  if (outcome === 'show') {
    await eventually(this, read, (r) => r && r.has, (r) => friendly({ message: `Expected the list of ${plural} (${page.url()}) to show "${name}"; it shows ${listed((r && r.sample) || [])}.`, hint: 'The list shows the records of the signed-in account only.' }));
  } else {
    // The list is drawn after the page loads: wait for it to settle (its own rows or its empty state) before reading.
    await smartSettle(page, budget(this));
    const r = await read();
    if (r.has) throw friendly({ message: `Expected the list of ${plural} (${page.url()}) not to show "${name}", but it does.`, hint: 'Delete it first (I delete the ... for good).' });
  }
});

/**
 * Remove a record of the signed-in account on its delete page, with "Delete
 * permanently". The step fails when the account holds no record of that name.
 *
 * Example #1: When I delete the category "Webship test Groceries" for good
 * Example #2: When we delete the budget "Webship test Food" for good
 * Example #3: And I delete the expense account "Webship test Corner shop" for good
 * Example #4: When I delete the rule group "Webship test Sorting" for good
 * Example #5: Then I delete the recurring transaction "Webship test Streaming plan" for good
 */
When(/^(I |we )*delete the (asset account|expense account|revenue account|budget|category|tag|subscription|piggy bank|rule group|rule|recurring transaction) "([^"]*)" for good$/, async function (pronounCase, words, name) {
  const kind = kindOf(words);
  const id = await findRecord(this, words, name);
  if (!id) {
    const all = await recordsOf(this, words);
    throw friendly({ message: `The signed-in account has no ${words} "${name}". It has: ${listed(all.map((r) => r.name))}.`, hint: 'Name the record exactly as its list shows it.' });
  }
  const shown = await deleteAt(this, `${kind.del}${id}`, `the ${words} "${name}"`);
  if (!shown.some((t) => /^Success!/.test(t))) throw friendly({ message: `The site did not confirm the deletion of the ${words} "${name}": ${listed(shown)}.`, hint: 'Check the site log (ddev logs).' });
});

/**
 * Assert the balance of an account as the list of its kind shows it (the
 * "Current balance" column), written as the site writes it.
 *
 * Example #1: Then the asset account "Everyday account" should hold "€1,500.00"
 * Example #2: Then the asset account "Webship test Travel fund" should hold "€250.00"
 * Example #3: And the asset account "Cash wallet" should hold "€0.00"
 * Example #4: Then the expense account "Webship test Corner shop" should hold "€12.50"
 * Example #5: And the revenue account "Webship test Employer" should hold "-€1,000.00"
 */
Then(/^the (asset account|expense account|revenue account) "([^"]*)" should hold "([^"]*)"$/, async function (words, name, amount) {
  const kind = kindOf(words);
  await open(this, kind.index);
  const page = this.page;
  const read = () => page.locator('main table tbody tr').evaluateAll((rows, wanted) => {
    const row = rows.find((r) => [...r.querySelectorAll('a')].some((a) => a.textContent.replace(/\s+/g, ' ').trim() === wanted));
    if (!row) return { row: false, names: rows.map((r) => (r.querySelector('a') ? r.querySelector('a').textContent.trim() : '')).filter(Boolean) };
    const cells = [...row.querySelectorAll('td')].map((td) => td.textContent.replace(/[\s​]+/g, ' ').trim());
    return { row: true, cells };
  }, name);
  const wanted = money(amount);
  await eventually(this, read, (r) => r && r.row && r.cells.some((c) => c === wanted || c.split(' ').includes(wanted)),
    (r) => friendly({
      message: r && r.row ? `Expected the ${words} "${name}" to hold "${wanted}"; its row reads ${listed(r.cells)}.` : `The list of ${words}s (${page.url()}) has no "${name}". It has: ${listed((r && r.names) || [])}.`,
      hint: 'Write the amount as the site does: "€1,500.00".',
    }));
});
