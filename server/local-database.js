import { MongoMemoryReplSet } from 'mongodb-memory-server-core'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

export async function startLocal() {
  const dbPath = resolve('.local-db')
  await mkdir(dbPath, { recursive: true })
  // A persistent replica member must keep its original host and port across processes.
  const marker = resolve(dbPath, 'cloudresolve-port')
  let port
  try {
    port = Number(await readFile(marker, 'utf8'))
    if (!Number.isInteger(port) || port < 1024 || port > 65535)
      throw new Error('Invalid local MongoDB port marker')
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }
  const db = await MongoMemoryReplSet.create({
    instanceOpts: [{ dbPath, port }],
    replSet: { count: 1, ip: '127.0.0.1', storageEngine: 'wiredTiger' },
  })
  if (!port)
    await writeFile(marker, String(db.servers[0].instanceInfo.port), {
      flag: 'wx',
    })
  return db
}
