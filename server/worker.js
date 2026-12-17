import nodemailer from 'nodemailer'
import Incident from './models/Incident.js'
import User from './models/User.js'
import { NotificationJob } from './models/workflow.js'
import { atomic, record, snapshot } from './activity.js'
import { scope } from './controllers/incidents.js'

export async function escalate(now = new Date()) {
  let count = 0
  for (let n = 0; n < 100; n++) {
    const claimed = await atomic(async () => {
      const issue = await Incident.findOneAndUpdate(
        {
          archivedAt: null,
          escalatedAt: null,
          dueAt: { $lte: now },
          status: { $in: ['Open', 'Assigned', 'In Progress', 'Reopened'] },
        },
        { $set: { escalatedAt: now }, $inc: { __v: 1 } },
        { sort: { dueAt: 1 }, returnDocument: 'after' },
      )
      if (!issue) return false
      await record(issue, null, 'Escalated', {
        ...snapshot(issue),
        escalatedAt: null,
      })
      return true
    })
    if (!claimed) break
    count++
  }
  return count
}

export function mailer(env = process.env) {
  const { SMTP_HOST, SMTP_USER, SMTP_PASSWORD, MAIL_FROM, MAIL_MODE } = env
  if (MAIL_MODE && !['smtp', 'preview'].includes(MAIL_MODE))
    throw new Error('Invalid mail mode')
  const preview = MAIL_MODE !== 'smtp'
  if (!preview && (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD || !MAIL_FROM))
    throw new Error('Missing mail settings')
  const transport = nodemailer.createTransport(
    preview
      ? { streamTransport: true, buffer: true }
      : {
          host: SMTP_HOST,
          port: 465,
          secure: true,
          auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
          connectionTimeout: 10000,
          greetingTimeout: 10000,
          socketTimeout: 15000,
        },
  )
  return {
    preview,
    send: ({ to, message, id }) =>
      transport.sendMail({
        from: preview ? 'cloudresolve@example.invalid' : MAIL_FROM,
        to: { address: to, name: '' },
        subject: 'CloudResolve incident update',
        messageId: '<' + id + '@cloudresolve.invalid>',
        text:
          message + '\n\nSign in to CloudResolve to review your notifications.',
        disableFileAccess: true,
        disableUrlAccess: true,
      }),
  }
}

export async function deliverOne(mail, now = new Date()) {
  const job = await NotificationJob.findOneAndUpdate(
    { state: { $in: ['pending', 'sending'] }, nextAttemptAt: { $lte: now } },
    {
      $set: { state: 'sending', nextAttemptAt: new Date(+now + 120000) },
      $inc: { attempts: 1 },
    },
    { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
  )
  if (!job) return false
  const finish = (changes) =>
    NotificationJob.updateOne(
      { _id: job._id, attempts: job.attempts, state: 'sending' },
      { $set: changes },
    )
  try {
    await job.populate('notification')
    const note = job.notification
    const user = note && (await User.findById(note.recipient))
    if (
      !user?.active ||
      !(await Incident.exists({ ...scope(user), _id: note.incident }))
    ) {
      await finish({ state: 'cancelled' })
      return true
    }
    await mail.send({ to: user.email, message: note.message, id: job.id })
    await finish({ state: mail.preview ? 'previewed' : 'sent' })
  } catch {
    await finish({
      state: job.attempts >= 5 ? 'failed' : 'pending',
      nextAttemptAt: new Date(+now + 60000 * 2 ** (job.attempts - 1)),
    })
  }
  return true
}
export function startWorker() {
  const mail = mailer()
  let busy = false
  async function tick() {
    if (busy) return
    busy = true
    try {
      await escalate()
      for (let i = 0; i < 30; i++) if (!(await deliverOne(mail))) break
    } catch {
      console.error(
        'CloudResolve notification cycle failed. Retrying next minute.',
      )
    } finally {
      busy = false
    }
  }
  void tick()
  setInterval(tick, 60000).unref()
}
