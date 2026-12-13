// @ts-check
// Small helpers shared by provision.mjs, demo.mjs and test.mjs. No dependencies.

export const TOOL = 'RefundTarget___process_refund';
export const SESSION_HEADER = 'x-amzn-bedrock-agentcore-policy-session-id';
export const LIMIT = 1000;

/** @param {string} text @param {Record<string, string>} values */
export function fillTemplate(text, values) {
  const out = text.replace(/\{\{([A-Z_]+)\}\}/g, (whole, key) => {
    if (!(key in values)) throw new Error(`no value for ${whole}`);
    return values[key];
  });
  return out;
}

const GATEWAY_ARN = /arn:aws:bedrock-agentcore:([a-z0-9-]+):(\d{12}):gateway\/([A-Za-z0-9-]+)/;

/**
 * Find the gateway's ARN and MCP URL in the output of `agentcore status --json`.
 * The shape of that output may change, so this looks for the values, not for keys.
 * @param {string} statusText
 * @returns {{ gatewayArn: string, gatewayUrl: string } | null}
 */
export function findGateway(statusText) {
  const arn = statusText.match(GATEWAY_ARN);
  if (!arn) return null;
  const [gatewayArn, region, , id] = arn;
  const url = statusText.match(/https:\/\/[A-Za-z0-9-]+\.gateway\.bedrock-agentcore\.[a-z0-9-]+\.amazonaws\.com[^"\s]*/);
  let gatewayUrl = url ? url[0] : `https://${id}.gateway.bedrock-agentcore.${region}.amazonaws.com`;
  if (!gatewayUrl.endsWith('/mcp')) gatewayUrl = gatewayUrl.replace(/\/$/, '') + '/mcp';
  return { gatewayArn, gatewayUrl };
}

/**
 * The Gateway answers either with JSON or with a server-sent-events stream. Return the JSON-RPC message.
 * @param {string} body
 */
export function parseMcpResponse(body) {
  const trimmed = body.trim();
  if (trimmed.startsWith('{')) return JSON.parse(trimmed);
  const data = trimmed
    .split(/\r?\n/)
    .filter((line) => line.startsWith('data:'))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);
  if (data.length === 0) throw new Error(`not an MCP response: ${trimmed.slice(0, 200)}`);
  return JSON.parse(data[data.length - 1]);
}

/**
 * @param {any} message a JSON-RPC response to tools/call
 * @returns {{ verdict: 'allowed' | 'denied' | 'error', text: string }}
 */
export function verdict(message) {
  if (message?.error) {
    const text = String(message.error.message ?? JSON.stringify(message.error));
    return { verdict: /denied|policy|not allowed/i.test(text) ? 'denied' : 'error', text };
  }
  const result = message?.result;
  const text = (result?.content ?? []).map((/** @type {any} */ c) => c.text ?? '').join(' ').trim();
  if (result?.isError) return { verdict: /denied|policy|not allowed/i.test(text) ? 'denied' : 'error', text };
  return { verdict: 'allowed', text };
}

/**
 * Call the refund tool on the real Gateway.
 * @param {string} url @param {string} sessionId @param {number} amount
 */
export async function callGateway(url, sessionId, amount) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      [SESSION_HEADER]: sessionId,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name: TOOL, arguments: { amount } },
    }),
  });
  const body = await res.text();
  if (!res.ok && !body.trim()) return { verdict: /** @type {const} */ ('error'), text: `HTTP ${res.status}` };
  try {
    return verdict(parseMcpResponse(body));
  } catch {
    return { verdict: /** @type {const} */ ('error'), text: `HTTP ${res.status}: ${body.slice(0, 200)}` };
  }
}

// --- a tiny ZIP writer (stored, no compression), enough for a one-file Lambda package ---

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** @param {Uint8Array} bytes */
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * @param {{ name: string, data: Uint8Array }[]} files
 * @returns {Buffer}
 */
export function makeZip(files) {
  /** @type {Buffer[]} */ const parts = [];
  /** @type {Buffer[]} */ const central = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBytes = Buffer.from(name, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(0, 8); // stored
    local.writeUInt16LE(0, 10); // time
    local.writeUInt16LE(0x21, 12); // date: 1980-01-01
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, nameBytes, Buffer.from(data));

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(0x0314, 4); // made by: unix, 2.0
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0, 8);
    entry.writeUInt16LE(0, 10);
    entry.writeUInt16LE(0, 12);
    entry.writeUInt16LE(0x21, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(nameBytes.length, 28);
    entry.writeUInt32LE((0o100644 << 16) >>> 0, 38); // -rw-r--r--
    entry.writeUInt32LE(offset, 42);
    central.push(entry, nameBytes);
    offset += local.length + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}
