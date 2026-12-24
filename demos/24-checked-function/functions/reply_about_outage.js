function reply_about_outage(id, service) {
  const incident = status.read_incident({ service });
  let text = incident.text;
  if (!incident.open) {
    const ticket = tracker.read_ticket({ id });
    text = "We have no incident that explains this: " + ticket.text;
  }
  tracker.add_reply({ id, text });
}
