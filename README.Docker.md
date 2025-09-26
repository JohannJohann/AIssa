# Docker Setup for Aissa Backend

This document explains how to run the Aissa backend application using Docker with PostgreSQL.

## Prerequisites

- Docker and Docker Compose installed on your system
- Your API keys for OpenAI and Pinecone

## Quick Start

1. **Set up environment variables:**

   ```bash
   cp .env.docker .env
   ```

   Then edit `.env` and add your actual API keys:
   - `OPENAI_API_KEY`: Your OpenAI API key
   - `PINECONE_API_KEY`: Your Pinecone API key

2. **Build and start the services:**

   ```bash
   docker-compose up --build
   ```

3. **Access the application:**
   - Backend API: http://localhost:8000
   - PostgreSQL: localhost:5432 (username, password, database: aissa-db)

## Services

### PostgreSQL Database

- **Image**: postgres:15-alpine
- **Port**: 5432
- **Database**: aissa-db
- **Username**: postgres
- **Password**: jojo
- **Volume**: postgres_data (persistent storage)

### Backend Application

- **Build**: Uses local Dockerfile
- **Port**: 8000
- **Features**:
  - Automatic Prisma migrations on startup
  - Health check dependency on PostgreSQL
  - Non-root user for security
  - Persistent uploads volume

## Commands

### Start services in background:

```bash
docker-compose up -d
```

### View logs:

```bash
docker-compose logs -f backend
docker-compose logs -f postgres
```

### Stop services:

```bash
docker-compose down
```

### Rebuild and restart:

```bash
docker-compose down
docker-compose up --build
```

### Access database directly:

```bash
docker-compose exec postgres psql -U postgres -d aissa-db
```

### Run Prisma commands:

```bash
docker-compose exec backend npx prisma studio
docker-compose exec backend npx prisma migrate reset
```

## Troubleshooting

### Database Connection Issues

- Ensure PostgreSQL is healthy: `docker-compose ps`
- Check logs: `docker-compose logs postgres`
- Verify environment variables in `.env`

### Migration Issues

- Reset database: `docker-compose exec backend npx prisma migrate reset`
- Check migration status: `docker-compose exec backend npx prisma migrate status`

### Application Issues

- Check backend logs: `docker-compose logs backend`
- Rebuild image: `docker-compose build --no-cache backend`

## Development

For development with hot reload, you can override the command:

```bash
docker-compose run --rm -p 8000:8000 backend npm run start:dev
```

## Production

For production deployment:

1. Update environment variables in `.env`
2. Consider using Docker secrets for sensitive data
3. Set up proper backup strategy for PostgreSQL volume
4. Configure reverse proxy (nginx) if needed
