import mongoose, { Connection } from "mongoose";

const MONGODB_URI = process.env.MONGODB_URI;

if (!MONGODB_URI) {
  throw new Error(
    "Please define the MONGODB_URI environment variable inside .env.local"
  );
}

interface CleanerMongooseCache {
  conn: Connection | null;
  promise: Promise<Connection> | null;
}

declare global {
  var cleanerMongooseCache: CleanerMongooseCache | undefined;
}

const cached: CleanerMongooseCache = global.cleanerMongooseCache ?? {
  conn: null,
  promise: null,
};

if (!global.cleanerMongooseCache) {
  global.cleanerMongooseCache = cached;
}

export async function connectCleanerDB(): Promise<Connection> {
  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .createConnection(MONGODB_URI!, {
        dbName: "cleaner",
        bufferCommands: false,
      })
      .asPromise();
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
