import { Schema, model } from 'mongoose'

const member = { type: Schema.Types.ObjectId, ref: 'User' }
const requiredText = maxlength => ({ type: String, required: true, trim: true, maxlength })

const eventSchema = new Schema({
  actor: { ...member, required: true },
  field: { type: String, required: true,
    enum: ['created', 'status', 'severity', 'assignedTo', 'resolutionNotes'] },
  before: { type: String, maxlength: 4000 },
  after: { type: String, maxlength: 4000 },
  at: { type: Date, default: Date.now, required: true }
}, { _id: false })

const incidentSchema = new Schema({
  title: requiredText(150),
  description: requiredText(5000),
  service: requiredText(100),
  category: requiredText(80),
  severity: { type: String, enum: ['Critical', 'High', 'Medium', 'Low'], required: true },
  status: { type: String, enum: ['Open', 'In Progress', 'Resolved'], default: 'Open', required: true },
  reportedBy: { ...member, required: true, immutable: true },
  assignedTo: { ...member, default: null },
  resolutionNotes: {
    type: String, trim: true, maxlength: 4000, default: '',
    required() { return this.status === 'Resolved' }
  },
  resolvedAt: { type: Date, default: null },
  history: {
    type: [eventSchema],
    required: true,
    validate: {
      validator: events => events?.[0]?.field === 'created' &&
        events.slice(1).every(event => event && event.field !== 'created'),
      message: 'Incident history must start with exactly one creation event'
    }
  }
}, { timestamps: true, optimisticConcurrency: true })

incidentSchema.pre('validate', function () {
  if (this.status !== 'Resolved') this.resolvedAt = null
  else if (!this.resolvedAt) this.resolvedAt = new Date()
})

incidentSchema.index({ createdAt: -1 })
export default model('Incident', incidentSchema)
