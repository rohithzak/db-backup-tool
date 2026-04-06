# Building BackDB: A Modern, Universal Database Backup Orchestrator

In this post, I’ll walk you through **BackDB**, a tool I developed to solve one of the most frustrating parts of devops: reliable, cross-engine database backups without the overhead of complex infrastructure.

## 🚀 The Tech Stack

BackDB is built on a high-performance, modern stack designed for speed and reliability:

- **Frontend**: **Next.js 15 (App Router)** with a glassmorphic, premium dark UI.
- **Backend**: **Node.js** leveraging the `child_process` API for native engine execution.
- **Styling**: **Tailwind CSS** for a responsive, state-of-the-art interaction layer.
- **Automation**: **Node-Cron** for high-precision background scheduling.
- **Containerization**: **Docker (Debian Bullseye-slim)**, customized with multi-repo support for various database clients.

---

## 🔐 Security Features

Security isn't just an afterthought; it's baked into the core of BackDB:

- **AES-256-CBC Encryption**: All database credentials (passwords, auth sources, etc.) are encrypted before being saved to the filesystem. Even if someone steals the configuration file, your databases remain protected.
- **Credential Masking**: The UI and API ensure that sensitive data never leaves the server once stored. SSL certificates and passwords are "masked" in all front-facing views.
- **Real-Time Streaming (SSE)**: We use **Server-Sent Events** to stream backup logs directly to the user’s browser. This provides total transparency into the backup process without exposing sensitive parameters in the logs.

---

## 🛠️ Key Pain Areas Solved

Most backup tools are either too simple or too complex. BackDB finds the "Goldilocks" zone:

### 1. The PostgreSQL Version Headache
PostgreSQL's `pg_dump` is notorious for failing if the client version is older than the server. BackDB solves this by **bundling four versions (13, 14, 15, and 16)** in a single container. You simply toggle the version you need, and the tool handles the binary pathing automatically.

### 2. "Raw Docker" Simplicity
Many modern tools force you into complex `docker-compose` setups or Kubernetes configurations. BackDB was developed with a **"Deploy in 60 Seconds"** philosophy—just a single `docker run` command with two volume mappings, and you're in production.

### 3. Cross-Platform MSSQL Backups
Backing up SQL Server from Linux is often a nightmare. BackDB includes the official **Linux `sqlpackage`**, pre-configured with the correct `SourceTrustServerCertificate` logic to reliably back up Windows-hosted SQL Servers from a Linux container.

---

## 🎨 Visual Excellence

We didn't just build a tool; we built an **experience**. BackDB features:
- A vibrant, glassmorphic UI with purple/gray gradients.
- Micro-animations for status transitions.
- Interactive log terminals that feel like a "Command Center."

## Summary
BackDB is more than just a backup script—it's a hardened, secure, and beautiful orchestrator that puts you in total control of your data, regardless of where your databases are running.
