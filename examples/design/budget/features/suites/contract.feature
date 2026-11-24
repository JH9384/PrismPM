Feature: contract

  The budget app's model, in app/src/Contract.lex.tex: a month's budget and its
  expenses in four categories travel in each request, and the model answers the
  totals, what is left, whether the month is over, and the next state.

  @BG-01 @build
  Scenario: The total spent is the sum of the four category totals
    Given the summary the answer is rendered from reports spent
    When prism-code check has Lean's kernel prove Contract.spent_is_sum_of_categories
    Then spent equals food plus home plus travel plus fun, for every ledger

  @BG-02 @build
  Scenario: While the month is within its budget, what is left plus what is spent is the budget
    Given spent is at most the budget
    When prism-code check has Lean's kernel prove Contract.left_is_budget_minus_spent
    Then left plus spent equals the budget, and the month is not over

  @BG-03 @build
  Scenario: The month is over exactly when spent exceeds the budget, and then it is over by spent minus the budget
    Given spent exceeds the budget
    When prism-code check has Lean's kernel prove Contract.over_by_is_spent_minus_budget and Contract.over_exactly_when_spent_exceeds_budget
    Then over plus the budget equals spent, nothing is left, and the over flag is set exactly then

  @BG-04 @build
  Scenario: Adding an expense adds exactly its amount to its category, to spent and to the count
    Given an expense in food, home, travel or fun
    When prism-code check has Lean's kernel prove Contract.add_adds_exactly_its_amount
    Then spent and the category rise by its amount, the count by one, and the budget is untouched

  @BG-05 @build
  Scenario: Removing an expense takes exactly its amount away from spent and one from the count
    Given an expense the ledger holds
    When prism-code check has Lean's kernel prove Contract.remove_takes_exactly_its_amount
    Then spent falls by its amount, the count by one, and the budget is untouched

  @BG-06 @build
  Scenario: A refused request leaves the ledger unchanged
    Given any verdict other than accepted
    When prism-code check has Lean's kernel prove Contract.refused_add_leaves_ledger and Contract.refused_remove_leaves_ledger and Contract.refused_budget_leaves_ledger
    Then adding, removing and setting the budget each leave every field of the ledger as it was

  @BG-07 @build
  Scenario: An accepted expense is a positive number of cents, in a known category, with a short description, in a month with room
    Given an expense the model accepts
    When prism-code check has Lean's kernel prove Contract.accepted_expense_is_well_formed
    Then it is a number above zero, food, home, travel or fun, at most 40 bytes of description, and the month held fewer than 24

  @BG-08 @build
  Scenario: An amount reads as euros: a number with one to six whole digits and at most two decimals
    Given an amount the model reads as a number
    When prism-code check has Lean's kernel prove Contract.amount_reads_as_euros
    Then it has no stray character, no minus sign, one to six whole digits and at most two decimals

  @BG-10 @build @rejects
  Scenario: An expense of zero or less is refused
    Given an amount of zero, or with a minus sign
    When prism-code check has Lean's kernel prove Contract.non_positive_amount_refused
    Then the model answers An expense is more than zero.
    And prism-code build replays a request answered An expense is more than zero.

  @BG-11 @build @rejects
  Scenario: An expense in an unknown category is refused
    Given a category other than food, home, travel or fun
    When prism-code check has Lean's kernel prove Contract.unknown_category_refused
    Then the model answers Unknown category: choose food, home, travel or fun.
    And prism-code build replays a request answered Unknown category: choose food, home, travel or fun.

  @BG-12 @build @rejects
  Scenario: An amount that is not a number of euros is refused
    Given an amount or budget that is not digits with at most two decimals
    When prism-code check has Lean's kernel prove Contract.not_a_number_refused
    Then the model answers Write it in euros, like 12.50.
    And prism-code build replays a request answered Write it in euros, like 12.50.

  @BG-13 @build @rejects
  Scenario: An amount of a million euros or more is refused
    Given an amount or budget with more than six whole digits
    When prism-code check has Lean's kernel prove Contract.too_large_refused
    Then the model answers Keep it under a million euros.
    And prism-code build replays a request answered Keep it under a million euros.

  @BG-14 @build @rejects
  Scenario: A description longer than 40 bytes is refused
    Given a description of more than 40 bytes
    When prism-code check has Lean's kernel prove Contract.long_description_refused
    Then the model answers The description is too long.
    And prism-code build replays a request answered The description is too long.

  @BG-15 @build @rejects
  Scenario: An expense in a month that already holds 24 is refused
    Given a month that holds 24 expenses
    When prism-code check has Lean's kernel prove Contract.full_month_refused
    Then the model answers The month is full: remove an expense first.
    And prism-code build replays a request answered The month is full: remove an expense first.

  @BG-16 @build @rejects
  Scenario: Removing an expense the month does not hold is refused
    Given a position that is zero or past the last expense
    When prism-code check has Lean's kernel prove Contract.remove_only_existing
    Then the model answers No such expense.
    And prism-code build replays a request answered No such expense.

  @BG-17 @build @rejects
  Scenario: A budget of zero or less is refused
    Given a budget of zero, or with a minus sign
    When prism-code check has Lean's kernel prove Contract.non_positive_budget_refused
    Then the model answers A budget is more than zero.
    And prism-code build replays a request answered A budget is more than zero.

  @BG-18 @build @rejects
  Scenario: A request that is not a command and a ledger the model wrote is refused
    Given a request longer than 2048 bytes, an unknown command or a ledger the model did not write
    When prism-code check has Lean's kernel prove Contract.oversized_request_refused
    Then the model answers invalid request
    And prism-code build replays a request answered invalid request
