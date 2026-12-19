import mongoose from 'mongoose';

export async function connectDB(uri) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000,
  });
  console.log(`[db] Connected to MongoDB (${mongoose.connection.name})`);
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
