import { execSync } from "node:child_process";
import * as os from "node:os";

export interface MemoryMetrics {
  total: number;
  used: number;
  free: number;
  usagePercent: number;
  app: number;
  wired: number;
  compressed: number;
  cached: number;
  swapUsed: number;
  swapTotal: number;
  pressure: "nominal" | "warn" | "critical";
}

function parseVmStat(): Record<string, number> {
  try {
    const output = execSync("vm_stat", { encoding: "utf-8", timeout: 3000 });
    const pageSize = 16384; // Apple Silicon default
    const stats: Record<string, number> = {};

    for (const line of output.split("\n")) {
      const match = line.match(/^(.+?):\s+(\d+)/);
      if (match) {
        stats[match[1].trim()] = parseInt(match[2], 10) * pageSize;
      }
    }
    return stats;
  } catch {
    return {};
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
  const free = os.freemem();
  const used = total - free;

  const vmStats = parseVmStat();

  const wired = vmStats["Pages wired down"] || 0;
  const compressed = vmStats["Pages occupied by compressor"] || 0;
  const cached = vmStats["File-backed pages"] || vmStats["Pages purgeable"] || 0;
  const app = Math.max(0, used - wired - compressed - cached);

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
    free,
    usagePercent: Math.round((used / total) * 100),
    app,
    wired,
    compressed,
    cached,
    swapUsed,
    swapTotal,
    pressure: getMemoryPressure(),
  };
}
