import { execSync } from "node:child_process";

export interface NetworkMetrics {
  rxBytesPerSec: number;
  txBytesPerSec: number;
  interface: string;
}

let prevRx = 0;
let prevTx = 0;
let prevTime = Date.now();

export function getNetworkMetrics(): NetworkMetrics {
  let rxBytes = 0, txBytes = 0;
  let iface = "en0";

  try {
    const output = execSync("netstat -ib | grep -E '^en[0-9]' | head -1", { encoding: "utf-8", timeout: 2000 });
    const parts = output.trim().split(/\s+/);
    if (parts.length >= 7) {
      iface = parts[0];
      rxBytes = parseInt(parts[6], 10) || 0;
      txBytes = parseInt(parts[9], 10) || 0;
    }
  } catch {}

  const now = Date.now();
  const elapsed = (now - prevTime) / 1000;

  const rxRate = elapsed > 0 && prevRx > 0 ? Math.max(0, (rxBytes - prevRx) / elapsed) : 0;
  const txRate = elapsed > 0 && prevTx > 0 ? Math.max(0, (txBytes - prevTx) / elapsed) : 0;

  prevRx = rxBytes;
  prevTx = txBytes;
  prevTime = now;

  return {
    rxBytesPerSec: rxRate,
    txBytesPerSec: txRate,
    interface: iface,
  };
}
