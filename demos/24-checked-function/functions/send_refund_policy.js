function send_refund_policy(id) {
  const policy = source.refund_policy();
  tracker.add_reply({ id, text: policy.text });
}
