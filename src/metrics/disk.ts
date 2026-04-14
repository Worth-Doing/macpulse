import { execSync } from "node:child_process";

export interface DiskMetrics {
  readBytesPerSec: number;
  writeBytesPerSec: number;
  totalSize: number;
  usedSize: number;
  freeSize: number;
  usagePercent: number;
}

let prevRead = 0;
let prevWrite = 0;
let prevTime = Date.now();

export function getDiskMetrics(): DiskMetrics {
  // Disk space
  let totalSize = 0, usedSize = 0, freeSize = 0;
  try {
    const dfOutput = execSync("df -k / | tail -1", { encoding: "utf-8", timeout: 2000 });
    const parts = dfOutput.trim().split(/\s+/);
    if (parts.length >= 4) {
      totalSize = parseInt(parts[1], 10) * 1024;
      usedSize = parseInt(parts[2], 10) * 1024;
      freeSize = parseInt(parts[3], 10) * 1024;
    }
  } catch {}

  // Disk I/O from iostat
  let readBytes = 0, writeBytes = 0;
  try {
    const ioOutput = execSync("iostat -d -c 1 disk0 2>/dev/null | tail -1", { encoding: "utf-8", timeout: 3000 });
    const parts = ioOutput.trim().split(/\s+/);
    if (parts.length >= 3) {
      readBytes = parseFloat(parts[1]) * 1024 * 1024; // MB/s to bytes
      writeBytes = parseFloat(parts[2]) * 1024 * 1024;
    }
  } catch {}

  const now = Date.now();
  const elapsed = (now - prevTime) / 1000;

  const readRate = elapsed > 0 ? readBytes : 0;
  const writeRate = elapsed > 0 ? writeBytes : 0;

  prevRead = readBytes;
  prevWrite = writeBytes;
  prevTime = now;

  return {
    readBytesPerSec: readRate,
    writeBytesPerSec: writeRate,
    totalSize,
    usedSize,
    freeSize,
    usagePercent: totalSize > 0 ? Math.round((usedSize / totalSize) * 100) : 0,
  };
}
