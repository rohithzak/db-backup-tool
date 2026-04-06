# BackDB - Universal Database Backup Tool

A robust, web-based database backup orchestrator supporting **MySQL**, **PostgreSQL** (v13-16), **MongoDB**, and **MSSQL**.

## Features
- **Modern UI**: Dark-themed dashboard with real-time log streaming via SSE.
- **Multi-Version PostgreSQL**: Built-in support for selecting specific client versions (13, 14, 15, 16).
- **Secure Credentials**: AES-256 encryption for all stored database passwords and auth sources.
- **Automated Schedules**: High-performance cron worker for recurring backups.
- **Network Ready**: Easily connects to other Docker containers via shared networks.

---

## 🐳 Deployment (Docker)

This tool is designed to be run as a standalone container.

### 1. Build the Image
```bash
docker build -t db-backup-tool .
```

### 2. Run the Container
To ensure your backups and scheduled jobs are saved on your computer, you **must** attach local folders using volumes:

```bash
docker run -d --name db-backup-app \
  -p 3000:3000 \
  --network backup-net \
  -v /absolute/path/to/your/backups:/var/backups \
  -v $(pwd)/config:/app/config \
  -e ENCRYPTION_KEY=your_secret_key_32_chars_long \
  db-backup-tool
```

> [!IMPORTANT]
> - `/var/backups`: Internal container path where backups are generated (default). Match this to your local storage folder.
> - `/app/config`: Stores your `jobs.json` file. Mapping this ensures your schedules survive container restarts.
> - `--network`: Attach this to the same network as your database containers (e.g., `backup-net`).

---

## 🛠️ Local Development (Non-Docker)

If you wish to run the project locally on your machine:

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment
Create a `.env.local` file:
```env
ENCRYPTION_KEY=your_32_character_secret_key
JOBS_FILE_PATH=./config/jobs.json
```

### 3. Run Development Server
```bash
npm run dev
```
The app will be available at `http://localhost:3000`.

---

## 🕒 Cron & Automation
The tool includes a built-in `node-cron` worker. When you schedule a routine in the UI:
1. The job is encrypted and saved to `/app/config/jobs.json`.
2. The cron worker monitors this file and triggers the backup API at the specified interval.
3. You can monitor active routines in the **"Schedules"** tab of the web interface.

---

## 🔒 Security Note
By default, the tool uses an insecure fallback key for encryption if `ENCRYPTION_KEY` is not provided. For production environments, always provide a unique 32-character key via environment variables.
