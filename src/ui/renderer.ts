import os from "node:os";
import { execSync } from "node:child_process";
import type { SystemMetrics } from "../metrics";
import type { ProcessInfo } from "../metrics/processes";

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  ANSI Escape Codes & Color Palette
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

const ESC = "\x1b";

const c = {
  reset: `${ESC}[0m`,
  bold: `${ESC}[1m`,
  dim: `${ESC}[2m`,
  italic: `${ESC}[3m`,
  underline: `${ESC}[4m`,

  // Foreground
  black: `${ESC}[30m`,
  red: `${ESC}[31m`,
  green: `${ESC}[32m`,
  yellow: `${ESC}[33m`,
  blue: `${ESC}[34m`,
  magenta: `${ESC}[35m`,
  cyan: `${ESC}[36m`,
  white: `${ESC}[37m`,
  gray: `${ESC}[90m`,

  // Bright foreground
  brightRed: `${ESC}[91m`,
  brightGreen: `${ESC}[92m`,
  brightYellow: `${ESC}[93m`,
  brightBlue: `${ESC}[94m`,
  brightMagenta: `${ESC}[95m`,
  brightCyan: `${ESC}[96m`,
  brightWhite: `${ESC}[97m`,

  // Background
  bgBlack: `${ESC}[40m`,
  bgRed: `${ESC}[41m`,
  bgGreen: `${ESC}[42m`,
  bgYellow: `${ESC}[43m`,
  bgBlue: `${ESC}[44m`,
  bgMagenta: `${ESC}[45m`,
  bgCyan: `${ESC}[46m`,
  bgWhite: `${ESC}[47m`,
  bgGray: `${ESC}[100m`,
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Types & Constants
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export type ViewMode = "dashboard" | "detailed" | "processes" | "graph";

const SPARK = "▁▂▃▄▅▆▇█";
const BLOCK_FULL = "█";
const BLOCK_EMPTY = "░";
const BLOCK_HALF = "▒";

// Box drawing: rounded corners
const BOX = {
  tl: "╭", tr: "╮", bl: "╰", br: "╯",
  h: "─", v: "│",
  hl: "╶", hr: "╴",
};

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  System Info Cache (fetched once)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

let _cachedMacModel: string | null = null;
let _cachedOsVersion: string | null = null;

function getMacModel(): string {
  if (_cachedMacModel !== null) return _cachedMacModel;
  try {
    _cachedMacModel = execSync("sysctl -n hw.model", {
      encoding: "utf-8",
      timeout: 2000,
    }).trim();
  } catch {
    _cachedMacModel = "Mac";
  }
  return _cachedMacModel;
}

function getOsVersion(): string {
  if (_cachedOsVersion !== null) return _cachedOsVersion;
  try {
    const ver = execSync("sw_vers -productVersion", {
      encoding: "utf-8",
      timeout: 2000,
    }).trim();
    _cachedOsVersion = `macOS ${ver}`;
  } catch {
    _cachedOsVersion = "macOS";
  }
  return _cachedOsVersion;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Screen Control
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

export function enterAltScreen(): void {
  process.stdout.write(`${ESC}[?1049h${ESC}[?25l`);
}

export function exitAltScreen(): void {
  process.stdout.write(`${ESC}[?25h${ESC}[?1049l`);
}

function clearScreen(): string {
  return `${ESC}[2J${ESC}[H`;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Utility: strip ANSI for width calculations
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function stripAnsi(s: string): string {
  return s.replace(/\x1b\[[0-9;]*m/g, "");
}

function visLen(s: string): number {
  return stripAnsi(s).length;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Formatting Helpers
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function formatBytes(bytes: number, decimals: number = 1): string {
  if (bytes === 0) return "0 B";
  if (bytes < 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  const idx = Math.min(i, sizes.length - 1);
  return `${parseFloat((bytes / Math.pow(k, idx)).toFixed(decimals))} ${sizes[idx]}`;
}

function formatBytesCompact(bytes: number): string {
  if (bytes === 0) return "0B";
  if (bytes < 0) return "0B";
  const k = 1024;
  const sizes = ["B", "K", "M", "G", "T"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))}${sizes[i]}`;
}

function formatRate(bytesPerSec: number): string {
  return `${formatBytes(bytesPerSec)}/s`;
}

function formatRateCompact(bytesPerSec: number): string {
  return `${formatBytesCompact(bytesPerSec)}/s`;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Color-coded Values
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

interface Thresholds {
  warn: number;
  crit: number;
}

function colorValue(value: number, thresholds?: Thresholds): string {
  const t = thresholds || { warn: 60, crit: 85 };
  const str = `${value}%`;
  if (value >= t.crit) return `${c.brightRed}${c.bold}${str}${c.reset}`;
  if (value >= t.warn) return `${c.brightYellow}${str}${c.reset}`;
  return `${c.brightGreen}${str}${c.reset}`;
}

function colorForPercent(pct: number): string {
  if (pct >= 85) return c.brightRed;
  if (pct >= 60) return c.brightYellow;
  return c.brightGreen;
}

function colorDot(value: number, thresholds?: Thresholds): string {
  const t = thresholds || { warn: 60, crit: 85 };
  if (value >= t.crit) return `${c.brightRed}●${c.reset}`;
  if (value >= t.warn) return `${c.brightYellow}●${c.reset}`;
  return `${c.brightGreen}●${c.reset}`;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Gradient Progress Bar
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function progressBar(value: number, width: number): string {
  const clamped = Math.max(0, Math.min(100, value));
  const filled = Math.round((clamped / 100) * width);
  const empty = width - filled;

  let bar = "";
  for (let i = 0; i < filled; i++) {
    const position = i / width;
    if (position < 0.45) {
      bar += `${c.brightGreen}${BLOCK_FULL}`;
    } else if (position < 0.65) {
      bar += `${c.green}${BLOCK_FULL}`;
    } else if (position < 0.78) {
      bar += `${c.brightYellow}${BLOCK_FULL}`;
    } else if (position < 0.88) {
      bar += `${c.yellow}${BLOCK_FULL}`;
    } else {
      bar += `${c.brightRed}${BLOCK_FULL}`;
    }
  }
  bar += `${c.reset}`;
  if (empty > 0) {
    bar += `${c.gray}${BLOCK_EMPTY.repeat(empty)}${c.reset}`;
  }
  return bar;
}

/** A small inline bar for process tables (no gradient, just colored) */
function miniBar(value: number, width: number): string {
  const clamped = Math.max(0, Math.min(100, value));
  const filled = Math.round((clamped / 100) * width);
  const empty = width - filled;
  const barColor = clamped >= 80 ? c.brightRed : clamped >= 50 ? c.brightYellow : clamped >= 20 ? c.cyan : c.brightGreen;
  return `${barColor}${BLOCK_FULL.repeat(filled)}${c.reset}${c.gray}${BLOCK_EMPTY.repeat(empty)}${c.reset}`;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Sparkline
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function sparkline(values: number[], width: number): string {
  if (values.length === 0) return `${c.gray}${"─".repeat(width)}${c.reset}`;
  const recent = values.slice(-width);
  const max = Math.max(...recent, 1);
  return recent
    .map((v) => {
      const ratio = v / max;
      const idx = Math.min(SPARK.length - 1, Math.round(ratio * (SPARK.length - 1)));
      const ch = SPARK[idx];
      if (ratio >= 0.85) return `${c.brightRed}${ch}${c.reset}`;
      if (ratio >= 0.60) return `${c.brightYellow}${ch}${c.reset}`;
      if (ratio >= 0.30) return `${c.cyan}${ch}${c.reset}`;
      return `${c.brightGreen}${ch}${c.reset}`;
    })
    .join("");
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Full-height Graph (for graph mode)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function renderGraph(
  values: number[],
  width: number,
  height: number,
  label: string,
  accentColor: string,
): string[] {
  const lines: string[] = [];
  const data = values.slice(-width);
  const maxVal = 100;

  for (let row = 0; row < height; row++) {
    const threshold = ((height - row) / height) * maxVal;
    const nextThreshold = ((height - row - 1) / height) * maxVal;
    let rowStr = "";

    // Y-axis label
    const yLabel = `${Math.round(threshold).toString().padStart(4)}% ┤`;

    for (let col = 0; col < data.length; col++) {
      const v = data[col];
      if (v >= threshold) {
        // Full block
        const ratio = v / maxVal;
        const clr = ratio >= 0.85 ? c.brightRed : ratio >= 0.60 ? c.brightYellow : ratio >= 0.30 ? c.cyan : c.brightGreen;
        rowStr += `${clr}█${c.reset}`;
      } else if (v > nextThreshold && v < threshold) {
        // Partial block
        const frac = (v - nextThreshold) / (threshold - nextThreshold);
        const idx = Math.round(frac * (SPARK.length - 1));
        const ch = SPARK[Math.min(idx, SPARK.length - 1)];
        const ratio = v / maxVal;
        const clr = ratio >= 0.85 ? c.brightRed : ratio >= 0.60 ? c.brightYellow : ratio >= 0.30 ? c.cyan : c.brightGreen;
        rowStr += `${clr}${ch}${c.reset}`;
      } else {
        rowStr += " ";
      }
    }

    // Pad remaining width
    const remaining = width - data.length;
    if (remaining > 0) rowStr += " ".repeat(remaining);

    lines.push(`${c.gray}${yLabel}${c.reset}${rowStr}`);
  }

  // X-axis
  const axisLabel = `${"".padStart(6)}${"─".repeat(width + 1)}`;
  lines.push(`${c.gray}${axisLabel}${c.reset}`);

  return lines;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Panel / Box Drawing (Rounded Corners)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function panelTop(title: string, width: number, accent: string, rightLabel?: string): string {
  const titlePart = ` ${title} `;
  const rightPart = rightLabel ? ` ${rightLabel} ` : "";
  const dashesNeeded = Math.max(0, width - 2 - titlePart.length - visLen(rightPart));
  const leftDash = BOX.h.repeat(1);
  const rightDash = BOX.h.repeat(Math.max(0, dashesNeeded - 1));

  return `${accent}${BOX.tl}${leftDash}${c.reset}${accent}${c.bold}${titlePart}${c.reset}${accent}${rightDash}${rightPart}${BOX.tr}${c.reset}`;
}

function panelBottom(width: number, accent: string): string {
  return `${accent}${BOX.bl}${BOX.h.repeat(width)}${BOX.br}${c.reset}`;
}

function panelLine(content: string, width: number, accent: string): string {
  const contentLen = visLen(content);
  const pad = Math.max(0, width - 2 - contentLen);
  return `${accent}${BOX.v}${c.reset} ${content}${" ".repeat(pad)}${accent}${BOX.v}${c.reset}`;
}

function panelEmptyLine(width: number, accent: string): string {
  return `${accent}${BOX.v}${c.reset}${" ".repeat(width)}${accent}${BOX.v}${c.reset}`;
}

function panelDivider(width: number, accent: string): string {
  return `${accent}${BOX.v}${c.reset} ${c.gray}${"─".repeat(width - 2)}${c.reset}${accent}${BOX.v}${c.reset}`;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Side-by-side Panel Layout
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function sideBySide(leftLines: string[], rightLines: string[], gap: number = 2): string[] {
  const maxLen = Math.max(leftLines.length, rightLines.length);
  const result: string[] = [];
  // Determine the visual width of the left column from its first line
  const leftWidth = leftLines.length > 0 ? visLen(leftLines[0]) : 0;

  for (let i = 0; i < maxLen; i++) {
    const left = i < leftLines.length ? leftLines[i] : "";
    const right = i < rightLines.length ? rightLines[i] : "";
    const leftPad = Math.max(0, leftWidth - visLen(left));
    result.push(`${left}${" ".repeat(leftPad)}${" ".repeat(gap)}${right}`);
  }
  return result;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Header
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function renderHeader(totalWidth: number): string[] {
  const lines: string[] = [];
  const model = getMacModel();
  const cpuName = os.cpus()[0]?.model?.replace(/\s+/g, " ").trim().slice(0, 28) || "Unknown CPU";
  const osVer = getOsVersion();
  const time = new Date().toLocaleTimeString("en-US", { hour12: false });
  const upSecs = os.uptime();
  const upH = Math.floor(upSecs / 3600);
  const upM = Math.floor((upSecs % 3600) / 60);
  const uptimeStr = `${upH}h${String(upM).padStart(2, "0")}m`;

  const titlePart = `${c.brightCyan}${c.bold} macpulse${c.reset}`;
  const infoParts = [
    `${c.gray}${model}${c.reset}`,
    `${c.gray}${cpuName}${c.reset}`,
    `${c.gray}${osVer}${c.reset}`,
    `${c.gray}up ${uptimeStr}${c.reset}`,
    `${c.brightWhite}${time}${c.reset}`,
  ];

  lines.push("");
  lines.push(`  ${titlePart} ${c.dim}v1.0.0${c.reset}  ${c.gray}│${c.reset}  ${infoParts.join(`  ${c.gray}│${c.reset}  `)}`);
  lines.push(`  ${c.gray}${"━".repeat(Math.min(totalWidth - 4, 90))}${c.reset}`);

  return lines;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Status Bar (bottom)
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function renderStatusBar(mode: ViewMode): string {
  const keys = [
    `${c.brightCyan}[d]${c.reset}${c.gray} detail${c.reset}`,
    `${c.brightCyan}[p]${c.reset}${c.gray} process${c.reset}`,
    `${c.brightCyan}[g]${c.reset}${c.gray} graph${c.reset}`,
    `${c.brightRed}[q]${c.reset}${c.gray} quit${c.reset}`,
  ];
  const nav = `${c.gray}↑↓ navigate${c.reset}`;
  const modeLabel = `${c.brightGreen}● ${mode}${c.reset}`;

  return `  ${keys.join("  ")}  ${c.gray}│${c.reset}  ${nav}  ${c.gray}│${c.reset}  ${modeLabel}  ${c.gray}│${c.reset}  ${c.gray}1s refresh${c.reset}`;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  CPU Panel
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function renderCpuPanel(
  metrics: SystemMetrics,
  cpuHistory: number[],
  panelWidth: number,
  selected: boolean,
  detailed: boolean,
): string[] {
  const accent = selected ? c.brightCyan : c.gray;
  const sel = selected ? `${c.brightCyan}▸ ${c.reset}` : "";
  const barW = panelWidth - 12;
  const lines: string[] = [];

  lines.push(panelTop(
    `${sel}CPU`,
    panelWidth,
    accent,
    `${colorDot(metrics.cpu.totalUsage)} ${colorValue(metrics.cpu.totalUsage)}`,
  ));

  // Main progress bar
  lines.push(panelLine(
    `${progressBar(metrics.cpu.totalUsage, barW)}  ${c.bold}${String(metrics.cpu.totalUsage).padStart(3)}%${c.reset}`,
    panelWidth,
    accent,
  ));

  if (detailed) {
    // Per-core usage in compact columns
    const coresPerRow = Math.min(8, Math.floor((panelWidth - 4) / 12));
    for (let i = 0; i < metrics.cpu.cores.length; i += coresPerRow) {
      const slice = metrics.cpu.cores.slice(i, i + coresPerRow);
      const coreStr = slice.map((core) => {
        const clr = colorForPercent(core.usage);
        return `${c.gray}C${String(core.id).padStart(2, "0")}:${c.reset}${clr}${c.bold}${String(core.usage).padStart(3)}%${c.reset}`;
      }).join(" ");
      lines.push(panelLine(coreStr, panelWidth, accent));
    }

    // Load averages
    const loadColors = metrics.cpu.loadAvg.map((l) => {
      const coreRatio = l / metrics.cpu.coreCount;
      if (coreRatio > 0.8) return c.brightRed;
      if (coreRatio > 0.5) return c.brightYellow;
      return c.brightGreen;
    });
    lines.push(panelLine(
      `${c.gray}Load:${c.reset} ${loadColors[0]}${metrics.cpu.loadAvg[0].toFixed(2)}${c.reset}  ${loadColors[1]}${metrics.cpu.loadAvg[1].toFixed(2)}${c.reset}  ${loadColors[2]}${metrics.cpu.loadAvg[2].toFixed(2)}${c.reset}  ${c.gray}(${metrics.cpu.coreCount} cores)${c.reset}`,
      panelWidth,
      accent,
    ));

    // Sparkline trend
    lines.push(panelLine(
      `${c.gray}Trend:${c.reset} ${sparkline(cpuHistory, barW - 2)}`,
      panelWidth,
      accent,
    ));
  } else {
    // Compact: just sparkline + load
    lines.push(panelLine(
      `${sparkline(cpuHistory, Math.min(barW, 40))}  ${c.gray}Load:${c.reset} ${metrics.cpu.loadAvg[0].toFixed(2)}`,
      panelWidth,
      accent,
    ));
  }

  lines.push(panelBottom(panelWidth, accent));
  return lines;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Memory Panel
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function renderMemoryPanel(
  metrics: SystemMetrics,
  memHistory: number[],
  panelWidth: number,
  selected: boolean,
  detailed: boolean,
): string[] {
  const accent = selected ? c.brightGreen : c.gray;
  const sel = selected ? `${c.brightGreen}▸ ${c.reset}` : "";
  const barW = panelWidth - 12;
  const lines: string[] = [];

  const usedGB = (metrics.memory.used / 1024 ** 3).toFixed(1);
  const totalGB = (metrics.memory.total / 1024 ** 3).toFixed(0);

  lines.push(panelTop(
    `${sel}Memory`,
    panelWidth,
    accent,
    `${usedGB} / ${totalGB} GB`,
  ));

  // Main bar
  lines.push(panelLine(
    `${progressBar(metrics.memory.usagePercent, barW)}  ${c.bold}${String(metrics.memory.usagePercent).padStart(3)}%${c.reset}`,
    panelWidth,
    accent,
  ));

  // Memory breakdown
  const appStr = formatBytesCompact(metrics.memory.app);
  const wiredStr = formatBytesCompact(metrics.memory.wired);
  const compStr = formatBytesCompact(metrics.memory.compressed);
  const cachedStr = formatBytesCompact(metrics.memory.cached);

  lines.push(panelLine(
    `${c.brightGreen}■${c.reset} ${c.gray}App:${c.reset} ${c.brightWhite}${appStr}${c.reset}  ${c.brightYellow}■${c.reset} ${c.gray}Wired:${c.reset} ${c.brightWhite}${wiredStr}${c.reset}  ${c.cyan}■${c.reset} ${c.gray}Comp:${c.reset} ${c.brightWhite}${compStr}${c.reset}  ${c.blue}■${c.reset} ${c.gray}Cache:${c.reset} ${c.brightWhite}${cachedStr}${c.reset}`,
    panelWidth,
    accent,
  ));

  if (detailed) {
    // Extra details
    const inactiveStr = formatBytesCompact(metrics.memory.inactive);
    const purgeStr = formatBytesCompact(metrics.memory.purgeable);
    const swapStr = formatBytesCompact(metrics.memory.swapUsed);

    lines.push(panelLine(
      `${c.gray}Inactive:${c.reset} ${inactiveStr}  ${c.gray}Purgeable:${c.reset} ${purgeStr}  ${c.gray}Swap:${c.reset} ${swapStr === "0B" ? `${c.brightGreen}None${c.reset}` : `${c.brightYellow}${swapStr}${c.reset}`}`,
      panelWidth,
      accent,
    ));

    // Memory pressure indicator
    const pressureColor =
      metrics.memory.pressure === "critical" ? c.brightRed :
      metrics.memory.pressure === "warn" ? c.brightYellow : c.brightGreen;
    const pressureDot =
      metrics.memory.pressure === "critical" ? `${c.brightRed}●${c.reset}` :
      metrics.memory.pressure === "warn" ? `${c.brightYellow}●${c.reset}` :
      `${c.brightGreen}●${c.reset}`;

    lines.push(panelLine(
      `${c.gray}Pressure:${c.reset} ${pressureDot} ${pressureColor}${c.bold}${metrics.memory.pressure.toUpperCase()}${c.reset}`,
      panelWidth,
      accent,
    ));

    // Trend sparkline
    lines.push(panelLine(
      `${c.gray}Trend:${c.reset} ${sparkline(memHistory, barW - 2)}`,
      panelWidth,
      accent,
    ));
  } else {
    // Compact: pressure
    const pressureDot =
      metrics.memory.pressure === "critical" ? `${c.brightRed}●${c.reset}` :
      metrics.memory.pressure === "warn" ? `${c.brightYellow}●${c.reset}` :
      `${c.brightGreen}●${c.reset}`;
    lines.push(panelLine(
      `${pressureDot} ${c.gray}Pressure:${c.reset} ${metrics.memory.pressure.toUpperCase()}  ${c.gray}Swap:${c.reset} ${formatBytesCompact(metrics.memory.swapUsed) === "0B" ? "None" : formatBytesCompact(metrics.memory.swapUsed)}`,
      panelWidth,
      accent,
    ));
  }

  lines.push(panelBottom(panelWidth, accent));
  return lines;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  GPU Panel
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function renderGpuPanel(
  metrics: SystemMetrics,
  panelWidth: number,
  selected: boolean,
  detailed: boolean,
): string[] {
  const accent = selected ? c.brightMagenta : c.gray;
  const sel = selected ? `${c.brightMagenta}▸ ${c.reset}` : "";
  const barW = panelWidth - 12;
  const lines: string[] = [];

  const gpuLabel = metrics.gpu.available ? metrics.gpu.name.slice(0, 22) : "N/A";

  lines.push(panelTop(`${sel}GPU`, panelWidth, accent, gpuLabel));

  if (metrics.gpu.available) {
    lines.push(panelLine(
      `${progressBar(metrics.gpu.usage, barW)}  ${c.bold}${String(metrics.gpu.usage).padStart(3)}%${c.reset}`,
      panelWidth,
      accent,
    ));
    if (detailed) {
      lines.push(panelLine(
        `${c.gray}Renderer:${c.reset} ${c.brightWhite}${metrics.gpu.name}${c.reset}`,
        panelWidth,
        accent,
      ));
    }
  } else {
    lines.push(panelLine(`${c.gray}GPU metrics unavailable${c.reset}`, panelWidth, accent));
  }

  lines.push(panelBottom(panelWidth, accent));
  return lines;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Disk Panel
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function renderDiskPanel(
  metrics: SystemMetrics,
  panelWidth: number,
  selected: boolean,
  detailed: boolean,
): string[] {
  const accent = selected ? c.brightBlue : c.gray;
  const sel = selected ? `${c.brightBlue}▸ ${c.reset}` : "";
  const barW = panelWidth - 12;
  const lines: string[] = [];

  const usedStr = formatBytesCompact(metrics.disk.usedSize);
  const totalStr = formatBytesCompact(metrics.disk.totalSize);

  lines.push(panelTop(`${sel}Disk`, panelWidth, accent, `${usedStr} / ${totalStr}`));

  // I/O rates
  lines.push(panelLine(
    `${c.brightGreen}▼${c.reset} ${c.gray}R:${c.reset} ${c.brightWhite}${formatRateCompact(metrics.disk.readBytesPerSec).padEnd(10)}${c.reset}  ${c.brightYellow}▲${c.reset} ${c.gray}W:${c.reset} ${c.brightWhite}${formatRateCompact(metrics.disk.writeBytesPerSec)}${c.reset}`,
    panelWidth,
    accent,
  ));

  // Usage bar
  lines.push(panelLine(
    `${progressBar(metrics.disk.usagePercent, barW)}  ${c.bold}${String(metrics.disk.usagePercent).padStart(3)}%${c.reset}`,
    panelWidth,
    accent,
  ));

  if (detailed) {
    const freeStr = formatBytes(metrics.disk.freeSize);
    lines.push(panelLine(
      `${c.gray}Free:${c.reset} ${c.brightGreen}${freeStr}${c.reset}`,
      panelWidth,
      accent,
    ));
  }

  lines.push(panelBottom(panelWidth, accent));
  return lines;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Network Panel
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function renderNetworkPanel(
  metrics: SystemMetrics,
  panelWidth: number,
  selected: boolean,
  detailed: boolean,
): string[] {
  const accent = selected ? c.brightYellow : c.gray;
  const sel = selected ? `${c.brightYellow}▸ ${c.reset}` : "";
  const lines: string[] = [];

  lines.push(panelTop(`${sel}Network`, panelWidth, accent, metrics.network.interface));

  lines.push(panelLine(
    `${c.brightGreen}↓${c.reset} ${c.brightWhite}${formatRate(metrics.network.rxBytesPerSec).padEnd(14)}${c.reset} ${c.brightRed}↑${c.reset} ${c.brightWhite}${formatRate(metrics.network.txBytesPerSec)}${c.reset}`,
    panelWidth,
    accent,
  ));

  if (detailed) {
    lines.push(panelLine(
      `${c.gray}Interface:${c.reset} ${c.brightWhite}${metrics.network.interface}${c.reset}`,
      panelWidth,
      accent,
    ));
  }

  lines.push(panelBottom(panelWidth, accent));
  return lines;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Battery Panel
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function renderBatteryPanel(
  metrics: SystemMetrics,
  panelWidth: number,
  selected: boolean,
  detailed: boolean,
): string[] {
  const accent = selected ? c.brightYellow : c.gray;
  const sel = selected ? `${c.brightYellow}▸ ${c.reset}` : "";
  const barW = panelWidth - 12;
  const lines: string[] = [];

  if (!metrics.battery.available) {
    lines.push(panelTop(`${sel}Battery`, panelWidth, accent, "N/A"));
    lines.push(panelLine(`${c.gray}No battery detected${c.reset}`, panelWidth, accent));
    lines.push(panelBottom(panelWidth, accent));
    return lines;
  }

  const chargingIcon = metrics.battery.charging ? `${c.brightGreen}⚡${c.reset}` : `${c.brightYellow}🔋${c.reset}`;
  const statusLabel = metrics.battery.charging
    ? `${c.brightGreen}Charging${c.reset}`
    : `${c.gray}Discharging${c.reset}`;

  lines.push(panelTop(`${sel}Battery`, panelWidth, accent, `${metrics.battery.percent}%`));

  // Battery bar uses inverted thresholds: low = bad
  const batPct = metrics.battery.percent;
  const batBarW = barW - 4;
  const batFilled = Math.round((batPct / 100) * batBarW);
  const batEmpty = batBarW - batFilled;
  const batColor = batPct <= 15 ? c.brightRed : batPct <= 30 ? c.brightYellow : c.brightGreen;
  const batBar = `${batColor}${BLOCK_FULL.repeat(batFilled)}${c.reset}${c.gray}${BLOCK_EMPTY.repeat(batEmpty)}${c.reset}`;

  lines.push(panelLine(
    `${chargingIcon} ${batBar}  ${c.bold}${batPct}%${c.reset}  ${statusLabel}`,
    panelWidth,
    accent,
  ));

  if (detailed) {
    const healthColor = metrics.battery.health >= 80 ? c.brightGreen : metrics.battery.health >= 60 ? c.brightYellow : c.brightRed;
    lines.push(panelLine(
      `${c.gray}Health:${c.reset} ${healthColor}${c.bold}${metrics.battery.health}%${c.reset}  ${c.gray}Cycles:${c.reset} ${c.brightWhite}${metrics.battery.cycleCount}${c.reset}  ${c.gray}Time:${c.reset} ${c.brightWhite}${metrics.battery.timeRemaining}${c.reset}`,
      panelWidth,
      accent,
    ));
  }

  lines.push(panelBottom(panelWidth, accent));
  return lines;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Process View
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function renderProcessView(
  processes: ProcessInfo[],
  panelWidth: number,
  maxRows: number,
): string[] {
  const accent = c.brightCyan;
  const lines: string[] = [];

  lines.push(panelTop("Processes", panelWidth, accent, `by CPU  (${processes.length})`));

  // Table header
  const pidW = 7;
  const nameW = Math.max(16, panelWidth - 42);
  const barW = 6;
  const cpuW = 7;
  const memW = 6;

  const headerStr =
    `${c.gray}${c.bold}${"PID".padEnd(pidW)}${"NAME".padEnd(nameW)}${"".padEnd(barW + 1)}${"CPU%".padStart(cpuW)}${"MEM%".padStart(memW)}${c.reset}`;
  lines.push(panelLine(headerStr, panelWidth, accent));
  lines.push(panelDivider(panelWidth, accent));

  const displayProcs = processes.slice(0, maxRows);
  for (const p of displayProcs) {
    const cpuColor = p.cpu >= 50 ? c.brightRed : p.cpu >= 20 ? c.brightYellow : p.cpu >= 5 ? c.cyan : c.brightGreen;
    const bar = miniBar(Math.min(p.cpu, 100), barW);
    const name = p.name.slice(0, nameW - 1).padEnd(nameW);
    const pid = String(p.pid).padEnd(pidW);

    lines.push(panelLine(
      `${c.gray}${pid}${c.reset}${c.brightWhite}${name}${c.reset}${bar} ${cpuColor}${p.cpu.toFixed(1).padStart(cpuW - 1)}${c.reset}${c.gray}${p.mem.toFixed(1).padStart(memW)}${c.reset}`,
      panelWidth,
      accent,
    ));
  }

  lines.push(panelBottom(panelWidth, accent));
  return lines;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Graph View
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

function renderGraphView(
  cpuHistory: number[],
  memHistory: number[],
  metrics: SystemMetrics,
  panelWidth: number,
  totalRows: number,
): string[] {
  const accent = c.brightCyan;
  const lines: string[] = [];
  const graphHeight = Math.max(5, Math.floor((totalRows - 12) / 2));
  const graphW = Math.max(20, panelWidth - 14);

  // CPU graph
  lines.push(panelTop("CPU History", panelWidth, accent, `${cpuHistory.length} samples (${Math.floor(cpuHistory.length / 60)}m${cpuHistory.length % 60}s)`));

  const cpuGraphLines = renderGraph(cpuHistory, graphW, graphHeight, "CPU", c.brightCyan);
  for (const gl of cpuGraphLines) {
    lines.push(panelLine(gl, panelWidth, accent));
  }
  lines.push(panelLine(
    `${c.gray}Current:${c.reset} ${colorValue(metrics.cpu.totalUsage)}  ${c.gray}Avg:${c.reset} ${colorValue(Math.round(cpuHistory.reduce((a, b) => a + b, 0) / Math.max(1, cpuHistory.length)))}  ${c.gray}Peak:${c.reset} ${colorValue(Math.max(...cpuHistory, 0))}`,
    panelWidth,
    accent,
  ));
  lines.push(panelBottom(panelWidth, accent));

  lines.push("");

  // Memory graph
  const memAccent = c.brightGreen;
  lines.push(panelTop("Memory History", panelWidth, memAccent, `${memHistory.length} samples`));

  const memGraphLines = renderGraph(memHistory, graphW, graphHeight, "MEM", c.brightGreen);
  for (const gl of memGraphLines) {
    lines.push(panelLine(gl, panelWidth, memAccent));
  }
  lines.push(panelLine(
    `${c.gray}Current:${c.reset} ${colorValue(metrics.memory.usagePercent)}  ${c.gray}Avg:${c.reset} ${colorValue(Math.round(memHistory.reduce((a, b) => a + b, 0) / Math.max(1, memHistory.length)))}  ${c.gray}Peak:${c.reset} ${colorValue(Math.max(...memHistory, 0))}`,
    panelWidth,
    memAccent,
  ));
  lines.push(panelBottom(panelWidth, memAccent));

  return lines;
}

// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
//  Main Render Function
// ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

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
  const wideMode = cols > 110;
  const panelWidth = Math.min(cols - 4, wideMode ? Math.floor((cols - 8) / 2) : 88);
  const fullPanelWidth = Math.min(cols - 4, 88);
  const lines: string[] = [];

  // ── Header ──
  lines.push(...renderHeader(cols));

  // ── Process View ──
  if (mode === "processes") {
    lines.push("");
    lines.push(...renderProcessView(processes, fullPanelWidth, rows - 8).map((l) => `  ${l}`));
    lines.push("");
    lines.push(renderStatusBar(mode));
    return clearScreen() + lines.join("\n");
  }

  // ── Graph View ──
  if (mode === "graph") {
    lines.push("");
    lines.push(...renderGraphView(cpuHistory, memHistory, metrics, fullPanelWidth, rows).map((l) => `  ${l}`));
    lines.push("");
    lines.push(renderStatusBar(mode));
    return clearScreen() + lines.join("\n");
  }

  // ── Dashboard / Detailed Mode ──
  const detailed = mode === "detailed";

  if (wideMode) {
    // ── Wide layout: two columns ──
    lines.push("");

    // Row 1: CPU (full width, it deserves the space)
    const cpuLines = renderCpuPanel(metrics, cpuHistory, fullPanelWidth, selectedPanel === 0, detailed && selectedPanel === 0);
    lines.push(...cpuLines.map((l) => `  ${l}`));

    // Row 2: Memory (full width, lots of info)
    const memLines = renderMemoryPanel(metrics, memHistory, fullPanelWidth, selectedPanel === 1, detailed && selectedPanel === 1);
    lines.push(...memLines.map((l) => `  ${l}`));

    // Row 3: GPU + Disk side by side
    const gpuLines = renderGpuPanel(metrics, panelWidth, selectedPanel === 2, detailed && selectedPanel === 2);
    const diskLines = renderDiskPanel(metrics, panelWidth, selectedPanel === 3, detailed && selectedPanel === 3);
    const gpuDiskPaired = sideBySide(gpuLines, diskLines, 2);
    lines.push(...gpuDiskPaired.map((l) => `  ${l}`));

    // Row 4: Network + Battery side by side
    const netLines = renderNetworkPanel(metrics, panelWidth, selectedPanel === 4, detailed && selectedPanel === 4);
    const batLines = renderBatteryPanel(metrics, panelWidth, selectedPanel === 5, detailed && selectedPanel === 5);
    const netBatPaired = sideBySide(netLines, batLines, 2);
    lines.push(...netBatPaired.map((l) => `  ${l}`));

  } else {
    // ── Narrow layout: single column ──
    lines.push("");

    const cpuLines = renderCpuPanel(metrics, cpuHistory, fullPanelWidth, selectedPanel === 0, detailed && selectedPanel === 0);
    lines.push(...cpuLines.map((l) => `  ${l}`));

    const memLines = renderMemoryPanel(metrics, memHistory, fullPanelWidth, selectedPanel === 1, detailed && selectedPanel === 1);
    lines.push(...memLines.map((l) => `  ${l}`));

    const gpuLines = renderGpuPanel(metrics, fullPanelWidth, selectedPanel === 2, detailed && selectedPanel === 2);
    lines.push(...gpuLines.map((l) => `  ${l}`));

    const diskLines = renderDiskPanel(metrics, fullPanelWidth, selectedPanel === 3, detailed && selectedPanel === 3);
    lines.push(...diskLines.map((l) => `  ${l}`));

    const netLines = renderNetworkPanel(metrics, fullPanelWidth, selectedPanel === 4, detailed && selectedPanel === 4);
    lines.push(...netLines.map((l) => `  ${l}`));

    const batLines = renderBatteryPanel(metrics, fullPanelWidth, selectedPanel === 5, detailed && selectedPanel === 5);
    lines.push(...batLines.map((l) => `  ${l}`));
  }

  // ── Status bar ──
  lines.push("");
  lines.push(renderStatusBar(mode));

  return clearScreen() + lines.join("\n");
}
