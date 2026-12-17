import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { env } from './env.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let memoryServer = null;
let activeDbMode = 'external';

export function getDbMode() {
  return activeDbMode;
}

export async function connectDB({ forceMemory = false } = {}) {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const shouldForceMemory = forceMemory || env.useInMemoryMongo === 'true';

  if (!shouldForceMemory) {
    try {
      await mongoose.connect(env.mongoUri, {
        dbName: 'optifactory',
        serverSelectionTimeoutMS: 5000,
      });
      activeDbMode = 'mongodb-atlas-or-external';
      console.log('[DB] Connected to external MongoDB (db: optifactory)');
      return mongoose.connection;
    } catch (err) {
      if (env.useInMemoryMongo !== 'auto') {
        throw err;
      }
      console.warn(
        `[DB] External MongoDB unreachable (${err.message}). Starting local MongoMemoryServer...`
      );
    }
  }

  const dbPath = path.resolve(__dirname, '../../.data/mongodb');
  if (!forceMemory) {
    fs.mkdirSync(dbPath, { recursive: true });
  }

  const opts = forceMemory
    ? {}
    : {
        instance: {
          dbPath,
          storageEngine: 'wiredTiger',
        },
      };

  try {
    memoryServer = await MongoMemoryServer.create(opts);
  } catch (err) {
    // Fallback to pure ephemeral memory if wiredTiger lock or binary issue occurs
    console.warn(`[DB] Persistent memory-server init fallback (${err.message}), using ephemeral storage.`);
    memoryServer = await MongoMemoryServer.create();
  }

  const uri = memoryServer.getUri('optifactory');
  await mongoose.connect(uri);
  activeDbMode = forceMemory ? 'memory-ephemeral' : 'mongodb-memory-server';
  console.log(`[DB] Connected to ${activeDbMode} (${uri})`);
  return mongoose.connection;
}

export async function disconnectDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
