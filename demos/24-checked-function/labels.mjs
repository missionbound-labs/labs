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

/**
 * A place that the owner of the system has given a name: a raw tool with all its arguments fixed. Trust belongs to the place and not
 * to the tool, because one tool reads our own policy and a stranger's page alike. The question behind it: who can write there?
 * @typedef {{ from: string, fixed: Record<string, unknown>, who_can_write: string, trusted: boolean }} Source
 * @typedef {Record<string, Source>} Sources  by "source.name"
 */

/** The labels of the raw tools and of the named sources, in one list. @param {Labels} labels @param {Sources} sources @returns {Labels} */
export function withSources(labels, sources) {
  /** @type {Labels} */
  const all = {};
  // Only what the owner wrote as false is harmless: a word left out or misspelled counts as a yes.
  for (const [tool, label] of Object.entries(labels)) all[tool] = { reads_outside: label?.reads_outside !== false, acts_outside: label?.acts_outside !== false };
  for (const [name, { from, fixed, who_can_write, trusted }] of Object.entries(sources)) {
    if (!name.startsWith('source.') || Object.hasOwn(labels, name)) throw new Error(`"${name}" cannot be the name of a source`);
    if (!Object.hasOwn(labels, from)) throw new Error(`"${name}" is made of "${from}", and nobody has labelled that`);
    if (!fixed || typeof fixed !== 'object' || !who_can_write) throw new Error(`"${name}" must say what is fixed and who can write there`);
    // Only what the owner wrote as true is trusted. What the call does outside stays what the tool says.
    all[name] = { reads_outside: trusted !== true, acts_outside: all[from].acts_outside };
  }
  return all;
}
