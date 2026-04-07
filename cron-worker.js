const cron = require('node-cron');
const fs = require('fs');
const crypto = require('crypto');

const path = require('path');
const JOBS_FILE = path.join(process.cwd(), 'config', 'jobs.json');
const ALGORITHM = 'aes-256-cbc';

const getEncryptionKey = () => process.env.ENCRYPTION_KEY || 'default_insecure_key_32_chars_12';

function decrypt(textObj) {
  if (!textObj || !textObj.iv) return '';
  try {
      const iv = Buffer.from(textObj.iv, 'hex');
      const encryptedText = Buffer.from(textObj.encryptedData, 'hex');
      const decipher = crypto.createDecipheriv(ALGORITHM, Buffer.from(getEncryptionKey().padEnd(32, 'X').slice(0, 32)), iv);
      let decrypted = decipher.update(encryptedText);
      decrypted = Buffer.concat([decrypted, decipher.final()]);
      return decrypted.toString();
  } catch(e) { 
      console.error("[Cron Worker] Decryption error:", e.message);
      return "";
  }
}

function loadJobs() {
   if (!fs.existsSync(JOBS_FILE)) return [];
   try {
       return JSON.parse(fs.readFileSync(JOBS_FILE, 'utf-8'));
   } catch (err) {
       console.error("[Cron Worker] Failed to read jobs.json", err);
       return [];
   }
}

let scheduledTasks = [];
let lastJobStat = 0;

const refreshJobs = () => {
    scheduledTasks.forEach(t => t.stop());
    scheduledTasks = [];
    const jobs = loadJobs();
    console.log(`[Cron Worker] Bound ${jobs.length} scheduled backup tasks.`);
    
    jobs.forEach(job => {
        if (!cron.validate(job.cronExpression)) {
            console.error(`[Cron Worker] Invalid cron expression: ${job.cronExpression} for ${job.database}`);
            return;
        }
        const task = cron.schedule(job.cronExpression, async () => {
            console.log(`[Cron Worker] Triggering scheduled backup for: ${job.database} | Engine: ${job.dbType}`);
            try {
                // Decrypt sensitive credentials into payload strictly for this memory execution scope
                const payload = { ...job };
                
                if (payload.passwordEncrypted) {
                    payload.password = decrypt(payload.passwordEncrypted);
                    delete payload.passwordEncrypted;
                }
                
                if (payload.caCertEncrypted) {
                    payload.caCert = decrypt(payload.caCertEncrypted);
                    delete payload.caCertEncrypted;
                }
                
                if (payload.clientCertEncrypted) {
                    payload.clientCert = decrypt(payload.clientCertEncrypted);
                    delete payload.clientCertEncrypted;
                }
                
                if (payload.clientKeyEncrypted) {
                    payload.clientKey = decrypt(payload.clientKeyEncrypted);
                    delete payload.clientKeyEncrypted;
                }
                
                if (payload.authDatabaseEncrypted) {
                    payload.authDatabase = decrypt(payload.authDatabaseEncrypted);
                    delete payload.authDatabaseEncrypted;
                }
                
                if (payload.sshKeyEncrypted) {
                    payload.sshKey = decrypt(payload.sshKeyEncrypted);
                    delete payload.sshKeyEncrypted;
                }
                const res = await fetch('http://127.0.0.1:3000/api/backup', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        ...payload,
                        isCron: true,
                        retention: job.retention || 0,
                        retentionType: job.retentionType || 'count'
                    })
                });
                
                // Consume the SSE stream sequentially to clear the buffer
                const reader = res.body.getReader();
                while (true) {
                    const { done } = await reader.read();
                    if (done) break;
                }
                
                console.log(`[Cron Worker] Scheduled backup for ${job.database} finished with status: ${res.status}`);
            } catch (err) {
                console.error(`[Cron Worker] Error executing scheduled ${job.database} backup:`, err);
            }
        });
        scheduledTasks.push(task);
    });
};

// Check for updates to the jobs.json file every 5 seconds to support dynamic scheduling overlay
setInterval(() => {
  try {
    if (!fs.existsSync(JOBS_FILE)) return;
    const stat = fs.statSync(JOBS_FILE);
    if (lastJobStat !== stat.mtimeMs) {
       lastJobStat = stat.mtimeMs;
       refreshJobs();
    }
  } catch(e) {}
}, 5000);

console.log("[Cron Worker] Starting isolated node cron scheduler daemon...");

const waitForApi = async (url, retries = 10) => {
    for (let i = 0; i < retries; i++) {
        try {
            console.log(`[Cron Worker] Checking API connectivity (Attempt ${i + 1}/${retries})...`);
            const res = await fetch(url.replace('/api/backup', '/api/schedule'), { method: 'GET' });
            if (res.ok) {
                console.log("[Cron Worker] API connectivity established.");
                return true;
            }
        } catch (e) {
            // Wait 2 seconds before next retry
            await new Promise(r => setTimeout(r, 2000));
        }
    }
    console.error("[Cron Worker] FATAL: Could not connect to Next.js API after several retries.");
    return false;
};

// Create config directory gracefully if run environment failed to map it
const configDir = path.dirname(JOBS_FILE);
if (!fs.existsSync(configDir)) fs.mkdirSync(configDir, { recursive: true });

(async () => {
    const apiAvailable = await waitForApi('http://127.0.0.1:3000/api/backup');
    if (apiAvailable) {
        refreshJobs();
    } else {
        process.exit(1);
    }
})();
