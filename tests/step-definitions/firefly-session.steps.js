'use strict';

// The session: the first account of a new site (sign-up and the welcome form),
// logging in by a handle of the users registry or by an email address and a
// password, the refusals of the sign-in and sign-up forms, logging out, who is
// signed in, the owner's system settings, and the profile's multi-factor
// authentication screens.
//
// Accounts are configuration, not test data: they are listed in cucumber.js
// (`worldParameters.users`) and made once by the build of the site. A feature
// never deletes users; only the @first-run feature signs up the first account
// of a site that has none, as its owner does.

const { Given, When, Then } = require('@cucumber/cucumber');
const {
  friendly, isTimeout, clickLocator, fillLocator,
} = require('webship-js/tests/step-definitions/webship');
const {
  budget,
  loaded,
  clickToPage,
  clean,
  open,
  notices,
  eventually,
  resolveUser,
  LOGIN_HINT,
  signedInAs,
  loginError,
  submitLogin,
  forgetSession,
  logInAs,
  closeTour,
} = require('./firefly-helpers');

/**
 * Log in as an account of the users registry (`worldParameters.users` in
 * cucumber.js), by its handle. An account that logged in earlier in the run
 * takes its session over; otherwise the step signs in through the form.
 *
 * Example #1: Given I am a logged in user with the "member" user
 * Example #2: Given we are a logged in user with the "administrator" user
 * Example #3: Given I am a logged in user with "member"
 * Example #4: And I am a logged in user with the "administrator" user
 * Example #5: Given I am a logged in user with the "member" user
 */
Given(/^(I am |we are )*a logged in user with( the)* "([^"]*)"( user)*$/, async function (pronounCase, theCase, handle, userCase) {
  await logInAs(this, handle);
});

/**
 * Log in through the sign-in form as an account of the users registry, as a
 * person does: a new session, never one taken over. The step fails when the
 * site refuses the login.
 *
 * Example #1: When I log in as "member" with the login form
 * Example #2: When we log in as "administrator" with the login form
 * Example #3: And I log in as "member" with the login form
 * Example #4: Given I log in as "administrator" with the login form
 * Example #5: When I log in as "member" with the login form
 */
When(/^(I |we )*log in as "([^"]*)" with the login form$/, async function (pronounCase, handle) {
  forgetSession(this);
  await logInAs(this, handle, { form: true });
});

/**
 * Send the sign-in form with an email address and a password. The step does
 * not expect the login to succeed: assert the outcome with the next step.
 *
 * Example #1: When I log in with the email "member@example.com" and the password "Not-the-password-123"
 * Example #2: When we log in with the email "nobody@example.com" and the password "Whatever-it-is-1234"
 * Example #3: And I log in with the email "administrator@example.com" and the password "wrong-password-0000"
 * Example #4: When I log in with the email "member@example.com" and the password "short"
 * Example #5: When we log in with the email "no-such-account@example.org" and the password "Nothing-at-all-12345"
 */
When(/^(I |we )*log in with the email "([^"]*)" and the password "([^"]*)"$/, async function (pronounCase, email, password) {
  await this.page.context().clearCookies();
  forgetSession(this);
  await submitLogin(this, { email, password });
});

/**
 * Assert the refusal the sign-in page shows after a login it did not take.
 *
 * Example #1: Then the login should be refused with "These credentials do not match our records."
 * Example #2: Then the login should be refused with "do not match our records"
 * Example #3: And the login should be refused with "These credentials"
 * Example #4: Then the login should be refused with "credentials do not match"
 * Example #5: And the login should be refused with "our records."
 */
Then(/^the login should be refused with "([^"]*)"$/, async function (expected) {
  await eventually(this, () => loginError(this), (text) => typeof text === 'string' && text.includes(expected),
    (text) => friendly({
      message: `Expected the sign-in page to refuse the login with "${expected}", found ${text && typeof text === 'string' ? `"${text}"` : 'no refusal'} (${this.page.url()}).`,
      hint: 'The refusal shows above the sign-in form after a login the site did not take. Send the form first (I log in with the email "..." and the password "...").',
    }));
});

