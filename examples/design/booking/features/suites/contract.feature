Feature: contract

  The model of the booking app, in app/src/Contract.lex.tex: the bookings of a salon for one week travel in
  each request, and the model lists the free times, books one, cancels one, and answers the next bookings.

  @BK-01 @build
  Scenario: No two bookings of one stylist share a half-hour: bookings kept in order share none, the order carries along the whole book, and an accepted booking is in order with every line it was checked against
    Given two bookings kept in order of stylist, day and time, each ending before the next begins
    When prism-code check has the kernel of Lean prove Contract.ordered_bookings_share_no_slot and Contract.order_is_transitive and Contract.accepted_booking_is_ordered and Contract.clash_count_never_forgets
    Then no half-hour of any stylist on any day is in both, and a booking that clashes with no line is before or after each one

  @BK-02 @build
  Scenario: A state is accepted only when every line is a booking the model would accept and follows the line before it
    Given the bookings sent with a request
    When prism-code check has the kernel of Lean prove Contract.checked_line_follows_the_last and Contract.checked_line_becomes_the_last and Contract.state_line_is_a_valid_booking
    Then a line counts as valid only after a valid line it follows, and it is a known service and stylist inside opening hours with a name

  @BK-03 @build
  Scenario: An accepted booking is for a known service and stylist, on an open day, inside opening hours, ending by closing, clashing with nothing, in a book with room, under a name of 1 to 24 bytes
    Given a booking the model accepts
    When prism-code check has the kernel of Lean prove Contract.accepted_booking_is_well_formed and Contract.every_service_takes_time and Contract.hours_are_within_the_day and Contract.clock_time_is_a_half_hour
    Then every condition holds, each service takes 1 to 4 half-hours, and each day opens and closes within the day

  @BK-04 @build
  Scenario: A free time listed is one that books, and a time that books is listed
    Given a time the model lists as free for a service, a stylist and a day
    When prism-code check has the kernel of Lean prove Contract.listed_time_books
    Then booking it under a name of 1 to 24 bytes is accepted, and every time that would be accepted is listed

  @BK-05 @build
  Scenario: A refused request leaves the bookings unchanged
    Given any verdict other than accepted
    When prism-code check has the kernel of Lean prove Contract.refused_book_leaves_bookings and Contract.refused_cancel_leaves_bookings
    Then the count of bookings and the half-hours booked are what they were

  @BK-06 @build
  Scenario: A booking adds exactly its half-hours, and a cancel frees exactly its half-hours: every time inside it is in order with its neighbours again
    Given an accepted booking, or a cancelled one between its neighbours
    When prism-code check has the kernel of Lean prove Contract.book_adds_exactly_its_slots and Contract.cancel_frees_exactly_its_slots and Contract.cancelled_slots_are_free_again
    Then the count moves by one and the half-hours booked by exactly its length, and a time inside the cancelled booking clashes with neither neighbour

  @BK-10 @build @rejects
  Scenario: A service the salon does not offer is refused
    Given a service that is not cut, colour, blowdry or restyle
    When prism-code check has the kernel of Lean prove Contract.unknown_service_refused
    Then the model answers Unknown service.

  @BK-11 @build @rejects
  Scenario: A stylist the salon does not have is refused
    Given a stylist who is not ada, noor or theo
    When prism-code check has the kernel of Lean prove Contract.unknown_stylist_refused
    Then the model answers Unknown stylist.

  @BK-12 @build @rejects
  Scenario: A booking on the day the salon is closed is refused
    Given a booking on Sunday
    When prism-code check has the kernel of Lean prove Contract.closed_day_refused
    Then the model answers The salon is closed that day.

  @BK-13 @build @rejects
  Scenario: A time before opening or at or after closing is refused
    Given a start before the day opens, or at or after it closes
    When prism-code check has the kernel of Lean prove Contract.outside_hours_refused
    Then the model answers That time is outside opening hours.

  @BK-14 @build @rejects
  Scenario: A service that would run past closing is refused
    Given a start inside opening hours whose service ends after closing
    When prism-code check has the kernel of Lean prove Contract.past_closing_refused
    Then the model answers That service would run past closing.

  @BK-15 @build @rejects
  Scenario: A time the stylist is already booked for, in any of its half-hours, is refused, and only then
    Given a booking that shares a half-hour with one the stylist already has
    When prism-code check has the kernel of Lean prove Contract.taken_time_refused and Contract.taken_only_when_a_slot_is_shared
    Then the model answers That stylist is already booked then., and a clash is always a shared half-hour

  @BK-16 @build @rejects
  Scenario: A booking with no name is refused
    Given a time that is free and no name
    When prism-code check has the kernel of Lean prove Contract.missing_name_refused
    Then the model answers A booking needs a name.

  @BK-17 @build @rejects
  Scenario: A name of more than 24 bytes is refused
    Given a time that is free and a name of 25 bytes or more
    When prism-code check has the kernel of Lean prove Contract.long_name_refused
    Then the model answers The name is too long.

  @BK-18 @build @rejects
  Scenario: A booking into a book that holds 48 is refused
    Given a book that holds 48 bookings
    When prism-code check has the kernel of Lean prove Contract.full_book_refused
    Then the model answers The book is full: cancel a booking first.

  @BK-19 @build @rejects
  Scenario: Cancelling a booking the book does not hold is refused
    Given a number that is zero or more than the bookings held
    When prism-code check has the kernel of Lean prove Contract.cancel_only_existing
    Then the model answers No such booking., and a number from 1 to the count is accepted

  @BK-20 @build @rejects
  Scenario: A day that is not one of the week is refused
    Given a day that is not mon, tue, wed, thu, fri, sat or sun
    When prism-code check has the kernel of Lean prove Contract.unknown_day_refused
    Then the model answers Unknown day.

  @BK-21 @build @rejects
  Scenario: A time that is not a half-hour of the day, written HH:MM, is refused
    Given a time, on a day the salon is open, that is not two digits, a colon and 00 or 30, or is past 23:30
    When prism-code check has the kernel of Lean prove Contract.malformed_time_refused
    Then the model answers Choose a time on the half-hour, like 10:30.

  @BK-22 @build @rejects
  Scenario: A request that is too long, or is not a command and bookings the model wrote, is refused
    Given a request over 2,048 bytes
    When prism-code check has the kernel of Lean prove Contract.oversized_request_refused
    Then the model answers invalid request
