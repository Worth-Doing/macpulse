import { execSync } from "node:child_process";

export interface ProcessInfo {
  pid: number;
  name: string;
  cpu: number;
  mem: number;
}

export function getTopProcesses(limit: number = 10): ProcessInfo[] {
  try {
    const output = execSync(
      `ps -eo pid,pcpu,pmem,comm -r | head -${limit + 1}`,
      { encoding: "utf-8", timeout: 3000 }
    );

    const lines = output.trim().split("\n").slice(1); // skip header
    return lines.map((line) => {
      const parts = line.trim().split(/\s+/);
      const pid = parseInt(parts[0], 10);
      const cpu = parseFloat(parts[1]) || 0;
      const mem = parseFloat(parts[2]) || 0;
      const name = parts.slice(3).join(" ").split("/").pop() || "unknown";
      return { pid, name, cpu, mem };
    }).filter((p) => p.pid > 0);
  } catch {
    return [];
  }
}
