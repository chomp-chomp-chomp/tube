// A minimal ZIP writer. Files are stored as they are: pictures and video
// are already compressed, so compressing them again gains almost nothing.
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const b of bytes) crc = CRC_TABLE[(crc ^ b) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

// Little-endian record from [byteLength, value] pairs.
function record(...fields) {
  const out = new Uint8Array(fields.reduce((n, [size]) => n + size, 0));
  const view = new DataView(out.buffer);
  let at = 0;
  for (const [size, value] of fields) {
    if (size === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += size;
  }
  return out;
}

// files: [{ name, bytes }] -> Blob
function makeZip(files) {
  const parts = [], directory = [];
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0;
  for (const { name, bytes } of files) {
    const encoded = new TextEncoder().encode(name);
    // flags 0x800 = the name is UTF-8
    const shared = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, crc32(bytes)],
                    [4, bytes.length], [4, bytes.length], [2, encoded.length], [2, 0]];
    const local = record([4, 0x04034b50], ...shared);
    parts.push(local, encoded, bytes);
    directory.push(record([4, 0x02014b50], [2, 20], ...shared,
                          [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]), encoded);
    offset += local.length + encoded.length + bytes.length;
  }
  const size = directory.reduce((n, p) => n + p.length, 0);
  const end = record([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length],
                     [4, size], [4, offset], [2, 0]);
  return new Blob([...parts, ...directory, end], { type: "application/zip" });
}
