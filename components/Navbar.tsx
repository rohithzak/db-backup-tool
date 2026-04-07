'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export default function Navbar() {
  const pathname = usePathname();

  return (
    <nav className="flex items-center justify-center pt-8 pb-4">
      <div className="bg-gray-900/50 backdrop-blur-md border border-gray-800 rounded-2xl p-1.5 flex gap-2 shadow-xl">
        <Link 
          href="/" 
          className={`px-6 py-2 rounded-xl text-sm font-bold transition-all duration-300 ${
            pathname === '/' 
              ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg' 
              : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50'
          }`}
        >
          Quick Backup
        </Link>
        <Link 
          href="/schedule" 
          className={`px-6 py-2 rounded-xl text-sm font-bold transition-all duration-300 ${
            pathname === '/schedule' 
              ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg' 
              : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50'
          }`}
        >
          Schedules
        </Link>
        <Link 
          href="/restore" 
          className={`px-6 py-2 rounded-xl text-sm font-bold transition-all duration-300 ${
            pathname === '/restore' 
              ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg' 
              : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50'
          }`}
        >
          Restore
        </Link>
      </div>
    </nav>
  );
}
