'use client';
import { useState, useRef, useEffect } from 'react';

export default function RestorePage() {
  const [backups, setBackups] = useState<any[]>([]);
  const [selectedBackup, setSelectedBackup] = useState<string | null>(null);
  const [dbType, setDbType] = useState('mysql');
  const [host, setHost] = useState('127.0.0.1');
  const [port, setPort] = useState('3306');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [database, setDatabase] = useState('');
  const [dbVersion, setDbVersion] = useState('16');
  const [dropExisting, setDropExisting] = useState(false);
  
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
    fetchBackups();
  }, []);

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const fetchBackups = async () => {
    try {
      const res = await fetch('/api/backups');
      if (res.ok) {
        const data = await res.json();
        setBackups(data);
      }
    } catch (err) {
      console.error('Failed to fetch backups:', err);
    }
  };

  const handleDbTypeChange = (type: string) => {
    setDbType(type);
    if (type === 'mysql') setPort('3306');
    if (type === 'postgresql') setPort('5432');
    if (type === 'mongodb') setPort('27017');
    if (type === 'mssql') setPort('1433');
  }

  const handleRestore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBackup) return;
    
    setStatus('loading');
    setLogs('');

    try {
      const res = await fetch('/api/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          dbType, host, port, username, password, database, 
          backupFilePath: selectedBackup,
          dropExisting,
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
        
        {/* Left Side: Backup Selection & Target Form */}
        <div className="p-8 sm:p-10 border-r border-gray-800 overflow-y-auto custom-scrollbar h-[700px]">
          <div className="mb-8">
            <h1 className="text-3xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-green-400 to-blue-500 mb-2">
              Restore Orchestrator
            </h1>
            <p className="text-gray-400 text-sm">Select a source and ship it to your target environment.</p>
          </div>

          <form onSubmit={handleRestore} className="space-y-6">
            
            <div className="space-y-2">
              <label className="text-xs font-semibold text-green-400 uppercase tracking-widest">1. Select Source Backup</label>
              <div className="bg-gray-950 border border-gray-800 rounded-xl overflow-hidden">
                <div className="max-h-48 overflow-y-auto custom-scrollbar">
                  {backups.length === 0 ? (
                    <p className="p-4 text-xs text-gray-600 italic text-center">No backups found in /var/backups</p>
                  ) : (
                    backups.map(file => (
                      <div 
                        key={file.path}
                        onClick={() => setSelectedBackup(file.path)}
                        className={`p-3 border-b border-gray-900 flex justify-between items-center cursor-pointer transition-colors ${selectedBackup === file.path ? 'bg-green-600/10 border-green-500/30' : 'hover:bg-gray-800/40'}`}
                      >
                        <div className="flex flex-col">
                          <span className={`text-[11px] font-bold ${selectedBackup === file.path ? 'text-green-400' : 'text-gray-300'}`}>{file.name}</span>
                          <span className="text-[9px] text-gray-600">{new Date(file.mtime).toLocaleString()}</span>
                        </div>
                        <span className="text-[9px] text-gray-700 font-mono">{(file.size / (1024 * 1024)).toFixed(2)} MB</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-green-400 uppercase tracking-widest">2. Target Database Engine</label>
              <div className="grid grid-cols-4 gap-2">
                {['mysql', 'postgresql', 'mongodb', 'mssql'].map(type => (
                  <button
                    type="button"
                    key={type}
                    onClick={() => handleDbTypeChange(type)}
                    className={`capitalize py-2 rounded-lg border text-[10px] font-semibold transition-all duration-200 
                      ${dbType === type 
                        ? 'bg-green-900/30 border-green-500 text-green-300 shadow-[0_0_15px_rgba(34,197,94,0.2)]' 
                        : 'bg-gray-800/50 border-gray-700 text-gray-400 hover:bg-gray-800 hover:border-gray-600'
                      }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Target Host</label>
                <input required value={host} onChange={(e) => setHost(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-green-500 outline-none transition-all"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Target Port</label>
                <input required value={port} onChange={(e) => setPort(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-green-500 outline-none transition-all"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Target Database</label>
              <input required value={database} onChange={(e) => setDatabase(e.target.value)} placeholder="target_db"
                className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-green-500 outline-none transition-all"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Target User</label>
                <input required value={username} onChange={(e) => setUsername(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-green-500 outline-none transition-all"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-widest">Target Password</label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-gray-950 border border-gray-800 rounded-md px-3 py-2 text-sm focus:ring-1 focus:ring-green-500 outline-none transition-all font-mono"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 cursor-pointer w-max" onClick={() => setDropExisting(!dropExisting)}>
              <input type="checkbox" checked={dropExisting} readOnly className="h-3 w-3 accent-green-600 rounded cursor-pointer" />
              <label className="text-[11px] font-semibold text-gray-400 cursor-pointer hover:text-green-400 transition-colors">
                Drop/Clean existing database before restore
              </label>
            </div>

            <div className="border border-green-900/30 rounded-lg p-3 bg-gray-950/50 mt-4">
              <div className="flex items-center gap-2 cursor-pointer w-max" onClick={() => setShowSsh(!showSsh)}>
                <input type="checkbox" checked={showSsh} readOnly className="h-3 w-3 accent-green-600 rounded cursor-pointer" />
                <label className="text-xs font-semibold text-green-400 cursor-pointer hover:text-green-300 transition-colors">
                  SSH Tunneling (Remote Target)
                </label>
              </div>

              {showSsh && (
                <div className="space-y-4 mt-4 pt-3 border-t border-gray-800">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">SSH Host</label>
                      <input value={sshHost} onChange={(e) => setSshHost(e.target.value)} placeholder="ssh.server.com"
                        className="w-full bg-gray-900 border border-gray-800 rounded px-2 py-1.5 text-xs focus:ring-1 focus:ring-green-500 outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">SSH User</label>
                      <input value={sshUser} onChange={(e) => setSshUser(e.target.value)} placeholder="ubuntu"
                        className="w-full bg-gray-900 border border-gray-800 rounded px-2 py-1.5 text-xs focus:ring-1 focus:ring-green-500 outline-none"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-semibold text-gray-500 uppercase tracking-wider">SSH Private Key</label>
                    <textarea value={sshKey} onChange={(e) => setSshKey(e.target.value)} placeholder="-----BEGIN OPENSSH PRIVATE KEY-----..."
                      className="w-full bg-gray-900 border border-gray-800 rounded px-2 py-2 text-[10px] focus:ring-1 focus:ring-green-500 outline-none font-mono h-24 text-gray-400 resize-none whitespace-pre overflow-x-auto"
                    />
                  </div>
                </div>
              )}
            </div>

            <button 
              type="submit" 
              disabled={status === 'loading' || !selectedBackup}
              className="w-full bg-gradient-to-r from-green-600 to-blue-600 hover:from-green-500 hover:to-blue-500 text-white font-bold py-3 rounded-xl shadow-lg transform transition-all active:scale-95 disabled:opacity-50 flex justify-center items-center gap-2 mt-4"
            >
              {status === 'loading' ? 'Restoring Image...' : 'Trigger Target Restore'}
            </button>
          </form>
        </div>

        {/* Right Side: Live Logs Terminal */}
        <div className="bg-black/90 p-6 flex flex-col h-full font-mono overflow-hidden">
          <div className="flex items-center justify-between mb-4 pb-4 border-b border-gray-800">
            <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-widest flex items-center gap-2">
              <span className={`w-2 h-2 rounded-full ${status === 'loading' ? 'bg-blue-400 animate-pulse' : status === 'success' ? 'bg-green-500' : status === 'error' ? 'bg-red-500' : 'bg-gray-600'}`}></span>
              Restoration Process Log
            </h3>
          </div>
          
          <div className="flex-1 overflow-y-auto w-full text-left pr-2 custom-scrollbar">
            {logs.length === 0 ? (
              <p className="text-gray-700 text-xs italic">Awaiting selection and execution...</p>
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
        .custom-scrollbar::-webkit-scrollbar { width: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #1f2937; border-radius: 10px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background-color: #374151; }
      `}} />
    </div>
  );
}