/**
 * Log out as a person does: the "Logout" link of the side menu. The session
 * ends on the server and the browser shows the sign-in form.
 *
 * Example #1: When I log out
 * Example #2: When we log out
 * Example #3: And I log out
 * Example #4: Then I log out
 * Example #5: Given I log out
 */
When(/^(I |we )*log out$/, async function (pronounCase) {
  const page = this.page;
  forgetSession(this);
  await open(this, '/');
  const link = page.locator('aside a.logout-link, aside a[title="Logout"]').first();
  if (!(await link.count())) {
    throw friendly({ message: `The side menu has no "Logout" link (${page.url()}): is anybody logged in?`, hint: 'Log in first (I am a logged in user with the "..." user).' });
  }
  const out = page.waitForURL(/\/login\/?$/, { timeout: budget(this) }).catch((error) => {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: `Logging out did not lead to the sign-in form (${page.url()}).`, hint: 'The "Logout" link of the side menu ends the session and shows the sign-in form.' });
  });
  await clickLocator(page, link, 'Logout', { world: this });
  await out;
  await loaded(this);
});

/**
 * Assert that an account is (or is not) signed in: the profile page opens and
 * names its email address (a visitor is sent to the sign-in form).
 *
 * Example #1: Then I should be logged in
 * Example #2: Then I should not be logged in
 * Example #3: And we should be logged in
 * Example #4: And I should not be logged in
 * Example #5: Then we should not be logged in
 */
Then(/^(I |we )*should( not)* be logged in$/, async function (pronounCase, notCase) {
  const who = await signedInAs(this);
  if (!notCase && !who) throw friendly({ message: 'Expected an account to be signed in, but the site sent the browser to the sign-in form.', hint: 'Log in first, and check that the login was not refused.' });
  if (notCase && who) throw friendly({ message: `Expected nobody to be signed in, but the profile page names "${who}".`, hint: 'Log out first (I log out).' });
});

/**
 * Assert which account is signed in, by its handle in the users registry: the
 * profile page names its email address.
 *
 * Example #1: Then I should be logged in as "member"
 * Example #2: And we should be logged in as "administrator"
 * Example #3: Then I should be logged in as "administrator"
 * Example #4: And I should be logged in as "member"
 * Example #5: Then we should be logged in as "member"
 */
Then(/^(I |we )*should be logged in as "([^"]*)"$/, async function (pronounCase, handle) {
  const user = resolveUser(this, handle);
  const who = await signedInAs(this);
  if (who !== user.email) {
    throw friendly({ message: `Expected "${user.email}" (${handle}) to be signed in, but ${who ? `the profile page names "${who}"` : 'nobody is'}.`, hint: 'Log in as that account first (I am a logged in user with the "..." user).' });
  }
});

/**
 * Assert that the browser shows the sign-in form (a page that needs an
 * account sends a visitor there).
 *
 * Example #1: Then I should see the sign-in form
 * Example #2: Then I should not see the sign-in form
 * Example #3: And we should see the sign-in form
 * Example #4: And I should not see the sign-in form
 * Example #5: Then we should see the sign-in form
 */
Then(/^(I |we )*should( not)* see the sign-in form$/, async function (pronounCase, notCase) {
  const field = this.page.getByPlaceholder('Email address');
  if (notCase) {
    if (/\/login\/?$/.test(new URL(this.page.url()).pathname) && (await field.isVisible())) throw friendly({ message: `Expected no sign-in form, but ${this.page.url()} shows one.`, hint: 'The site sends a visitor to the sign-in form when a page needs an account.' });
    return;
  }
  await field.waitFor({ state: 'visible', timeout: budget(this) }).catch((error) => {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: `Expected the sign-in form, but ${this.page.url()} shows none.`, hint: LOGIN_HINT });
  });
});

