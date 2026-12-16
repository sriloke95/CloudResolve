import mongoose from 'mongoose'

// Wait for journal acknowledgement before reporting a successful write.
export function connectDatabase(uri) {
  return mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    writeConcern: { w: 'majority', j: true },
  })
}
