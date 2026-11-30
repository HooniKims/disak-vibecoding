// Plain length-prefixed file bundle used between the web server and the isolated builder.
// [u32 name bytes][name utf8][u32 data bytes][data] ... — no compression, no metadata, no links.
export function packBundle(files) {
  const parts = [];
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8');
    const head = Buffer.alloc(4); head.writeUInt32BE(name.length);
    const size = Buffer.alloc(4); size.writeUInt32BE(file.data.length);
    parts.push(head, name, size, file.data);
  }
  return Buffer.concat(parts);
}
export function unpackBundle(buffer, { maxFiles = 1000, maxBytes = 20 * 1024 * 1024 } = {}) {
  const files = [];
  let offset = 0, total = 0;
  const need = n => { if (offset + n > buffer.length) throw new Error('bundle truncated'); };
  while (offset < buffer.length) {
    need(4); const nameLength = buffer.readUInt32BE(offset); offset += 4;
    if (nameLength < 1 || nameLength > 1024) throw new Error('bundle name');
    need(nameLength); const name = buffer.subarray(offset, offset + nameLength).toString('utf8'); offset += nameLength;
    need(4); const size = buffer.readUInt32BE(offset); offset += 4;
    need(size); total += size;
    if (files.length >= maxFiles || total > maxBytes) throw new Error('bundle too large');
    files.push({ name, data: buffer.subarray(offset, offset + size) }); offset += size;
  }
  return files;
}
