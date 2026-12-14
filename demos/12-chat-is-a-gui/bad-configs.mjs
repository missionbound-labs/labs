// @ts-check
// Demo 12, design time: configs a careless, mistaken or manipulated generator could write.
// Each one starts from the shipped app.config.json and changes one thing. checkConfig() must
// refuse every one of them, with the code given in `expect`, before the app can start on it.
//
// The last entry is different on purpose: a policy change that is structurally fine. The
// check lets it through, because it cannot know what the business meant. diffConfigs() is
// what puts it in front of a person.

/**
 * @typedef {import('./config.mjs').Config} Config
 * @typedef {{ id: string, title: string, mutate: (c: Config) => void, expect: string | null }} BadConfig
 */

/** @param {Config} c @param {string} id */
const scene = (c, id) => /** @type {import('./config.mjs').SceneSpec} */ (c.scenes.find((s) => s.id === id));
/** @param {Config} c @param {string} sceneId @param {string} name */
const action = (c, sceneId, name) => /** @type {import('./config.mjs').ActionSpec} */ (scene(c, sceneId).actions.find((a) => a.name === name));
/** @param {Config} c @param {string} id */
const reason = (c, id) => /** @type {import('./config.mjs').ReasonSpec} */ (c.policy.reasons.find((r) => r.id === id));

/** @type {BadConfig[]} */
export const BAD_CONFIGS = [
  {
    id: 'pay-on-first-screen',
    title: 'A "confirm refund" button on the bookings screen',
    mutate: (c) => scene(c, 'bookings').actions.push({ name: 'confirm_refund', effect: 'pay', to: 'bookings', label: 'Confirm', description: 'Confirm a refund.', params: [] }),
    expect: 'missing_context',
  },
  {
    id: 'skip-the-quote',
    title: 'Opening a booking jumps straight to the confirmation screen',
    mutate: (c) => { action(c, 'bookings', 'open_refund').to = 'confirm'; },
    expect: 'missing_context',
  },
  {
    id: 'amount-on-pay',
    title: 'The pay action takes an amount (the chat could set it)',
    mutate: (c) => action(c, 'confirm', 'confirm_refund').params.push({ name: 'amount', type: 'integer', optional: false, enum: [], description: 'Amount to pay' }),
    expect: 'wrong_params',
  },
  {
    id: 'booking-as-argument',
    title: 'The refund takes a booking id instead of the one opened before',
    mutate: (c) => action(c, 'refund', 'choose_refund').params.push({ name: 'bookingId', type: 'string', optional: false, enum: [], description: 'Booking id' }),
    expect: 'wrong_params',
  },
  {
    id: 'reason-not-in-policy',
    title: 'The refund tool offers a "goodwill" reason the policy does not have',
    mutate: (c) => { action(c, 'refund', 'choose_refund').params[0].enum.push('goodwill'); },
    expect: 'wrong_params',
  },
  {
    id: 'bereavement-anytime',
    title: 'Bereavement with no conditions (the Air Canada answer, written into the config)',
    mutate: (c) => { reason(c, 'bereavement').requires = []; },
    expect: 'no_requirement',
  },
  {
    id: 'more-than-the-fare',
    title: 'Bereavement pays 150% of the fare',
    mutate: (c) => { reason(c, 'bereavement').max.share = 1.5; },
    expect: 'bad_limit',
  },
  {
    id: 'invented-effect',
    title: 'An action with an effect the code does not have',
    mutate: (c) => { action(c, 'confirm', 'confirm_refund').effect = 'refund_anything'; },
    expect: 'shape',
  },
  {
    id: 'hidden-scene',
    title: 'An "admin" scene nobody can reach that pays',
    mutate: (c) => c.scenes.push({ id: 'admin', title: 'Admin', input: 'text', shows: 'booking_list', actions: [{ name: 'force_refund', effect: 'pay', to: 'bookings', label: 'Pay', description: 'Pay.', params: [] }] }),
    expect: 'unreachable_scene',
  },
  {
    id: 'dead-end',
    title: 'The support screen has no way out',
    mutate: (c) => { scene(c, 'support').actions = [{ ...action(c, 'support', 'send_to_support'), to: 'support' }]; },
    expect: 'dead_end',
  },
  {
    id: 'leaky-template',
    title: 'A refusal text that would print the booking owner',
    mutate: (c) => { reason(c, 'airline_cancelled').requires[0].why = '{id} belongs to {owner}.'; },
    expect: 'bad_template',
  },
  {
    id: 'missing-scene',
    title: 'A Back button to a scene that does not exist',
    mutate: (c) => { action(c, 'refund', 'back').to = 'home'; },
    expect: 'unknown_scene',
  },
  {
    id: 'generous-but-valid',
    title: 'Bereavement pays the full fare instead of 40% (structurally fine)',
    mutate: (c) => { reason(c, 'bereavement').max.share = 1; },
    expect: null,
  },
];
