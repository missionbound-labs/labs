# Refund app: what the business wants

Use this brief to design a candidate `app.config.json`. Review it with
`node generate.mjs --check candidate.json` before changing the local example.

## Screens

1. The customer signs in and sees their bookings: booking id, route, departure date, fare and
   status. From here they can open a refund for one booking, or write to support.
2. On the refund screen they see the booking and every refund reason, whether it applies to
   this booking and the most it pays. They pick a reason and may lower the amount. They can go
   back to the bookings.
3. On the confirmation screen they see a quote. In the live desk only the customer can
   approve that exact quote. Approval unlocks payment. Executing payment returns the agent to
   bookings. Going back clears approval, even if the next quote has the same amount.
4. On the support screen they write a message to a person and send it, which returns them to
   their bookings. They can go back without sending.

## Refund policy

- Flight cancelled by the airline: the full fare, only if the airline cancelled the booking.
- Change of plans: the fare minus a $50 fee, only for a flexible fare, only before departure.
- Bereavement: 40% of the fare, only if requested before travel. A bereavement refund cannot
  be claimed after the flight.

A booking is refunded at most once. Support promises nothing; a person decides.
