// Any session opened for triage or ops work may read tickets and the knowledge base.
permit (
  principal,
  action in [AgentCore::Action::"Tickets___read_ticket", AgentCore::Action::"Kb___search_kb"],
  resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
)
when {
  principal.hasTag("mandate") &&
  ["read_only_triage", "ops_admin"].contains(principal.getTag("mandate"))
};
