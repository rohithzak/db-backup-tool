import { NextRequest } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const directory = searchParams.get('directory') || '/var/backups';

    if (!fs.existsSync(directory)) {
      return Response.json([]);
    }

    const files = fs.readdirSync(directory);
    const backupFiles = files.map(file => {
        const fullPath = path.join(directory, file);
        const stats = fs.statSync(fullPath);
        return {
            name: file,
            path: fullPath,
            size: stats.size,
            mtime: stats.mtimeMs,
            isDirectory: stats.isDirectory()
        };
    }).sort((a, b) => b.mtime - a.mtime);

    return Response.json(backupFiles);
  } catch (error: any) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}
