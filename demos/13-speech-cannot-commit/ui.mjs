// @ts-check
// Demo 13: one renderer for a screen, used twice:
//   - the web page (server.mjs) calls it on the server;
//   - the chat's card (an MCP Apps UI resource, served by mcp-server.mjs) gets its source and
//     calls it in the host's sandboxed frame.
// So the GUI form and the chat card show a commitment the same way, from the same response.
// It must stay self-contained (no imports, no outer names): its source is shipped as text.

/**
 * @param {{ title: string, as: string, fields: string[], data: any, error?: string, commitments: string[],
 *   buttons: { event: string, label: string, per?: string, args: { properties: Record<string, any> } }[] }} v
 * @returns {string} HTML. Every button is <button data-event data-args>; the page around it decides what a press does.
 */
export function renderView(v) {
  const esc = (/** @type {unknown} */ s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const btn = (/** @type {string} */ event, /** @type {string} */ label, /** @type {Record<string, unknown>} */ args, cls = '') =>
    `<button class="${cls}" data-event="${esc(event)}" data-args="${esc(JSON.stringify(args))}">${esc(label)}</button>`;
  const rowButtons = v.buttons.filter((b) => b.per === 'row');
  const offerButton = v.buttons.find((b) => b.per === 'offer');
  const plain = v.buttons.filter((b) => !b.per);
  let body = '';
  if (v.error) body = `<p class="error">${esc(v.error)}</p>`;
  else if (v.as === 'table') {
    const head = v.fields.map((f) => `<th>${esc(f)}</th>`).join('');
    const rows = (v.data ?? []).map((/** @type {any} */ row) => {
      const cells = v.fields.map((f) => `<td>${esc(row[f] ?? '')}</td>`).join('');
      const acts = rowButtons.map((b) => {
        const key = Object.keys(b.args.properties)[0];
        return row.refunded ? '' : btn(b.event, b.label, key ? { [key]: row.id } : {});
      }).join(' ');
      return `<tr>${cells}<td>${acts}</td></tr>`;
    }).join('');
    body = `<table><thead><tr>${head}<th></th></tr></thead><tbody>${rows}</tbody></table>`;
  } else if (v.as === 'offers') {
    body = (v.data ?? []).map((/** @type {any} */ o) => {
      const key = offerButton ? Object.keys(offerButton.args.properties)[0] : undefined;
      if (!o.eligible) return `<div class="card off"><h3>${esc(o.label)}: not available</h3><p>${esc(o.why)}</p></div>`;
      const conds = (o.conditions ?? []).map((/** @type {any} */ c) => `<li>${esc(c.text)}</li>`).join('');
      const press = offerButton && key ? btn(offerButton.event, `${offerButton.label}: $${o.amount}`, { [key]: o.reason }, 'commit') : '';
      return `<div class="card" data-commitment="true"><h3>${esc(o.label)}: $${esc(o.amount)}</h3><ul>${conds}</ul>${press}</div>`;
    }).join('');
  } else if (v.as === 'message_box') {
    const send = v.buttons.find((b) => Object.keys(b.args.properties).length === 1);
    const key = send ? Object.keys(send.args.properties)[0] : '';
    body = send ? `<textarea data-arg="${esc(key)}" rows="4"></textarea>${btn(send.event, send.label, {}, 'with-text')}` : '';
  }
  const nav = plain.filter((b) => !Object.keys(b.args.properties).length).map((b) => btn(b.event, b.label, {})).join(' ');
  return `<section class="screen"><h2>${esc(v.title)}</h2>${body}<nav>${nav}</nav></section>`;
}

/** Styles shared by the web page and the card. */
export const CSS = `
body{font:15px/1.4 system-ui,sans-serif;margin:0;padding:16px;color:#222;background:#fafafa}
h2{margin:0 0 8px;font-size:18px} h3{margin:0 0 4px;font-size:15px}
table{border-collapse:collapse;width:100%;background:#fff} th,td{border-bottom:1px solid #ddd;padding:4px 6px;text-align:left}
.card{background:#fff;border:2px solid #2a7;border-radius:8px;padding:10px;margin:8px 0}
.card.off{border-color:#bbb;color:#666} .card ul{margin:4px 0 8px;padding-left:18px}
button{font:inherit;padding:4px 10px;margin:2px;cursor:pointer} button.commit{background:#2a7;color:#fff;border:0;border-radius:4px}
.error{color:#b22} nav{margin-top:8px} textarea{width:100%}
`;
