Feature: Subscriptions and piggy banks
  As a person who keeps the site's money
  I want to know the bills that come back and save up for what I want
  So that nothing surprises me

  Background:
    Given I am a logged in user with the "member" user

  Scenario: A monthly subscription
    When I create the subscription "Webship test Gym" with:
      | Minimum amount | 25      |
      | Maximum amount | 30      |
      | Repeats        | monthly |
    Then the site should confirm "Stored new subscription \"Webship test Gym\""
    And the list of subscriptions should show "Webship test Gym"
    When I delete the subscription "Webship test Gym" for good
    Then the list of subscriptions should not show "Webship test Gym"

  Scenario: A piggy bank filled from an account
    When I create the piggy bank "Webship test Holiday" with:
      | Target amount      | 300              |
      | Save on account(s) | Everyday account |
    Then the list of piggy banks should show "Webship test Holiday"
    And the piggy bank "Webship test Holiday" should have "€0.00" saved
    When I put "50" into the piggy bank "Webship test Holiday"
    Then the site should confirm "Added €50.00"
    And the piggy bank "Webship test Holiday" should have "€50.00" saved
    When I delete the piggy bank "Webship test Holiday" for good
    Then the list of piggy banks should not show "Webship test Holiday"
