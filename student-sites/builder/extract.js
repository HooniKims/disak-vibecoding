// Runs as the build uid: writes the received bundle into a fresh project folder.
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { unpackBundle } from './bundle.js';

const root = path.resolve(process.argv[2]);
const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
try {
  const files = unpackBundle(Buffer.concat(chunks));
  await fs.mkdir(root, { recursive: true });
  for (const file of files) {
    const parts = file.name.split('/');
    if (file.name.startsWith('/') || /[\\\x00-\x1f]/.test(file.name) || parts.some(p => !p || p === '.' || p === '..')) throw new Error('path');
    const destination = path.join(root, ...parts);
    if (!destination.startsWith(root + path.sep)) throw new Error('path');
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, file.data, { flag: 'wx' });
  }
} catch { process.exit(2); }
