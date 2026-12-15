// Подключение к MongoDB через Mongoose. Если база недоступна при старте,
// API работает без отзывов и истории чата и повторяет попытку в фоне.
const mongoose = require('mongoose');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/medconnect';
const RETRY_MS = 10000;

let listenersAttached = false;

async function connectMongo() {
  if (!listenersAttached) {
    listenersAttached = true;
    mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
    mongoose.connection.on('reconnected', () => console.log('MongoDB reconnected'));
  }
  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    console.log('MongoDB connected:', mongoose.connection.name);
  } catch (err) {
    console.error(`MongoDB connection error: ${err.message}. Retry in ${RETRY_MS / 1000}s`);
    setTimeout(() => connectMongo(), RETRY_MS).unref();
  }
  return mongoose.connection;
}

const isMongoConnected = () => mongoose.connection.readyState === 1;

module.exports = { connectMongo, isMongoConnected, mongoose, MONGO_URI };
