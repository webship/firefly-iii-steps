Feature: Transactions
  As a person who keeps the site's money
  I want to record what I spend, what I earn and what I move between my accounts
  So that each account holds what my bank says

  Background:
    Given I am a logged in user with the "member" user

  Scenario: A withdrawal, a deposit and a transfer
    When I record a withdrawal "Webship test Lunch" of "12.50" from "Everyday account" to "Webship test Corner shop"
    Then the site should confirm "Successfully created new transaction"
    And the transaction "Webship test Lunch" should move "€12.50" from "Everyday account" to "Webship test Corner shop"
    And the withdrawals of this period should list "Webship test Lunch"
    When I record a deposit "Webship test Salary" of "1000" from "Webship test Employer" to "Everyday account"
    Then the transaction "Webship test Salary" should move "€1,000.00" from "Webship test Employer" to "Everyday account"
    And the deposits of this period should list "Webship test Salary"
    When I record a transfer "Webship test Saving up" of "100" from "Everyday account" to "Everyday account savings account"
    Then the transaction "Webship test Saving up" should move "€100.00" from "Everyday account" to "Everyday account savings account"
    And the transfers of this period should list "Webship test Saving up"
    And the asset account "Everyday account" should hold "€2,387.50"
    When I delete the transaction "Webship test Lunch" for good
    And I delete the transaction "Webship test Salary" for good
    And I delete the transaction "Webship test Saving up" for good
    And I delete the expense account "Webship test Corner shop" for good
    And I delete the revenue account "Webship test Employer" for good
    Then the withdrawals of this period should not list "Webship test Lunch"
    And the asset account "Everyday account" should hold "€1,500.00"

  Scenario: A split withdrawal
    When I record a split withdrawal "Webship test Weekly shop" from "Everyday account" with these parts:
      | description        | amount | to                  |
      | Webship test Bread | 3.20   | Webship test Bakery |
      | Webship test Milk  | 1.80   | Webship test Dairy  |
    Then the transaction "Webship test Weekly shop" should have 2 parts
    And the transaction "Webship test Bread" should move "€3.20" from "Everyday account" to "Webship test Bakery"
    And the transaction "Webship test Milk" should move "€1.80" from "Everyday account" to "Webship test Dairy"
    When I delete the transaction "Webship test Weekly shop" for good
    And I delete the expense account "Webship test Bakery" for good
    And I delete the expense account "Webship test Dairy" for good
    Then the withdrawals of this period should not list "Webship test Bread"
