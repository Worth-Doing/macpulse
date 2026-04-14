import * as os from "node:os";

export interface CpuMetrics {
  totalUsage: number;
  cores: { id: number; usage: number }[];
  loadAvg: [number, number, number];
  model: string;
  speed: number;
  coreCount: number;
}

let prevCpus: os.CpuInfo[] | null = null;

export function getCpuMetrics(): CpuMetrics {
  const cpus = os.cpus();
  const loadAvg = os.loadavg() as [number, number, number];

  const cores: { id: number; usage: number }[] = [];
  let totalIdle = 0;
  let totalTick = 0;

  for (let i = 0; i < cpus.length; i++) {
    const cpu = cpus[i];
    const prev = prevCpus?.[i];

    const idle = cpu.times.idle - (prev?.times.idle ?? 0);
    const total = Object.values(cpu.times).reduce((a, b) => a + b, 0) -
      (prev ? Object.values(prev.times).reduce((a, b) => a + b, 0) : 0);

    const usage = total > 0 ? Math.round((1 - idle / total) * 100) : 0;
    cores.push({ id: i, usage });

    totalIdle += idle;
    totalTick += total;
  }

  prevCpus = cpus;

  return {
    totalUsage: totalTick > 0 ? Math.round((1 - totalIdle / totalTick) * 100) : 0,
    cores,
    loadAvg,
    model: cpus[0]?.model || "Unknown",
    speed: cpus[0]?.speed || 0,
    coreCount: cpus.length,
  };
}
