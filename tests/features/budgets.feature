Feature: Budgets, categories and tags
  As a person who keeps the site's money
  I want to plan what I may spend and sort what I spent
  So that I see where my money goes

  Background:
    Given I am a logged in user with the "member" user

  Scenario: A budget with an amount planned for this period
    When I create the budget "Webship test Food"
    Then the site should confirm "Stored new budget \"Webship test Food\""
    And the list of budgets should show "Webship test Food"
    When I plan "200" for the budget "Webship test Food" this period
    Then the budget "Webship test Food" should have "€200.00" planned this period
    And the planned total of this period should be "€200.00"
    And the available total of this period should be "€200.00"
    And the spent total of this period should be "€0.00"
    When I delete the budget "Webship test Food" for good
    Then the site should confirm "Deleted budget \"Webship test Food\""
    And the planned total of this period should be "€0.00"

  Scenario: Categories and tags
    When I create the category "Webship test Groceries" with:
      | Notes | Bread, milk and fruit |
    Then the site should confirm "Stored new category \"Webship test Groceries\""
    And the list of categories should show "Webship test Groceries"
    When I create the tag "Webship test Holiday"
    Then the site should confirm "has been created"
    And the list of tags should show "Webship test Holiday"
    When I delete the category "Webship test Groceries" for good
    And I delete the tag "Webship test Holiday" for good
    Then the list of categories should not show "Webship test Groceries"
    And the list of tags should not show "Webship test Holiday"
