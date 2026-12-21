// Save the actual build inputs before running vite, then verify them after.
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const sha = (data) => createHash('sha256').update(data).digest('hex')
async function files(dir) {
  const children = await readdir(dir, { withFileTypes: true })
  const list = []
  for (const item of children) {
    const path = dir + '/' + item.name
    if (item.isDirectory()) list.push(...(await files(path)))
    else if (item.isFile()) list.push(path)
    else throw new Error('Non-local input: ' + path)
  }
  return list.sort()
}
async function digest(paths) {
  const hashes = {}
  for (const file of paths) hashes[file] = sha(await readFile(file))
  return { tree: sha(JSON.stringify(hashes)), hashes }
}
const inputs = await digest([
  'package.json',
  'pnpm-lock.yaml',
  'vite.config.ts',
  'tsconfig.json',
  'index.html',
  'gold-of-olympus.html',
  ...(await files('src')),
  ...(await files('public')),
])
await mkdir('.cache', { recursive: true })
const record = '.cache/olympus-input.json'
if (process.argv[2] === 'before') {
  await writeFile(record, JSON.stringify(inputs, null, 2))
} else {
  assert.deepEqual(inputs, JSON.parse(await readFile(record, 'utf8')), 'Build inputs changed')
  const outputs = await digest(await files('build'))
  const entry = await readFile('build/gold-of-olympus.html', 'utf8')
  await writeFile('.cache/olympus-build.json', JSON.stringify({ inputs, outputs }, null, 2))
  console.log('Output', outputs.tree, entry.match(/main-[\w-]+\.js/)[0])
}
console.log('Inputs', inputs.tree)
