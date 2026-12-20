Feature: Signing in and out
  As a person who keeps the site's money
  I want to sign in with my email address and leave when I am done
  So that only I see my money

  Scenario: The sign-in form refuses a wrong password
    When I log in with the email "member@example.com" and the password "Not-the-password-123"
    Then the login should be refused with "These credentials do not match our records."
    And I should not be logged in

  Scenario: An account signs in with the form, then logs out
    When I log in as "member" with the login form
    Then I should be logged in as "member"
    When I log out
    Then I should not be logged in
    And I should see the sign-in form

  Scenario: Only the owner reaches the system settings
    Given I am a logged in user with the "member" user
    Then I should be kept out of the system settings
    Given I am a logged in user with the "administrator" user
    Then I should reach the system settings

  Scenario: The site takes no more sign-ups once it has its owner
    Then new sign-ups should be closed

  Scenario: The profile offers multi-factor authentication
    Given I am a logged in user with the "member" user
    Then multi-factor authentication should be off for my account
    And the multi-factor set-up should offer a QR code and a code field
    And multi-factor authentication should be off for my account
