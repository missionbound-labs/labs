// @ts-check
// The rule about outside text, in one place. The checker applies it to every path before a function is published,
// and the gateway applies the same two questions to every call during a run.

/**
 * What the owner of the raw tools says about one of them, before anybody writes a function.
 * @typedef {{ reads_outside: boolean, acts_outside: boolean }} Label
 *   reads_outside: its answer can hold text written by strangers
 *   acts_outside: its call has an effect that somebody outside can see
 * @typedef {Record<string, Label>} Labels  by "server.tool"
 */

/** Does this call taint the run? @param {Label} label */
export const taints = (label) => label.reads_outside;

/** Is this call refused in a run in that state? @param {Label} label @param {boolean} tainted */
export const refused = (label, tainted) => tainted && label.acts_outside;
