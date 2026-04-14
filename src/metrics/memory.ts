import { execSync } from "node:child_process";
import * as os from "node:os";

export interface MemoryMetrics {
  total: number;          // Total physical RAM
  used: number;           // App + Wired + Compressed (Activity Monitor definition)
  free: number;           // Actually available (free + inactive + purgeable + speculative)
  usagePercent: number;   // used / total * 100
  app: number;            // App memory (internal - purgeable)
  wired: number;          // Wired down pages
  compressed: number;     // Compressor occupied pages
  cached: number;         // File-backed pages (cache)
  inactive: number;       // Inactive pages
  purgeable: number;      // Purgeable pages
  swapUsed: number;
  swapTotal: number;
  pressure: "nominal" | "warn" | "critical";
}

function parseVmStat(): { pageSize: number; stats: Record<string, number> } {
  try {
    const output = execSync("vm_stat", { encoding: "utf-8", timeout: 3000 });
    const lines = output.split("\n");

    // Parse page size from first line: "Mach Virtual Memory Statistics: (page size of 16384 bytes)"
    let pageSize = 16384;
    const pageSizeMatch = lines[0]?.match(/page size of (\d+) bytes/);
    if (pageSizeMatch) pageSize = parseInt(pageSizeMatch[1], 10);

    const stats: Record<string, number> = {};
    for (const line of lines.slice(1)) {
      const match = line.match(/^(.+?):\s+(\d+)/);
      if (match) {
        stats[match[1].trim()] = parseInt(match[2], 10) * pageSize;
      }
    }
    return { pageSize, stats };
  } catch {
    return { pageSize: 16384, stats: {} };
  }
}

function getMemoryPressure(): "nominal" | "warn" | "critical" {
  try {
    const output = execSync("sysctl -n kern.memorystatus_vm_pressure_level", {
      encoding: "utf-8",
      timeout: 2000,
    }).trim();
    const level = parseInt(output, 10);
    if (level >= 4) return "critical";
    if (level >= 2) return "warn";
    return "nominal";
  } catch {
    return "nominal";
  }
}

export function getMemoryMetrics(): MemoryMetrics {
  const total = os.totalmem();
  const { stats } = parseVmStat();

  // Pages from vm_stat (already in bytes after parseVmStat)
  const free = stats["Pages free"] || 0;
  const active = stats["Pages active"] || 0;
  const inactive = stats["Pages inactive"] || 0;
  const speculative = stats["Pages speculative"] || 0;
  const wired = stats["Pages wired down"] || 0;
  const compressed = stats["Pages occupied by compressor"] || 0;
  const purgeable = stats["Pages purgeable"] || 0;
  const fileBacked = stats["File-backed pages"] || 0;
  const anonymous = stats["Anonymous pages"] || 0;

  // Activity Monitor calculations:
  // App Memory = (anonymous pages - purgeable) — this is what apps actually use
  const app = Math.max(0, anonymous - purgeable);

  // Used = App + Wired + Compressed (Activity Monitor "Memory Used")
  const used = app + wired + compressed;

  // Cached = file-backed pages
  const cached = fileBacked;

  // Actually available = total - used
  const available = Math.max(0, total - used);

  const usagePercent = total > 0 ? Math.round((used / total) * 100) : 0;

  // Swap
  let swapUsed = 0;
  let swapTotal = 0;
  try {
    const swapOutput = execSync("sysctl vm.swapusage", { encoding: "utf-8", timeout: 2000 });
    const totalMatch = swapOutput.match(/total\s*=\s*([\d.]+)M/);
    const usedMatch = swapOutput.match(/used\s*=\s*([\d.]+)M/);
    if (totalMatch) swapTotal = parseFloat(totalMatch[1]) * 1024 * 1024;
    if (usedMatch) swapUsed = parseFloat(usedMatch[1]) * 1024 * 1024;
  } catch {}

  return {
    total,
    used,
    free: available,
    usagePercent,
    app,
    wired,
    compressed,
    cached,
    inactive,
    purgeable,
    swapUsed,
    swapTotal,
    pressure: getMemoryPressure(),
  };
}
