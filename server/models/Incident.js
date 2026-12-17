import { Schema, model } from 'mongoose'

const member = { type: Schema.Types.ObjectId, ref: 'User' }
const requiredText = (maxlength) => ({
  type: String,
  required: true,
  trim: true,
  maxlength,
})

const eventSchema = new Schema(
  {
    actor: { ...member, required: true },
    field: {
      type: String,
      required: true,
      enum: [
        'created',
        'category',
        'priority',
        'dueAt',
        'status',
        'severity',
        'assignedTo',
        'resolutionNotes',
      ],
    },
    before: { type: String, maxlength: 4000 },
    after: { type: String, maxlength: 4000 },
    at: { type: Date, default: Date.now, required: true },
  },
  { _id: false },
)

const incidentSchema = new Schema(
  {
    title: requiredText(150),
    description: requiredText(5000),
    service: requiredText(100),
    category: requiredText(80),
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category' },
    priority: {
      type: String,
      enum: ['P1', 'P2', 'P3', 'P4'],
      default: 'P3',
      required: true,
    },
    dueAt: Date,
    reopenedAt: Date,
    escalatedAt: Date,
    archivedAt: Date,
    severity: {
      type: String,
      enum: ['Critical', 'High', 'Medium', 'Low'],
      required: true,
    },
    status: {
      type: String,
      enum: [
        'Open',
        'Assigned',
        'In Progress',
        'Resolved',
        'Closed',
        'Reopened',
      ],
      default: 'Open',
      required: true,
    },
    reportedBy: { ...member, required: true, immutable: true },
    assignedTo: { ...member, default: null },
    resolutionNotes: {
      type: String,
      trim: true,
      maxlength: 4000,
      default: '',
      required() {
        return this.status === 'Resolved'
      },
    },
    resolvedAt: { type: Date, default: null },
    history: {
      type: [eventSchema],
      required: true,
      validate: {
        validator: (events) =>
          events?.[0]?.field === 'created' &&
          events.slice(1).every((event) => event && event.field !== 'created'),
        message: 'Incident history must start with exactly one creation event',
      },
    },
  },
  { timestamps: true, optimisticConcurrency: true },
)

incidentSchema.pre('validate', function () {
  if (!['Resolved', 'Closed'].includes(this.status)) this.resolvedAt = null
  else if (!this.resolvedAt) this.resolvedAt = new Date()
})

incidentSchema.index({ createdAt: -1 })
incidentSchema.index({ reportedBy: 1, createdAt: -1 })
incidentSchema.index({ assignedTo: 1, status: 1, dueAt: 1 })
incidentSchema.index({ status: 1, dueAt: 1 })
export default model('Incident', incidentSchema)
