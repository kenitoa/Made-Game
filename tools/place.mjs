import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

async function main() {
  const base = process.argv[2] === '--base';
  const [mode, ...extra] = process.argv.slice(base ? 3 : 2);
  if (extra.length || ![undefined, '--read', '--dry-run'].includes(mode)) {
    throw new Error('Usage: node tools/place.mjs [--base] [--dry-run | --read]');
  }
  const name = base ? (mode === '--read' ? 'read_base_sites' : 'place_base_sites')
    : mode === '--read' ? 'read_placements' : 'place_objects';
  const args = mode === '--read' ? {} : {
    objects: JSON.parse(readFileSync(0, 'utf8').trim()),
    dryRun: mode === '--dry-run',
  };
  const server = fileURLToPath(new URL('./placements-mcp.mjs', import.meta.url));
  const child = spawn(process.execPath, [server], { stdio: ['pipe', 'pipe', 'inherit'] });
  const replies = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  function send(method, params, id) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params, id }) + '\n');
  }
  async function request(id, method, params = {}) {
    send(method, params, id);
    const line = await replies.next();
    if (line.done) throw new Error('Placement server exited.');
    const { id: received, result, error } = JSON.parse(line.value);
    if (received !== id) throw new Error('Unexpected placement response.');
    if (error) throw new Error(error.message);
    return result;
  }
  try {
    const protocolVersion = '2025-11-25';
    const hello = await request(1, 'initialize', {
      protocolVersion, capabilities: {}, clientInfo: { name: 'astranoid-cli', version: '1.0.0' },
    });
    if (hello.protocolVersion !== protocolVersion) throw new Error('Unsupported MCP version.');
    send('notifications/initialized');
    const { tools } = await request(2, 'tools/list');
    if (!tools.some(tool => tool.name === name)) throw new Error('Missing tool: ' + name);
    const result = await request(3, 'tools/call', { name, arguments: args });
    if (result.isError) throw new Error(result.content[0].text);
    process.stdout.write(result.content[0].text + '\n');
  } finally {
    child.stdin.end();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
