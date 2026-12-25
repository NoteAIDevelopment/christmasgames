import { MongoClient, Db } from "mongodb";

declare global {
  var mongoClientPromise: Promise<MongoClient> | undefined;
  var playerIndexesPromise: Promise<void> | undefined;
}

function requiredUri() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not configured");
  return uri;
}

export async function getDatabase(): Promise<Db> {
  if (!global.mongoClientPromise) {
    global.mongoClientPromise = new MongoClient(requiredUri(), {
      serverSelectionTimeoutMS: 8_000,
    })
      .connect()
      .catch((error: unknown) => {
        global.mongoClientPromise = undefined;
        throw error;
      });
  }
  const client = await global.mongoClientPromise;
  return client.db(process.env.MONGODB_DB || "christmas_games");
}

export async function ensurePlayerIndexes(db: Db): Promise<void> {
  if (!global.playerIndexesPromise) {
    global.playerIndexesPromise = (async () => {
      const players = db.collection("players");
      const collectionExists = await db
        .listCollections({ name: "players" }, { nameOnly: true })
        .hasNext();
      const indexes = collectionExists ? await players.listIndexes().toArray() : [];
      const hasCaseInsensitiveUniqueIndex = indexes.some(
        (index) =>
          index.unique === true &&
          index.key.username === 1 &&
          Object.keys(index.key).length === 1 &&
          index.collation?.locale === "en" &&
          index.collation?.strength === 2
      );

      if (!hasCaseInsensitiveUniqueIndex) {
        await players.createIndex(
          { username: 1 },
          {
            name: "username_case_insensitive_unique",
            unique: true,
            collation: { locale: "en", strength: 2 },
          }
        );
      }
    })().catch((error: unknown) => {
      global.playerIndexesPromise = undefined;
      throw error;
    });
  }

  await global.playerIndexesPromise;
}
