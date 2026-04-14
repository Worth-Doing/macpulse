import { execSync } from "node:child_process";

export interface GpuMetrics {
  name: string;
  usage: number;
  available: boolean;
}

export function getGpuMetrics(): GpuMetrics {
  try {
    // Try ioreg for GPU info
    const output = execSync(
      "ioreg -r -c IOAccelerator -d 1 2>/dev/null | grep -E '\"model\"|\"PerformanceStatistics\"' | head -5",
      { encoding: "utf-8", timeout: 3000 }
    );

    let name = "Apple GPU";
    const nameMatch = output.match(/"model"\s*=\s*"([^"]+)"/);
    if (nameMatch) name = nameMatch[1];

    // GPU utilization from powermetrics would need sudo
    // Fall back to a rough estimate based on GPU process activity
    let usage = 0;
    try {
      const psOutput = execSync(
        "ps -eo %cpu,comm | grep -i -E 'WindowServer|MTLCompilerService' | awk '{sum+=$1} END {print sum}'",
        { encoding: "utf-8", timeout: 2000 }
      ).trim();
      usage = Math.min(100, Math.round(parseFloat(psOutput) || 0));
    } catch {}

    return { name, usage, available: true };
  } catch {
    return { name: "Unknown", usage: 0, available: false };
  }
}
