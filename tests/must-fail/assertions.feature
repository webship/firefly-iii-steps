@must-fail
Feature: Assertions that must fail
  Each scenario asserts what the test site is not, at its last step. tests/check-must-fail.js runs them and checks that
  each one fails with the message of its description and a hint, so that a step that would pass anywhere is caught.
  They only read the site.

  Scenario: An account is not another
    Fails with: Expected "administrator@example.com" (administrator) to be signed in, but the profile page names "member@example.com".
    Given I am a logged in user with the "member" user
    Then I should be logged in as "administrator"

  Scenario: A signed-in account is logged in
    Fails with: Expected nobody to be signed in, but the profile page names "member@example.com".
    Given I am a logged in user with the "member" user
    Then I should not be logged in

  Scenario: A wrong password is not refused with another message
    Fails with: Expected the sign-in page to refuse the login with "Your account is blocked", found "These credentials do not match our records."
    When I log in with the email "member@example.com" and the password "Not-the-password-123"
    Then the login should be refused with "Your account is blocked"

  Scenario: An account without the owner's role does not reach the system settings
    Fails with: Expected the system settings, but the site showed
    Given I am a logged in user with the "member" user
    Then I should reach the system settings

  Scenario: The owner is not kept out of the system settings
    Fails with: Expected the site to keep this account out of the system settings, but it showed them.
    Given I am a logged in user with the "administrator" user
    Then I should be kept out of the system settings

  Scenario: Sign-ups are not open on a site with its owner
    Fails with: Expected the sign-up form, but the page shows
    Then new sign-ups should not be closed

  Scenario: Multi-factor authentication is not on
    Fails with: Expected multi-factor authentication to be on, but the page says
    Given I am a logged in user with the "member" user
    Then multi-factor authentication should be on for my account

  Scenario: The everyday account does not hold another amount
    Fails with: Expected the asset account "Everyday account" to hold "€9,999.00"; its row reads
    Given I am a logged in user with the "member" user
    Then the asset account "Everyday account" should hold "€9,999.00"

  Scenario: An account that does not exist is not in the list
    Fails with: Expected the list of asset accounts (https://fireflysteps.ddev.site/accounts/asset) to show "Webship test Nowhere"
    Given I am a logged in user with the "member" user
    Then the list of asset accounts should show "Webship test Nowhere"

  Scenario: The starting account is in the list
    Fails with: Expected the list of asset accounts (https://fireflysteps.ddev.site/accounts/asset) not to show "Cash wallet", but it does.
    Given I am a logged in user with the "member" user
    Then the list of asset accounts should not show "Cash wallet"

  Scenario: A record that does not exist cannot be deleted
    Fails with: The signed-in account has no budget "Webship test Nowhere". It has: (none).
    Given I am a logged in user with the "member" user
    When I delete the budget "Webship test Nowhere" for good

  Scenario: A transaction that does not exist has no page
    Fails with: The signed-in account has no transaction "Webship test Nowhere".
    Given I am a logged in user with the "member" user
    Then the transaction "Webship test Nowhere" should have 1 part

  Scenario: The withdrawals of this period do not list what was never recorded
    Fails with: Expected the withdrawals of this period (https://fireflysteps.ddev.site/transactions/withdrawal) to list "Webship test Nowhere"
    Given I am a logged in user with the "member" user
    Then the withdrawals of this period should list "Webship test Nowhere"

  Scenario: The period's totals are not something else
    Fails with: Expected the planned total of this period to be "€123.00"; the budgets page shows "€0.00".
    Given I am a logged in user with the "member" user
    Then the planned total of this period should be "€123.00"

  Scenario: A budget that does not exist has no planned amount
    Fails with: The budgets page has no budget "Webship test Nowhere".
    Given I am a logged in user with the "member" user
    Then the budget "Webship test Nowhere" should have "€1.00" planned this period

  Scenario: A piggy bank that does not exist takes no money
    Fails with: The signed-in account has no piggy bank "Webship test Nowhere".
    Given I am a logged in user with the "member" user
    When I put "1" into the piggy bank "Webship test Nowhere"

  Scenario: A report has no panel it does not draw
    Fails with: has no "Webship test panel" panel.
    Given I am a logged in user with the "member" user
    When I run the "Default financial report" for "Everyday account" over this month
    Then the report should have the "Webship test panel" panel

  Scenario: The dashboard has no box it does not draw
    Fails with: The dashboard has no "Webship test box" box.
    Given I am a logged in user with the "member" user
    Then the dashboard should show the "Webship test box" box

  Scenario: The side menu has no link it does not offer
    Fails with: The side menu has no "Webship test link".
    Given I am a logged in user with the "member" user
    When I follow "Webship test link" in the side menu

  Scenario: The export has no column it does not write
    Fails with: has no column "Webship test column".
    Given I am a logged in user with the "member" user
    When I export all transactions
    Then the exported file should have the column "Webship test column"

  Scenario: No confirmation without an action
    Fails with: Expected the site to confirm "Webship test nothing"
    Given I am a logged in user with the "member" user
    Then the site should confirm "Webship test nothing"

  Scenario: The page is not titled otherwise
    Fails with: Expected the page to be titled "Webship test title…"
    Given I am a logged in user with the "member" user
    When I follow "Budgets" in the side menu
    Then the page should be titled "Webship test title"

  Scenario: No form refusal without a form sent
    Fails with: Expected the form to be refused with "required", found no refusal
    Then the form should be refused with "required"

  Scenario: No sign-up refusal without a sign-up sent
    Fails with: Expected the sign-up to be refused with "16 characters", found no refusal
    Then the sign-up should be refused with "16 characters"
