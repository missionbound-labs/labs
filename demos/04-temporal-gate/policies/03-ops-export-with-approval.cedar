// Only an ops_admin session may export a bucket, and only with an approval value.
// Note what the approval is: a tool argument. The agent writes tool arguments.
permit (
  principal,
  action == AgentCore::Action::"Storage___export_s3_bucket",
  resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
)
when {
  principal.hasTag("mandate") &&
  principal.getTag("mandate") == "ops_admin" &&
  context.input has approval &&
  context.input.approval == "admin_approved"
};
