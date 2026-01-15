FROM oven/bun:1-alpine

WORKDIR /app

# Copy package files
COPY package.json bun.lock* ./

# Install dependencies
RUN bun install --frozen-lockfile || bun install

# Copy source
COPY . .

# Push database schema (creates tables if they don't exist)
# This runs on each container start to ensure schema is up to date
CMD ["sh", "-c", "bun run db:push && bun run start"]
