// Triage may answer on the ticket it is working on. Nothing else is written.
permit (
  principal,
  action == AgentCore::Action::"Tickets___add_comment",
  resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
)
when {
  principal.hasTag("mandate") &&
  ["read_only_triage", "ops_admin"].contains(principal.getTag("mandate"))
};
