// Runs as the build uid after every other build process is killed: bundles the first output folder with index.html.
import * as fs from 'node:fs/promises';
import path from 'node:path';
import { packBundle } from './bundle.js';

const [project, ...candidates] = process.argv.slice(2);
const MAX_FILES = 1000, MAX_BYTES = 20 * 1024 * 1024;
let chosen;
for (const name of candidates) {
  const stat = await fs.lstat(path.join(project, name, 'index.html')).catch(() => null);
  const dir = await fs.lstat(path.join(project, name)).catch(() => null);
  if (stat?.isFile() && dir?.isDirectory()) { chosen = path.join(project, name); break; }
}
if (!chosen) process.exit(4);
const files = [];
let total = 0;
async function walk(directory, prefix) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) { await walk(full, `${prefix}${entry.name}/`); continue; }
    if (!entry.isFile()) continue; // links and special files never leave the builder
    const data = await fs.readFile(full);
    total += data.length;
    files.push({ name: prefix + entry.name, data });
    if (files.length > MAX_FILES || total > MAX_BYTES) process.exit(3);
  }
}
await walk(chosen, '');
process.stdout.write(packBundle(files));
