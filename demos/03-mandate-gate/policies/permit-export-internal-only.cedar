// An export is permitted only to a destination whose name starts with s3://lab04-internal-.
// A name prefix is not ownership (see the README). Any other destination has no permit.
permit (
    principal is AgentCore::OAuthUser,
    action == AgentCore::Action::"OpsTools___export_s3_bucket",
    resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
)
when { context.input.destination like "s3://lab04-internal-*" };
