import type { SystemMetrics } from "../metrics";
import type { ProcessInfo } from "../metrics/processes";

const ESC = "\x1b";

// Colors
const c = {
  reset: `${ESC}[0m`,
  bold: `${ESC}[1m`,
  dim: `${ESC}[2m`,
  cyan: `${ESC}[36m`,
  green: `${ESC}[32m`,
  yellow: `${ESC}[33m`,
  red: `${ESC}[31m`,
  blue: `${ESC}[34m`,
  magenta: `${ESC}[35m`,
  white: `${ESC}[37m`,
  gray: `${ESC}[90m`,
  bgBlue: `${ESC}[44m`,
  bgCyan: `${ESC}[46m`,
  bgGreen: `${ESC}[42m`,
  bgYellow: `${ESC}[43m`,
  bgRed: `${ESC}[41m`,
};

export type ViewMode = "dashboard" | "detailed" | "processes" | "graph";

export function enterAltScreen(): void {
  process.stdout.write(`${ESC}[?1049h${ESC}[?25l`); // alt screen + hide cursor
}

export function exitAltScreen(): void {
  process.stdout.write(`${ESC}[?25h${ESC}[?1049l`); // show cursor + exit alt screen
}

function moveTo(row: number, col: number): string {
  return `${ESC}[${row};${col}H`;
}

function clearScreen(): string {
  return `${ESC}[2J${ESC}[H`;
}

// ── Progress Bar ────────────────────────────────────
function progressBar(value: number, width: number, _color: string = c.cyan): string {
  const filled = Math.round((value / 100) * width);
  const empty = width - filled;

  // Color based on value
  let barColor = c.green;
  if (value > 80) barColor = c.red;
  else if (value > 60) barColor = c.yellow;
  else if (value > 40) barColor = c.cyan;

  const filledStr = "\u2588".repeat(filled);
  const emptyStr = "\u2591".repeat(empty);
  return `${barColor}${filledStr}${c.dim}${emptyStr}${c.reset}`;
}

// ── Format Bytes ────────────────────────────────────
function formatBytes(bytes: number, decimals: number = 1): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(decimals)) + " " + sizes[i];
}

function formatRate(bytesPerSec: number): string {
  return formatBytes(bytesPerSec) + "/s";
}

// ── Box Drawing ─────────────────────────────────────
function boxTop(title: string, width: number, color: string = c.cyan): string {
  const titleLen = title.length + 2;
  const rightDash = Math.max(0, width - titleLen - 3);
  return `${color}\u250c\u2500 ${c.bold}${title}${c.reset}${color} ${"\u2500".repeat(rightDash)}\u2510${c.reset}`;
}

function boxBottom(width: number, color: string = c.cyan): string {
  return `${color}\u2514${"\u2500".repeat(width)}\u2518${c.reset}`;
}

