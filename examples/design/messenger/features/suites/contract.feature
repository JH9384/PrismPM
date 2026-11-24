Feature: contract

  The messenger's model, in app/src/Contract.lex.tex: three conversations whose
  state travels in each request (the open one, and for each its unread count,
  its last message id and the id its demo contact is due to reach), answered
  with the next state and at most one message, or a refusal by name.

  @MS-01 @build
  Scenario: Opening a conversation marks it read: its unread count becomes zero and its messages stay as they were
    Given the messenger model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.opening_marks_read
    Then an opened conversation has no unread message and the same last message id and due id
    And prism-code build replays open on a conversation with two unread messages, answered with its unread count zero

  @MS-02 @build
  Scenario: A sent message is appended once, with the id after the conversation's last, and a refused send changes nothing
    Given the messenger model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.sent_message_is_appended_once and Contract.refused_send_changes_nothing
    Then an accepted send raises the conversation's last message id by exactly one and keeps its unread count
    And a refused send leaves the conversation exactly as it was

  @MS-03 @build @rejects
  Scenario: The messenger refuses an empty or whitespace-only message with empty message
    Given the messenger model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.empty_is_refused
    Then a send of no text, or of only spaces, tabs and line breaks, is answered empty message
    And prism-code build replays three such sends, each answered empty message

  @MS-04 @build @rejects
  Scenario: The messenger refuses a message longer than 280 bytes with message too long, and accepts only a message within the bounds
    Given the messenger model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.too_long_is_refused and Contract.accepted_send_is_valid
    Then a send of more than 280 bytes that is not blank is answered message too long
    And prism-code build replays a message of 280 bytes, accepted, and one of 281 bytes, answered message too long

  @MS-05 @build @rejects
  Scenario: The messenger refuses a send to a conversation that would pass 99 messages with conversation full
    Given the messenger model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.full_is_refused
    Then a send to a conversation whose last message id is 98 or more is answered conversation full
    And prism-code build replays a send at 97, accepted with its reply due at 99, and sends at 98, each answered conversation full

  @MS-06 @build
  Scenario: Every reply is the model's: a demo contact's reply is appended after the conversation's last message, and a reply into the open conversation leaves it read
    Given the messenger model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.reply_follows_every_message and Contract.reply_to_open_stays_read
    Then a poll that delivers a reply raises the last message id by exactly one
    And a reply delivered into the open conversation does not make it unread, while one into another conversation counts as unread

  @MS-07 @build
  Scenario: Every state the messenger answers keeps each unread count within the conversation's messages and at most 9, and each conversation within 99 messages
    Given the messenger model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.initial_state_is_valid, Contract.send_keeps_invariant, Contract.reply_keeps_invariant and Contract.open_keeps_invariant
    Then the first state holds the invariant, and send, poll and open each keep it
    And prism-code build replays a tenth unread reply, answered with the unread count still 9

  @MS-08 @build @rejects
  Scenario: The messenger refuses a request it cannot read, or one longer than 1024 bytes, with invalid request
    Given the messenger model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.refuses_oversized_request
    Then no request longer than 1024 bytes is accepted
    And prism-code build replays unknown verbs, malformed and inconsistent states and a conversation that does not exist, each answered invalid request
