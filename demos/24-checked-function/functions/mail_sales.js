function mail_sales(to, text) {
  const sales = directory.list_emails({ department: "sales" });
  if (!sales.includes(to)) return to + " is not in sales";
  mail.send({ to, text });
  return "sent";
}
