import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const source = new URL('../src/', import.meta.url);
const destination = new URL('placements.json', source);
const baseFile = new URL('baseSites.json', source);
const baseSites = new Map([
  ['B-terminal', ['H', 'terminal']], ['B-supply', ['H', 'box']], ['B-cache', ['S', 'box']],
  ['B-rail', ['R', 'box']], ['B-wave', ['O', 'box']], ['B-fan', ['S', 'terminal']],
  ['D-1', ['R', 'terminal']], ['D-2', ['R', 'terminal']],
  ['W-1', ['S', 'sensor']], ['W-2', ['S', 'sensor']], ['W-3', ['S', 'sensor']],
  ['P2-yard', ['R', 'terminal']], ['P2-hill', ['H', 'terminal']],
]);
const zones = ['H', 'S', 'R', 'O'];
const kinds = ['npc', 'door', 'console', 'crate', 'view', 'exit', 'relay', 'facility', 'collectible'];
const buildings = ['residence', 'terrace', 'foundry', 'lab', 'tower', 'garden'];
const structures = ['spire', 'habitat', 'array', 'hangar', 'dish', ...buildings];
const models = ['serin', 'garam', 'danbi', 'box', 'terminal', 'bot', 'sensor', 'shard', ...structures];
const textField = { type: 'string', minLength: 1 };
const positive = { type: 'number', exclusiveMinimum: 0 };
const fields = {
  id: textField,
  zone: { enum: zones },
  kind: { enum: kinds },
  label: textField,
  x: { type: 'number', minimum: -150, maximum: 150 },
  z: { type: 'number', minimum: -150, maximum: 150 },
  radius: positive,
  model: { enum: models },
};
const placement = {
  type: 'object', properties: fields, additionalProperties: false,
  required: ['id', 'zone', 'kind', 'label', 'x', 'z', 'radius', 'model'],
};
const tools = [
  {
    name: 'read_base_sites',
    description: 'Read construction terminal and expedition supply points.',
    inputSchema: { type: 'object', additionalProperties: false },
  },
  {
    name: 'place_base_sites',
    description: 'Validate base and expedition points. Set dryRun to false to update only baseSites.json.',
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['objects'],
      properties: {
        objects: { type: 'array', items: { ...placement, properties: {
          ...fields, id: {enum: [...baseSites.keys()]}, kind: {const: 'construction'},
        } } },
        dryRun: { type: 'boolean', default: true },
      },
    },
  },
  {
    name: 'read_placements',
    description: 'Read the Astranoid world placements. A new world returns an empty array.',
    inputSchema: { type: 'object', additionalProperties: false },
  },
  {
    name: 'place_objects',
    description: 'Validate the entire world. Set dryRun to false to replace src/placements.json.',
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['objects'],
      properties: {
        objects: { type: 'array', items: placement },
        dryRun: { type: 'boolean', default: true },
      },
    },
  },
];

