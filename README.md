<p align="center"><img src="https://raw.githubusercontent.com/webship/firefly-iii-steps/2.0.x/assets/logo.svg" alt="Firefly III logo" width="160"></p>

# firefly-iii-steps

[![Test](https://github.com/webship/firefly-iii-steps/actions/workflows/test.yml/badge.svg)](https://github.com/webship/firefly-iii-steps/actions/workflows/test.yml)

<!-- links:start -->
**Links:** [npm](https://www.npmjs.com/package/@webship-js/firefly-iii-steps) · [GitHub](https://github.com/webship/firefly-iii-steps) · [Issues](https://github.com/webship/firefly-iii-steps/issues) · [Changelog](https://github.com/webship/firefly-iii-steps/blob/2.0.x/CHANGELOG.md) · [Webship-js](https://webship.co/docs/webship-js/2.0.x)
<!-- links:end -->

Cucumber step definitions for testing sites of Firefly III (6.7), the open-source personal finance manager, with
[webship-js](https://webship.co/docs/webship-js/2.0.x), a BDD browser automation harness built on Playwright and
Cucumber-js. The pack covers what the manager gives every account:

- **the first account of a new site**: the sign-up form and its refusals, the owner's sign-up, the welcome form (the
  bank and the balances), and sign-ups closed after it;
- **the session**: the sign-in form and its refusal, who is signed in (the profile page), logging out, the owner's
  system settings (and an account kept out of them), the profile's multi-factor authentication screens;
- **accounts**: asset accounts (with an opening balance and its date), expense and revenue accounts, their lists and
  balances, the dashboard's boxes;
- **transactions**: withdrawals, deposits and transfers, split withdrawals and deposits, a transaction's own page (what
  it moves from where to where, its parts, its category), the lists of the period;
- **budgets, categories and tags**: a budget and the amount planned for it this period, the period's totals (planned,
  available, spent);
- **subscriptions and piggy banks**: a subscription that repeats, a piggy bank and the money put into it;
- **rules and rule groups**: a rule that sets the category of a new transaction, and its effect;
- **recurring transactions**: a monthly withdrawal and how it repeats;
- **reports and the export**: a report of the month and its panels, the CSV file of all transactions;
- **the way around**: the side menu and the titles of its pages, the site's confirmations, the refusals of its forms.

Each step waits for what a person waits for (the next page, the notice, a list the page draws after it loads, the
answer of the site to a change). No step waits on the clock. A guided tour the site shows on a page the first time an
account opens it is closed before a step clicks. Every wait has a ceiling from the configuration: webship-js's
`worldParameters.timeouts` (`lookup`, `step`, `page`; `WEBSHIP_WAIT_LOOKUP`, `_STEP` and `_PAGE` win) and the pack's
`worldParameters.fireflyIii.tourWait` (how long a page is watched for its tour, in ms; `FIREFLY_TOUR_WAIT` wins).

No step phrase names the system: a scenario reads `When I record a withdrawal "Lunch" of "12.50" from "Everyday
account" to "Corner shop"` and `Then the budget "Food" should have "€200.00" planned this period`.

Firefly III is under the AGPL-3.0 licence. The pack's test data (in [`site/`](site)) is made up: two accounts, each
with an everyday account, a savings account and a cash wallet, and made-up amounts. No bank is connected.

CI builds that site with [DDEV](https://ddev.com) on the runner, signs up its first account through the site's own form,
runs the whole suite against it twice on every push and pull request (Node.js 24 and 26), checks after each run that
the site holds what it held before, then runs the assertions that must fail. See [The test site](#the-test-site) and
[`.github/workflows/test.yml`](.github/workflows/test.yml).

## Logging in first

Most scenarios start by logging in, so these are the steps to know first. The site signs in by email address:

| Step | What it does |
| --- | --- |
| `Given I am a logged in user with the "member" user` | Logs in as an account of the users registry, by its handle. The first time in a run through the sign-in form, then its session is put back |
| `When I log in as "member" with the login form` | A new session through the sign-in form; fails when the site refuses it |
| `When I log in with the email "member@example.com" and the password "…"` | Sends the sign-in form as typed and asserts nothing: for scenarios about the login itself |
| `Then the login should be refused with "…"` | The refusal above the sign-in form |
| `Given I am an anonymous user` | webship-js's own: the browser forgets its session |
| `Then I should be logged in as "member"` / `Then I should be logged in` / `should not be logged in` | The profile page names the account's email address |
| `When I log out` | The side menu's "Logout" |
| `Then I should see the sign-in form` / `should not see` | The sign-in form |

```gherkin
Scenario: An account signs in with the form, then logs out
  When I log in as "member" with the login form
  Then I should be logged in as "member"
  When I log out
  Then I should not be logged in
```

## From nothing to a green run

What the machine needs: Docker, [DDEV](https://ddev.com), git, python3, and Node.js 24 or later with npm. The site runs
in one DDEV project (a web and a database container, about 700 MB of memory together).

**1. The site.** Either way makes the same site: Firefly III 6.7.22 with the accounts `administrator` (the owner of the
site) and `member`, each `@example.com` with its made-up starting money (see [The test site](#the-test-site)). The site
takes passwords of 16 characters or more.

The pack's own build script (the one CI runs) makes it in a DDEV project; its accounts have the password
`dD.123123ddd.123123`:

```bash
git clone https://github.com/webship/firefly-iii-steps.git
SITE_DIR="$PWD/firefly-site" firefly-iii-steps/.github/scripts/build-ddev-site.sh
```

The site answers at `https://fireflysteps.ddev.site`.

In the [Webship Workspace](https://github.com/webship/workspace) (container-based, DDEV by default), its plugin for this
system builds the same site in a sites folder and wires this pack into the testing setup of the site. Its accounts are
the same two, with the workspace's shared password made long enough for the site (`dD.123123ddd.123123`). A new
workspace has the `dev/` sites folder:

```bash
bash core/scripts/plugins.sh --require @webship.co/workspace-firefly-iii --with-needs
bash core/scripts/plugins.sh --activate firefly-iii --with-needs
bash core/scripts/plugins.sh --install firefly-iii
bash dev/cmd-firefly-iii-project.sh fireflysite --install --add-users
bash dev/cmd-tools-testing.sh fireflysite --run
```

That site answers at `https://fireflysite.ddev.site`.

**2. A test project.**

```bash
mkdir money-tests && cd money-tests
npm init -y
npm install --save-dev webship-js @webship-js/firefly-iii-steps
npx init-webship-js
```

**3. `cucumber.js`.** Add the pack's step definitions after webship-js's own, and give the world its parameters:

```javascript
requireModule: ['tsx/cjs'],
require: [
  'node_modules/webship-js/tests/step-definitions/**/*.js',
  'node_modules/@webship-js/firefly-iii-steps/tests/step-definitions/**/*.js',
],
tags: process.env.CUCUMBER_TAGS || 'not @wip and not @must-fail and not @first-run',
worldParameters: {
  // Every page of this release makes the browser log two errors that are not a step's fault: an invalid source in its
  // Content Security Policy ('https://'), and a missing translation file of its newer layout (status of 404).
  javascript: { mode: 'warn', levels: ['error'], ignore: "invalid source: 'https://'|status of 404" },
  launchUrl: process.env.LAUNCH_URL || 'https://fireflysteps.ddev.site',
  users: {
    administrator: { email: 'administrator@example.com', password: process.env.CMS_ADMINISTRATOR_PASSWORD || 'dD.123123ddd.123123' },
    member: { email: 'member@example.com', password: process.env.CMS_MEMBER_PASSWORD || 'dD.123123ddd.123123' },
  },
  // The ceilings of the waits, in ms (webship-js's waitBudget): step 15 s for the lists the page draws after it loads.
  timeouts: { lookup: 5000, step: 15000, page: 30000 },
  // How long a page is watched for its guided tour, in ms (FIREFLY_TOUR_WAIT wins; the lookup length when unset).
  fireflyIii: { tourWait: 1200 },
  // … webship-js's own parameters (minWaitTime, screenshot …)
},
```

This repository's own [`cucumber.js`](cucumber.js) is a whole example.

**4. A feature.** Copy one of the pack's features (they ship in
`node_modules/@webship-js/firefly-iii-steps/tests/features/`) into your `tests/features/`, or write one:

```gherkin
Feature: My money
  Scenario: A budget for food
    Given I am a logged in user with the "member" user
    When I create the budget "Webship test Food"
    And I plan "200" for the budget "Webship test Food" this period
    Then the budget "Webship test Food" should have "€200.00" planned this period
    When I delete the budget "Webship test Food" for good
    Then the list of budgets should not show "Webship test Food"
```

**5. Run.** Set `LAUNCH_URL` to the site's address (the default is the build script's), and run:

```bash
LAUNCH_URL=https://fireflysteps.ddev.site npx cucumber-js
LAUNCH_URL=https://fireflysite.ddev.site npx cucumber-js        # the Workspace's site
npx cucumber-js tests/features/transactions.feature             # one feature
```

## Install

```bash
npm install --save-dev webship-js @webship-js/firefly-iii-steps
```

Then add its steps to `cucumber.js`, after those of webship-js, as in [From nothing to a green run](#from-nothing-to-a-green-run).

In the [Webship Workspace](https://webship.co/docs/webship-workspace/1.0.x) (container-based, DDEV by default), the
[`@webship.co/workspace-firefly-iii`](https://github.com/webship/workspace-firefly-iii) plugin builds a site and wires
this pack into its tests: see [its Install section](https://github.com/webship/workspace-firefly-iii#install).

## Steps

Each step's JSDoc in [`tests/step-definitions/`](tests/step-definitions) gives five ways to write it and what it says
when it fails.

### The first account and the profile

| Step | What it does |
| --- | --- |
| `When I sign up as "administrator" on a new site` | The sign-up form with an account of the users registry: only on a site with no account yet (`@first-run`) |
| `When I try to sign up with the email "…" and the passwords "…" and "…"` / `Then the sign-up should be refused with "…"` | The form's refusals: the browser's own (shorter than 16 characters) or the site's ("The password confirmation does not match.") |
| `When I fill in the welcome form with the bank "Everyday account", a balance of "1500" and savings of "500"` | The form a new account sees first; the site makes the asset account, a savings account beside it and a cash wallet |
| `Then new sign-ups should be closed` / `should not be closed` | The sign-up page after the first account ("Registration is currently not available.") |
| `Then I should reach the system settings` / `should be kept out of the system settings` | The owner's pages; another account is sent back to its dashboard |
| `Then multi-factor authentication should be off for my account` / `on` | The profile's multi-factor page |
| `Then the multi-factor set-up should offer a QR code and a code field` | The set-up page (QR code, secret, "Password" and "Code"); nothing is saved |

### Records: accounts, budgets, categories, tags, subscriptions, piggy banks, rules, recurring transactions

The kinds: `asset account`, `expense account`, `revenue account`, `budget`, `category`, `tag`, `subscription`,
`piggy bank`, `rule group`, `rule`, `recurring transaction`.

| Step | What it does |
| --- | --- |
| `When I create the category "…"` | The kind's form with only the name (or title) |
| `When I create the asset account "…" with:` and a table `\| label \| value \|` | The form with more fields, by their labels: a text, a number, a date (YYYY-MM-DD), an option of a list (several joined by `;`), yes/no for a box |
| `When I try to create the asset account "…" with:` / `Then the form should be refused with "…"` | A form the site refuses, and its notice |
| `Then the site should confirm "…"` | The "Success! …" notice after a form, a deletion, money put away |
| `Then the list of categories should show "…"` / `should not show` | The list of a kind (`asset accounts`, `budgets`, `piggy banks`, …) |
| `When I delete the budget "…" for good` | The record's delete page, "Delete permanently" |
| `Then the asset account "Everyday account" should hold "€1,500.00"` | The "Current balance" of an asset, expense or revenue account in its list |
| `Then the dashboard should show the "Everyday account" box` | A box of the dashboard |

### Transactions

| Step | What it does |
| --- | --- |
| `When I record a withdrawal "…" of "12.50" from "Everyday account" to "Corner shop"` | Also `a deposit` and `a transfer`; a name the site does not know becomes a new expense (or revenue) account |
| `When I record a split withdrawal "…" from "Everyday account" with these parts:` | A row per part: `\| description \| amount \| to \|`; `a split deposit "…" into "…"` takes `\| description \| amount \| from \|` |
| `Then the transaction "…" should move "€12.50" from "…" to "…"` | The transaction's own page |
| `Then the transaction "…" should have 2 parts` | The parts of a split transaction |
| `Then the transaction "…" should be in the category "…"` / `should not be` | The category of each part |
| `Then the withdrawals of this period should list "…"` / `should not list` | Also `the deposits`, `the transfers` |
| `When I delete the transaction "…" for good` | All its parts; the accounts the site made for it stay (delete them too) |

### Planning and looking back

| Step | What it does |
| --- | --- |
| `When I plan "200" for the budget "…" this period` / `Then the budget "…" should have "€200.00" planned this period` | The "Budgeted" field of the budget's row on the budgets page |
| `Then the planned total of this period should be "€200.00"` | Also `available` and `spent`: the totals at the top of the budgets page |
| `When I put "50" into the piggy bank "…"` / `Then the piggy bank "…" should have "€50.00" saved` | The piggy bank's "add money" page and its own page |
| `When I create the rule "…" in the rule group "…" that sets the category "…" when the description contains "…"` | A rule that works when a transaction is created |
| `Then the rule "…" should set the category "…" when the description contains "…"` | The rule's row on the rules page |
| `When I schedule the recurring withdrawal "…" of "9.99" from "…" to "…" every month` / `Then the recurring transaction "…" should repeat "Every month on the"` | A recurring withdrawal to an expense account that exists |
| `When I run the "Default financial report" for "Everyday account" over this month` / `Then the report should have the "Account balances" panel` | A report of the reports page (accounts joined by `;`) |
| `When I export all transactions` / `Then the exported file should have the column "description"` / `should list "…"` / `should not list "…"` | The CSV file of the export page |
| `When I follow "Budgets" in the side menu` / `Then the page should be titled "Budgets"` | The side menu, and the title of the page it opens |

## Rules of a suite

- **Accounts are configuration.** The build makes them; a scenario never deletes one, and only the `@first-run` feature
  signs one up (the owner's, on a new site).
- **What a scenario makes, it removes**, the accounts the site made for a transaction among them. Name it "Webship test
  …": the build's `TIDY_ONLY=1` removes those a stopped run left behind.
- **The starting money is read, never changed** (a scenario that moves money moves it back by deleting what it
  recorded).

## What the site does that a suite meets

- Each account sees only its own money; the owner (the first account) also has the system settings.
- A guided tour covers a page the first time an account opens it, sometimes a moment after it loads; the steps close it.
- The lists of accounts, categories and tags are drawn by the page from the site's API after it loads; the steps wait.
- The transaction form suggests accounts as a person types; a step takes the suggestion of the exact name.
- A deletion is final ("Delete permanently"); the site goes back to the page it came from with its notice.
- The amount available in a period is computed by this release (no form sets it); the steps read it.
- Sign-ups close after the first account (one person per site by default); the sign-up page then shows an error page.

## Users and roles

| User | Role | What they can do |
| --- | --- | --- |
| `administrator` | owner (the first account) | Their own money, and the system settings |
| `member` | none | Their own money |

## The test site

The build script [`.github/scripts/build-ddev-site.sh`](.github/scripts/build-ddev-site.sh) makes the site in a DDEV
project of type `php` (DDEV has no type of its own for it) with the `public` docroot, nginx, PHP 8.5, MariaDB, each
container capped at 1 GB, in production mode:

1. the release source through Composer (`ddev composer create-project grumpydictator/firefly-iii:6.7.22 --no-dev`);
2. the built pages of its newer layout (`public/build`), which ship only in the release archive, taken from the archive
   of the same release after its checksum is checked;
3. `.env`: production, the site's address, the project's database, UTC, mail to DDEV's mail catcher, no outside
   exchange rates; the application key;
4. its database steps (`migrate --seed`, `firefly-iii:upgrade-database`, `firefly-iii:correct-database`, the API keys);
5. the accounts, with the starting money the welcome form makes, by
   [`site/tools/webship-test-setup.php`](site/tools/webship-test-setup.php) (the application's own classes): an
   everyday account with €1,500.00, "Everyday account savings account" with €500.00, and a cash wallet, in euros.

With `NO_ACCOUNTS=1` it makes no account: the `@first-run` feature signs up the owner through the site's own forms (CI
does that), then `ACCOUNTS_ONLY=1` makes `member` (and keeps the owner). The test data tool ships in the npm package
too (`site/`): the Webship Workspace's builder takes it from there.

Settings: `PROJECT_NAME`, `SITE_DIR`, `PHP_VERSION`, `APP_VERSION`, `ACCOUNT_PASSWORD`, `MEMORY_LIMIT`, `START_LOCK`;
`ACCOUNTS_ONLY=1` makes the accounts again, `COUNTS_ONLY=1` prints what the site holds, `TIDY_ONLY=1` removes what a
stopped run left behind.

## Not covered

- Importing a file of transactions: the manager itself has no import (a separate data importer does it); the pack
  covers the export instead.
- Liabilities and credit cards, currencies other than the euro and exchange rates, attachments, transaction links,
  webhooks, editing a record (only making and deleting), turning multi-factor authentication on, the system settings'
  own pages, the API's tokens, other layouts than the default one, and other languages.

## Licence

MIT, see [LICENSE](LICENSE).

---

Logo: [Simple Icons](https://simpleicons.org) 16.37.0 (CC0-1.0), "Firefly III", in the colour the set lists (#CD5029).
