// Standalone bootstrap. Keep identical in every client, including fresh checkouts.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync,
  rmdirSync, writeFileSync, linkSync, unlinkSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const workspace = basename(dirname(root)) === 'games' ? resolve(root, '../..') : dirname(root)
const repo = 'DongXGames-SubGames/subgame-ui-assets'
const shared = join(workspace, 'subgame-ui-assets')
const sha = data => createHash('sha256').update(data).digest('hex')
const stat = path => lstatSync(path, { throwIfNoEntry: false })
const fail = message => { throw new Error(message) }
const checkOnly = process.argv.includes('--check')
const media = /\.(png|jpg|webp|mp3|wav|ttf|woff2|fnt|atlas|plist|asset|fui)$/

function readLock() {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  const { integrity, ...lock } = JSON.parse(readFileSync(join(root, 'assets.lock.json'), 'utf8'))
  if (lock.schema !== 1 || lock.repository !== repo || lock.package !== pkg.name ||
      !/^[a-f0-9]{40}$/.test(lock.commit) || !Array.isArray(lock.files) ||
      integrity !== sha(JSON.stringify(lock))) fail('资源锁不匹配，请检查 assets.lock.json 和 package.json')
  const seen = new Set()
  for (const entry of lock.files) {
    if (!Array.isArray(entry) || entry.length !== 3) fail('资源记录格式错误')
    const [target, source, digest] = entry
    for (const path of [target, source]) {
      if (typeof path !== 'string' || !media.test(path) ||
          path.split('/').some(x => !/^[\p{L}\p{N}_() -][\p{L}\p{N}_.() -]*$/u.test(x) || /[. ]$/.test(x))) {
        fail('资源路径不合法 ' + path)
      }
    }
    if (!/^(public|src)\//.test(target) || !/^(hud|library|stop|visual|neon|loading)\//.test(source) ||
        seen.has(target.toLowerCase()) || !/^[a-f0-9]{64}$/.test(digest)) fail('资源映射不合法 ' + target)
    seen.add(target.toLowerCase())
  }
  return lock
}

// Never write through links or replace a developer's modified file.
function inspect(files, createDirs = false) {
  const missing = []
  for (const entry of files) {
    const [path, , digest] = entry
    let parent = root
    for (const part of path.split('/').slice(0, -1)) {
      parent = join(parent, part)
      const dir = stat(parent)
      if (dir && !dir.isDirectory()) fail('资源目录异常 ' + parent)
      if (!dir && createDirs) mkdirSync(parent)
    }
    const dest = join(root, path)
    const file = stat(dest)
    if (!file) missing.push(entry)
    else if (!file.isFile() || file.nlink !== 1 || sha(readFileSync(dest)) !== digest) {
      fail('资源已修改或版本不符，已保留原文件。请备份后移出再运行 npm run assets ' + path)
    }
  }
  return missing
}

