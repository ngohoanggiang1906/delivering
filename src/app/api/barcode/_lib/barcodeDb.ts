import mongoose, { Connection } from "mongoose";

interface BarcodesMongooseCache {
  conn: Connection | null;
  promise: Promise<Connection> | null;
}

declare global {
  var barcodesMongooseCache: BarcodesMongooseCache | undefined;
}

const cached: BarcodesMongooseCache = global.barcodesMongooseCache ?? {
  conn: null,
  promise: null,
};

if (!global.barcodesMongooseCache) {
  global.barcodesMongooseCache = cached;
}

/** Connect to the dedicated `barcodes` MongoDB database. */
export async function connectBarcodesDB(): Promise<Connection> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      "Please define the MONGODB_URI environment variable inside .env.local"
    );
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    cached.promise = mongoose
      .createConnection(uri, {
        dbName: "barcodes",
        bufferCommands: false,
      })
      .asPromise();
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
