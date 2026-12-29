import { existsSync } from 'node:fs';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server-core';

/** Starts a private, throwaway MongoDB. Never reads MONGODB_URI, so real data cannot be touched. */
export async function startDb() {
  const local = ['8.3', '8.2', '8.0', '7.0'].map(v => `C:/Program Files/MongoDB/Server/${v}/bin/mongod.exe`).find(existsSync);
  const systemBinary = process.env.MONGOMS_SYSTEM_BINARY || local;
  const server = await MongoMemoryServer.create({ instance: { launchTimeout: 90_000 }, ...(systemBinary ? { binary: { systemBinary, checkMD5: false } } : {}) });
  await mongoose.connect(server.getUri('test'), { autoIndex: false });
  return async () => {
    await mongoose.disconnect();
    await server.stop();
  };
}
