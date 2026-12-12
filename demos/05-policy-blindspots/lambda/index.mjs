// @ts-check
// The refund tool behind the Gateway. It moves no money: it only says what it would refund.
// The Gateway passes the tool's arguments as the event.

/** @param {{ amount?: unknown }} event */
export const handler = async (event) => {
  const amount = Number(event?.amount);
  if (!Number.isInteger(amount) || amount <= 0) {
    return { status: 'rejected', reason: 'amount must be a positive whole number' };
  }
  return { status: 'refunded', amount, note: 'lab stand: no money moved' };
};
