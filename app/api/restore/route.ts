import { NextRequest } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { 
    dbType, host, port, username, password, database, 
    backupFilePath, dbVersion, caCert, clientCert, clientKey,
    dropExisting // Optional: Drop before restore
  } = body;

  let tempFiles: string[] = [];

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      const sendLog = (msg: string) => controller.enqueue(encoder.encode(msg + '\n'));
      const sendError = (msg: string) => controller.enqueue(encoder.encode(`[ERROR] ${msg}\n`));

      if (!dbType || !username || !database || !backupFilePath) {
        sendError('Missing required fields');
        controller.close();
        return;
      }

      if (!fs.existsSync(backupFilePath)) {
        sendError(`Backup file not found: ${backupFilePath}`);
        controller.close();
        return;
      }

      const createTempCert = (content: string, prefix: string) => {
        const filePath = path.join(os.tmpdir(), `${prefix}-${crypto.randomUUID()}.pem`);
        fs.writeFileSync(filePath, content, { mode: 0o600 });
        tempFiles.push(filePath);
        return filePath;
      };

      try {
        let caPath, certPath, keyPath;
        if (caCert && caCert.trim() !== '') caPath = createTempCert(caCert, 'ca');
        if (clientCert && clientCert.trim() !== '') certPath = createTempCert(clientCert, 'cert');
        if (clientKey && clientKey.trim() !== '') keyPath = createTempCert(clientKey, 'key');

        let sshTunnelProc: any = null;
        let effectiveHost = host || '127.0.0.1';
        let effectivePort = port || '3306';

        if (body.sshHost && body.sshUser && body.sshKey) {
          sendLog(`[INFO] Establishing SSH Tunnel to ${body.sshHost}...`);
          const keyPath = createTempCert(body.sshKey, 'ssh-key-restore');
          const localPort = Math.floor(Math.random() * (65535 - 10000 + 1)) + 10000;
          
          sshTunnelProc = spawn('ssh', [
            '-o', 'StrictHostKeyChecking=no',
            '-o', 'BatchMode=yes',
            '-L', `${localPort}:${effectiveHost}:${effectivePort}`,
            `${body.sshUser}@${body.sshHost}`,
            '-i', keyPath,
            '-N'
          ]);

          await new Promise(resolve => setTimeout(resolve, 2000));
          
          effectiveHost = '127.0.0.1';
          effectivePort = localPort.toString();
          sendLog(`[INFO] SSH Tunnel established on local port ${localPort}`);
        }

        let command = '';
        let args: string[] = [];
        let env = { ...process.env };
        let useStdin = false;

        if (dbType === 'mysql') {
          env.MYSQL_PWD = password || '';
          command = 'mysql';
          args = ['-h', effectiveHost, '-P', effectivePort, '-u', username, database];
          if (caPath) args.push(`--ssl-ca=${caPath}`);
          useStdin = true;
          
        } else if (dbType === 'postgresql') {
          env.PGPASSWORD = password || '';
          if (caPath) {
            env.PGSSLMODE = 'verify-ca';
            env.PGSSLROOTCERT = caPath;
          }
          
          const isDump = backupFilePath.endsWith('.dump');
          if (isDump) {
            command = dbVersion ? `/usr/lib/postgresql/${dbVersion}/bin/pg_restore` : 'pg_restore';
            args = ['-h', effectiveHost, '-p', effectivePort, '-U', username, '-d', database, '-v', backupFilePath];
            if (dropExisting) args.unshift('--clean', '--if-exists');
          } else {
            command = dbVersion ? `/usr/lib/postgresql/${dbVersion}/bin/psql` : 'psql';
            args = ['-h', effectiveHost, '-p', effectivePort, '-U', username, '-d', database];
            useStdin = true;
          }
          
        } else if (dbType === 'mongodb') {
          command = 'mongorestore';
          args = ['--host', effectiveHost, '-u', username, '-d', database];
          if (effectivePort) args.push('--port', effectivePort);
          if (password) args.push('--password', password);
          if (caPath) args.push('--tls', `--tlsCAFile=${caPath}`);
          if (dropExisting) args.push('--drop');
          
          if (fs.statSync(backupFilePath).isDirectory()) {
            args.push(backupFilePath);
          } else {
             args.push('--archive=' + backupFilePath);
          }
          
        } else if (dbType === 'mssql') {
          command = 'sqlpackage';
          args = [
             '/Action:Import',
             `/tsn:${effectiveHost},${effectivePort}`,
             `/tdn:${database}`,
             `/tu:${username}`,
             `/tp:${password || ''}`,
             `/sf:${backupFilePath}`
          ];
          if (!caPath) args.push('/TargetTrustServerCertificate:True');
        }

        sendLog(`[INFO] Initializing ${dbType} restore process...`);
        const proc = spawn(command, args, { env });

        if (useStdin) {
          const fileStream = fs.createReadStream(backupFilePath);
          fileStream.pipe(proc.stdin);
        }

        proc.stdout.on('data', (data) => controller.enqueue(data));
        proc.stderr.on('data', (data) => controller.enqueue(data));

        proc.on('close', (code) => {
          if (sshTunnelProc) {
            sendLog(`[INFO] Closing SSH Tunnel...`);
            sshTunnelProc.kill();
          }
          if (code === 0) {
            sendLog(`\n[SUCCESS] Restoration completed successfully.`);
          } else {
            sendError(`Restore process exited with code ${code}`);
          }
          
          tempFiles.forEach(f => {
            try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch(e) {}
          });
          
          controller.close();
        });

      } catch (err: any) {
        sendError(err.message);
        tempFiles.forEach(f => {
          try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch(e) {}
        });
        controller.close();
      }
    },
    cancel() {
      tempFiles.forEach(f => {
        try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch(e) {}
      });
    }
  });

  return new Response(readable, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
