import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Validate the binary contract consumed by AstroBake and FAstroWorld without
// starting the editor or writing to its cache or any player's save directory.
test('Unreal scene export has complete meshes, map, rig and artwork', t => {
  const output = mkdtempSync(join(tmpdir(), 'astranoid-bake-'))
  t.after(() => rmSync(output, { recursive: true, force: true }))
  execFileSync(process.execPath, ['tools/export-unreal.mjs', output], { windowsHide: true })
  const read = name => readFileSync(join(output, name))
  const {points, outfits} = JSON.parse(read('Map.json'))
  const meshes = new Set()
  for (const file of readdirSync(output)) {
    if (!file.endsWith('.mesh')) continue
    const bytes = read(file)
    const vertices = bytes.readUInt32LE(), indices = bytes.readUInt32LE(4)
    const start = 12 + 32 * vertices
    assert.equal(bytes.length, start + 4 * indices, file)
    assert.ok(vertices && indices && indices % 3 === 0, file)
    for (let i = start; i < bytes.length; i += 4)
      if (bytes.readUInt32LE(i) >= vertices) assert.fail('Bad triangle in ' + file)
    meshes.add(file.slice(0, -5))
  }
  for (const p of points) {
    assert.ok(p.id && p.kind && p.model && p.zone && p.label && p.radius > 0, p.id)
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z), p.id)
    if (p.kind !== 'entrance') assert.ok(meshes.has('Site_' + p.model), p.model)
    if (p.kind === 'entrance') assert.ok(meshes.has('Room_' + p.theme), p.id)
  }
  for (const name of ['Deck','Yard','Repair','Drone','Venting','Hill_3','Beacon','Plot_grove','Plot_orbit'])
    assert.ok(meshes.has(name), name)
  assert.equal(outfits.length, 3)
  for (const outfit of outfits) {
    assert.equal(outfit.length, 22)
    for (const name of outfit) if (name) assert.ok(meshes.has(name), name)
  }
  for (const [name, count] of [['Poses.bin', 5*32*22*10], ['Ground.bin', 241*241*2]]) {
    const b = read(name)
    assert.equal(b.length, 4 * count)
    assert.ok(new Float32Array(b.buffer, b.byteOffset, count).every(Number.isFinite), name)
  }
  for (const name of ['serin','garam','danbi','somyeong','H','O','R','S','handbook','journal','Atlas']) {
    const b = read('Art_' + name + '.bgra')
    const width = b.readUInt32LE(), height = b.readUInt32LE(4)
    assert.ok(width > 0 && height > 0 && width <= 4096 && height <= 4096)
    assert.equal(b.length, 8 + width * height * 4)
  }
})
