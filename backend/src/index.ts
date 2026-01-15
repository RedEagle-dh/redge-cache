import { Elysia, t } from "elysia";
import { cors } from "@elysiajs/cors";
import { nanoid } from "nanoid";
import { db, schema } from "./db";
import { eq, sql } from "drizzle-orm";
import { getRedisForUser, getRedisConnectionInfo } from "./redis";

// In-memory session store (MVP simplicity)
const sessions = new Map<string, { userId: string; email: string }>();

// Simple password hashing using Bun's built-in
async function hashPassword(password: string): Promise<string> {
  return await Bun.password.hash(password, { algorithm: "bcrypt" });
}

async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return await Bun.password.verify(password, hash);
}

// Generate random password for Redis DB
function generateRedisPassword(): string {
  return nanoid(16);
}

// Find next available Redis DB index (0-15)
async function getNextRedisDbIndex(): Promise<number> {
  const usedIndexes = await db
    .select({ index: schema.databases.redisDbIndex })
    .from(schema.databases)
    .where(eq(schema.databases.status, "active"));

  const used = new Set(usedIndexes.map((r) => r.index));
  for (let i = 0; i < 16; i++) {
    if (!used.has(i)) return i;
  }
  throw new Error("No available Redis database slots");
}

const app = new Elysia()
  .use(
    cors({
      origin: process.env.CORS_ORIGIN || "http://localhost:3001",
      credentials: true,
    })
  )

  // Auth middleware - adds session to context
  .derive(({ cookie }) => {
    const sessionId = cookie.session?.value as string | undefined;
    const session = sessionId ? sessions.get(sessionId) : null;
    return { session };
  })

  // Health check
  .get("/health", () => ({ status: "ok" }))

  // Auth routes
  .post(
    "/auth/register",
    async ({ body, cookie }) => {
      const { email, password } = body;

      // Check if email exists
      const existing = await db.query.users.findFirst({
        where: eq(schema.users.email, email),
      });
      if (existing) {
        throw new Error("Email already registered");
      }

      // Create user
      const userId = nanoid();
      const passwordHash = await hashPassword(password);
      await db.insert(schema.users).values({
        id: userId,
        email,
        passwordHash,
      });

      // Auto-create Redis database for user
      const dbId = nanoid();
      const redisDbIndex = await getNextRedisDbIndex();
      const redisPassword = generateRedisPassword();
      await db.insert(schema.databases).values({
        id: dbId,
        userId,
        name: "my-redis-db",
        redisDbIndex,
        redisPassword,
      });

      // Create session
      const sessionId = nanoid(32);
      sessions.set(sessionId, { userId, email });
      cookie.session.set({
        value: sessionId,
        httpOnly: true,
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7, // 7 days
        path: "/",
      });

      return { userId, email };
    },
    {
      body: t.Object({
        email: t.String({ format: "email" }),
        password: t.String({ minLength: 6 }),
      }),
    }
  )

  .post(
    "/auth/login",
    async ({ body, cookie }) => {
      const { email, password } = body;

      const user = await db.query.users.findFirst({
        where: eq(schema.users.email, email),
      });
      if (!user) {
        throw new Error("Invalid credentials");
      }

      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        throw new Error("Invalid credentials");
      }

      // Create session
      const sessionId = nanoid(32);
      sessions.set(sessionId, { userId: user.id, email: user.email });
      cookie.session.set({
        value: sessionId,
        httpOnly: true,
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 7, // 7 days
        path: "/",
      });

      return { userId: user.id, email: user.email };
    },
    {
      body: t.Object({
        email: t.String({ format: "email" }),
        password: t.String(),
      }),
    }
  )

  .post("/auth/logout", ({ cookie }) => {
    const sessionId = cookie.session?.value as string | undefined;
    if (sessionId) {
      sessions.delete(sessionId);
      cookie.session.remove();
    }
    return { ok: true };
  })

  .get("/auth/me", ({ session }) => {
    if (!session) {
      throw new Error("Not authenticated");
    }
    return { userId: session.userId, email: session.email };
  })

  // Database info
  .get("/database/info", async ({ session }) => {
    if (!session) {
      throw new Error("Not authenticated");
    }

    const userDb = await db.query.databases.findFirst({
      where: eq(schema.databases.userId, session.userId),
    });

    if (!userDb) {
      throw new Error("Database not found");
    }

    const redisInfo = getRedisConnectionInfo();
    const connectionString = `redis://:${userDb.redisPassword}@${redisInfo.host}:${redisInfo.port}/${userDb.redisDbIndex}`;

    return {
      id: userDb.id,
      name: userDb.name,
      redisHost: redisInfo.host,
      redisPort: redisInfo.port,
      redisPassword: userDb.redisPassword,
      redisDbIndex: userDb.redisDbIndex,
      connectionString,
      httpEndpoint: `${process.env.API_URL || "http://localhost:3000"}/redis`,
      createdAt: userDb.createdAt.toISOString(),
    };
  })

  // Redis proxy endpoints
  .get("/redis/get/:key", async ({ params, session }) => {
    if (!session) throw new Error("Not authenticated");
    const redis = await getRedisForUser(session.userId);
    const value = await redis.get(params.key);
    return { value };
  })

  .post(
    "/redis/set/:key",
    async ({ params, body, session }) => {
      if (!session) throw new Error("Not authenticated");
      const redis = await getRedisForUser(session.userId);

      if (body.ex) {
        await redis.setEx(params.key, body.ex, body.value);
      } else {
        await redis.set(params.key, body.value);
      }
      return { ok: true };
    },
    {
      body: t.Object({
        value: t.String(),
        ex: t.Optional(t.Number()),
      }),
    }
  )

  .delete("/redis/del/:key", async ({ params, session }) => {
    if (!session) throw new Error("Not authenticated");
    const redis = await getRedisForUser(session.userId);
    await redis.del(params.key);
    return { ok: true };
  })

  .post("/redis/incr/:key", async ({ params, session }) => {
    if (!session) throw new Error("Not authenticated");
    const redis = await getRedisForUser(session.userId);
    const value = await redis.incr(params.key);
    return { value };
  })

  .post(
    "/redis/expire/:key",
    async ({ params, body, session }) => {
      if (!session) throw new Error("Not authenticated");
      const redis = await getRedisForUser(session.userId);
      await redis.expire(params.key, body.seconds);
      return { ok: true };
    },
    {
      body: t.Object({
        seconds: t.Number(),
      }),
    }
  )

  .get("/redis/ttl/:key", async ({ params, session }) => {
    if (!session) throw new Error("Not authenticated");
    const redis = await getRedisForUser(session.userId);
    const ttl = await redis.ttl(params.key);
    return { ttl };
  })

  // Error handler
  .onError(({ error, set }) => {
    console.error(error);
    set.status = 400;
    const message = error instanceof Error ? error.message : String(error);
    return { error: message };
  })

  .listen(3000);

console.log(`Backend running at http://localhost:${app.server?.port}`);
