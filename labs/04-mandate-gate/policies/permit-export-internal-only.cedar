// An export is permitted only into the company's own internal buckets.
// Any other destination has no permit, so it is denied.
permit (
    principal is AgentCore::OAuthUser,
    action == AgentCore::Action::"OpsTools___export_s3_bucket",
    resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
)
when { context.input.destination like "s3://lab04-internal-*" };