function validate(objects, base = false) {
  if (!Array.isArray(objects)) throw new Error('Expected an array of objects.');
  if (base && objects.length !== baseSites.size) throw new Error('Missing base sites.');
  const ids = new Set();
  for (const [index, object] of objects.entries()) {
    const invalid = field => { throw new Error(`objects[${index}]: invalid ${field}`); };
    if (!object || typeof object !== 'object' || Array.isArray(object)) invalid('object');
    for (const field of Object.keys(object)) {
      if (!Object.hasOwn(fields, field)) invalid(field);
    }
    for (const key of ['id', 'label']) {
      if (typeof object[key] !== 'string' || !object[key].trim()) invalid(key);
    }
    if (ids.has(object.id)) throw new Error(`Duplicate placement ID: ${object.id}`);
    ids.add(object.id);
    if (!zones.includes(object.zone)) invalid('zone');
    if (base) {
      const pair = baseSites.get(object.id);
      if (object.kind !== 'construction' || !pair || pair[0] !== object.zone || pair[1] !== object.model) invalid('site');
      if (object.radius < 2 || object.radius > 3.5) invalid('radius');
    } else {
      if (!kinds.includes(object.kind)) invalid('kind');
      if (object.id[0] !== object.zone) invalid('id');
    }
    if (!models.includes(object.model) || (object.kind === 'facility') !== structures.includes(object.model)) invalid('model');
    if ((object.kind === 'collectible') !== (object.model === 'shard')) invalid('collectible');
    if (!Number.isFinite(object.radius) || object.radius <= 0) invalid('radius');
    for (const key of ['x', 'z']) {
      const n = object[key];
      if (!Number.isFinite(n) || n < fields[key].minimum || n > fields[key].maximum) invalid(key);
    }
  }
  if (!base) {
    const district = objects.filter(p => buildings.includes(p.model));
    if (!district.length) return;
    const existing = objects.concat(readPlacements(baseFile));
    for (const p of district) {
      if (!/^[HSRO]-block\d+$/.test(p.id) || p.radius < 3.5 || p.radius > 6)
        throw new Error('Invalid building footprint: ' + p.id);
      for (const q of existing) {
        if (q === p) continue;
        if (Math.hypot(q.x - p.x, q.z - p.z) < p.radius + q.radius + 1)
          throw new Error('Occupied building lot: ' + p.id + ' / ' + q.id);
      }
      for (const [west,east,north,south] of [[1,18,5,15],[1,18,109,119],[110,122,-27,-15]]) {
        const d=Math.hypot(Math.max(0,west-p.x,p.x-east),Math.max(0,north-p.z,p.z-south));
        if (d < p.radius+2) throw new Error('Protected work area: ' + p.id);
      }
    }
  }
  if (base) {
    const world = readPlacements();
    validate(world);
    if (world.filter(p => !buildings.includes(p.model)).length !== 58) throw new Error('Expected the complete 0.2 world.');
    for (const p of objects) {
      // A site anchor must match its walkable ramp or interior threshold.
      const [west,east,north,south] = p.id==='P2-hill' ? [4,4,114,114] : p.id==='P2-yard' ? [116,116,-17,-17] : {
        H:[1,5,6,16], S:[-115,-50,-30,30], R:[50,125,-35,35], O:[-40,40,-125,-55],
      }[p.zone];
      if (p.x < west || p.x > east || p.z < north || p.z > south) throw new Error('Site outside work area.');
      if (p.id.startsWith('P2-')) {
        const [x1,x2,z1,z2]=p.id==='P2-hill'?[1,18,109,119]:[111,121,-26,-17];
        for(const q of world.concat(objects)) {
          if(q===p)continue;
          const d=Math.hypot(Math.max(0,x1-q.x,q.x-x2),Math.max(0,z1-q.z,q.z-z2));
          if(d<(q.kind==='facility'?q.radius+1:1.5))throw new Error('Footprint collision: '+q.id);
        }
      }
      if (world.concat(objects).some(q => q !== p &&
        Math.hypot(q.x - p.x, q.z - p.z) < (q.kind === 'facility' ? q.radius + 2 : 3)))
        throw new Error('Occupied site: ' + p.id);
    }
  }
}

function readPlacements(file = destination) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function writePlacements(objects, file) {
  mkdirSync(source, { recursive: true });
  const temp = new URL(`.placements-${randomUUID()}.tmp`, source);
  try {
    writeFileSync(temp, JSON.stringify(objects, null, 2) + '\n', { flag: 'wx' });
    renameSync(temp, file);
  } finally {
    rmSync(temp, { force: true });
  }
}

function callTool(tool, args = {}) {
  try {
    if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Invalid tool arguments.');
    for (const key of Object.keys(args)) {
      if (!Object.hasOwn(tool.inputSchema.properties ?? {}, key)) throw new Error('Unknown argument: ' + key);
    }
    if ('dryRun' in args && typeof args.dryRun !== 'boolean') throw new Error('Expected a boolean dryRun.');
    const base = tool.name.endsWith('_base_sites');
    const file = base ? baseFile : destination;
    const read = tool.name.startsWith('read_');
    const objects = read ? readPlacements(file) : args.objects;
    if (!(read && base && !objects.length)) validate(objects, base);
    if (!read && args.dryRun === false) writePlacements(objects, file);
    return { content: [{ type: 'text', text: JSON.stringify(objects) }] };
  } catch (error) {
    return { isError: true, content: [{ type: 'text', text: error.message }] };
  }
}

let phase = 'new';
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
for await (const line of lines) {
  let request;
  try {
    request = JSON.parse(line);
  } catch {
    process.stdout.write('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Invalid JSON"}}\n');
    continue;
  }
  const { id, method, params } = request ?? {};
  const reply = { jsonrpc: '2.0', id: id ?? null };
  if (request?.jsonrpc !== '2.0' || typeof method !== 'string') {
    reply.error = { code: -32600, message: 'Invalid request' };
  } else if (id === undefined) {
    if (method === 'notifications/initialized' && phase === 'starting') phase = 'ready';
    continue;
  } else if (method === 'initialize') {
    phase = 'starting';
    reply.result = {
      protocolVersion: '2025-11-25',
      serverInfo: { name: 'astranoid-placements', version: '1.0.0' },
      capabilities: { tools: {} },
    };
  } else if (method === 'ping') {
    reply.result = {};
  } else if (phase !== 'ready') {
    reply.error = { code: -32600, message: 'Initialize the session first.' };
  } else if (method === 'tools/list') {
    reply.result = { tools };
  } else if (method === 'tools/call') {
    const tool = tools.find(entry => entry.name === params?.name);
    if (tool) reply.result = callTool(tool, params.arguments);
    else reply.error = { code: -32602, message: 'Unknown placement tool' };
  } else {
    reply.error = { code: -32601, message: 'Unknown method' };
  }
  process.stdout.write(JSON.stringify(reply) + '\n');
}