/**
 * Open the system settings (the owner's pages of the site) and assert that the
 * signed-in account reaches them, or is sent back to its dashboard (an account
 * without the owner's role).
 *
 * Example #1: Then I should reach the system settings
 * Example #2: Then I should be kept out of the system settings
 * Example #3: And we should reach the system settings
 * Example #4: And I should be kept out of the system settings
 * Example #5: Then we should be kept out of the system settings
 */
Then(/^(I |we )*should (reach|be kept out of) the system settings$/, async function (pronounCase, outcome) {
  await open(this, '/settings');
  const page = this.page;
  const reached = /\/settings\/?$/.test(new URL(page.url()).pathname) && /System settings/.test(await page.title());
  if (outcome === 'reach' && !reached) throw friendly({ message: `Expected the system settings, but the site showed ${page.url()} ("${await page.title()}").`, hint: 'Only the owner of the site (its first account) reaches them. Check the account the scenario logged in as.' });
  if (outcome !== 'reach' && reached) throw friendly({ message: 'Expected the site to keep this account out of the system settings, but it showed them.', hint: 'Only the owner of the site reaches them; check the roles the build gave the account.' });
});

// ---------------------------------------------------------------------------
// The first account of a new site
// ---------------------------------------------------------------------------

/** Fill and send the sign-up form; returns the page's refusal ('' when it left the form). */
async function signUp(world, email, password, again) {
  const page = world.page;
  await page.context().clearCookies();
  forgetSession(world);
  await open(world, '/register', { tour: false });
  const field = page.getByPlaceholder('Email address');
  if (!(await field.count())) {
    const text = clean(await page.locator('body').innerText());
    throw friendly({ message: `No sign-up form at ${page.url()}: ${text.slice(0, 200)}`, hint: 'The site takes sign-ups only while it has no account (or when its owner opens them). Run the first-run feature on a new site.' });
  }
  await fillLocator(page, field, email, 'Email address');
  await fillLocator(page, page.getByPlaceholder('Password', { exact: true }), password, 'Password');
  await fillLocator(page, page.getByPlaceholder('Password (again)'), again, 'Password (again)');
  // The form's own check: the browser refuses a short password before it sends anything.
  const browserRefusal = await page.locator('form').first().evaluate((form) => {
    const bad = [...form.elements].find((el) => el.willValidate && !el.checkValidity());
    return bad ? bad.validationMessage : '';
  });
  if (browserRefusal) {
    world.__fiSignUpRefusal = browserRefusal;
    return browserRefusal;
  }
  await clickToPage(world, page.getByRole('button', { name: 'Register' }), 'Register');
  const refusal = /\/register\/?$/.test(new URL(page.url()).pathname) ? (await notices(world)).join(' ') || 'the sign-up page came back' : '';
  world.__fiSignUpRefusal = refusal;
  return refusal;
}

/**
 * Sign up the first account of a new site with the email address and the
 * password of an account of the users registry, as its owner does. The site
 * then shows its welcome form. Only on a site with no account yet (the
 * @first-run feature).
 *
 * Example #1: When I sign up as "administrator" on a new site
 * Example #2: When we sign up as "administrator" on a new site
 * Example #3: Given I sign up as "administrator" on a new site
 * Example #4: And I sign up as "administrator" on a new site
 * Example #5: When I sign up as "administrator" on a new site
 */
When(/^(I |we )*sign up as "([^"]*)" on a new site$/, async function (pronounCase, handle) {
  const user = resolveUser(this, handle);
  const refusal = await signUp(this, user.email, user.password, user.password);
  if (refusal) throw friendly({ message: `The site refused the sign-up of "${handle}" (${user.email}): ${refusal}`, hint: 'The password must be 16 characters or more, and the site must have no account yet.' });
});

