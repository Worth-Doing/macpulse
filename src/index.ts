#!/usr/bin/env node

import * as readline from "node:readline";
import { collectAll, getTopProcesses } from "./metrics";
import { renderDashboard, enterAltScreen, exitAltScreen, type ViewMode } from "./ui";

// State
let mode: ViewMode = "dashboard";
let selectedPanel = 0;
let running = true;
const cpuHistory: number[] = [];
const memHistory: number[] = [];
const PANEL_COUNT = 6;
const REFRESH_MS = 1000;
const MAX_HISTORY = 120; // 2 minutes of data

function handleKey(key: readline.Key): void {
  if (!key) return;

  if (key.name === "q" || (key.ctrl && key.name === "c")) {
    running = false;
    return;
  }

  switch (key.name) {
    case "up":
    case "k":
      selectedPanel = (selectedPanel - 1 + PANEL_COUNT) % PANEL_COUNT;
      break;
    case "down":
    case "j":
      selectedPanel = (selectedPanel + 1) % PANEL_COUNT;
      break;
    case "d":
      mode = mode === "detailed" ? "dashboard" : "detailed";
      break;
    case "p":
      mode = mode === "processes" ? "dashboard" : "processes";
      break;
    case "g":
      mode = mode === "graph" ? "dashboard" : "graph";
      break;
    case "l":
    case "space":
      // Toggle detailed for current panel
      mode = mode === "detailed" ? "dashboard" : "detailed";
      break;
  }
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  // Help
  if (args.includes("--help") || args.includes("-h")) {
    console.log(`
  macpulse — Real-time Mac system monitor by WorthDoing AI

  Usage:
    macpulse              Interactive dashboard
    macpulse --snapshot   One-time snapshot (non-interactive)
    macpulse --help       Show this help

  Controls:
    ↑/↓       Navigate panels
    d          Toggle detailed mode
    p          Process view
    g          Graph mode
    q          Quit
`);
    process.exit(0);
  }

  // Snapshot mode (non-interactive)
  if (args.includes("--snapshot") || args.includes("-s")) {
    const metrics = collectAll();
    const cpu = metrics.cpu;
    const mem = metrics.memory;
    const bat = metrics.battery;

    console.log(`\n  macpulse snapshot\n`);
    console.log(`  CPU:     ${cpu.totalUsage}% (${cpu.coreCount} cores)`);
    console.log(`  RAM:     ${(mem.used / (1024**3)).toFixed(1)}/${(mem.total / (1024**3)).toFixed(0)} GB (${mem.usagePercent}%)`);
    console.log(`  GPU:     ${metrics.gpu.available ? metrics.gpu.usage + "%" : "N/A"}`);
    console.log(`  Disk:    ${metrics.disk.usagePercent}% used`);
    console.log(`  Battery: ${bat.available ? bat.percent + "%" + (bat.charging ? " ⚡" : "") : "N/A"}`);
    console.log();
    process.exit(0);
  }

  // Interactive mode
  if (!process.stdin.isTTY) {
    console.error("macpulse requires an interactive terminal. Use --snapshot for non-interactive mode.");
    process.exit(1);
  }

  // Enter alternate screen
  enterAltScreen();

  // Setup keyboard input
  process.stdin.setRawMode(true);
  process.stdin.resume();
  readline.emitKeypressEvents(process.stdin);

  process.stdin.on("keypress", (_str: string | undefined, key: readline.Key) => {
    handleKey(key);
  });

  // Cleanup on exit
  const cleanup = () => {
    running = false;
    exitAltScreen();
    process.stdin.setRawMode(false);
    process.exit(0);
  };

  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);

  // Initial metric collection (to prime deltas)
  collectAll();
  await new Promise(r => setTimeout(r, 100));

  // Main loop
  while (running) {
    try {
      const metrics = collectAll();
      const processes = mode === "processes" ? getTopProcesses(30) : [];

      // Track history
      cpuHistory.push(metrics.cpu.totalUsage);
      memHistory.push(metrics.memory.usagePercent);
      if (cpuHistory.length > MAX_HISTORY) cpuHistory.shift();
      if (memHistory.length > MAX_HISTORY) memHistory.shift();

      // Render
      const output = renderDashboard(metrics, processes, mode, selectedPanel, cpuHistory, memHistory);
      process.stdout.write(output);
    } catch (err) {
      // Silently continue on metric collection errors
    }

    await new Promise(r => setTimeout(r, REFRESH_MS));
  }

  cleanup();
}

main().catch(() => {
  exitAltScreen();
  process.exit(1);
});
