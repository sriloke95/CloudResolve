import User from '../models/User.js'
import Incident from '../models/Incident.js'
import * as workflow from '../models/workflow.js'

// The preview uses raw collections so Mongoose defaults cannot mask missing fields.
const additions = [
  [User, 'role', 'Reporter'],
  [User, 'active', true],
  [Incident, 'priority', 'P3'],
]

export async function prepare(connection, apply = false) {
  const db = connection.db
  const names = (
    await db.listCollections({}, { nameOnly: true }).toArray()
  ).map((c) => c.name)
  for (const name of ['users', 'incidents']) {
    if (!names.includes(name))
      throw new Error('Expected CloudResolve collections are missing')
  }
  async function backfill(session) {
    const counts = {}
    for (const [Model, key, value] of additions) {
      const name = Model.collection.name
      const collection = db.collection(name)
      const missing = { [key]: { $exists: false } }
      const allowed = Model.schema.path(key).enumValues ?? [true, false]
      const invalid = {
        [key]: { $exists: true },
        $expr: { $not: [{ $in: ['$' + key, allowed] }] },
      }
      if (
        await collection.findOne(invalid, { session, projection: { _id: 1 } })
      )
        throw new Error('Invalid existing value in ' + name + '.' + key)
      counts[name + '.' + key] = session
        ? (
            await collection.updateMany(
              missing,
              { $set: { [key]: value } },
              { session },
            )
          ).modifiedCount
        : await collection.countDocuments(missing)
    }
    return counts
  }

  const preview = await backfill()
  if (!apply) return preview
  const hello = await db.admin().command({ hello: 1 })
  if (!hello.setName && hello.msg !== 'isdbgrid')
    throw new Error('Apply requires a replica set or mongos')
  // Index creation is additive, separate from the data transaction. Never drop indexes.
  for (const Model of [User, Incident, ...Object.values(workflow)]) {
    const bound =
      connection.models[Model.modelName] ??
      connection.model(Model.modelName, Model.schema)
    await bound.createIndexes()
  }
  return connection.transaction(backfill, { writeConcern: { w: 'majority' } })
}
