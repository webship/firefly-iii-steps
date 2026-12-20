Feature: Reports, the export and the way around
  As a person who keeps the site's money
  I want reports of a period and my transactions in a file
  So that I can look back and keep a copy

  Background:
    Given I am a logged in user with the "member" user

  Scenario: The default financial report of this month
    When I run the "Default financial report" for "Everyday account" over this month
    Then the report should have the "Account balances" panel
    And the report should have the "Income vs. expenses" panel
    And the report should have the "Budgets" panel
    And the report should have the "Categories" panel

  Scenario: The audit report of this month
    When I run the "Transaction history overview (audit)" for "Everyday account;Cash wallet" over this month
    Then the page should be titled "Transaction history overview"

  Scenario: The export of all transactions
    When I record a withdrawal "Webship test Exported lunch" of "6.10" from "Cash wallet" to "Webship test Sandwich bar"
    And I export all transactions
    Then the exported file should have the column "description"
    And the exported file should have the column "amount"
    And the exported file should list "Webship test Exported lunch"
    When I delete the transaction "Webship test Exported lunch" for good
    And I delete the expense account "Webship test Sandwich bar" for good
    And I export all transactions
    Then the exported file should not list "Webship test Exported lunch"

  Scenario Outline: The side menu leads to each part of the site
    When I follow "<link>" in the side menu
    Then the page should be titled "<title>"

    Examples:
      | link          | title            |
      | Budgets       | Budgets          |
      | Subscriptions | Subscriptions    |
      | Piggy banks   | Piggy banks      |
      | Reports       | Reports          |
      | Export data   | Export data      |
