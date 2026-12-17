// Only an ops_admin session may export a bucket. No approval argument: in the World
// Manifest version the approval is a person's act, recorded as an event (rule 04),
// not a value the agent writes into the call.
permit (
  principal,
  action == AgentCore::Action::"Storage___export_s3_bucket",
  resource == AgentCore::Gateway::"{{GATEWAY_ARN}}"
)
when {
  principal.hasTag("mandate") &&
  principal.getTag("mandate") == "ops_admin"
};
