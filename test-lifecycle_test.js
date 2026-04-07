const fs = require('fs');
const path = require('path');

function runLifecyclePolicyTest(targetDirectory, baseName, retention) {
    console.log(`[TEST] targetDirectory: ${targetDirectory}, baseName: ${baseName}, retention: ${retention}`);
    
    // Read all files in target directory
    const files = fs.readdirSync(targetDirectory)
        .filter(f => f.startsWith(baseName))
        .map(f => ({
            name: f,
            path: path.join(targetDirectory, f),
            mtime: fs.statSync(path.join(targetDirectory, f)).mtimeMs
        }))
        .sort((a, b) => b.mtime - a.mtime); // Newest first

    console.log(`[TEST] Found files: ${files.length}`);
    files.forEach(f => console.log(` - ${f.name} (mtime: ${f.mtime})`));

    if (files.length > retention) {
        const toDelete = files.slice(retention);
        console.log(`[TEST] Candidates for deletion: ${toDelete.length}`);
        toDelete.forEach(f => {
            try {
                fs.rmSync(f.path, { recursive: true, force: true });
                console.log(`[TEST] Deleted: ${f.name}`);
            } catch (e) {
                console.log(`[TEST] Failed to delete ${f.name}: ${e.message}`);
            }
        });
    } else {
        console.log(`[TEST] No files need to be deleted.`);
    }
}

// Setup test environment
const testDir = path.join(__dirname, 'test-backups');
if (!fs.existsSync(testDir)) fs.mkdirSync(testDir);

// Create dummy files
const dummyFiles = [
    'db-2023-01-01-10-00-00.sql',
    'db-2023-01-02-10-00-00.sql',
    'db-2023-01-03-10-00-00.sql',
    'db-2023-01-04-10-00-00.sql', // Newest
    'manual-db-2023-01-05.sql' // Should not be touched
];

dummyFiles.forEach((f, index) => {
    const filePath = path.join(testDir, f);
    fs.writeFileSync(filePath, 'dummy content');
    // Artificially change mtime
    const time = new Date(2023, 0, 1 + index, 10, 0, 0).getTime() / 1000;
    fs.utimesSync(filePath, time, time);
});

console.log('--- TEST RUN 1: Keep last 2 ---');
runLifecyclePolicyTest(testDir, 'db', 2);

const remainingFiles = fs.readdirSync(testDir);
console.log('Remaining files:', remainingFiles);

if (remainingFiles.includes('db-2023-01-04-10-00-00.sql') && 
    remainingFiles.includes('db-2023-01-03-10-00-00.sql') &&
    remainingFiles.includes('manual-db-2023-01-05.sql') &&
    !remainingFiles.includes('db-2023-01-01-10-00-00.sql')) {
    console.log('SUCCESS: Lifecycle policy worked as expected.');
} else {
    console.log('FAILURE: Lifecycle policy did not work as expected.');
}

// Cleanup
fs.rmSync(testDir, { recursive: true, force: true });
