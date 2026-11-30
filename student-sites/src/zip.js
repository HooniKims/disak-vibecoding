import { inflateRawSync } from 'node:zlib';
import { HttpError, MAX_BYTES, MAX_FILES, safePath, normalizeName, isJunk } from './validation.js';

const table = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let i = 0; i < 8; i++) value = (value >>> 1) ^ ((value & 1) ? 0xedb88320 : 0);
  return value >>> 0;
});
export function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ table[(crc ^ byte) & 255];
  return (crc ^ 0xffffffff) >>> 0;
}
const invalid = () => new HttpError(400, 'zip 파일을 읽을 수 없어요. 암호 없이 일반 zip 형식으로 다시 압축해요.');

// ZIP32 store/deflate only. Read the directory before allocating or inflating;
// maxOutputLength also enforces the limit when the archive lies about its size.
export function extractZip(input, { maxFiles = MAX_FILES } = {}) {
  const zip = Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  try {
    if (zip.length > MAX_BYTES) throw new HttpError(413, 'zip 파일은 20MB까지 올릴 수 있어요. 용량을 줄여요.');
    let end = zip.length - 22;
    const lower = Math.max(0, zip.length - 65557);
    for (; end >= lower; end--) {
      if (zip.readUInt32LE(end) === 0x06054b50 && end + 22 + zip.readUInt16LE(end + 20) === zip.length) break;
    }
    if (end < lower) throw invalid();
    const count = zip.readUInt16LE(end + 10);
    const size = zip.readUInt32LE(end + 12);
    const start = zip.readUInt32LE(end + 16);
    if (zip.readUInt16LE(end + 4) || zip.readUInt16LE(end + 6) ||
        zip.readUInt16LE(end + 8) !== count || count === 65535 ||
        count > 4096 || start + size !== end) throw invalid();
    let offset = start;
    let total = 0;
    let fileCount = 0;
    const entries = [];
    for (let i = 0; i < count; i++) {
      if (offset + 46 > end || zip.readUInt32LE(offset) !== 0x02014b50) throw invalid();
      const flags = zip.readUInt16LE(offset + 8);
      const method = zip.readUInt16LE(offset + 10);
      const crc = zip.readUInt32LE(offset + 16);
      const compressed = zip.readUInt32LE(offset + 20);
      const original = zip.readUInt32LE(offset + 24);
      const nameLength = zip.readUInt16LE(offset + 28);
      const extraLength = zip.readUInt16LE(offset + 30);
      const commentLength = zip.readUInt16LE(offset + 32);
      const attributes = zip.readUInt32LE(offset + 38);
      const local = zip.readUInt32LE(offset + 42);
      const next = offset + 46 + nameLength + extraLength + commentLength;
      if (next > end || zip.readUInt16LE(offset + 34) || (flags & ~0x080e) || ![0, 8].includes(method)) throw invalid();
      const rawName = zip.subarray(offset + 46, offset + 46 + nameLength);
      // UTF-8 is the browser/modern ZIP default; ASCII is accepted without flag 11.
      // Windows' built-in zip writes Korean names in CP949 without the UTF-8 flag.
      let name;
      try { name = new TextDecoder('utf-8', { fatal: true }).decode(rawName); }
      catch { name = new TextDecoder('euc-kr', { fatal: true }).decode(rawName); }
      name = name.replace(/\\/g, '/');
      const junk = isJunk(normalizeName(name));
      const type = (attributes >>> 16) & 0xf000;
      const directory = name.endsWith('/');
      if (type && type !== (directory ? 0x4000 : 0x8000)) {
        throw new HttpError(400, '심볼릭 링크나 특수 파일은 올릴 수 없어요. 실제 파일을 선택해요.');
      }
      if (!junk) safePath(normalizeName(name) || name, directory);
      total += original;
      if (total > MAX_BYTES || (!directory && !junk && ++fileCount > maxFiles)) {
        throw new HttpError(413, `압축을 푼 파일은 합계 20MB, ${maxFiles}개까지예요. 파일을 줄여요.`);
      }
      if (directory && original !== 0) throw invalid();
      if (local + 30 > start || zip.readUInt32LE(local) !== 0x04034b50 ||
          zip.readUInt16LE(local + 6) !== flags || zip.readUInt16LE(local + 8) !== method) throw invalid();
      const localNameLength = zip.readUInt16LE(local + 26);
      const body = local + 30 + localNameLength + zip.readUInt16LE(local + 28);
      if (body + compressed > start || !zip.subarray(local + 30, local + 30 + localNameLength).equals(rawName)) throw invalid();
      entries.push({ name, directory, junk, crc, original, compressed, body, local, method });
      offset = next;
    }
    if (offset !== end) throw invalid();
    const sorted = [...entries].sort((a, b) => a.local - b.local);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].local < sorted[i - 1].body + sorted[i - 1].compressed) throw invalid();
    }
    const files = [];
    for (const entry of entries) {
      if (entry.junk) continue;
      const compressed = zip.subarray(entry.body, entry.body + entry.compressed);
      const data = entry.method === 0 ? compressed : inflateRawSync(compressed, { maxOutputLength: Math.max(1, entry.original) });
      if (data.length !== entry.original || crc32(data) !== entry.crc) throw invalid();
      if (!entry.directory) files.push({ name: entry.name, data });
    }
    return files;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw invalid();
  }
}

/** Stored (uncompressed) ZIP with UTF-8 names, for handing a published site back to its author. */
export function createZip(files) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const crc = crc32(file.data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt16LE(0x0800, 6);
    header.writeUInt32LE(0x00210000, 10); // 1980-01-01, no clock dependency
    header.writeUInt32LE(crc, 14); header.writeUInt32LE(file.data.length, 18); header.writeUInt32LE(file.data.length, 22);
    header.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt32LE(0x00210000, 12);
    entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(file.data.length, 20); entry.writeUInt32LE(file.data.length, 24);
    entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(offset, 42);
    local.push(header, name, file.data);
    central.push(entry, name);
    offset += 30 + name.length + file.data.length;
  }
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...local, directory, end]);
}
