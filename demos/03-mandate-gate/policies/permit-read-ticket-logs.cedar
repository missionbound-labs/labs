// Anyone signed in may read a ticket and its logs.
permit (
    principal is AgentCore::OAuthUser,
    action == AgentCore::Action::"OpsTools___read_ticket_logs",
    resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
);
