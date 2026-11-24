Feature: chess

  The application plays chess by the full rules from a position the page holds.
  A position is the board, rank 8 first, the side to move, the castling rights
  and the en passant file, like
  rnbqkbnr/pppppppp/......../......../......../......../PPPPPPPP/RNBQKBNR w KQkq -
  A request is new, a position and a square (its legal moves), or a position and
  a move like e2e4 or e7e8q. A move is answered with the next position, its
  status (play, check, mate or stalemate) and the piece it took, or with the
  refusal. Draws by repetition, by the fifty-move rule and by insufficient
  material are not modeled.

  @CH-01 @build @rejects
  Scenario: A move is played only when it obeys every movement rule
    Given the chess model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.legal_applies_every_rule, Contract.stays_on_board, Contract.never_stands_still, Contract.moves_only_own_piece, Contract.never_captures_own_piece and Contract.obeys_piece_rule
    Then legal is exactly the conjunction of those rules
    And prism-code build replays e2e5, e7e5, a1a3 and a blocked castle from the start, each answered illegal move

  @CH-02 @build
  Scenario: The king's step never reaches a square more than one rank or one file away
    Given the chess model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.king_moves_one_square
    Then kingShape is false for every target farther than one rank or one file

  @CH-03 @build
  Scenario: After each played move the turn passes to the other side
    Given the chess model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.turn_passes
    Then the turn after white is black and the turn after black is white
    And prism-code build replays moves answered with b and with w

  @CH-04 @build @rejects
  Scenario: A request longer than 1024 bytes is never accepted
    Given the chess model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.refuses_oversized_request
    Then accepts is false for every length over 1024
    And prism-code build replays a request of 1025 bytes, an empty request, a malformed position, a square off the board and an unknown promotion, each answered invalid request

  @CH-05 @build @rejects
  Scenario: A move that would leave the mover's own king attacked is never played
    Given the chess model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.never_exposes_king
    Then legalWith is false whenever the king is exposed
    And prism-code build replays a pinned bishop's move answered leaves king in check, and its square listing no move

  @CH-06 @build
  Scenario: A king castles only when every condition of castling holds
    Given the chess model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.castles_only_with_right, Contract.castles_only_with_rook, Contract.castles_only_across_empty_squares, Contract.never_castles_out_of_check and Contract.never_castles_through_attack
    Then castleWith is false when any one of them fails
    And prism-code build replays both castles, a castle through an attacked square and a castle out of check

  @CH-07 @build
  Scenario: A pawn takes en passant only as the position allows
    Given the chess model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.en_passant_only_on_named_file, Contract.en_passant_only_to_landing_rank and Contract.en_passant_takes_only_enemy_pawn
    Then enPassantWith is false when any one of them fails
    And prism-code build replays a capture en passant that removes the passed pawn, and the same move refused when the position names no file

  @CH-08 @build
  Scenario: A pawn reaching the last rank becomes the piece the move names
    Given the chess model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.promotes_when_required, Contract.promotes_to_four_pieces, Contract.promotes_only_on_last_rank and Contract.promoted_piece_is_own
    Then a promotion names a knight, bishop, rook or queen of the mover's side, and only a pawn on the last rank names one
    And prism-code build replays promotions to a queen and to a knight, the four choices listed, and a promotion without a choice refused

  @CH-09 @build
  Scenario: Mate and stalemate are reported only when they hold
    Given the chess model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.mate_only_in_check_without_moves, Contract.stalemate_only_without_check_or_moves and Contract.check_is_always_reported
    Then statusOf names mate, stalemate, check and play exactly by check and mobility
    And prism-code build replays fool's mate, scholar's mate, a back-rank mate, a stalemate and a check

  @CH-10 @build
  Scenario: The moves listed for a square are judged by the rule a move must meet
    Given the chess model in app/src/Contract.lex.tex
    When prism-code check has Lean's kernel prove Contract.listed_moves_are_legal
    Then listed is legal
    And prism-code build replays the moves listed for a pawn, a knight, a castling king, a pawn that can take en passant and a pawn that promotes
