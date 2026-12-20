@first-run
Feature: The first account of a new site
  As the owner of a new site
  I want to sign up its first account and tell it about my bank
  So that the site is mine and ready to keep my money in order

  # Runs once, on a site with no account yet (CI builds it with NO_ACCOUNTS=1).
  # The default run of cucumber.js leaves it out.

  Scenario: The sign-up form refuses a short password and two passwords that differ
    When I try to sign up with the email "someone@example.com" and the passwords "Too-short-1" and "Too-short-1"
    Then the sign-up should be refused with "16 characters or more"
    When I try to sign up with the email "someone@example.com" and the passwords "Long-enough-password-1" and "Long-enough-password-2"
    Then the sign-up should be refused with "The password confirmation does not match."

  Scenario: The owner signs up, fills in the welcome form and closes the door behind
    When I sign up as "administrator" on a new site
    And I fill in the welcome form with the bank "Everyday account", a balance of "1500" and savings of "500"
    Then the site should confirm "Your new accounts have been stored."
    And I should be logged in as "administrator"
    And the asset account "Everyday account" should hold "€1,500.00"
    And the asset account "Everyday account savings account" should hold "€500.00"
    And I should reach the system settings
    And new sign-ups should be closed
