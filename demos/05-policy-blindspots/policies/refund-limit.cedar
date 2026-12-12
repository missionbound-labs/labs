// Rule 1: a single refund must be under $1000.
permit (
    principal,
    action == AgentCore::Action::"RefundTarget___process_refund",
    resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
)
when { context.input.amount < 1000 };
