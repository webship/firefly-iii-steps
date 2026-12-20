Feature: Rules and recurring transactions
  As a person who keeps the site's money
  I want the site to sort new transactions and to make the ones that come back
  So that I type less

  Background:
    Given I am a logged in user with the "member" user

  Scenario: A rule sets the category of a new transaction
    When I create the rule group "Webship test Sorting"
    Then the list of rule groups should show "Webship test Sorting"
    When I create the rule "Webship test Lunch rule" in the rule group "Webship test Sorting" that sets the category "Webship test Eating out" when the description contains "lunch"
    Then the rule "Webship test Lunch rule" should set the category "Webship test Eating out" when the description contains "lunch"
    When I record a withdrawal "Webship test lunch at work" of "8.40" from "Everyday account" to "Webship test Canteen"
    Then the transaction "Webship test lunch at work" should be in the category "Webship test Eating out"
    When I record a withdrawal "Webship test Bus ticket" of "2.80" from "Cash wallet" to "Webship test City buses"
    Then the transaction "Webship test Bus ticket" should not be in the category "Webship test Eating out"
    When I delete the transaction "Webship test lunch at work" for good
    And I delete the transaction "Webship test Bus ticket" for good
    And I delete the expense account "Webship test Canteen" for good
    And I delete the expense account "Webship test City buses" for good
    And I delete the category "Webship test Eating out" for good
    And I delete the rule "Webship test Lunch rule" for good
    And I delete the rule group "Webship test Sorting" for good
    Then the list of rule groups should not show "Webship test Sorting"

  Scenario: A recurring withdrawal every month
    When I create the expense account "Webship test Streaming"
    And I schedule the recurring withdrawal "Webship test Streaming plan" of "9.99" from "Everyday account" to "Webship test Streaming" every month
    Then the site should confirm "stored successfully"
    And the list of recurring transactions should show "Webship test Streaming plan"
    And the recurring transaction "Webship test Streaming plan" should repeat "Every month on the"
    When I delete the recurring transaction "Webship test Streaming plan" for good
    And I delete the expense account "Webship test Streaming" for good
    Then the list of recurring transactions should not show "Webship test Streaming plan"