const env = { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_NO_LAZY_FETCH: '1' }
for (const key of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR','GIT_OBJECT_DIRECTORY','GIT_ALTERNATE_OBJECT_DIRECTORIES']) delete env[key]
function git(cwd, args, input) {
  return execFileSync('git', ['--no-replace-objects', ...args], {
    cwd, env, input, maxBuffer: 128 * 1024 * 1024, timeout: 300000, stdio: ['pipe','pipe','pipe']
  })
}
function remote(dir) {
  try { return git(dir, ['config','--local','--get','remote.origin.url']).toString().trim() }
  catch { return '' }
}

function prepare(commit) {
  const https = 'https://github.com/' + repo + '.git'
  const ssh = 'git@github.com:' + repo + '.git'
  const url = /^(git@github\.com:|ssh:\/\/git@github\.com\/)/i.test(remote(root)) ? ssh : https
  if (!stat(shared)) {
    const temp = mkdtempSync(join(workspace, '.assets-clone-'))
    try {
      git(workspace, ['clone','--depth=1','--no-tags','--branch','main',url,temp])
      renameSync(temp, shared)
    } finally {
      rmSync(temp, { recursive: true, force: true })
    }
  }
  const origin = remote(shared).replace(/(\.git)?\/?$/, '.git').toLowerCase()
  if (!stat(shared).isDirectory() || !stat(join(shared,'.git')) ||
      ![https, ssh, 'ssh://git@github.com/' + repo + '.git'].some(u =>
        u.toLowerCase() === origin)) {
    fail('请核对 subgame-ui-assets 的目录和 origin 来源')
  }
  const hasCommit = () => {
    try { return git(shared, ['cat-file','-t',commit]).toString().trim() === 'commit' }
    catch { return false }
  }
  if (!hasCommit()) {
    git(shared, ['fetch','--no-tags','--no-write-fetch-head','origin',commit])
    if (!hasCommit()) fail('缺少指定公共资源版本 ' + commit)
  }
  // Keep the pinned objects reachable without changing the checkout, index or active branch.
  git(shared, ['update-ref','refs/subgame-assets/' + commit,commit])
}

// Git's object database is the shared content cache. Read pinned blobs in batches.
function hydrate(missing, commit) {
  const objects = new Map()
  for (const line of git(shared, ['ls-tree','-rz',commit]).toString().split('\0')) {
    const match = /^100644 blob ([0-9a-f]{40})\t(.+)$/.exec(line)
    if (match) objects.set(match[2], match[1])
  }
  for (let start = 0; start < missing.length; start += 32) {
    const group = missing.slice(start, start + 32)
    const ids = group.map(([, source]) => objects.get(source) || fail('母版缺失 ' + source))
    const bytes = git(shared, ['cat-file','--batch'], ids.join('\n') + '\n')
    let offset = 0
    for (const [i, [target, , digest]] of group.entries()) {
      const end = bytes.indexOf(10, offset)
      const [id, type, size] = bytes.toString('ascii', offset, end).split(' ')
      const data = bytes.subarray(end + 1, end + 1 + Number(size))
      if (id !== ids[i] || type !== 'blob' || sha(data) !== digest) fail('母版摘要错误 ' + target)
      offset = end + 2 + data.length
      const path = join(root, target)
      const temp = path + '.asset-' + process.pid
      writeFileSync(temp, data, { flag: 'wx' })
      try { linkSync(temp, path) } finally { unlinkSync(temp) }
    }
  }
}

async function main() {
  const lock = readLock()
  let missing = inspect(lock.files)
  if (checkOnly && lock.files.length && stat(join(root, '.git'))) {
    const tracked = new Set(git(root, ['ls-files','-z','--','public','src']).toString().split('\0'))
    for (const [target] of lock.files) {
      if (tracked.has(target)) fail('生成文件不应由子仓跟踪 ' + target)
    }
  }
  if (checkOnly && missing.length) fail('缺少 ' + missing[0][0] + '，请先运行 npm run assets')
  if (missing.length) {
    const mutex = join(workspace, '.subgame-assets.lock')
    const deadline = Date.now() + 600000
    for (;;) {
      try { mkdirSync(mutex); break }
      catch (e) {
        if (e.code !== 'EEXIST') throw e
        if (Date.now() > deadline) fail('等待资源锁超时，请核对持有进程 ' + mutex)
        await sleep(200)
      }
    }
    try {
      missing = inspect(lock.files, true)
      if (missing.length) {
        prepare(lock.commit)
        hydrate(missing, lock.commit)
        if (inspect(lock.files).length) fail('资源恢复不完整')
      }
    } finally { rmdirSync(mutex) }
  }
  console.log('[assets]', lock.package, lock.commit, lock.files.length, 'verified,', missing.length, 'restored')
}
main().catch(e => {
  console.error('[assets]', e.cmd ? 'Git 操作失败，请检查 Git、网络和公共仓库读取权限 ' + repo : e.message)
  process.exitCode = 1
})
