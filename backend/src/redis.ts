import { createClient } from "redis";
import { db, schema } from "./db";
import { eq } from "drizzle-orm";

const REDIS_HOST = process.env.REDIS_HOST || "localhost";
const REDIS_PORT = parseInt(process.env.REDIS_PORT || "6379");
const REDIS_PASSWORD = process.env.REDIS_PASSWORD || "";

type RedisClient = ReturnType<typeof createClient>;

// Cache Redis clients by database index
const redisClients = new Map<number, RedisClient>();

export async function getRedisClient(dbIndex: number): Promise<RedisClient> {
  if (redisClients.has(dbIndex)) {
    return redisClients.get(dbIndex)!;
  }

  const client = createClient({
    socket: {
      host: REDIS_HOST,
      port: REDIS_PORT,
    },
    password: REDIS_PASSWORD || undefined,
    database: dbIndex,
  });

  client.on("error", (err) => {
    console.error(`Redis client error (db ${dbIndex}):`, err);
  });

  await client.connect();
  redisClients.set(dbIndex, client);
  return client;
}

export async function getRedisForUser(userId: string): Promise<RedisClient> {
  const userDb = await db.query.databases.findFirst({
    where: eq(schema.databases.userId, userId),
  });

  if (!userDb) {
    throw new Error("Database not found for user");
  }

  return getRedisClient(userDb.redisDbIndex);
}

export function getRedisConnectionInfo() {
  return {
    host: REDIS_HOST,
    port: REDIS_PORT,
  };
}
