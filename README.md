# BackDB - Secure Database Backup Engine

BackDB is a modern, web-based tool for manual and automated backups of MySQL, PostgreSQL, MongoDB, and MSSQL databases. It features AES-256 encryption, real-time streaming logs, and a clean dark-themed UI.

## Getting Started (Docker - Recommended)

The easiest way to run BackDB with persistence is via Docker Compose.

### 1. Configure Persistence
BackDB expects two main volumes for persistence:
- `./config`: Stores `jobs.json` (your scheduled backup routines).
- `./backups`: The root directory where backup files are saved.

### 2. Set Encryption Key
For production, you **must** set a 32-character string as your `ENCRYPTION_KEY`.

### 3. Run with Docker Compose
```bash
# Start the engine
docker-compose up -d --build
```

Access the UI at [http://localhost:3000](http://localhost:3000).

## Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `ENCRYPTION_KEY` | 32-char key for AES-256 | `default_insecure...` |
| `JOBS_FILE_PATH` | Path to the jobs config | `/app/config/jobs.json` |
| `NODE_ENV` | App environment | `development` |

## Manual Development

If you prefer to run it locally without Docker:

```bash
npm install
npm run dev
```

Note: You will need the relative database client tools (`mysqldump`, `pg_dump`, `mongodump`, `sqlpackage`) installed on your host system for manual execution to work.

## License
MIT