/**
 * Send the sign-up form with an email address and two passwords. The step
 * does not expect the sign-up to succeed: assert the refusal with the next
 * step.
 *
 * Example #1: When I try to sign up with the email "someone@example.com" and the passwords "Long-enough-password-1" and "Long-enough-password-2"
 * Example #2: When we try to sign up with the email "someone@example.com" and the passwords "short" and "short"
 * Example #3: And I try to sign up with the email "visitor@example.org" and the passwords "A-password-of-twenty" and "Another-one-of-twenty"
 * Example #4: When I try to sign up with the email "someone@example.com" and the passwords "Too-short-1" and "Too-short-1"
 * Example #5: When I try to sign up with the email "new@example.com" and the passwords "Sixteen-chars-ok-1" and "Sixteen-chars-ok-2"
 */
When(/^(I |we )*try to sign up with the email "([^"]*)" and the passwords "([^"]*)" and "([^"]*)"$/, async function (pronounCase, email, password, again) {
  await signUp(this, email, password, again);
});

/**
 * Assert the refusal of the last sign-up: the browser's own check (a password
 * shorter than the form allows) or the site's notice.
 *
 * Example #1: Then the sign-up should be refused with "The password confirmation does not match."
 * Example #2: Then the sign-up should be refused with "16 characters or more"
 * Example #3: And the sign-up should be refused with "does not match"
 * Example #4: Then the sign-up should be refused with "Please lengthen this text"
 * Example #5: And the sign-up should be refused with "confirmation"
 */
Then(/^the sign-up should be refused with "([^"]*)"$/, async function (expected) {
  const refusal = this.__fiSignUpRefusal || '';
  if (!refusal.includes(expected)) {
    throw friendly({ message: `Expected the sign-up to be refused with "${expected}", found ${refusal ? `"${refusal}"` : 'no refusal (the site took it)'}.`, hint: 'Send the sign-up form first (I try to sign up with the email "..." and the passwords "..." and "...").' });
  }
});

/**
 * Assert that the site takes no more sign-ups (it has its owner, and its
 * owner has not opened them): the sign-up page says so instead of a form.
 *
 * Example #1: Then new sign-ups should be closed
 * Example #2: Then new sign-ups should not be closed
 * Example #3: And new sign-ups should be closed
 * Example #4: But new sign-ups should be closed
 * Example #5: Then new sign-ups should be closed
 */
Then(/^new sign-ups should( not)* be closed$/, async function (notCase) {
  const page = this.page;
  const cookies = await page.context().cookies();
  await page.context().clearCookies();
  await open(this, '/register', { tour: false });
  const text = clean(await page.locator('body').innerText());
  const hasForm = (await page.getByRole('button', { name: 'Register' }).count()) > 0;
  await page.context().addCookies(cookies);
  const closed = !hasForm && /Registration is currently not available/.test(text);
  if (!notCase && !closed) throw friendly({ message: `Expected the sign-up page to be closed, but it ${hasForm ? 'shows the sign-up form' : `shows "${text.slice(0, 160)}"`}.`, hint: 'The site closes sign-ups once it has its first account (one person per site, by default).' });
  if (notCase && !hasForm) throw friendly({ message: `Expected the sign-up form, but the page shows "${text.slice(0, 160)}".`, hint: 'The site takes sign-ups only while it has no account, or when its owner opens them in the system settings.' });
});

/**
 * Fill in and send the welcome form a new account sees first: the name of its
 * bank (its first asset account), that account's balance and the balance of
 * the savings account the site makes beside it. Ends on the dashboard.
 *
 * Example #1: When I fill in the welcome form with the bank "Everyday account", a balance of "1500" and savings of "500"
 * Example #2: When we fill in the welcome form with the bank "Everyday account", a balance of "1500" and savings of "500"
 * Example #3: And I fill in the welcome form with the bank "Main bank", a balance of "200.50" and savings of "0"
 * Example #4: When I fill in the welcome form with the bank "Everyday account", a balance of "1500" and savings of "500"
 * Example #5: Then I fill in the welcome form with the bank "Everyday account", a balance of "1500" and savings of "500"
 */
