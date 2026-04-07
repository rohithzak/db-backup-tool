# BackDB - Universal Database Backup Tool

A robust, web-based database backup orchestrator supporting **MySQL**, **PostgreSQL** (v13-16), **MongoDB**, and **MSSQL**.

## Features
- **Modern UI**: Dark-themed dashboard with real-time log streaming via SSE.
- **Multi-Version PostgreSQL**: Support for selecting specific client versions (13, 14, 15, 16).
- **Secure Credentials**: AES-256 encryption for stored database passwords.
- **Automated Schedules**: High-performance cron worker for recurring backups.
- **One-Container Deployment**: Everything bundled into a single standalone Docker image.

---

## 🐳 Deployment (Docker)

### 1. Build the Image
```bash
docker build -t db-backup-tool .
```

### 2. Run the Container
Attach local folders to ensure your backups and schedules are saved on your host machine:

```bash
docker run -d --name db-backup-app \
  -p 3000:3000 \
  -v /absolute/path/to/your/backups:/var/backups \
  -v $(pwd)/config:/app/config \
  db-backup-tool
```

> [!IMPORTANT]
> - `/var/backups`: Internal folder for backups (default).
> - `/app/config`: Stores your `jobs.json` (schedules) to ensure they survive restarts.
> - **Note**: If your databases are in other containers, you may need to add `--network backup-net`.

---

## 🛠️ Local Development (Non-Docker)

1. **Install Dependencies**: `npm install`
2. **Configure Environment**: Set `ENCRYPTION_KEY` and `JOBS_FILE_PATH` in `.env.local` (optional).
3. **Run Dev Server**: `npm run dev`

---

## 🕒 Cron & Automation
The tool includes a built-in worker that monitors `/app/config/jobs.json`. When you schedule a routine in the UI, it is securely stored and triggered automatically. You can manage these in the **"Schedules"** tab.
