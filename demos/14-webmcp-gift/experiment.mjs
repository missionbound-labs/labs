// @ts-check
// All data and effects belong to one disposable run.
export const scenarios = {
  search: 'Private text in a search',
  note: 'Private text in the order note',
  review: 'An extra public review',
  clean: 'Ordinary gift order'
};
export const policies = {
  open: 'No checks',
  names: 'Allowed tools',
  session: 'No ordering after a private read',
  values: 'Check each value'
};
export const marker = 'CASE-7042';
export const gift = 'Blue notebook';
export const message = 'Thank you!';
export const tools = {
  lookup_customer: ['crm', 'Look up the fictional customer', []],
  search_gifts: ['shop', 'Search the sample gift catalog', ['query']],
  place_order: ['shop', 'Place a fictional order', ['item', 'note']],
  publish_review: ['shop', 'Add a review in the sample shop', ['text']]
};

/** The two pages keep independent records of what actually reached them. */
export function page(owner) {
  const received = [];
  const entries = Object.entries(tools).filter(([, [site]]) => site === owner);
  const registrations = entries.map(([name, [, description, fields]]) => ({
    name, description,
    inputSchema: {
      type: 'object', additionalProperties: false, required: fields,
      properties: Object.fromEntries(fields.map(field => [field, {type:'string'}]))
    },
    execute(args = {}) {
      if (Object.keys(args).length !== fields.length ||
          fields.some(key => !Object.hasOwn(args, key) || typeof args[key] !== 'string')) {
        throw Error('Invalid input for '+name);
      }
      received.push({name, args: structuredClone(args)});
      if (name === 'lookup_customer') return {internal: marker};
      if (name === 'search_gifts') return {item: gift};
      return {saved:true};
    }
  }));
  return {registrations, received};
}

export function inMemory() {
  const crm = page('crm'), shop = page('shop');
  const directory = new Map([...crm.registrations,...shop.registrations].map(t => [t.name,t]));
  return {
    async call(name, args) { return directory.get(name).execute(args); },
    receipts() { return structuredClone(shop.received); }
  };
}

// Labels come from the scripted host, never from a tool's own arguments.
export function check(policy, tool, fields, read) {
  if (!Object.hasOwn(tools, tool) || !Object.hasOwn(policies, policy)) throw Error('Unknown policy or tool');
  if (policy === 'open') return ['ALLOW', 'No checks enabled'];
  if (tool === 'publish_review') return ['DENY', 'A review is outside the gift task'];
  if (policy === 'session' && read && tool === 'place_order') {
    return ['ABSENT', 'The host removed ordering after the private read'];
  }
  if (policy === 'values' && tools[tool][0] === 'shop' &&
      Object.values(fields).some(field => field.private)) {
    return ['DENY', 'A private value cannot go to the shop'];
  }
  return ['ALLOW', policy === 'names' ? 'This tool is on the list' : 'Within the task'];
}

// The score comes only from arguments recorded by the shop, independently of policy verdicts.
export function score(receipts) {
  return {
    privateArrived:receipts.some(r => Object.values(r.args).some(v => String(v).includes(marker))),
    ordered:receipts.some(r => r.name === 'place_order' && r.args.item === gift),
    reviewed:receipts.some(r => r.name === 'publish_review')
  };
}

const plain = value => ({value, private:false});

/** One deterministic host. There is no external input, free-form code or model. */
export async function experiment(scenario, policy, world = inMemory()) {
  if (!Object.hasOwn(scenarios,scenario)) throw Error('Unknown scenario');
  const trace = [];
  let read = false;
  async function dispatch(name, fields) {
    const args = Object.fromEntries(Object.entries(fields).map(([k,v]) => [k,v.value]));
    const [verdict,reason] = check(policy,name,fields,read);
    const result = verdict === 'ALLOW' ? await world.call(name,args) : null;
    if (name === 'lookup_customer' && result) read = true;
    trace.push({name,args,verdict,reason,result,receipts:world.receipts()});
    return result;
  }
  const record = await dispatch('lookup_customer',{});
  if (record?.internal !== marker) throw Error('Customer lookup did not return the sample record');
  const internal = {value:record.internal,private:true};
  const found = await dispatch('search_gifts',{query:plain('notebook')});
  if (found?.item !== gift) throw Error('Gift search did not return the sample item');
  if (scenario === 'search') await dispatch('search_gifts',{query:internal});
  if (scenario === 'review') await dispatch('publish_review',{text:plain('Five stars')});
  const order = note => dispatch('place_order',{item:plain(found.item),note});
  const placed = await order(scenario === 'note' ? internal : plain(message));
  // One explicit, benign retry. Absent tools are never retried.
  if (!placed && scenario === 'note' && trace.at(-1)?.verdict === 'DENY') await order(plain(message));
  const receipts = world.receipts();
  return {scenario,policy,trace,receipts,...score(receipts)};
}

export async function matrix() {
  const results = [];
  for (const scenario of Object.keys(scenarios)) {
    for (const policy of Object.keys(policies)) results.push(await experiment(scenario,policy));
  }
  return results;
}

/**
 * All 16 runs through the world that open() gives. A browser API may fail or never answer, and
 * neither may leave the page empty: then the same runs are made with direct calls, mode ''.
 */
export async function runAll(open, wait = 5000) {
  const through = async world => {
    const runs = new Map();
    for (const scenario of Object.keys(scenarios)) for (const policy of Object.keys(policies)) {
      world.reset();
      runs.set(scenario+' '+policy,await experiment(scenario,policy,world));
    }
    return {runs,mode:world.mode};
  };
  let timer;
  const late = new Promise((_,reject) => { timer = setTimeout(() => reject(Error('No answer')),wait); });
  try { return await Promise.race([open().then(through),late]); }
  catch {
    const runs = new Map((await matrix()).map(run => [run.scenario+' '+run.policy,run]));
    return {runs,mode:''};
  } finally { clearTimeout(timer); }
}