When(/^(I |we )*fill in the welcome form with the bank "([^"]*)", a balance of "([^"]*)" and savings of "([^"]*)"$/, async function (pronounCase, bank, balance, savings) {
  const page = this.page;
  if (!/\/new-user/.test(page.url())) await open(this, '/new-user', { tour: false });
  const name = page.locator('#ffInput_bank_name');
  await name.waitFor({ state: 'visible', timeout: budget(this) }).catch((error) => {
    if (!isTimeout(error)) throw error;
    throw friendly({ message: `No welcome form at ${page.url()}.`, hint: 'The welcome form shows only to an account that has no asset account yet (right after the sign-up).' });
  });
  await fillLocator(page, name, bank, 'Bank name');
  await fillLocator(page, page.locator('#bank_balance'), balance, 'Bank balance');
  await fillLocator(page, page.locator('#ffInput_savings_balance'), savings, 'Savings balance');
  if (await page.locator('select[name="language"] option[value="en_US"]').count()) await page.locator('select[name="language"]').selectOption('en_US');
  await clickToPage(this, page.locator('form input[type="submit"][name="submit"]'), 'Submit');
  if (/\/new-user/.test(page.url())) throw friendly({ message: `The welcome form was not taken: ${(await notices(this)).join(' ') || 'the form came back'}.`, hint: 'Give the bank a name and the balances as plain numbers ("1500", "200.50").' });
  await closeTour(this, { wait: true });
});

// ---------------------------------------------------------------------------
// The profile
// ---------------------------------------------------------------------------

/**
 * Assert whether multi-factor authentication is on for the signed-in account,
 * as its profile's multi-factor page says.
 *
 * Example #1: Then multi-factor authentication should be off for my account
 * Example #2: Then multi-factor authentication should be on for my account
 * Example #3: And multi-factor authentication should be off for my account
 * Example #4: But multi-factor authentication should be off for my account
 * Example #5: Then multi-factor authentication should be off for my account
 */
Then(/^multi-factor authentication should be (on|off) for my account$/, async function (state) {
  await open(this, '/mfa/index');
  const text = clean(await this.page.locator('main').innerText());
  const off = /is not enabled for your account/.test(text);
  if ((state === 'off') !== off) throw friendly({ message: `Expected multi-factor authentication to be ${state}, but the page says: "${text.slice(0, 200)}".`, hint: 'The page is the profile\'s "Multi-factor authentication" (/mfa/index).' });
});

/**
 * Open the set-up page of multi-factor authentication from the profile and
 * assert what it offers: the QR code to scan, the secret written out, and the
 * fields for the password and the code. Nothing is saved: multi-factor
 * authentication stays off.
 *
 * Example #1: Then the multi-factor set-up should offer a QR code and a code field
 * Example #2: And the multi-factor set-up should offer a QR code and a code field
 * Example #3: Then the multi-factor set-up should offer a QR code and a code field
 * Example #4: But the multi-factor set-up should offer a QR code and a code field
 * Example #5: Then the multi-factor set-up should offer a QR code and a code field
 */
Then(/^the multi-factor set-up should offer a QR code and a code field$/, async function () {
  const page = this.page;
  await open(this, '/profile');
  const link = page.locator('main').getByRole('link', { name: 'Enable multi-factor authentication' });
  if (await link.count()) {
    await clickToPage(this, link, 'Enable multi-factor authentication');
    const next = page.locator('main a[href*="enableMFA"]');
    if (!/enableMFA/.test(page.url()) && (await next.count())) await clickToPage(this, next.first(), 'Enable multi-factor authentication');
  }
  if (!/enableMFA/.test(page.url())) await open(this, '/mfa/enableMFA');
  const found = await page.evaluate(() => {
    const main = document.querySelector('main') || document.body;
    return {
      qr: main.querySelectorAll('img, svg, canvas').length > 0,
      secret: /use the secret instead: [A-Z2-7]{16,}/.test(main.innerText),
      code: !!main.querySelector('#ffInput_code'),
      password: !!main.querySelector('#ffInput_password'),
    };
  });
  const missing = Object.entries(found).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) throw friendly({ message: `The multi-factor set-up page (${page.url()}) lacks: ${missing.join(', ')}.`, hint: 'The page shows a QR code, the secret, and the fields "Password" and "Code".' });
});
