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
  let uri = process.env.MONGODB_URI;
  const username = process.env.MONGODB_USERNAME;
  const password = process.env.MONGODB_PASSWORD;

  if (!uri) {
    throw new Error(
      "Please define the MONGODB_URI environment variable inside .env.local"
    );
  }

  if (username) {
    uri = uri.replace("<username>", encodeURIComponent(username));
  }
  if (password) {
    uri = uri
      .replace("<password>", encodeURIComponent(password))
      .replace("<db_password>", encodeURIComponent(password));
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    const hasEmbeddedCreds = /:\/\/[^/@]+:[^/@]+@/.test(uri);
    cached.promise = mongoose
      .createConnection(uri, {
        dbName: "barcodes",
        bufferCommands: false,
        ...(!hasEmbeddedCreds && username && password
          ? { auth: { username, password } }
          : {}),
      })
      .asPromise();
  }

  cached.conn = await cached.promise;
  return cached.conn;
}
