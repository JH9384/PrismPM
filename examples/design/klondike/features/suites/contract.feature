Feature: contract

  Klondike solitaire, draw one, in app/src/Contract.lex.tex: deal <seed> answers
  a new table; draw <table> and move <from> <to> <count> <table> answer ok or
  won with the next table, or the refusal. The table travels in every request,
  so the model decides every transition.

  @KL-01 @build
  Scenario: Every seed deals the Klondike layout: 24 cards in the stock, an empty waste and empty foundations, and column k holding k cards with only its top card face up
    Given the Klondike model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.every_seed_deals_the_klondike_layout
    Then for every seed the pile sizes of the deal are 24 in the stock, none in the waste and foundations, and k minus one hidden under one face-up card in column k
    And prism-code build replays deal 0, 1, 2 and 999999999, each answered with its one table

  @KL-02 @build @rejects
  Scenario: A table is played only when it holds each of the 52 cards once, its foundations ascend by suit from the ace, its face-up columns descend in alternating colours and no column hides cards under nothing; any other request, or one longer than 128 bytes, is answered invalid request
    Given the Klondike model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.unsound_table_is_never_played and Contract.refuses_oversized_request
    Then an unsound table is answered invalid request and never played
    And prism-code build replays a card twice, a missing separator, a foundation starting with a two, a six-digit move count, a malformed command and a 129-byte request, each answered invalid request

  @KL-03 @build @rejects
  Scenario: A foundation takes an ace when it is empty, then only the next rank of the same suit, one card at a time
    Given the Klondike model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.foundation_grows_by_suit_and_rank
    Then a foundation only grows by the next rank of its suit
    And prism-code build replays a non-ace sent to an empty foundation, answered with the foundation refusal

  @KL-04 @build @rejects
  Scenario: A column takes a king when it is empty, and otherwise only a card one rank lower in the other colour
    Given the Klondike model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.column_takes_one_lower_in_the_other_colour and Contract.empty_column_takes_only_a_king
    Then a column only takes a card one lower in the other colour, or a king when empty
    And prism-code build replays a card sent to a column that does not take it, answered with the column refusal

  @KL-05 @build @rejects
  Scenario: Only face-up cards move: at least one and no more than the pile shows, a run only from a column, and never from the stock or a column's face-down cards
    Given the Klondike model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.lifts_only_face_up_cards
    Then a move lifts between one card and the face-up cards of its pile
    And prism-code build replays a lift of face-down cards, from an empty waste, from the stock and of zero cards, each answered with the lift refusal

  @KL-06 @build @rejects
  Scenario: Cards land only on a foundation or a column's face-up end, never on the stock, the waste, face-down cards or the pile they came from
    Given the Klondike model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.lands_only_on_a_foundation_or_a_column
    Then no move lands on the stock, the waste or its own pile
    And prism-code build replays moves to the stock, to the waste and to the same pile, each answered with the target refusal

  @KL-07 @build @rejects
  Scenario: Drawing turns the stock's top card onto the waste, an empty stock takes the whole waste back in its order, and a draw is refused exactly when the stock and the waste are both empty
    Given the Klondike model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.draw_turns_the_top_card, Contract.empty_stock_takes_the_waste_back and Contract.draw_refused_exactly_when_stock_and_waste_are_empty
    Then a draw moves one card from the stock to the waste, or recycles the waste when the stock is empty
    And prism-code build replays a draw, a recycle and a draw with both empty, answered with the empty refusal

  @KL-08 @build
  Scenario: A refused move leaves the table exactly as it was; a played move gives the moved table, counts one move and turns up the card it exposes
    Given the Klondike model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.refusal_keeps_the_table, Contract.legal_move_gives_the_next_table, Contract.legal_move_counts_one and Contract.exposed_card_turns_face_up
    Then every refusal keeps the table, and every played move counts one and turns the exposed card
    And prism-code build replays moves between columns, runs, waste and foundations, each answered with the next table

  @KL-09 @build
  Scenario: The game is won exactly when the four foundations hold all 52 cards, thirteen each
    Given the Klondike model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.won_exactly_when_the_foundations_hold_every_card
    Then the answer says won exactly when every foundation holds thirteen cards
    And prism-code build replays the last king going home, answered won
