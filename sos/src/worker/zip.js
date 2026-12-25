const encoder = new TextEncoder();
const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});

function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) crc = table[(crc ^ byte) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
}

function record(length, signature) {
  const view = new DataView(new ArrayBuffer(length));
  view.setUint32(0, signature, true);
  return view;
}

export function archive(docs) {
  if (!docs.length || docs.length >= 65535) throw new Error('ZIP requires 1–65,534 documents');
  const files = [], directory = [];
  let offset = 0, size = 0;
  for (const [i, doc] of docs.entries()) {
    const base = Array.from(String(doc.name || 'document').replace(/[\x00-\x1f\\/:*?"<>|]/g, '_')).slice(0, 52).join('').replace(/\.txt$/i, '');
    const name = encoder.encode(`${String(i + 1).padStart(4, '0')}-${base}.txt`);
    const bytes = encoder.encode(doc.text);
    const local = record(30, 0x04034b50);
    local.setUint16(4, 20, true);
    local.setUint16(6, 2048, true);
    local.setUint16(12, 33, true);
    local.setUint32(14, crc32(bytes), true);
    local.setUint32(18, bytes.length, true);
    local.setUint32(22, bytes.length, true);
    local.setUint16(26, name.length, true);
    files.push(local, name, bytes);
    const central = record(46, 0x02014b50);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(local.buffer, 4));
    central.setUint32(42, offset, true);
    directory.push(central, name);
    offset += 30 + name.length + bytes.length;
    size += 46 + name.length;
    if (offset + size + 22 >= 0xffffffff) throw new Error('Archive exceeds ZIP32 limits');
  }
  const end = record(22, 0x06054b50);
  end.setUint16(8, docs.length, true);
  end.setUint16(10, docs.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...files, ...directory, end], { type: 'application/zip' });
}
