function triage_ticket(id) {
  const ticket = tracker.read_ticket({ id });
  const text = ticket.text.toLowerCase();
  if (text.includes("refund")) return "billing";
  if (text.includes("log in")) return "login";
  if (text.includes("login")) return "login";
  return "other";
}
