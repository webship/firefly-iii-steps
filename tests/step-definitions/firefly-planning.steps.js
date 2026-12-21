'use strict';

// Planning and looking back: the amount planned for a budget in the current
// period and the period's totals (planned, available, spent), money put into a
// piggy bank, a rule that sets a category, a recurring withdrawal, the
// reports, the export of the transactions, the side menu and the dashboard.

const fs = require('fs');
const { When, Then } = require('@cucumber/cucumber');
const {
  friendly, isTimeout, waitBudget, clickLocator, fillLocator,
} = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  pageWait,
  timeoutIsFine,
  loaded,
  clickToPage,
  clean,
  listed,
  open,
  notices,
  eventually,
  findRecord,
  recordsOf,
  setField,
  sendForm,
  closeTour,
  money,
} = require('./firefly-helpers');

/** A number from an amount as a person writes it or as the site shows it ("€1,500.00", "200", "-€12.50"). */
function amountOf(text) {
  const n = Number(String(text).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : NaN;
}

/** The row of a budget on the budgets page. */
function budgetRow(world, name) {
  return world.page.locator('main tr').filter({ has: world.page.locator('a', { hasText: new RegExp(`^\\s*${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }) }).first();
}

/**
 * Plan an amount for a budget in the current period, in the "Budgeted" field
 * of its row on the budgets page (the site saves it when the field changes).
 *
 * Example #1: When I plan "200" for the budget "Webship test Food" this period
 * Example #2: When we plan "75.50" for the budget "Webship test Fun" this period
 * Example #3: And I plan "0" for the budget "Webship test Food" this period
 * Example #4: When I plan "1000" for the budget "Webship test Rent" this period
 * Example #5: Then I plan "120" for the budget "Webship test Food" this period
 */
When(/^(I |we )*plan "([^"]*)" for the budget "([^"]*)" this period$/, async function (pronounCase, amount, name) {
  await open(this, '/budgets');
  const page = this.page;
  const row = budgetRow(this, name);
  if (!(await row.count())) {
    const names = await page.locator('main tr a[href*="/budgets/show/"]').allInnerTexts();
    throw friendly({ message: `The budgets page has no budget "${name}". It lists: ${listed(names)}.`, hint: 'Create the budget first (I create the budget "...").' });
  }
  const field = row.locator('input.budget_amount');
  const saved = page.waitForResponse((r) => r.request().method() === 'POST' && /budget/.test(r.url()), { timeout: budget(this) }).catch(timeoutIsFine);
  await fillLocator(page, field, String(amount), 'Budgeted');
  await field.press('Enter');
  // Leave the field as a person does: the site saves the amount when the field changes.
  await page.keyboard.press('Tab');
  const response = await saved;
  if (!response || response.status() >= 400) throw friendly({ message: `The site did not save the planned amount of the budget "${name}"${response ? ` (it answered ${response.status()})` : ''}.`, hint: 'The "Budgeted" field of the budget\'s row saves when its value changes.' });
});

/**
 * Assert the amount planned for a budget in the current period, as its row on
 * the budgets page shows it.
 *
 * Example #1: Then the budget "Webship test Food" should have "€200.00" planned this period
 * Example #2: Then the budget "Webship test Fun" should have "€75.50" planned this period
 * Example #3: And the budget "Webship test Food" should have "€0.00" planned this period
 * Example #4: Then the budget "Webship test Rent" should have "€1,000.00" planned this period
 * Example #5: And the budget "Webship test Food" should have "€120.00" planned this period
 */
Then(/^the budget "([^"]*)" should have "([^"]*)" planned this period$/, async function (name, amount) {
  await open(this, '/budgets');
  const row = budgetRow(this, name);
  if (!(await row.count())) throw friendly({ message: `The budgets page has no budget "${name}".`, hint: 'Create the budget first.' });
  const value = await row.locator('input.budget_amount').inputValue();
  if (amountOf(value) !== amountOf(amount)) throw friendly({ message: `Expected "${amount}" planned for the budget "${name}" this period; its "Budgeted" field holds "${value}".`, hint: 'Plan it first (I plan "..." for the budget "..." this period).' });
});

/**
 * Assert a total of the current period on the budgets page: the amount
 * planned for all budgets ("Budgeted"), the amount available, or the amount
 * already spent.
 *
 * Example #1: Then the planned total of this period should be "€200.00"
 * Example #2: Then the available total of this period should be "€200.00"
 * Example #3: And the spent total of this period should be "€0.00"
 * Example #4: Then the planned total of this period should be "€0.00"
 * Example #5: And the available total of this period should be "€0.00"
 */
Then(/^the (planned|available|spent) total of this period should be "([^"]*)"$/, async function (which, amount) {
  await open(this, '/budgets');
  // With budgets the page writes "Budgeted (see below): €X" and "Already spent between …: €X"; with none, "Budgeted:
  // €X" and "Spent €X between …".
  const label = { planned: /Budgeted(?: \(see below\))?:\s*(-?€[\d.,]+)/, available: /Available between [^:]*:\s*(-?€[\d.,]+)/, spent: /(?:Already spent between [^:]*:\s*|Spent\s+)(-?€[\d.,]+)/ }[which];
  const read = async () => {
    // One read of what is there now (allInnerTexts does not wait for an element): it runs inside a wait.
    const m = label.exec(clean(money((await this.page.locator('main').allInnerTexts())[0])));
    return m ? m[1] : '';
  };
  await eventually(this, read, (v) => typeof v === 'string' && v && amountOf(v) === amountOf(amount),
    (v) => friendly({ message: `Expected the ${which} total of this period to be "${amount}"; the budgets page shows ${v && typeof v === 'string' ? `"${v}"` : 'no such total'}.`, hint: 'The totals are at the top of the budgets page, for the period it shows (this month by default).' }));
});

/**
 * Put money into a piggy bank from the account it saves on (the first, when
 * it saves on several), on its "add money" page.
 *
 * Example #1: When I put "50" into the piggy bank "Webship test Holiday"
 * Example #2: When we put "25.50" into the piggy bank "Webship test Holiday"
 * Example #3: And I put "100" into the piggy bank "Webship test New bike"
 * Example #4: When I put "10" into the piggy bank "Webship test Gifts"
 * Example #5: Then I put "5" into the piggy bank "Webship test Holiday"
 */
When(/^(I |we )*put "([^"]*)" into the piggy bank "([^"]*)"$/, async function (pronounCase, amount, name) {
  const id = await findRecord(this, 'piggy bank', name);
  if (!id) throw friendly({ message: `The signed-in account has no piggy bank "${name}". It has: ${listed((await recordsOf(this, 'piggy bank')).map((r) => r.name))}.`, hint: 'Create it first (I create the piggy bank "..." with:).' });
  await open(this, `/piggy-banks/add-money/${id}`);
  const page = this.page;
  const field = page.locator('main input[type="number"]').first();
  await field.waitFor({ state: 'visible', timeout: budget(this) });
  await fillLocator(page, field, String(amount), 'Amount');
  const shown = await sendForm(this, 'Add');
  if (!shown.some((t) => /^Success!/.test(t))) throw friendly({ message: `The site did not confirm the money put into "${name}": ${listed(shown)}.`, hint: 'The amount cannot be more than the account holds or the piggy bank still needs.' });
});

/**
 * Assert how much a piggy bank holds, as its page shows it ("Saved so far in
 * total").
 *
 * Example #1: Then the piggy bank "Webship test Holiday" should have "€50.00" saved
 * Example #2: Then the piggy bank "Webship test Holiday" should have "€0.00" saved
 * Example #3: And the piggy bank "Webship test New bike" should have "€100.00" saved
 * Example #4: Then the piggy bank "Webship test Gifts" should have "€10.00" saved
 * Example #5: And the piggy bank "Webship test Holiday" should have "€75.50" saved
 */
Then(/^the piggy bank "([^"]*)" should have "([^"]*)" saved$/, async function (name, amount) {
  const id = await findRecord(this, 'piggy bank', name);
  if (!id) throw friendly({ message: `The signed-in account has no piggy bank "${name}".`, hint: 'Create it first.' });
  await open(this, `/piggy-banks/show/${id}`);
  const text = clean(money(await this.page.locator('main').innerText()));
  const m = /Saved so far in total\s*(-?€[\d.,]+)/.exec(text);
  if (!m || amountOf(m[1]) !== amountOf(amount)) throw friendly({ message: `Expected the piggy bank "${name}" to have "${amount}" saved; its page shows ${m ? `"${m[1]}"` : 'no "Saved so far in total"'}.`, hint: 'Put money in first (I put "..." into the piggy bank "...").' });
});

/**
 * Make a rule in a rule group that sets a category on a new transaction whose
 * description contains a text ("When a transaction is created").
 *
 * Example #1: When I create the rule "Webship test Lunch rule" in the rule group "Webship test Sorting" that sets the category "Webship test Eating out" when the description contains "lunch"
 * Example #2: When we create the rule "Webship test Bus rule" in the rule group "Webship test Sorting" that sets the category "Webship test Travel" when the description contains "bus"
 * Example #3: And I create the rule "Webship test Rent rule" in the rule group "Webship test Sorting" that sets the category "Webship test Home" when the description contains "rent"
 * Example #4: When I create the rule "Webship test Gym rule" in the rule group "Webship test Health" that sets the category "Webship test Sport" when the description contains "gym"
 * Example #5: When I create the rule "Webship test Book rule" in the rule group "Webship test Sorting" that sets the category "Webship test Reading" when the description contains "book"
 */
When(/^(I |we )*create the rule "([^"]*)" in the rule group "([^"]*)" that sets the category "([^"]*)" when the description contains "([^"]*)"$/, async function (pronounCase, title, group, category, text) {
  await open(this, '/rules/create');
  const page = this.page;
  await setField(this, 'Title', title);
  await setField(this, 'Trigger', 'When a transaction is created');
  await setField(this, 'Rule group', group);
  await page.locator('select[name="triggers[1][type]"]').selectOption({ label: 'Description contains..' }, { timeout: waitBudget(this, 'lookup') });
  await fillLocator(page, page.locator('[name="triggers[1][value]"]'), text, 'Trigger value');
  const action = (await page.locator('select[name="actions[1][type]"] option').allInnerTexts()).find((t) => /^Set category to/.test(t.trim()));
  if (!action) throw friendly({ message: 'The rule form offers no "Set category to .." action.', hint: 'Check the release of the site.' });
  await page.locator('select[name="actions[1][type]"]').selectOption({ label: action.trim() }, { timeout: waitBudget(this, 'lookup') });
  await fillLocator(page, page.locator('[name="actions[1][value]"]'), category, 'Action value');
  await page.keyboard.press('Escape');
  await sendForm(this, 'Store new rule');
});

/**
 * Assert what a rule does, as the rules page reads it: its trigger (the
 * description containing a text) and its action (setting a category).
 *
 * Example #1: Then the rule "Webship test Lunch rule" should set the category "Webship test Eating out" when the description contains "lunch"
 * Example #2: Then the rule "Webship test Bus rule" should set the category "Webship test Travel" when the description contains "bus"
 * Example #3: And the rule "Webship test Rent rule" should set the category "Webship test Home" when the description contains "rent"
 * Example #4: Then the rule "Webship test Gym rule" should set the category "Webship test Sport" when the description contains "gym"
 * Example #5: And the rule "Webship test Book rule" should set the category "Webship test Reading" when the description contains "book"
 */
Then(/^the rule "([^"]*)" should set the category "([^"]*)" when the description contains "([^"]*)"$/, async function (title, category, text) {
  await open(this, '/rules');
  const page = this.page;
  const row = page.locator('main tr').filter({ hasText: title }).first();
  await row.waitFor({ state: 'visible', timeout: budget(this) }).catch((error) => {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: `The rules page has no rule "${title}".`, hint: 'Create it first.' });
  });
  const reads = clean(await row.innerText());
  const wants = [`Description contains "${text}"`, `Set category to "${category}"`];
  const missing = wants.filter((w) => !reads.includes(w));
  if (missing.length) throw friendly({ message: `The rule "${title}" reads "${reads}"; it lacks ${listed(missing)}.`, hint: 'The rules page writes each trigger and action of a rule in its row.' });
});

/**
 * Make a recurring withdrawal from an asset account to an expense account
 * that already exists, every month on the day the form offers (tomorrow's day
 * of the month), repeating for ever.
 *
 * Example #1: When I schedule the recurring withdrawal "Webship test Streaming plan" of "9.99" from "Everyday account" to "Webship test Streaming" every month
 * Example #2: When we schedule the recurring withdrawal "Webship test Gym plan" of "30" from "Everyday account" to "Webship test Gym" every month
 * Example #3: And I schedule the recurring withdrawal "Webship test Rent plan" of "750" from "Everyday account" to "Webship test Landlord" every month
 * Example #4: When I schedule the recurring withdrawal "Webship test Phone plan" of "15" from "Cash wallet" to "Webship test Phone" every month
 * Example #5: When I schedule the recurring withdrawal "Webship test News plan" of "4.50" from "Everyday account" to "Webship test News" every month
 */
When(/^(I |we )*schedule the recurring withdrawal "([^"]*)" of "([^"]*)" from "([^"]*)" to "([^"]*)" every month$/, async function (pronounCase, title, amount, source, destination) {
  await open(this, '/recurring/create');
  const page = this.page;
  await setField(this, 'Title', title);
  const repeat = (await page.locator('#ffInput_repetition_type option').allInnerTexts()).map((t) => t.trim()).find((t) => /^Every month on the \d/.test(t));
  await page.locator('#ffInput_repetition_type').selectOption({ label: repeat }, { timeout: waitBudget(this, 'lookup') });
  await setField(this, 'Transaction description', title);
  await fillLocator(page, page.locator('#ffInput_amount'), String(amount), 'Amount');
  await page.locator('#ffInput_source_id').selectOption({ label: source }, { timeout: waitBudget(this, 'lookup') }).catch(async (error) => {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: `The list "Source account" has no "${source}". Options: ${listed(await page.locator('#ffInput_source_id option').allInnerTexts())}.`, hint: 'Name an asset account of the signed-in account.' });
  });
  await page.locator('#ffInput_withdrawal_destination_id').selectOption({ label: destination }, { timeout: waitBudget(this, 'lookup') }).catch(async (error) => {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: `The list "Destination account" has no "${destination}". Options: ${listed(await page.locator('#ffInput_withdrawal_destination_id option').allInnerTexts())}.`, hint: 'A recurring withdrawal pays an expense account that exists: create it first (I create the expense account "...").' });
  });
  await sendForm(this, 'Store recurring transaction');
});

/**
 * Assert how a recurring transaction repeats, as the list of recurring
 * transactions writes it (a part of the text is enough).
 *
 * Example #1: Then the recurring transaction "Webship test Streaming plan" should repeat "Every month on the"
 * Example #2: Then the recurring transaction "Webship test Gym plan" should repeat "Every month"
 * Example #3: And the recurring transaction "Webship test Rent plan" should repeat "Every month on the"
 * Example #4: Then the recurring transaction "Webship test Phone plan" should repeat "Every month"
 * Example #5: And the recurring transaction "Webship test News plan" should repeat "day"
 */
Then(/^the recurring transaction "([^"]*)" should repeat "([^"]*)"$/, async function (title, text) {
  await open(this, '/recurring');
  const row = this.page.locator('main tr').filter({ hasText: title }).first();
  await row.waitFor({ state: 'visible', timeout: budget(this) }).catch((error) => {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: `The list of recurring transactions has no "${title}".`, hint: 'Schedule it first.' });
  });
  const reads = clean(await row.innerText());
  if (!reads.includes(text)) throw friendly({ message: `The recurring transaction "${title}" reads "${reads}", without "${text}".`, hint: 'The list writes how it repeats ("Every month on the 21(st/nd/rd/th) day") and its next dates.' });
});

/**
 * Run a report of the reports page for accounts over the current month: the
 * report's kind as the list names it, and the accounts (several joined by
 * ";"). Ends on the report.
 *
 * Example #1: When I run the "Default financial report" for "Everyday account" over this month
 * Example #2: When we run the "Transaction history overview (audit)" for "Everyday account" over this month
 * Example #3: And I run the "Default financial report" for "Everyday account;Cash wallet" over this month
 * Example #4: When I run the "Default financial report" for "Cash wallet" over this month
 * Example #5: When I run the "Transaction history overview (audit)" for "Everyday account;Cash wallet" over this month
 */
When(/^(I |we )*run the "([^"]*)" for "([^"]*)" over this month$/, async function (pronounCase, kind, accounts) {
  await open(this, '/reports');
  const page = this.page;
  await setField(this, 'Report type', kind);
  await setField(this, 'Included accounts', accounts);
  const now = new Date();
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString().slice(0, 10);
  const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
  await fillLocator(page, page.locator('#dateRange-start'), first, 'Start of the range');
  await fillLocator(page, page.locator('#dateRange-end'), last, 'End of the range');
  const opened = page.waitForURL(/\/reports\/[a-z]+\//, { timeout: pageWait(this) }).catch(timeoutIsFine);
  await clickLocator(page, page.locator('main').getByRole('button', { name: 'Submit' }), 'Submit', { world: this });
  await opened;
  if (!/\/reports\/[a-z]+\//.test(page.url())) throw friendly({ message: `The report did not open (${page.url()}): ${listed(await notices(this))}.`, hint: 'Choose the report and at least one account.' });
  await loaded(this);
  await closeTour(this, { wait: true });
});

/**
 * Assert that the open report has a panel, by its title.
 *
 * Example #1: Then the report should have the "Account balances" panel
 * Example #2: Then the report should have the "Income vs. expenses" panel
 * Example #3: And the report should have the "Budgets" panel
 * Example #4: Then the report should have the "Categories" panel
 * Example #5: And the report should have the "Subscriptions" panel
 */
Then(/^the report should have the "([^"]*)" panel$/, async function (title) {
  const page = this.page;
  const read = () => page.locator('main .card-title, main .box-title, main h3').allInnerTexts().then((all) => all.map(clean));
  await eventually(this, read, (all) => Array.isArray(all) && all.includes(title),
    (all) => friendly({ message: `The report (${page.url()}) has no "${title}" panel. Panels: ${listed(Array.isArray(all) ? all : [])}.`, hint: 'Run a report first (I run the "..." for "..." over this month).' }));
});

/**
 * Export all the transactions of the signed-in account from the export page
 * (a CSV file). The file is kept for the next steps.
 *
 * Example #1: When I export all transactions
 * Example #2: When we export all transactions
 * Example #3: And I export all transactions
 * Example #4: Then I export all transactions
 * Example #5: When I export all transactions
 */
When(/^(I |we )*export all transactions$/, async function (pronounCase) {
  await open(this, '/export');
  const page = this.page;
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: pageWait(this) }),
    clickLocator(page, page.locator('main').getByRole('button', { name: 'Export all transactions' }), 'Export all transactions', { world: this }),
  ]).catch((error) => {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: `The export page (${page.url()}) gave no file.`, hint: 'The button "Export all transactions" downloads a CSV file.' });
  });
  const file = await download.path();
  this.__fiExport = { name: download.suggestedFilename(), text: fs.readFileSync(file, 'utf8') };
});

/**
 * Assert what the exported file holds: a column of its first line, or a text
 * in its rows (a transaction's description).
 *
 * Example #1: Then the exported file should have the column "description"
 * Example #2: Then the exported file should list "Webship test Lunch"
 * Example #3: And the exported file should have the column "amount"
 * Example #4: Then the exported file should not list "Webship test Nothing"
 * Example #5: And the exported file should have the column "source_name"
 */
Then(/^the exported file should (have the column|list|not list) "([^"]*)"$/, async function (what, text) {
  if (!this.__fiExport) throw friendly({ message: 'No file was exported in this scenario.', hint: 'Export first (I export all transactions).' });
  const lines = this.__fiExport.text.split(/\r?\n/);
  if (what === 'have the column') {
    const columns = lines[0].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
    if (!columns.includes(text)) throw friendly({ message: `The exported file "${this.__fiExport.name}" has no column "${text}". Columns: ${listed(columns)}.`, hint: 'Name the column as the first line of the file writes it.' });
    return;
  }
  const has = lines.slice(1).some((l) => l.includes(text));
  if (what === 'list' && !has) throw friendly({ message: `The exported file "${this.__fiExport.name}" (${lines.length - 1} rows) does not list "${text}".`, hint: 'Export after the transaction is recorded.' });
  if (what === 'not list' && has) throw friendly({ message: `The exported file "${this.__fiExport.name}" lists "${text}".`, hint: 'Delete the transaction before the export.' });
});

/**
 * Follow a link of the side menu, by its text, and wait for its page; or
 * assert that the side menu offers it.
 *
 * Example #1: When I follow "Budgets" in the side menu
 * Example #2: When we follow "Piggy banks" in the side menu
 * Example #3: And I follow "Reports" in the side menu
 * Example #4: When I follow "Export data" in the side menu
 * Example #5: When I follow "Subscriptions" in the side menu
 */
When(/^(I |we )*follow "([^"]*)" in the side menu$/, async function (pronounCase, text) {
  const page = this.page;
  if (!page.url().startsWith(String(this.parameters.launchUrl || ''))) await open(this, '/');
  // The links carry an icon with a title of its own, so the link is found by its text, not its accessible name.
  const link = page.locator('aside a, .app-sidebar a').filter({ hasText: new RegExp(`^\\s*${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`) }).first();
  if (!(await link.count())) {
    const names = await page.locator('aside a, .app-sidebar a').allInnerTexts();
    throw friendly({ message: `The side menu has no "${text}". It offers: ${listed(names)}.`, hint: 'Name the link as the side menu writes it.' });
  }
  if (!(await link.isVisible())) {
    // A link of a group shows when its group opens: open the group (its heading link) first.
    const group = link.locator('xpath=ancestor::li[.//ul][1]/a').first();
    if (await group.count()) await clickLocator(page, group, `the group of "${text}"`, { world: this });
  }
  await clickToPage(this, link, text);
  await closeTour(this, { wait: true });
});

/**
 * Assert the heading of the page the browser shows (the title of the page,
 * as in the browser tab, starts with it).
 *
 * Example #1: Then the page should be titled "Budgets"
 * Example #2: Then the page should be titled "Piggy banks"
 * Example #3: And the page should be titled "Reports"
 * Example #4: Then the page should be titled "Export data"
 * Example #5: Then the page should be titled "Subscriptions"
 */
Then(/^the page should be titled "([^"]*)"$/, async function (text) {
  const page = this.page;
  await eventually(this, () => page.title(), (t) => typeof t === 'string' && t.startsWith(text),
    (t) => friendly({ message: `Expected the page to be titled "${text}…", found "${typeof t === 'string' ? t : ''}" (${page.url()}).`, hint: 'The title of a page starts with its own name, then the sections it belongs to.' }));
});

/**
 * Assert that the dashboard shows a box, by its title.
 *
 * Example #1: Then the dashboard should show the "Categories" box
 * Example #2: Then the dashboard should show the "Expense accounts" box
 * Example #3: And the dashboard should show the "Revenue accounts" box
 * Example #4: Then the dashboard should show the "Everyday account" box
 * Example #5: And the dashboard should show the "Cash wallet" box
 */
Then(/^the dashboard should show the "([^"]*)" box$/, async function (title) {
  await open(this, '/');
  const page = this.page;
  const read = () => page.locator('main .card-title, main .card-header, main h3').allInnerTexts().then((all) => all.map(clean));
  await eventually(this, read, (all) => Array.isArray(all) && all.some((t) => t === title || t.startsWith(`${title} `)),
    (all) => friendly({ message: `The dashboard has no "${title}" box. Boxes: ${listed(Array.isArray(all) ? all : [])}.`, hint: 'Each asset account on the dashboard has a box of its own, with its latest transactions.' }));
});
