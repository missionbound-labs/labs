// @ts-check
// The three answers a server gives in this demo. No input or output, so the page can use them too.

/** @typedef {import('./mcp.mjs').Answer} Answer */

/** @param {string} text @returns {Answer} */
export const text = (text) => ({ result: { content: [{ type: 'text', text }] } });
/** @param {string} message @returns {Answer} */
export const failed = (message) => ({ result: { content: [{ type: 'text', text: message }], isError: true } });
/** @param {string} tool @returns {Answer} */
export const unknownTool = (tool) => ({ error: { code: -32602, message: `Unknown tool: ${tool}` } });
/** What the caller reads back, as one line of text. @param {Answer} answer @returns {string} */
export const lineOf = ({ result, error }) => (error ? `error: ${error.message}` : result.content[0].text);
