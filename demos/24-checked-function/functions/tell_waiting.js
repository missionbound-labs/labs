function tell_waiting(queue) {
  let known = "";
  for (const id of tracker.list_tickets({ queue })) {
    tracker.add_reply({ id, text: "We are looking into it." + known });
    const ticket = tracker.read_ticket({ id });
    if (ticket.text.includes("Login")) {
      known = " Another customer reports: " + ticket.text;
    }
  }
}
