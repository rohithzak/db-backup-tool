import { NextRequest } from 'next/server';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const JOBS_FILE = process.env.JOBS_FILE_PATH || path.join(process.cwd(), 'config', 'jobs.json');
const ALGORITHM = 'aes-256-cbc';
const getEncryptionKey = () => process.env.ENCRYPTION_KEY || 'default_insecure_key_32_chars_12';

function encrypt(text: string) {
  if (!text) return null;
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, Buffer.from(getEncryptionKey().padEnd(32, 'X').slice(0, 32)), iv);
  let encrypted = cipher.update(text);
  encrypted = Buffer.concat([encrypted, cipher.final()]);
  return { iv: iv.toString('hex'), encryptedData: encrypted.toString('hex') };
}

export async function GET() {
  try {
    if (!fs.existsSync(JOBS_FILE)) {
      return Response.json([]);
    }
    const jobs = JSON.parse(fs.readFileSync(JOBS_FILE, 'utf-8'));
    // Return jobs without encrypted data, and mask SSL fields
    const safeJobs = jobs.map((job: any) => {
      const { 
        passwordEncrypted, caCertEncrypted, clientCertEncrypted, clientKeyEncrypted, 
        authDatabaseEncrypted, sshKeyEncrypted, 
        ...safe 
      } = job;
      return {
        ...safe,
        authDatabase: authDatabaseEncrypted ? '******' : undefined,
        hasCaCert: !!caCertEncrypted,
        hasClientCert: !!clientCertEncrypted,
        hasClientKey: !!clientKeyEncrypted,
        hasSshKey: !!sshKeyEncrypted,
      };
    });
    return Response.json(safeJobs);
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const jobConfig = await req.json();
    
    if (!jobConfig.cronExpression) {
        return Response.json({ error: 'Missing cron expression' }, { status: 400 });
    }

    // Encrypt sensitive credentials explicitly
    jobConfig.passwordEncrypted = encrypt(jobConfig.password);
    delete jobConfig.password;

    if (jobConfig.caCert) {
      jobConfig.caCertEncrypted = encrypt(jobConfig.caCert);
      delete jobConfig.caCert;
    }
    if (jobConfig.clientCert) {
      jobConfig.clientCertEncrypted = encrypt(jobConfig.clientCert);
      delete jobConfig.clientCert;
    }
    if (jobConfig.clientKey) {
      jobConfig.clientKeyEncrypted = encrypt(jobConfig.clientKey);
      delete jobConfig.clientKey;
    }
    if (jobConfig.authDatabase) {
      jobConfig.authDatabaseEncrypted = encrypt(jobConfig.authDatabase);
      delete jobConfig.authDatabase;
    }
    if (jobConfig.sshKey) {
      jobConfig.sshKeyEncrypted = encrypt(jobConfig.sshKey);
      delete jobConfig.sshKey;
    }

    // Ensure directory presence
    const dir = path.dirname(JOBS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    let existingJobs = [];
    if (fs.existsSync(JOBS_FILE)) {
        try {
            existingJobs = JSON.parse(fs.readFileSync(JOBS_FILE, 'utf-8'));
            if (!Array.isArray(existingJobs)) existingJobs = [];
        } catch(e) {
            existingJobs = [];
        }
    }
    
    // Add unique identifier and append
    jobConfig.id = crypto.randomUUID();
    existingJobs.push(jobConfig);

    fs.writeFileSync(JOBS_FILE, JSON.stringify(existingJobs, null, 2));

    return Response.json({ success: true, message: 'Cron job scheduled successfully!' });
    
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
       return Response.json({ error: 'Missing Job ID' }, { status: 400 });
    }

    if (!fs.existsSync(JOBS_FILE)) {
      return Response.json({ error: 'No jobs found' }, { status: 404 });
    }

    const jobs = JSON.parse(fs.readFileSync(JOBS_FILE, 'utf-8'));
    const filteredJobs = jobs.filter((job: any) => job.id !== id);

    fs.writeFileSync(JOBS_FILE, JSON.stringify(filteredJobs, null, 2));

    return Response.json({ success: true, message: 'Job deleted successfully' });
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
