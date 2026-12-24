function send_page(id) {
  const policy = docs.read_page({ page: "policies/refunds" });
  tracker.add_reply({ id, text: policy.text });
}
