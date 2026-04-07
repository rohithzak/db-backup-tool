import { NextRequest } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { 
    dbType, host, port, username, password, database, targetDirectory, filename, 
    authDatabase, dbVersion, caCert, clientCert, clientKey,
    isCron, retention, retentionType 
  } = body;
  
  const mssqlBackupType = body.mssqlBackupType;
  const { sshHost, sshUser, sshKey } = body;

  let tempFiles: string[] = [];

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      const sendLog = (msg: string) => controller.enqueue(encoder.encode(msg + '\n'));
      const sendError = (msg: string) => controller.enqueue(encoder.encode(`[ERROR] ${msg}\n`));

      if (!dbType || !username || !database || !targetDirectory) {
        sendError('Missing required fields');
        controller.close();
        return;
      }

      try {
        if (!fs.existsSync(targetDirectory)) {
          fs.mkdirSync(targetDirectory, { recursive: true });
        }
      } catch (err: any) {
        sendError(`Failed to access target directory: ${err.message}`);
        controller.close();
        return;
      }

      const now = new Date();
      const timestamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}-${String(now.getHours()).padStart(2, '0')}-${String(now.getMinutes()).padStart(2, '0')}-${String(now.getSeconds()).padStart(2, '0')}`;
      
      let command = '';
      let args: string[] = [];
      let env = { ...process.env };
      let actualFileName = '';
      let targetPath = '';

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
          const keyPath = createTempCert(body.sshKey, 'ssh-key');
          const localPort = Math.floor(Math.random() * (65535 - 10000 + 1)) + 10000;
          
          sshTunnelProc = spawn('ssh', [
            '-o', 'StrictHostKeyChecking=no',
            '-o', 'BatchMode=yes',
            '-L', `${localPort}:${effectiveHost}:${effectivePort}`,
            `${body.sshUser}@${body.sshHost}`,
            '-i', keyPath,
            '-N'
          ]);

          // Wait a bit for the tunnel to establish
          await new Promise(resolve => setTimeout(resolve, 2000));
          
          effectiveHost = '127.0.0.1';
          effectivePort = localPort.toString();
          sendLog(`[INFO] SSH Tunnel established on local port ${localPort}`);
        }

        const baseName = filename ? filename.replace(/\.(sql|dump|bacpac)$/, '') : 'backup';

        if (dbType === 'mysql') {
          actualFileName = `${baseName}-${timestamp}.sql`;
          targetPath = path.join(targetDirectory, actualFileName);
          env.MYSQL_PWD = password || '';
          command = 'mysqldump';
          args = ['-v', '-h', effectiveHost, '-P', effectivePort, '-u', username];
          if (caPath) args.push(`--ssl-ca=${caPath}`);
          if (certPath) args.push(`--ssl-cert=${certPath}`);
          if (keyPath) args.push(`--ssl-key=${keyPath}`);
          args.push(database);
          
        } else if (dbType === 'postgresql') {
          actualFileName = `${baseName}-${timestamp}.dump`;
          targetPath = path.join(targetDirectory, actualFileName);
          env.PGPASSWORD = password || '';
          
          if (caPath || certPath || keyPath) {
            env.PGSSLMODE = caPath ? 'verify-ca' : 'require';
            if (caPath) env.PGSSLROOTCERT = caPath;
            if (certPath) env.PGSSLCERT = certPath;
            if (keyPath) env.PGSSLKEY = keyPath;
          }
          
          command = dbVersion ? `/usr/lib/postgresql/${dbVersion}/bin/pg_dump` : 'pg_dump';
          args = ['-v', '-h', effectiveHost, '-p', effectivePort, '-U', username, '-d', database, '-F', 'c', '-f', targetPath];
          
        } else if (dbType === 'mongodb') {
          actualFileName = `${baseName}-${timestamp}`;
          targetPath = path.join(targetDirectory, actualFileName);
          command = 'mongodump';
          args = ['-v', '--host', effectiveHost];
          if (effectivePort) args.push('--port', effectivePort);
          args.push('-u', username);
          if (password) args.push('--password', password);
          args.push('-d', database);
          
          if (authDatabase) args.push('--authenticationDatabase', authDatabase);
          
          if (caCert || clientCert || clientKey) args.push('--tls');
          if (caPath) args.push(`--tlsCAFile=${caPath}`);
          
          if (certPath && keyPath) {
             const combined = `${clientCert}\n${clientKey}`;
             const combinedPath = createTempCert(combined, 'mongo-bundle');
             args.push(`--tlsCertificateKeyFile=${combinedPath}`);
          } else if (certPath) {
             args.push(`--tlsCertificateKeyFile=${certPath}`);
          }
          
          args.push('--out', targetPath);
        } else if (dbType === 'mssql') {
          const isNative = body.mssqlBackupType === 'bak';
          actualFileName = `${baseName}-${timestamp}.${isNative ? 'bak' : 'bacpac'}`;
          targetPath = path.join(targetDirectory, actualFileName);
          
          if (isNative) {
            command = '/opt/mssql-tools/bin/sqlcmd';
            args = [
              '-S', `${effectiveHost},${effectivePort}`,
              '-U', username,
              '-P', password || '',
              '-Q', `BACKUP DATABASE [${database}] TO DISK = '${targetPath}' WITH FORMAT, INIT, SKIP, NOREWIND, NOUNLOAD, STATS = 10`
            ];
          } else {
            command = 'sqlpackage';
            args = [
               '/Action:Export',
               `/ssn:${effectiveHost},${effectivePort}`,
               `/sdn:${database}`,
               `/su:${username}`,
               `/sp:${password || ''}`,
               `/tf:${targetPath}`
            ];
            if (caPath || certPath || keyPath) {
               args.push('/SourceEncrypt:True');
            } else {
               args.push('/SourceTrustServerCertificate:True');
            }
          }
        }

        sendLog(`[INFO] Initializing ${dbType} process...`);
        const proc = spawn(command, args, { env });

        if (dbType === 'mysql') {
          const fileStream = fs.createWriteStream(targetPath);
          proc.stdout.pipe(fileStream);
        } else {
          proc.stdout.on('data', (data) => controller.enqueue(data));
        }

        proc.stderr.on('data', (data) => controller.enqueue(data));

        proc.on('close', (code) => {
          if (sshTunnelProc) {
            sendLog(`[INFO] Closing SSH Tunnel...`);
            sshTunnelProc.kill();
          }

          if (code === 0) {
            sendLog(`\n[SUCCESS] Backup completed: ${actualFileName}`);

            // Lifecycle Management (Cron only)
            if (isCron && retention > 0) {
              try {
                const isDays = retentionType === 'days';
                const policyMsg = isDays ? `last ${retention} days` : `last ${retention} backups`;
                sendLog(`[INFO] Running lifecycle policy (Retention: keep ${policyMsg})...`);
                const baseName = filename ? filename.replace(/\.(sql|dump|bacpac)$/, '') : 'backup';
                
                // Read all files in target directory
                let files = fs.readdirSync(targetDirectory)
                  .filter(f => f.startsWith(baseName))
                  .map(f => ({
                    name: f,
                    path: path.join(targetDirectory, f),
                    mtime: fs.statSync(path.join(targetDirectory, f)).mtimeMs
                  }))
                  .sort((a, b) => b.mtime - a.mtime); // Newest first

                let toDelete: any[] = [];
                
                if (isDays) {
                  const cutoff = Date.now() - (retention * 24 * 60 * 60 * 1000);
                  toDelete = files.filter(f => f.mtime < cutoff);
                } else {
                  if (files.length > retention) {
                    toDelete = files.slice(retention);
                  }
                }

                toDelete.forEach(f => {
                  try {
                    fs.rmSync(f.path, { recursive: true, force: true });
                    sendLog(`[CLEANUP] Deleted old backup: ${f.name}`);
                  } catch (e: any) {
                    sendLog(`[WARNING] Failed to delete ${f.name}: ${e.message}`);
                  }
                });
              } catch (lifecycleErr: any) {
                sendLog(`[WARNING] Lifecycle policy execution failed: ${lifecycleErr.message}`);
              }
            }
          } else {
            sendError(`Process exited with code ${code}`);
          }
          
          // Cleanup temp certs
          tempFiles.forEach(f => {
            try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch(e) {}
          });
          
          controller.close();
        });

      } catch (err: any) {
        sendError(err.message);
        
        // Cleanup temp certs
        tempFiles.forEach(f => {
          try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch(e) {}
        });
        
        controller.close();
      }
    },
    cancel() {
      // Cleanup temp certs on cancel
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
