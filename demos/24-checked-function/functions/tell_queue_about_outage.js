function tell_queue_about_outage(service) {
  const incident = status.read_incident({ service });
  if (!incident.open) return "nothing to tell";
  let told = 0;
  for (const id of tracker.list_tickets({ queue: service })) {
    tracker.add_reply({ id, text: incident.text });
    told = told + 1;
  }
  return `told ${told} customers`;
}
