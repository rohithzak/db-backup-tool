'use client';
import { useState, useEffect, useRef } from 'react';
import cronstrue from 'cronstrue';

export default function SchedulePage() {
  const [dbType, setDbType] = useState('mysql');
  const [host, setHost] = useState('127.0.0.1');
  const [port, setPort] = useState('3306');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [database, setDatabase] = useState('');
  const [targetDirectory, setTargetDirectory] = useState('/var/backups');
  const [filename, setFilename] = useState('');
  const [authDatabase, setAuthDatabase] = useState('admin');
  const [dbVersion, setDbVersion] = useState('16');
  const [cronExpression, setCronExpression] = useState('0 2 * * *');
  const [retention, setRetention] = useState(0);
  const [retentionType, setRetentionType] = useState<'count' | 'days'>('count');
  
  // SSL Certificates
  const [showSSL, setShowSSL] = useState(false);
  const [caCert, setCaCert] = useState('');
  const [clientCert, setClientCert] = useState('');
  const [clientKey, setClientKey] = useState('');
  
  // SSH Tunneling
  const [showSsh, setShowSsh] = useState(false);
  const [sshHost, setSshHost] = useState('');
  const [sshUser, setSshUser] = useState('');
  const [sshKey, setSshKey] = useState('');

  const [mssqlBackupType, setMssqlBackupType] = useState('bacpac');
  
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('');
  const [jobs, setJobs] = useState<any[]>([]);

  useEffect(() => {
    fetchJobs();
  }, []);

  const fetchJobs = async () => {
    try {
      const res = await fetch('/api/schedule');
      if (res.ok) {
        const data = await res.json();
        setJobs(data);
      }
    } catch (err) {
      console.error('Failed to fetch jobs:', err);
    }
  };

  const deleteJob = async (id: string) => {
    try {
      const res = await fetch(`/api/schedule?id=${id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchJobs();
      }
    } catch (err) {
      console.error('Failed to delete job:', err);
    }
  };

  const handleDbTypeChange = (type: string) => {
    setDbType(type);
    if (type === 'mysql') setPort('3306');
    if (type === 'postgresql') setPort('5432');
    if (type === 'mongodb') setPort('27017');
    if (type === 'mssql') setPort('1433');
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, setter: React.Dispatch<React.SetStateAction<string>>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) setter(event.target.result as string);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('loading');
    setMessage('');

    try {
      const res = await fetch('/api/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          dbType, host, port, username, password, database, targetDirectory, filename, cronExpression,
          retention,
          retentionType,
          authDatabase: dbType === 'mongodb' ? authDatabase : undefined,
          dbVersion: dbType === 'postgresql' ? dbVersion : undefined,
          caCert: showSSL ? caCert : undefined,
          clientCert: showSSL ? clientCert : undefined,
          clientKey: showSSL ? clientKey : undefined,
          sshHost: showSsh ? sshHost : undefined,
          sshUser: showSsh ? sshUser : undefined,
          sshKey: showSsh ? sshKey : undefined,
          mssqlBackupType: dbType === 'mssql' ? mssqlBackupType : undefined,
        }),
      });
      
      if (res.ok) {
        setStatus('success');
        setMessage('Backup routine scheduled successfully!');
        fetchJobs();
        // Reset sensitive fields
        setPassword('');
      } else {
        const data = await res.json();
        setStatus('error');
        setMessage(data.error || 'Failed to schedule routine.');
      }
    } catch (err) {
      setStatus('error');
      setMessage('Connection error.');
    }
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 text-gray-100 font-sans max-w-6xl mx-auto w-full">
      <div className="grid md:grid-cols-2 gap-8 items-start">
        
        {/* Left Side: Creation Form */}
        <div className="bg-gray-900/50 backdrop-blur-sm border border-gray-800 rounded-3xl p-8 sm:p-10 shadow-2xl">
          <div className="mb-8">
            <h2 className="text-2xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 mb-2">
              Automate Your Dumps
            </h2>
            <p className="text-gray-400 text-sm">Define recurring backup routines with high encryption.</p>
          </div>

          <form onSubmit={handleSchedule} className="space-y-6">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-300">Database Engine</label>
              <div className="grid grid-cols-4 gap-2">
                {['mysql', 'postgresql', 'mongodb', 'mssql'].map(type => (
                  <button
                    type="button"
                    key={type}
                    onClick={() => handleDbTypeChange(type)}
                    className={`capitalize py-2 rounded-lg border text-[10px] font-semibold transition-all duration-200 
                      ${dbType === type 
                        ? 'bg-purple-900/30 border-purple-500 text-purple-300 shadow-[0_0_15px_rgba(168,85,247,0.2)]' 
                        : 'bg-gray-800/50 border-gray-700 text-gray-400 hover:bg-gray-800 hover:border-gray-600'
                      }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            {dbType === 'postgresql' && (
              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-purple-400 uppercase tracking-widest">PostgreSQL Client Version</label>
                <div className="grid grid-cols-4 gap-2">
                  {['13', '14', '15', '16'].map(v => (
                    <button
                      type="button"
                      key={v}
                      onClick={() => setDbVersion(v)}
                      className={`py-1.5 rounded-lg border text-[10px] font-bold transition-all duration-200 
                        ${dbVersion === v 
                          ? 'bg-purple-900/30 border-purple-500 text-purple-300 shadow-[0_0_10px_rgba(168,85,247,0.1)]' 
                          : 'bg-gray-800/50 border-gray-700 text-gray-400 hover:bg-gray-800 hover:border-gray-600'
                        }`}
                    >
                      v{v}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Host</label>
                <input required value={host} onChange={(e) => setHost(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-purple-500 outline-none transition-all"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Port</label>
                <input required value={port} onChange={(e) => setPort(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-purple-500 outline-none transition-all"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Database</label>
              <input required value={database} onChange={(e) => setDatabase(e.target.value)} placeholder="target_db"
                className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-purple-500 outline-none transition-all"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">User</label>
                <input required value={username} onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-purple-500 outline-none transition-all"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Password</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-purple-500 outline-none transition-all font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Target Path</label>
                <input required value={targetDirectory} onChange={(e) => setTargetDirectory(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-purple-500 outline-none transition-all font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Filename (Optional)</label>
                <input value={filename} onChange={(e) => setFilename(e.target.value)} placeholder="auto"
                  className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-purple-500 outline-none transition-all font-mono text-xs"
                />
              </div>
            </div>

            <div className="space-y-2 pb-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold text-purple-400 uppercase tracking-widest">Retention Policy</label>
                <div className="flex bg-gray-900/60 rounded-lg p-0.5 border border-gray-800">
                  <button
                    type="button"
                    onClick={() => setRetentionType('count')}
                    className={`px-3 py-1 rounded-md text-[9px] font-bold transition-all duration-200 ${retentionType === 'count' ? 'bg-purple-900/40 text-purple-300 shadow-[0_0_10px_rgba(168,85,247,0.1)] border border-purple-500/20' : 'text-gray-500 hover:text-gray-400'}`}
                  >
                    MAX COUNT
                  </button>
                  <button
                    type="button"
                    onClick={() => setRetentionType('days')}
                    className={`px-3 py-1 rounded-md text-[9px] font-bold transition-all duration-200 ${retentionType === 'days' ? 'bg-blue-900/40 text-blue-300 shadow-[0_0_10px_rgba(59,130,246,0.1)] border border-blue-500/20' : 'text-gray-500 hover:text-gray-400'}`}
                  >
                    MAX DAYS
                  </button>
                </div>
              </div>
              <div className="relative">
                <input 
                  type="number" 
                  min="0" 
                  value={retention} 
                  onChange={(e) => setRetention(parseInt(e.target.value) || 0)} 
                  className="w-full bg-gray-950 border border-purple-500/20 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-purple-500 outline-none transition-all font-mono text-xs pr-16"
                  placeholder="0 = Keep infinitely"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-[9px] font-bold text-gray-500 pointer-events-none uppercase tracking-widest">
                  {retentionType === 'count' ? 'Backups' : 'Days'}
                </div>
              </div>
              <p className="text-[9px] text-gray-500 italic mt-1">Set to 0 for unlimited. Only applies to automated runs.</p>
            </div>

            {dbType === 'mongodb' && (
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-purple-400 uppercase tracking-widest">Auth Database (authSource)</label>
                <input value={authDatabase} onChange={(e) => setAuthDatabase(e.target.value)} placeholder="admin"
                  className="w-full bg-gray-950 border border-purple-500/20 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-purple-500 outline-none transition-all font-mono text-xs"
                />
              </div>
            )}

            <div className="border border-purple-900/30 rounded-lg p-3 bg-gray-950/50 mt-4">
              <div className="flex items-center gap-2 cursor-pointer w-max" onClick={() => setShowSSL(!showSSL)}>
                <input type="checkbox" checked={showSSL} readOnly className="h-3 w-3 accent-purple-600 rounded cursor-pointer" />
                <label className="text-xs font-semibold text-purple-400 cursor-pointer hover:text-purple-300 transition-colors">
                  Enable Custom SSL/TLS for Routine
                </label>
              </div>

              {showSSL && (
                <div className="space-y-4 mt-4 pt-3 border-t border-gray-800">
                  <div className="space-y-1">
                    <div className="flex justify-between items-end">
                      <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">CA Certificate</label>
                      <label className="text-[10px] bg-purple-900/40 hover:bg-purple-800/60 text-purple-300 px-2 py-0.5 rounded cursor-pointer transition">
                        Select File
                        <input type="file" className="hidden" accept=".pem,.crt,.cer,.txt" onChange={(e) => handleFileUpload(e, setCaCert)} />
                      </label>
                    </div>
                    <textarea value={caCert} onChange={(e) => setCaCert(e.target.value)} placeholder="-----BEGIN CERTIFICATE-----..."
                      className="w-full bg-gray-900 border border-gray-800 rounded px-2 py-2 text-[10px] focus:ring-1 focus:ring-purple-500 outline-none font-mono h-16 text-gray-400 resize-none whitespace-pre overflow-x-auto"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between items-end">
                      <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Client Certificate</label>
                      <label className="text-[10px] bg-purple-900/40 hover:bg-purple-800/60 text-purple-300 px-2 py-0.5 rounded cursor-pointer transition">
                        Select File
                        <input type="file" className="hidden" accept=".pem,.crt,.cer,.txt" onChange={(e) => handleFileUpload(e, setClientCert)} />
                      </label>
                    </div>
                    <textarea value={clientCert} onChange={(e) => setClientCert(e.target.value)} placeholder="-----BEGIN CERTIFICATE-----..."
                      className="w-full bg-gray-900 border border-gray-800 rounded px-2 py-2 text-[10px] focus:ring-1 focus:ring-purple-500 outline-none font-mono h-16 text-gray-400 resize-none whitespace-pre overflow-x-auto"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between items-end">
                      <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">Client Key</label>
                      <label className="text-[10px] bg-purple-900/40 hover:bg-purple-800/60 text-purple-300 px-2 py-0.5 rounded cursor-pointer transition">
                        Select File
                        <input type="file" className="hidden" accept=".pem,.key,.txt" onChange={(e) => handleFileUpload(e, setClientKey)} />
                      </label>
                    </div>
                    <textarea value={clientKey} onChange={(e) => setClientKey(e.target.value)} placeholder="-----BEGIN PRIVATE KEY-----..."
                      className="w-full bg-gray-900 border border-gray-800 rounded px-2 py-2 text-[10px] focus:ring-1 focus:ring-purple-500 outline-none font-mono h-16 text-gray-400 resize-none whitespace-pre overflow-x-auto"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2 pt-2">
              <label className="text-[11px] font-semibold text-purple-400 uppercase tracking-widest">Cron Schedule (ex: 0 2 * * * for 2AM daily)</label>
              <input required value={cronExpression} onChange={(e) => setCronExpression(e.target.value)}
                className="w-full bg-gray-950 border border-purple-500/30 rounded-md px-3 py-3 text-sm focus:ring-1 focus:ring-purple-500 outline-none transition-all text-purple-200 font-mono shadow-[0_0_10px_rgba(168,85,247,0.1)]"
              />
              {cronExpression && (
                <p className="text-[10px] text-purple-300/70 font-medium italic ml-1">
                  {(() => {
                    try {
                      return `→ ${cronstrue.toString(cronExpression)}`;
                    } catch (e) {
                      return 'Invalid cron expression...';
                    }
                  })()}
                </p>
              )}
            </div>

            <button 
              type="submit" 
              disabled={status === 'loading'}
              className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-bold py-3 rounded-xl transform transition-all active:scale-95 disabled:opacity-80"
            >
              {status === 'loading' ? 'Scheduling...' : 'Save Scheduled Routine'}
            </button>

            {message && (
              <p className={`text-xs text-center font-semibold ${status === 'success' ? 'text-green-400' : 'text-red-400'}`}>
                {message}
              </p>
            )}
          </form>
        </div>

        {/* Right Side: Active Jobs */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-gray-400 uppercase tracking-widest">Active Routines</h3>
            <span className="bg-gray-800 text-gray-400 text-[10px] px-2 py-0.5 rounded-full font-mono">{jobs.length} Active</span>
          </div>

          <div className="space-y-4">
            {jobs.length === 0 ? (
              <div className="bg-gray-900/30 border border-dashed border-gray-800 rounded-3xl p-12 text-center">
                <p className="text-gray-600 text-xs italic">No automated backups configured yet.</p>
              </div>
            ) : (
              jobs.map((job) => (
                <div key={job.id} className="bg-gray-900/80 border border-gray-800 rounded-2xl p-5 hover:border-purple-500/30 transition-all group shadow-lg">
                  <div className="flex justify-between items-start mb-3">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="capitalize px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-900/50 text-purple-300 border border-purple-500/20">{job.dbType}</span>
                        <h4 className="font-bold text-sm text-gray-100">{job.database}</h4>
                        {job.retention > 0 && (
                          <span className={`px-1.5 py-0.5 rounded text-[8px] font-bold uppercase border min-w-max 
                            ${job.retentionType === 'days' 
                              ? 'bg-blue-900/40 text-blue-300 border-blue-500/20' 
                              : 'bg-purple-900/40 text-purple-300 border-purple-500/20'
                            }`}
                          >
                            Keep {job.retention} {job.retentionType === 'days' ? 'Days' : 'Backups'}
                          </span>
                        )}
                        {job.dbType === 'postgresql' && job.dbVersion && <span className="text-[9px] text-gray-500 italic">v{job.dbVersion}</span>}
                        {job.authDatabase && <span className="text-[9px] text-gray-500 italic">via {job.authDatabase}</span>}
                      </div>
                      <p className="text-[10px] text-gray-500 font-mono tracking-tight">{job.host}:{job.port}</p>
                    </div>
                    <button 
                      onClick={() => deleteJob(job.id)}
                      className="text-gray-700 hover:text-red-400 transition-colors p-1"
                      title="Delete Routine"
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                  
                  <div className="flex items-center justify-between text-[11px] pt-3 border-t border-gray-800">
                    <div className="flex flex-col items-end gap-1">
                      <div className="flex items-center gap-2 text-green-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
                        <span className="font-mono tracking-widest uppercase">{job.cronExpression}</span>
                      </div>
                      <span className="text-[9px] text-gray-600 italic">
                        {(() => {
                          try {
                            return cronstrue.toString(job.cronExpression);
                          } catch (e) {
                            return 'Invalid cron';
                          }
                        })()}
                      </span>
                    </div>
                    <span className="text-gray-600 font-mono text-[9px] group-hover:text-gray-400 transition-colors">{job.targetDirectory}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
        
      </div>
    </div>
  );
}
