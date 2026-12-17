import { Category } from '../models/workflow.js'
import User from '../models/User.js'
import { checkId, fail, fields } from '../middleware/http.js'

const normalize = (name) => name.trim().replace(/\s+/g, ' ')
const eligible = { role: 'Resolver', active: true }
export async function verifyMember(id) {
  if (id == null) return
  checkId(id)
  if (!(await User.exists({ _id: id, ...eligible })))
    fail(400, 'Choose an active resolver')
}
export async function routeFor(name) {
  if (!name?.trim() || name.trim().length > 80)
    fail(400, 'Provide a valid category')
  const rule = await Category.findOne({ name: normalize(name) }).collation({
    locale: 'en',
    strength: 2,
  })
  if (!rule)
    return { category: normalize(name), categoryId: null, assignedTo: null }
  const assignedTo =
    rule.resolver && (await User.exists({ _id: rule.resolver, ...eligible }))
      ? rule.resolver
      : null
  return { category: rule.name, categoryId: rule._id, assignedTo }
}
export async function categories(req, res) {
  const rules = await Category.find()
    .sort({ name: 1 })
    .populate({ path: 'resolver', match: eligible, select: 'name' })
  res.json({
    data: rules.map(({ name, department, resolver }) => ({
      name,
      department,
      resolver: req.user.role === 'Admin' ? resolver : (resolver?.name ?? null),
    })),
  })
}
export async function configure(req, res) {
  const { name, department, assignedTo } = fields(req.body, [
    'name',
    'department',
    'assignedTo',
  ])
  if (
    !name?.trim() ||
    name.trim().length > 80 ||
    !department?.trim() ||
    assignedTo === undefined
  )
    fail(400, 'Provide category, department and resolver choice')
  await verifyMember(assignedTo)
  const rule = await Category.findOneAndUpdate(
    { name: normalize(name) },
    { $set: { department, resolver: assignedTo } },
    {
      upsert: true,
      returnDocument: 'after',
      runValidators: true,
      collation: { locale: 'en', strength: 2 },
    },
  )
  res.json({ data: rule })
}
