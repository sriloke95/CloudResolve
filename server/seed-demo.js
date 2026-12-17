import bcrypt from 'bcrypt'
import mongoose from 'mongoose'
import { deadline } from './controllers/workflow.js'
import Incident from './models/Incident.js'
import User from './models/User.js'
import { Category } from './models/workflow.js'

export async function seedDemo(db) {
  const connection = mongoose.connection
  const member = db.servers[0].instanceInfo
  if (
    connection.name !== 'demo' ||
    connection.host !== '127.0.0.1' ||
    connection.port !== member.port ||
    !member.tmpDir ||
    member.dbPath !== member.tmpDir
  )
    throw new Error('Expected the disposable demo database')

  // This password is public and only valid for the lifetime of the demo.
  const passwordHash = await bcrypt.hash('CloudDemo24!', 12)
  const [, resolver, reporter] = await User.insertMany(
    [
      ['Admin', 'Jo Lee'],
      ['Resolver', 'Sam Rivera'],
      ['Reporter', 'Alex Morgan'],
    ].map(([role, name]) => ({
      role,
      name,
      passwordHash,
      email: role.toLowerCase() + '@example.org',
    })),
  )
  const category = await Category.create({
    name: 'API',
    department: 'Operations',
    resolver: resolver._id,
  })
  const samples = [
    [
      'Checkout',
      'Payment requests time out',
      'Customers see a timeout when paying.',
      'High',
      'P1',
    ],
    [
      'Catalog',
      'Product search returns stale prices',
      'Search prices differ from item pages.',
      'Medium',
      'P2',
    ],
    [
      'Shipping',
      'Tracking link is missing',
      'The shipment response omits the tracking URL.',
      'Low',
      'P3',
    ],
  ]
  await Incident.insertMany(
    samples.map(([service, title, description, severity, priority]) => ({
      service,
      title,
      description,
      severity,
      priority,
      dueAt: deadline(priority),
      category: category.name,
      categoryId: category._id,
      status: 'Assigned',
      reportedBy: reporter._id,
      assignedTo: resolver._id,
      history: [{ actor: reporter._id, field: 'created', after: resolver.id }],
    })),
  )
}
