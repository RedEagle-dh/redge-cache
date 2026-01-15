# OpenStash MVP

Self-hosted Redis-as-a-Service (super simple version).

## Features

- Register and get your own Redis database automatically
- Use via HTTP API or native Redis protocol
- Simple dashboard with connection info
- Quick test buttons to verify your database works

## Quick Start

### Using Docker Compose (Recommended)

```bash
# Start all services
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

Then open http://localhost:3001 and register an account.

### Local Development

**Backend:**

```bash
cd backend
bun install
cp .env.example .env
# Start Postgres and Redis separately, then:
bun run db:push
bun run dev
```

**Frontend:**

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

## API

All endpoints require session authentication (via cookies).

### Auth

```bash
# Register
curl -X POST http://localhost:3000/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "password": "password123"}' \
  -c cookies.txt

# Login
curl -X POST http://localhost:3000/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "user@example.com", "password": "password123"}' \
  -c cookies.txt

# Get current user
curl http://localhost:3000/auth/me -b cookies.txt

# Logout
curl -X POST http://localhost:3000/auth/logout -b cookies.txt
```

### Database Info

```bash
# Get connection details
curl http://localhost:3000/database/info -b cookies.txt
```

### Redis Operations

```bash
# Set a key
curl -X POST http://localhost:3000/redis/set/mykey \
  -H "Content-Type: application/json" \
  -d '{"value": "hello world"}' \
  -b cookies.txt

# Set with expiry (in seconds)
curl -X POST http://localhost:3000/redis/set/mykey \
  -H "Content-Type: application/json" \
  -d '{"value": "expires in 60s", "ex": 60}' \
  -b cookies.txt

# Get a key
curl http://localhost:3000/redis/get/mykey -b cookies.txt

# Delete a key
curl -X DELETE http://localhost:3000/redis/del/mykey -b cookies.txt

# Increment a key
curl -X POST http://localhost:3000/redis/incr/counter -b cookies.txt

# Set expiry on existing key
curl -X POST http://localhost:3000/redis/expire/mykey \
  -H "Content-Type: application/json" \
  -d '{"seconds": 300}' \
  -b cookies.txt

# Get TTL
curl http://localhost:3000/redis/ttl/mykey -b cookies.txt
```

## Tech Stack

- **Backend:** ElysiaJS + Bun
- **Frontend:** TanStack Start + React
- **Database:** PostgreSQL (user data)
- **Cache:** Redis (user databases)
- **UI:** Tailwind CSS

## Architecture

Each user gets their own Redis database using Redis's built-in database index (0-15). This means:

- Up to 16 users can be supported in the MVP
- Each user's data is isolated
- Uses a single Redis instance (simple deployment)

## Helpful Commands

```bash
# Reset everything (including data)
docker-compose down -v

# Backend shell
docker-compose exec backend sh

# Connect to Redis CLI
docker-compose exec redis redis-cli -a devpassword

# Connect to PostgreSQL
docker-compose exec postgres psql -U postgres -d openstash
```

## License

MIT
