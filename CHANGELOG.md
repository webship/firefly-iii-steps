# Changelog

## 2.0.1 (2026-12-21)

- Every wait follows the webship-js steps standard (#3): no step sets a time limit of its own (each fits webship-js's
  step timeout), the checks wait with webship-js's `eventually` instead of a loop with a pause, a page opens through
  `gotoUrl` with no hand-made retry, a form sent or a link followed waits for the page it leads to instead of a
  swallowed wait, the guided tour is closed with `ifShown` and `clickLocator`, fields are filled with `fillLocator`,
  and every length comes from `waitBudget` (`worldParameters.timeouts`) or the new `worldParameters.fireflyIii.tourWait`
  instead of times written in the code. A refused sign-in no longer waits out a whole wait. Every step phrase is
  unchanged.

## 2.0.0

- First release: step definitions for the first account of a new site, the session, the owner's system settings,
  multi-factor authentication screens, asset, expense and revenue accounts, withdrawals, deposits, transfers and split
  transactions, budgets and the totals of a period, categories, tags, subscriptions, piggy banks, rules and rule
  groups, recurring transactions, reports, the export, and the side menu; the site build script (DDEV) and CI.
