import { MongoClient, Db } from "mongodb";

declare global {
  var mongoClientPromise: Promise<MongoClient> | undefined;
}

function requiredUri() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured");
  return uri;
}

export async function getDatabase(): Promise<Db> {
  if (!global.mongoClientPromise) {
    global.mongoClientPromise = new MongoClient(requiredUri()).connect();
  }
  const client = await global.mongoClientPromise;
  const db = client.db(process.env.MONGODB_DB || "christmas_games");
  const players = db.collection("players");
  await players.createIndex(
    { username: 1 },
    { unique: true, collation: { locale: "en", strength: 2 } }
  );
  return db;
}
