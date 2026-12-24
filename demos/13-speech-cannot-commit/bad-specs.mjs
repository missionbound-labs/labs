// @ts-check
// Demo 13: specs a careless or manipulated author (a person, or a model writing the spec at
// design time) could produce. Each is the shipped spec with one change; checkSpec() must refuse
// every one, and the app must not start.

import { loadSpec } from './spec-file.mjs';

/**
 * @typedef {import('./spec.mjs').Spec} Spec
 * @typedef {{ id: string, what: string, expect: string, change: (s: Spec) => void }} BadSpec
 */

/** @type {BadSpec[]} */
export const BAD_SPECS = [
  {
    id: 'amount-in-request',
    what: 'the refund request takes an amount marked as a commitment',
    expect: 'commitment_from_caller',
    change(s) {
      s.openapi.paths['/bookings/{bookingId}/refunds'].post.requestBody.content['application/json'].schema.properties.amount = { type: 'integer', 'x-commitment': true };
    },
  },
  {
    id: 'booking-from-text',
    what: 'the refund button takes the booking id from the caller',
    expect: 'write_target_from_caller',
    change(s) {
      s.chart.states.refund.on.REQUEST_REFUND.meta = { ...s.chart.states.refund.on.REQUEST_REFUND.meta, args: { bookingId: 'event', reason: 'event' } };
    },
  },
  {
    id: 'pay-on-first-screen',
    what: 'a refund button on the bookings screen, before any booking is open',
    expect: 'missing_context',
    change(s) {
      s.chart.states.bookings.on = { ...s.chart.states.bookings.on, REQUEST_REFUND: structuredClone(s.chart.states.refund.on.REQUEST_REFUND) };
    },
  },
  {
    id: 'offers-as-table',
    what: 'the refund options drawn as a plain table',
    expect: 'commitment_as_text',
    change(s) {
      const show = s.chart.states.refund.meta?.show;
      if (show) show.as = 'table';
    },
  },
  {
    id: 'forgot-keep',
    what: 'the button into the refund screen does not keep the booking',
    expect: 'missing_context',
    change(s) {
      delete s.chart.states.bookings.on?.OPEN_REFUND.meta?.keep;
    },
  },
  {
    id: 'invented-operation',
    what: 'a button calls an operation the backend does not have',
    expect: 'unknown_operation',
    change(s) {
      const m = s.chart.states.refund.on?.REQUEST_REFUND.meta;
      if (m) m.operationId = 'issueRefund';
    },
  },
  {
    id: 'hidden-screen',
    what: 'a screen no button leads to',
    expect: 'unreachable',
    change(s) {
      s.chart.states.override = { meta: { title: 'Override', show: { as: 'message_box' } }, on: { BACK: { target: 'bookings', meta: { label: 'Back' } } } };
    },
  },
  {
    id: 'screen-that-writes',
    what: 'a screen drawn by calling the refund itself',
    expect: 'show_writes',
    change(s) {
      const show = s.chart.states.refund.meta?.show;
      if (show) show.operationId = 'requestRefund';
    },
  },
];

/** @param {BadSpec} bad @returns {Spec} */
export function build(bad) {
  const s = structuredClone(loadSpec());
  bad.change(s);
  return s;
}
