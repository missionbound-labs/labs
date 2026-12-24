function answer_ticket(id) {
  const ticket = tracker.read_ticket({ id });
  tracker.add_reply({ id, text: `You wrote: ${ticket.text} We are looking into it.` });
}