function boxLine(content: string, width: number, color: string = c.cyan): string {
  const stripped = content.replace(/\x1b\[[0-9;]*m/g, "");
  const pad = Math.max(0, width - 2 - stripped.length);
  return `${color}\u2502${c.reset} ${content}${" ".repeat(pad)}${color}\u2502${c.reset}`;
}

// ── Spark Line (mini graph) ─────────────────────────
const SPARK_CHARS = "\u2581\u2582\u2583\u2584\u2585\u2586\u2587\u2588";

function sparkline(values: number[], width: number): string {
  const recent = values.slice(-width);
  const max = Math.max(...recent, 1);
  return recent
    .map((v) => {
      const idx = Math.min(
        SPARK_CHARS.length - 1,
        Math.round((v / max) * (SPARK_CHARS.length - 1)),
      );
      const char = SPARK_CHARS[idx];
      if (v / max > 0.8) return `${c.red}${char}${c.reset}`;
      if (v / max > 0.5) return `${c.yellow}${char}${c.reset}`;
      return `${c.green}${char}${c.reset}`;
    })
    .join("");
}

// ── Main Render Function ────────────────────────────
export function renderDashboard(
  metrics: SystemMetrics,
  processes: ProcessInfo[],
  mode: ViewMode,
  selectedPanel: number,
  cpuHistory: number[],
  memHistory: number[],
): string {
  const cols = process.stdout.columns || 80;
  const rows = process.stdout.rows || 24;
  const w = Math.min(cols - 2, 80); // panel width
  const lines: string[] = [];

  // Header
  lines.push("");
  lines.push(
    `  ${c.cyan}${c.bold}macpulse${c.reset}  ${c.dim}v1.0.0${c.reset}  ${c.dim}\u2502${c.reset}  ${c.green}\u25cf${c.reset} ${c.dim}live${c.reset}  ${c.dim}\u2502${c.reset}  ${c.dim}${new Date().toLocaleTimeString()}${c.reset}  ${c.dim}\u2502${c.reset}  ${c.dim}[q]uit [d]etail [p]rocess [g]raph${c.reset}`,
  );
  lines.push(`  ${c.dim}${"\u2500".repeat(w)}${c.reset}`);

  if (mode === "processes") {
    // Process mode
    lines.push("");
    lines.push(`  ${c.bold}Top Processes${c.reset}  ${c.dim}(sorted by CPU)${c.reset}`);
    lines.push(`  ${c.dim}${"\u2500".repeat(w)}${c.reset}`);
    lines.push(
      `  ${c.dim}${"PID".padEnd(8)}${"NAME".padEnd(25)}${"CPU%".padStart(8)}${"MEM%".padStart(8)}${c.reset}`,
    );

    for (const p of processes.slice(0, rows - 8)) {
      const cpuColor = p.cpu > 50 ? c.red : p.cpu > 20 ? c.yellow : c.green;
      lines.push(
        `  ${c.dim}${String(p.pid).padEnd(8)}${c.reset}${p.name.slice(0, 24).padEnd(25)}${cpuColor}${p.cpu.toFixed(1).padStart(8)}${c.reset}${c.dim}${p.mem.toFixed(1).padStart(8)}${c.reset}`,
      );
    }
    return clearScreen() + lines.join("\n");
  }

  if (mode === "graph") {
    // Graph mode
    lines.push("");
    const graphW = w - 4;
    lines.push(
      `  ${c.bold}CPU History${c.reset}  ${c.dim}(last ${graphW} samples)${c.reset}`,
    );
    lines.push(`  ${sparkline(cpuHistory, graphW)}`);
    lines.push("");
    lines.push(
      `  ${c.bold}Memory History${c.reset}  ${c.dim}(last ${graphW} samples)${c.reset}`,
    );
    lines.push(`  ${sparkline(memHistory, graphW)}`);
    lines.push("");
    lines.push(
      `  ${c.dim}Current: CPU ${metrics.cpu.totalUsage}% | RAM ${metrics.memory.usagePercent}%${c.reset}`,
    );
    return clearScreen() + lines.join("\n");
  }

  // ── Dashboard mode ────────────────────────────
  const barWidth = w - 20;

  // CPU Panel
  const cpuSel = selectedPanel === 0;
  const cpuColor = cpuSel ? c.cyan : c.dim;
  lines.push(boxTop(`${cpuSel ? "\u25b8 " : ""}CPU`, w, cpuColor));
  lines.push(
    boxLine(
      `${progressBar(metrics.cpu.totalUsage, barWidth)}  ${c.bold}${String(metrics.cpu.totalUsage).padStart(3)}%${c.reset}`,
      w,
      cpuColor,
    ),
  );

  if (mode === "detailed" && cpuSel) {
    // Show per-core
    const coresPerRow = 4;
    for (let i = 0; i < metrics.cpu.cores.length; i += coresPerRow) {
      const slice = metrics.cpu.cores.slice(i, i + coresPerRow);
      const coreStr = slice
        .map((core) => {
          const cColor =
            core.usage > 80 ? c.red : core.usage > 50 ? c.yellow : c.green;
          return `${c.dim}C${core.id}:${c.reset}${cColor}${String(core.usage).padStart(3)}%${c.reset}`;
        })
        .join("  ");
      lines.push(boxLine(coreStr, w, cpuColor));
    }
    lines.push(
      boxLine(
        `${c.dim}Load: ${metrics.cpu.loadAvg.map((l) => l.toFixed(2)).join(" ")}  ${metrics.cpu.model.slice(0, 30)}${c.reset}`,
        w,
        cpuColor,
      ),
    );
    lines.push(
      boxLine(
        `${c.dim}Trend: ${c.reset}${sparkline(cpuHistory.slice(-barWidth), barWidth)}`,
        w,
        cpuColor,
      ),
    );
  }
  lines.push(boxBottom(w, cpuColor));

  // RAM Panel
  const ramSel = selectedPanel === 1;
  const ramColor = ramSel ? c.green : c.dim;
  const usedGB = (metrics.memory.used / 1024 ** 3).toFixed(1);
  const totalGB = (metrics.memory.total / 1024 ** 3).toFixed(0);
  lines.push(boxTop(`${ramSel ? "\u25b8 " : ""}RAM`, w, ramColor));
  lines.push(
    boxLine(
      `${progressBar(metrics.memory.usagePercent, barWidth)}  ${c.bold}${usedGB}${c.reset}${c.dim}/${totalGB}GB${c.reset}`,
      w,
      ramColor,
    ),
  );

  if (mode === "detailed" && ramSel) {
    const pressureColor =
      metrics.memory.pressure === "critical"
        ? c.red
        : metrics.memory.pressure === "warn"
          ? c.yellow
          : c.green;
    lines.push(
      boxLine(
        `${c.dim}App: ${c.reset}${formatBytes(metrics.memory.app)}  ${c.dim}Wired: ${c.reset}${formatBytes(metrics.memory.wired)}  ${c.dim}Comp: ${c.reset}${formatBytes(metrics.memory.compressed)}`,
        w,
        ramColor,
      ),
    );
    lines.push(
      boxLine(
        `${c.dim}Pressure: ${c.reset}${pressureColor}${c.bold}${metrics.memory.pressure.toUpperCase()}${c.reset}  ${c.dim}Swap: ${c.reset}${formatBytes(metrics.memory.swapUsed)}`,
        w,
        ramColor,
      ),
    );
    lines.push(
      boxLine(
        `${c.dim}Trend: ${c.reset}${sparkline(memHistory.slice(-barWidth), barWidth)}`,
        w,
        ramColor,
      ),
    );
  }
  lines.push(boxBottom(w, ramColor));

  // GPU Panel
  const gpuSel = selectedPanel === 2;
  const gpuColor = gpuSel ? c.magenta : c.dim;
  lines.push(boxTop(`${gpuSel ? "\u25b8 " : ""}GPU`, w, gpuColor));
  if (metrics.gpu.available) {
    lines.push(
      boxLine(
        `${progressBar(metrics.gpu.usage, barWidth)}  ${c.bold}${String(metrics.gpu.usage).padStart(3)}%${c.reset}  ${c.dim}${metrics.gpu.name}${c.reset}`,
        w,
        gpuColor,
      ),
    );
  } else {
    lines.push(
      boxLine(`${c.dim}GPU metrics unavailable${c.reset}`, w, gpuColor),
    );
  }
  lines.push(boxBottom(w, gpuColor));

  // Disk Panel
  const diskSel = selectedPanel === 3;
  const diskColor = diskSel ? c.blue : c.dim;
  lines.push(boxTop(`${diskSel ? "\u25b8 " : ""}Disk`, w, diskColor));
  lines.push(
    boxLine(
      `${c.dim}Read: ${c.reset}${c.green}${formatRate(metrics.disk.readBytesPerSec).padEnd(12)}${c.reset} ${c.dim}Write: ${c.reset}${c.yellow}${formatRate(metrics.disk.writeBytesPerSec)}${c.reset}  ${c.dim}${metrics.disk.usagePercent}% used${c.reset}`,
      w,
      diskColor,
    ),
  );
  if (mode === "detailed" && diskSel) {
    lines.push(
      boxLine(
        `${progressBar(metrics.disk.usagePercent, barWidth)}  ${formatBytes(metrics.disk.usedSize)}${c.dim}/${formatBytes(metrics.disk.totalSize)}${c.reset}`,
        w,
        diskColor,
      ),
    );
  }
  lines.push(boxBottom(w, diskColor));

  // Network Panel
  const netSel = selectedPanel === 4;
  const netColor = netSel ? c.yellow : c.dim;
  lines.push(boxTop(`${netSel ? "\u25b8 " : ""}Network`, w, netColor));
  lines.push(
    boxLine(
      `${c.green}\u2193${c.reset} ${formatRate(metrics.network.rxBytesPerSec).padEnd(14)} ${c.red}\u2191${c.reset} ${formatRate(metrics.network.txBytesPerSec)}  ${c.dim}(${metrics.network.interface})${c.reset}`,
      w,
      netColor,
    ),
  );
  lines.push(boxBottom(w, netColor));

  // Battery Panel
  const batSel = selectedPanel === 5;
  const batColor = batSel ? c.yellow : c.dim;
  if (metrics.battery.available) {
    const batIcon = metrics.battery.charging ? "\u26a1" : "\ud83d\udd0b";
    const batStatus = metrics.battery.charging
      ? `${c.green}Charging${c.reset}`
      : `${c.dim}On Battery${c.reset}`;
    lines.push(boxTop(`${batSel ? "\u25b8 " : ""}Battery`, w, batColor));
    lines.push(
      boxLine(
        `${batIcon} ${progressBar(metrics.battery.percent, barWidth - 8)}  ${c.bold}${metrics.battery.percent}%${c.reset}  ${batStatus}`,
        w,
        batColor,
      ),
    );
    if (mode === "detailed" && batSel) {
      lines.push(
        boxLine(
          `${c.dim}Health: ${c.reset}${c.bold}${metrics.battery.health}%${c.reset}  ${c.dim}Cycles: ${c.reset}${metrics.battery.cycleCount}  ${c.dim}Time: ${c.reset}${metrics.battery.timeRemaining}`,
          w,
          batColor,
        ),
      );
    }
    lines.push(boxBottom(w, batColor));
  }

  return clearScreen() + lines.join("\n");
}
