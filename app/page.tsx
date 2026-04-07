'use client';
import { useState, useRef, useEffect } from 'react';

export default function Home() {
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
  const [mssqlBackupType, setMssqlBackupType] = useState('bacpac');
  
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
  
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [logs, setLogs] = useState('');
  
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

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

  const handleBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('loading');
    setLogs('');

    try {
      const res = await fetch('/api/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          dbType, host, port, username, password, database, targetDirectory, filename,
          mssqlBackupType: dbType === 'mssql' ? mssqlBackupType : undefined,
          authDatabase: dbType === 'mongodb' ? authDatabase : undefined,
          dbVersion: dbType === 'postgresql' ? dbVersion : undefined,
          caCert: showSSL ? caCert : undefined,
          clientCert: showSSL ? clientCert : undefined,
          clientKey: showSSL ? clientKey : undefined,
          sshHost: showSsh ? sshHost : undefined,
          sshUser: showSsh ? sshUser : undefined,
          sshKey: showSsh ? sshKey : undefined,
        }),
      });
      
      const reader = res.body?.getReader();
      if (!reader) {
        setStatus('error');
        setLogs(prev => prev + '\n[ERROR] System could not establish streaming connection.');
        return;
      }
      
      const decoder = new TextDecoder();
      let fullLogs = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        fullLogs += chunk;
        setLogs(prev => prev + chunk);
      }
      
      if (fullLogs.includes('[SUCCESS]')) {
        setStatus('success');
      } else {
        setStatus('error');
      }

    } catch (err) {
      setStatus('error');
      setLogs(prev => prev + '\n[ERROR] Connection disconnected unexpectedly.');
    }
  }

  return (
    <div className="flex-1 overflow-y-auto p-6 text-gray-100 font-sans max-w-6xl mx-auto w-full">
      <div className="bg-gray-900/50 backdrop-blur-md border border-gray-800 rounded-3xl shadow-2xl overflow-hidden relative grid md:grid-cols-2 gap-0">
        
        {/* Left Side: Form */}
        <div className="p-8 sm:p-10 border-r border-gray-800">
          <div className="mb-8">
            <h1 className="text-3xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 mb-2">
              BackDB Engine
            </h1>
            <p className="text-gray-400 text-sm">Secure, real-time node database backups.</p>
          </div>

          <form onSubmit={handleBackup} className="space-y-6">
            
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
            {dbType === 'mssql' && (
              <div className="space-y-2">
                <label className="text-[11px] font-semibold text-blue-400 uppercase tracking-widest">MSSQL Backup Strategy</label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'bacpac', label: 'Export (.bacpac)', icon: '📦' },
                    { id: 'bak', label: 'Native (.bak)', icon: '💾' }
                  ].map(v => (
                    <button
                      type="button"
                      key={v.id}
                      onClick={() => setMssqlBackupType(v.id)}
                      className={`py-2 rounded-lg border text-[10px] font-bold transition-all duration-200 flex items-center justify-center gap-2
                        ${mssqlBackupType === v.id 
                          ? 'bg-blue-900/30 border-blue-500 text-blue-300 shadow-[0_0_10px_rgba(59,130,246,0.1)]' 
                          : 'bg-gray-800/50 border-gray-700 text-gray-400 hover:bg-gray-800 hover:border-gray-600'
                        }`}
                    >
                      <span>{v.icon}</span> {v.label}
                    </button>
                  ))}
                </div>
                {mssqlBackupType === 'bak' && (
                  <p className="text-[9px] text-blue-400/80 italic mt-1 leading-tight">
                    * Native .bak requires shared volumes between the SQL Server and BackDB containers.
                  </p>
                )}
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
                  Enable Custom SSL/TLS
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

            <div className="border border-blue-900/30 rounded-lg p-3 bg-gray-950/50 mt-4">
              <div className="flex items-center gap-2 cursor-pointer w-max" onClick={() => setShowSsh(!showSsh)}>
                <input type="checkbox" checked={showSsh} readOnly className="h-3 w-3 accent-blue-600 rounded cursor-pointer" />
                <label className="text-xs font-semibold text-blue-400 cursor-pointer hover:text-blue-300 transition-colors">
                  SSH Tunneling (Experimental)
                </label>
              </div>

              {showSsh && (
                <div className="space-y-4 mt-4 pt-3 border-t border-gray-800">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">SSH Host</label>
                      <input value={sshHost} onChange={(e) => setSshHost(e.target.value)} placeholder="ssh.server.com"
                        className="w-full bg-gray-900 border border-gray-800 rounded px-2 py-1.5 text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">SSH User</label>
                      <input value={sshUser} onChange={(e) => setSshUser(e.target.value)} placeholder="ubuntu"
                        className="w-full bg-gray-900 border border-gray-800 rounded px-2 py-1.5 text-xs focus:ring-1 focus:ring-blue-500 outline-none"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between items-end">
                      <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">SSH Private Key</label>
                      <label className="text-[10px] bg-blue-900/40 hover:bg-blue-800/60 text-blue-300 px-2 py-0.5 rounded cursor-pointer transition">
                        Select Key File
                        <input type="file" className="hidden" onChange={(e) => handleFileUpload(e, setSshKey)} />
                      </label>
                    </div>
                    <textarea value={sshKey} onChange={(e) => setSshKey(e.target.value)} placeholder="-----BEGIN OPENSSH PRIVATE KEY-----..."
                      className="w-full bg-gray-900 border border-gray-800 rounded px-2 py-2 text-[10px] focus:ring-1 focus:ring-blue-500 outline-none font-mono h-24 text-gray-400 resize-none whitespace-pre overflow-x-auto"
                    />
                  </div>
                </div>
              )}
            </div>

            <button 
              type="submit" 
              disabled={status === 'loading'}
              className="w-full bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-bold py-3 rounded-xl shadow-lg transform transition-all active:scale-95 disabled:opacity-80 disabled:cursor-wait flex justify-center items-center gap-2 mt-4 relative overflow-hidden"
            >
              {status === 'loading' && (
                <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full animate-[shimmer_1.5s_infinite]"></div>
              )}
              {status === 'loading' ? (
                <>
                  <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Processing...
                </>
              ) : (
                'Execute Quick Backup'
              )}
            </button>
          </form>
        </div>

        {/* Right Side: Live Logs Terminal */}
        <div className="bg-black/90 p-6 flex flex-col h-[500px] md:h-initial font-mono overflow-hidden">
          <div className="flex items-center justify-between mb-4 pb-4 border-b border-gray-800">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-widest flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${status === 'loading' ? 'bg-blue-400 animate-pulse' : status === 'success' ? 'bg-green-500' : status === 'error' ? 'bg-red-500' : 'bg-gray-600'}`}></span>
              Live Terminal Log
            </h3>
            {status === 'loading' && (
              <span className="text-[10px] text-blue-400 animate-pulse">Streaming...</span>
            )}
          </div>
          
          <div className="flex-1 overflow-y-auto w-full text-left pr-2 custom-scrollbar">
            {logs.length === 0 ? (
              <p className="text-gray-700 text-xs italic">Waiting for command execution...</p>
            ) : (
              <pre className="text-[11px] leading-relaxed text-gray-300 whitespace-pre-wrap word-break">
                {logs}
                <div ref={logsEndRef} />
              </pre>
            )}
          </div>
        </div>
        
      </div>
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes shimmer { 100% { transform: translateX(100%); } }
        .custom-scrollbar::-webkit-scrollbar { width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #374151; border-radius: 10px; }
      `}} />
    </div>
  );
}
