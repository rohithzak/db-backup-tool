import { NextRequest } from 'next/server';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { dbType, host, port, username, password, database, targetDirectory, filename, authDatabase, dbVersion, caCert, clientCert, clientKey } = body;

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

        const baseName = filename ? filename.replace(/\.(sql|dump|bacpac)$/, '') : 'backup';

        if (dbType === 'mysql') {
          actualFileName = `${baseName}-${timestamp}.sql`;
          targetPath = path.join(targetDirectory, actualFileName);
          env.MYSQL_PWD = password || '';
          command = 'mysqldump';
          args = ['-v', '-h', host || '127.0.0.1', '-P', port || '3306', '-u', username];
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
          args = ['-v', '-h', host || '127.0.0.1', '-p', port || '5432', '-U', username, '-d', database, '-F', 'c', '-f', targetPath];
          
        } else if (dbType === 'mongodb') {
          actualFileName = `${baseName}-${timestamp}`;
          targetPath = path.join(targetDirectory, actualFileName);
          command = 'mongodump';
          args = ['-v', '--host', host || '127.0.0.1'];
          if (port) args.push('--port', port);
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
          actualFileName = `${baseName}-${timestamp}.bacpac`;
          targetPath = path.join(targetDirectory, actualFileName);
          command = 'sqlpackage';
          args = [
             '/Action:Export',
             `/ssn:${host || '127.0.0.1'},${port || '1433'}`,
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
          if (code === 0) {
            sendLog(`\n[SUCCESS] Backup completed: ${actualFileName}`);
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
