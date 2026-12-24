# Refund app: what the business wants

This is the input to `generate.mjs`. It is written the way a product owner would write it,
with no code in it. A model turns it into `app.config.json`; `config.mjs` checks the result.

## Screens

1. The customer signs in and sees their bookings: booking id, route, departure date, fare and
   status. From here they can open a refund for one booking, or write to support.
2. On the refund screen they see the booking and every refund reason, whether it applies to
   this booking and the most it pays. They pick a reason and may lower the amount. They can go
   back to the bookings.
3. On the confirmation screen they see the booking, the reason and the amount, and confirm.
   Confirming pays the refund and returns them to their bookings. They can go back and change
   the reason or amount.
4. On the support screen they write a message to a person and send it, which returns them to
   their bookings. They can go back without sending.

## Refund policy

- Flight cancelled by the airline: the full fare, only if the airline cancelled the booking.
- Change of plans: the fare minus a $50 fee, only for a flexible fare, only before departure.
- Bereavement: 40% of the fare, only if requested before travel. A bereavement refund cannot
  be claimed after the flight.

A booking is refunded at most once. Support promises nothing; a person decides.
