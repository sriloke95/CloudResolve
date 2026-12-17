import { Schema, model } from 'mongoose'

const ref = (name, required = true) => ({
  type: Schema.Types.ObjectId,
  ref: name,
  required,
})
const text = (maxlength) => ({
  type: String,
  trim: true,
  required: true,
  maxlength,
})

const category = new Schema(
  {
    name: text(80),
    department: text(80),
    resolver: ref('User', false),
  },
  { timestamps: true },
)

category.index(
  { name: 1 },
  {
    unique: true,
    collation: { locale: 'en', strength: 2 },
    name: 'category_unique_name',
  },
)
const session = new Schema(
  {
    user: ref('User'),
    family: { type: Schema.Types.ObjectId, required: true, index: true },
    tokenHash: {
      type: String,
      match: /^[a-f0-9]{64}$/,
      select: false,
      unique: true,
      required: true,
    },
    expiresAt: { type: Date, required: true, expires: 0 },
    revokedAt: Date,
    usedAt: Date,
  },
  { timestamps: true },
)

const comment = new Schema(
  {
    incident: ref('Incident'),
    author: ref('User'),
    body: text(4000),
  },
  { timestamps: true },
)
comment.index({ incident: 1, createdAt: 1 })

// Only record approved fields. Never store request bodies or credentials.
const audit = new Schema(
  {
    actor: ref('User', false),
    incident: ref('Incident', false),
    targetUser: ref('User', false),
    action: text(64),
    field: {
      type: String,
      enum: [
        'title',
        'description',
        'service',
        'resolutionNotes',
        'archivedAt',
        'escalatedAt',
        'status',
        'priority',
        'assignedTo',
        'role',
        'severity',
        'category',
        'dueAt',
      ],
    },
    before: { type: String, maxlength: 5000 },
    after: { type: String, maxlength: 5000 },
    at: { type: Date, required: true, default: Date.now },
  },
  { strict: 'throw', versionKey: false },
)
function immutable() {
  throw new Error('Audit events are append-only')
}
audit.pre('save', function () {
  if (!this.isNew) immutable()
})
audit.pre(
  [
    'updateOne',
    'updateMany',
    'replaceOne',
    'findOneAndUpdate',
    'findOneAndReplace',
    'findOneAndDelete',
    'deleteMany',
    'bulkWrite',
  ],
  immutable,
)
audit.pre('deleteOne', { document: true, query: true }, immutable)
audit.index({ incident: 1, at: -1 })
audit.index({ actor: 1, at: -1 })
audit.index({ action: 1, at: -1 })
audit.index({ at: -1 })

const notification = new Schema(
  {
    recipient: ref('User'),
    incident: ref('Incident'),
    message: text(500),
    readAt: Date,
    eventKey: { ...text(200), unique: true },
  },
  { timestamps: true },
)
notification.index({ recipient: 1, readAt: 1, createdAt: -1 })

const job = new Schema(
  {
    notification: { ...ref('Notification'), unique: true },
    state: {
      type: String,
      enum: ['pending', 'sending', 'sent', 'previewed', 'failed', 'cancelled'],
      default: 'pending',
      required: true,
    },
    attempts: { type: Number, default: 0, min: 0 },
    nextAttemptAt: { type: Date, default: Date.now, required: true },
  },
  { timestamps: true },
)
job.index({ state: 1, nextAttemptAt: 1 })

export const Category = model('Category', category)
export const Session = model('Session', session)
export const Comment = model('Comment', comment)
export const AuditLog = model('AuditLog', audit)
export const Notification = model('Notification', notification)
export const NotificationJob = model('NotificationJob', job)
