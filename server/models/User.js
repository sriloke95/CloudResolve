import { Schema, model } from 'mongoose'

const userSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: {
    type: String, required: true, trim: true, lowercase: true,
    unique: true, maxlength: 254, match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
  },
  passwordHash: { type: String, required: true, select: false }
}, {
  timestamps: true,
  // select:false affects queries only. Newly created documents still contain the hash.
  toJSON: {
    transform(_document, result) {
      delete result.passwordHash
      return result
    }
  }
})

export default model('User', userSchema)
