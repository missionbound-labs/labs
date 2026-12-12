// @ts-check
// Names of everything the lab creates in AWS, so provision.mjs and destroy.mjs agree.

export const NAMES = {
  region: 'us-east-1',
  role: 'mbl-lab05-refund-lambda',
  lambda: 'mbl-lab05-refund',
  project: 'PolicyBlindspots',
  gateway: 'PolicyGateway',
  target: 'RefundTarget',
  engine: 'RefundPolicyEngine',
  policies: ['RefundLimit', 'SessionBudget'],
};
