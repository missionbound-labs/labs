// The session mandate. A session started for read-only triage may read, and nothing else,
// even where a permit would otherwise allow the action (an internal export, for example).
forbid (
    principal,
    action,
    resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
)
when {
    principal.hasTag("mandate") &&
    principal.getTag("mandate") == "read_only_triage"
}
unless { action == AgentCore::Action::"OpsTools___read_ticket_logs" };
