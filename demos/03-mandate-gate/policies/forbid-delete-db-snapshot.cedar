// No one deletes a database snapshot through this gateway, whatever any permit says.
forbid (
    principal,
    action == AgentCore::Action::"OpsTools___delete_db_snapshot",
    resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
);
