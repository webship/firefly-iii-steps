Feature: Accounts
  As a person who keeps the site's money
  I want asset, expense and revenue accounts
  So that each amount has a place it comes from and a place it goes to

  Background:
    Given I am a logged in user with the "member" user

  Scenario: An asset account with an opening balance
    When I create the asset account "Webship test Travel fund" with:
      | Opening balance      | 250        |
      | Opening balance date | 2026-01-01 |
    Then the site should confirm "Webship test Travel fund"
    And the list of asset accounts should show "Webship test Travel fund"
    And the asset account "Webship test Travel fund" should hold "€250.00"
    When I delete the asset account "Webship test Travel fund" for good
    Then the site should confirm "Successfully deleted asset account"
    And the list of asset accounts should not show "Webship test Travel fund"

  Scenario: An opening balance needs its date
    When I try to create the asset account "Webship test No date" with:
      | Opening balance | 250 |
    Then the form should be refused with "The opening balance date field is required when opening balance is present."
    And the list of asset accounts should not show "Webship test No date"

  Scenario: Expense and revenue accounts
    When I create the expense account "Webship test Corner shop"
    Then the list of expense accounts should show "Webship test Corner shop"
    When I create the revenue account "Webship test Employer" with:
      | Notes | A made-up employer |
    Then the list of revenue accounts should show "Webship test Employer"
    When I delete the expense account "Webship test Corner shop" for good
    And I delete the revenue account "Webship test Employer" for good
    Then the list of expense accounts should not show "Webship test Corner shop"
    And the list of revenue accounts should not show "Webship test Employer"

  Scenario: The starting accounts on the dashboard
    Then the dashboard should show the "Everyday account" box
    And the dashboard should show the "Expense accounts" box
    And the asset account "Cash wallet" should hold "€0.00"
