// Only a session whose token carries the export_approver mandate may call the approval
// tool. The agent's ops_admin token cannot. Temporal history is kept per principal,
// so this call lands in the approver's history, not the agent's: see SPIKE.md.
permit (
  principal,
  action == AgentCore::Action::"Approvals___approve_export",
  resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
)
when {
  principal.hasTag("mandate") &&
  principal.getTag("mandate") == "export_approver"
};
