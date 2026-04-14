import { execSync } from "node:child_process";

export interface BatteryMetrics {
  percent: number;
  charging: boolean;
  health: number;
  timeRemaining: string;
  cycleCount: number;
  available: boolean;
}

export function getBatteryMetrics(): BatteryMetrics {
  try {
    const output = execSync("pmset -g batt", { encoding: "utf-8", timeout: 2000 });

    const percentMatch = output.match(/(\d+)%/);
    const percent = percentMatch ? parseInt(percentMatch[1], 10) : 0;
    const charging = output.includes("AC Power") || output.includes("charging");

    const timeMatch = output.match(/(\d+:\d+)\s+remaining/);
    const timeRemaining = timeMatch ? timeMatch[1] : charging ? "Charging" : "Calculating...";

    // Battery health and cycle count
    let health = 100;
    let cycleCount = 0;
    try {
      const healthOutput = execSync(
        "system_profiler SPPowerDataType 2>/dev/null | grep -E 'Cycle Count|Maximum Capacity'",
        { encoding: "utf-8", timeout: 5000 }
      );
      const cycleMatch = healthOutput.match(/Cycle Count:\s*(\d+)/);
      const capacityMatch = healthOutput.match(/Maximum Capacity:\s*(\d+)%/);
      if (cycleMatch) cycleCount = parseInt(cycleMatch[1], 10);
      if (capacityMatch) health = parseInt(capacityMatch[1], 10);
    } catch {}

    return { percent, charging, health, timeRemaining, cycleCount, available: true };
  } catch {
    return { percent: 0, charging: false, health: 0, timeRemaining: "N/A", cycleCount: 0, available: false };
  }
}
