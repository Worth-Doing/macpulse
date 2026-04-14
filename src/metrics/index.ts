import { getCpuMetrics } from "./cpu";
import { getMemoryMetrics } from "./memory";
import { getGpuMetrics } from "./gpu";
import { getDiskMetrics } from "./disk";
import { getNetworkMetrics } from "./network";
import { getBatteryMetrics } from "./battery";

export { getCpuMetrics, type CpuMetrics } from "./cpu";
export { getMemoryMetrics, type MemoryMetrics } from "./memory";
export { getGpuMetrics, type GpuMetrics } from "./gpu";
export { getDiskMetrics, type DiskMetrics } from "./disk";
export { getNetworkMetrics, type NetworkMetrics } from "./network";
export { getBatteryMetrics, type BatteryMetrics } from "./battery";
export { getTopProcesses, type ProcessInfo } from "./processes";

export interface SystemMetrics {
  cpu: import("./cpu").CpuMetrics;
  memory: import("./memory").MemoryMetrics;
  gpu: import("./gpu").GpuMetrics;
  disk: import("./disk").DiskMetrics;
  network: import("./network").NetworkMetrics;
  battery: import("./battery").BatteryMetrics;
  timestamp: number;
}

export function collectAll(): SystemMetrics {
  return {
    cpu: getCpuMetrics(),
    memory: getMemoryMetrics(),
    gpu: getGpuMetrics(),
    disk: getDiskMetrics(),
    network: getNetworkMetrics(),
    battery: getBatteryMetrics(),
    timestamp: Date.now(),
  };
}
