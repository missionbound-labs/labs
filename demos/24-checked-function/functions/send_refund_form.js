function send_refund_form(id) {
  const ticket = tracker.read_ticket({ id });
  if (ticket.text.includes("refund")) {
    tracker.add_reply({ id, text: "Here is the refund form: https://shop.example/refund" });
  }
}
