Feature: contract

  The sales dashboard's model, in app/src/Contract.lex.tex: the monthly target and the deals of a pipeline travel in
  each request, and the model answers the open pipeline, the won revenue, the win rate, the count and value in each
  stage, whether the target is met, how each figure changed, and the next state.

  @SD-01 @build
  Scenario: The open pipeline is the sum of the lead, qualified and proposal values, and the revenue is the won value
    Given the figures the answer is written from
    When prism-code check has Lean's kernel prove Contract.pipeline_is_sum_of_open_stages
    Then pipeline equals the three open stage values added together, and revenue equals the won value, for every ledger

  @SD-02 @build
  Scenario: The deal count is the sum of the five stage counts: it starts so, and adding a deal, moving one and setting the target keep it so
    Given a ledger whose count is the sum of its stage counts
    When prism-code check has Lean's kernel prove Contract.empty_pipeline_counts_nothing and Contract.add_keeps_count and Contract.advance_keeps_count and Contract.advance_keeps_worth and Contract.loss_keeps_count and Contract.loss_keeps_worth and Contract.target_keeps_count
    Then the count is still that sum after each change; a move keeps the total value, and an add raises it by the deal's value

  @SD-03 @build
  Scenario: A new deal joins the pipeline as a lead: the pipeline rises by exactly its value, and revenue and the target do not change
    Given a deal added to any ledger
    When prism-code check has Lean's kernel prove Contract.new_deal_joins_the_pipeline
    Then the pipeline rises by its value, the lead count by one, and revenue and the target are untouched

  @SD-04 @build
  Scenario: Advancing an open deal one stage leaves the pipeline and the revenue unchanged
    Given a lead or a qualified deal moved one stage on
    When prism-code check has Lean's kernel prove Contract.advance_keeps_pipeline
    Then the pipeline and the revenue are what they were

  @SD-05 @build
  Scenario: Winning a deal moves exactly its value out of the pipeline and into revenue
    Given a proposal moved to won
    When prism-code check has Lean's kernel prove Contract.win_moves_value_to_revenue
    Then the pipeline falls by its value, revenue rises by its value, and the won count by one

  @SD-06 @build
  Scenario: Losing a deal takes exactly its value out of the pipeline and leaves revenue unchanged
    Given an open deal moved to lost
    When prism-code check has Lean's kernel prove Contract.loss_leaves_revenue
    Then the pipeline falls by its value, the lost count rises by one, and revenue is untouched

  @SD-07 @build
  Scenario: Won revenue never falls, and it grows only when a proposal is won: no add, no target and no other move changes it
    Given any move, judged by the model, and any add or target
    When prism-code check has Lean's kernel prove Contract.revenue_grows_only_on_a_win and Contract.add_leaves_revenue and Contract.target_leaves_revenue
    Then revenue after is at least revenue before, and is greater only for an accepted move of a proposal to won

  @SD-08 @build
  Scenario: A refused request leaves the ledger unchanged
    Given any verdict other than accepted, and whatever change the request asked for: an add, a move or a target
    When prism-code check has Lean's kernel prove Contract.refused_add_leaves_ledger and Contract.refused_change_leaves_ledger and Contract.refused_target_leaves_ledger
    Then every field of the ledger is what it was

  @SD-09 @build
  Scenario: The win rate is a whole percentage from 0 to 100: 0 when no deal is closed, 100 when every closed deal is won, 0 when none is
    Given any number of won and lost deals
    When prism-code check has Lean's kernel prove Contract.win_rate_at_most_100 and Contract.win_rate_without_closed_deals and Contract.win_rate_all_won and Contract.win_rate_none_won
    Then the rate is at most 100, and is 0, 100 and 0 in the three named cases

  @SD-10 @build
  Scenario: The target is met exactly when revenue reaches it, and the gap is the target less the revenue, or nothing once it is met
    Given any ledger
    When prism-code check has Lean's kernel prove Contract.target_met_exactly and Contract.gap_is_target_minus_revenue
    Then met is set exactly when the target is at most revenue; short, the gap plus revenue is the target; met, the gap is 0

  @SD-11 @build
  Scenario: The change reported beside a figure is exact: up or down by the difference from the state the request carried, or flat when equal
    Given a figure before and after a request
    When prism-code check has Lean's kernel prove Contract.change_is_exact
    Then up means before plus the change is after, down means after plus the change is before, and flat means equal

  @SD-12 @build
  Scenario: An accepted deal has a whole value above zero and under a billion, a known owner and a name of 1 to 24 bytes, and so has every deal line the model reads
    Given an add the model accepted, or a deal line it read as valid
    When prism-code check has Lean's kernel prove Contract.accepted_deal_is_well_formed and Contract.value_reads_as_whole_number and Contract.stored_deal_is_well_formed
    Then the value is a positive whole number of at most nine digits, the owner is one of the four, the name is 1 to 24 bytes, and the pipeline held fewer than 24

  @SD-13 @build
  Scenario: A move is accepted exactly when the deal exists, is open, and goes one stage on or to lost
    Given any deal number, stage and target stage
    When prism-code check has Lean's kernel prove Contract.accepted_move_is_legal and Contract.legal_move_is_accepted
    Then the move is accepted exactly for an existing open deal moved one stage forward or to lost

  @SD-14 @build
  Scenario: A filter shows a deal exactly when its stage and its owner are the ones asked for, or all were asked for, and counts only those
    Given a stage or all, and an owner or all
    When prism-code check has Lean's kernel prove Contract.filter_matches_exactly and Contract.tally_counts_only_matches
    Then a deal of another stage or owner never matches, all with all matches every deal, and the count and value rise only for a match

  @SD-20 @build @rejects
  Scenario: A deal whose value is zero or negative is refused
    Given a request such as add ana 0 Zero
    When prism-code check has Lean's kernel prove Contract.non_positive_value_refused
    Then the model answers "A deal is worth more than zero." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-21 @build @rejects
  Scenario: A value or target that is not a whole number is refused
    Given a request such as add ana 12.5 Decimal
    When prism-code check has Lean's kernel prove Contract.not_a_number_refused
    Then the model answers "Write a whole number, like 12000." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-22 @build @rejects
  Scenario: A value or target of ten digits or more is refused
    Given a request such as add ana 1000000000 Billion
    When prism-code check has Lean's kernel prove Contract.too_large_refused
    Then the model answers "Keep it under a billion." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-23 @build @rejects
  Scenario: A deal or a filter naming an owner outside the four is refused
    Given a request such as add zed 100 Stranger
    When prism-code check has Lean's kernel prove Contract.unknown_owner_refused
    Then the model answers "Unknown owner: choose ana, ben, cleo or dev." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-24 @build @rejects
  Scenario: A deal with no name is refused
    Given a request such as add ana 100
    When prism-code check has Lean's kernel prove Contract.nameless_deal_refused
    Then the model answers "A deal needs a name." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-25 @build @rejects
  Scenario: A deal whose name is over 24 bytes is refused
    Given a request such as add ana 100 NNNNNNNNNNNNNNNNNNNNNNNNN
    When prism-code check has Lean's kernel prove Contract.long_name_refused
    Then the model answers "The name is too long: keep it to 24 bytes." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-26 @build @rejects
  Scenario: A twenty-fifth deal is refused
    Given a request such as add ana 100 One more, with 24 deals
    When prism-code check has Lean's kernel prove Contract.full_pipeline_refused
    Then the model answers "The pipeline is full: it holds 24 deals." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-27 @build @rejects
  Scenario: A move of a deal number the pipeline does not hold is refused
    Given a request such as move 5 lost, with 4 deals
    When prism-code check has Lean's kernel prove Contract.missing_deal_refused
    Then the model answers "No such deal." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-28 @build @rejects
  Scenario: A move or a filter naming a stage outside the five is refused
    Given a request such as move 1 closed
    When prism-code check has Lean's kernel prove Contract.unknown_stage_refused
    Then the model answers "Unknown stage: choose lead, qualified, proposal, won or lost." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-29 @build @rejects
  Scenario: A won deal is closed: every move out of won is refused
    Given a request such as move 3 lost, deal 3 won
    When prism-code check has Lean's kernel prove Contract.won_deal_stays_won
    Then the model answers "A won deal is closed: it cannot move." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-30 @build @rejects
  Scenario: A lost deal is closed: every move out of lost is refused
    Given a request such as move 4 lead, deal 4 lost
    When prism-code check has Lean's kernel prove Contract.lost_deal_stays_lost
    Then the model answers "A lost deal is closed: it cannot move." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-31 @build @rejects
  Scenario: A move to the stage the deal is already at is refused
    Given a request such as move 1 lead, deal 1 a lead
    When prism-code check has Lean's kernel prove Contract.same_stage_refused
    Then the model answers "The deal is already at that stage." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-32 @build @rejects
  Scenario: A move back to an earlier stage is refused
    Given a request such as move 2 qualified, deal 2 a proposal
    When prism-code check has Lean's kernel prove Contract.backward_move_refused
    Then the model answers "A deal does not move back a stage." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-33 @build @rejects
  Scenario: A move that skips a stage is refused
    Given a request such as move 1 won, deal 1 a lead
    When prism-code check has Lean's kernel prove Contract.skipped_stage_refused
    Then the model answers "A deal moves one stage at a time." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-34 @build @rejects
  Scenario: A target of zero or less is refused, and an accepted target is a whole number above zero
    Given a request such as target 0
    When prism-code check has Lean's kernel prove Contract.non_positive_target_refused
    Then the model answers "A target is more than zero." and the state is unchanged
    And prism-code build replays a vector answered with exactly those words

  @SD-35 @build @rejects
  Scenario: A request over 2,048 bytes is refused, as is a command the model does not read or a state it did not write
    Given a request such as a request of 2,049 bytes
    When prism-code check has Lean's kernel prove Contract.oversized_request_refused
    Then the model answers "invalid request" and the state is unchanged
    And prism-code build replays a vector answered with exactly those words
