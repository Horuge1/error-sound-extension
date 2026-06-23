import * as vscode from "vscode";
import * as path from "path";
import * as fs from "fs";
import { playNative } from "./audioPlayer";
import { TerminalErrorWatcher } from "./terminalWatcher";

const CONFIG = "errorSound";

// Default: typical Node/JS error markers. Case-insensitive. Configurable via
// `errorSound.errorPattern`.
const DEFAULT_PATTERN = "\\b(error|exception|uncaught|unhandled|fatal)\\b|err!|✖";

let lastPlayed = 0;
let log: vscode.OutputChannel;

export function activate(context: vscode.ExtensionContext) {
  log = vscode.window.createOutputChannel("Error Sound");
  context.subscriptions.push(log);

  const builtIns: Record<string, string> = {
    error: context.asAbsolutePath(path.join("media", "error.wav")),
    explosion: context.asAbsolutePath(path.join("media", "explosion.wav")),
  };

  const watcher = new TerminalErrorWatcher(
    () => {
      const cfg = vscode.workspace.getConfiguration(CONFIG);
      if (!cfg.get<boolean>("enabled", true)) {
        return;
      }
      play(cfg, builtIns);
    },
    () => compilePattern(),
    () =>
      vscode.workspace.getConfiguration(CONFIG).get<boolean>("exitCode", true),
    log
  );
  watcher.start();
  context.subscriptions.push(watcher);

  context.subscriptions.push(
    vscode.commands.registerCommand("errorSound.test", () => {
      play(vscode.workspace.getConfiguration(CONFIG), builtIns, true);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("errorSound.selectSound", async () => {
      const cfg = vscode.workspace.getConfiguration(CONFIG);
      const current = cfg.get<string>("sound", "error");
      const labels: Record<string, string> = {
        error: "Error — a short blip",
        explosion: "Explosion — the boom",
      };
      const items: vscode.QuickPickItem[] = Object.keys(builtIns).map((key) => ({
        label: labels[key] ?? key,
        description: key === current ? "current" : undefined,
        detail: key,
      }));

      const picked = await vscode.window.showQuickPick(items, {
        placeHolder: "Choose the built-in sound (plays a preview)",
      });
      if (!picked) {
        return;
      }

      const name = picked.detail!;
      await cfg.update("sound", name, vscode.ConfigurationTarget.Global);
      // Also clear a custom soundPath, which would otherwise override the choice.
      if (cfg.get<string>("soundPath", "").trim()) {
        await cfg.update("soundPath", "", vscode.ConfigurationTarget.Global);
      }
      // Preview using fresh config so the new choice is reflected.
      play(vscode.workspace.getConfiguration(CONFIG), builtIns, true);
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand("errorSound.toggle", () => {
      const enabled = vscode.workspace
        .getConfiguration(CONFIG)
        .get<boolean>("enabled", true);
      return setEnabled(!enabled);
    }),
    vscode.commands.registerCommand("errorSound.mute", () => setEnabled(false)),
    vscode.commands.registerCommand("errorSound.unmute", () => setEnabled(true))
  );
}

async function setEnabled(enabled: boolean): Promise<void> {
  await vscode.workspace
    .getConfiguration(CONFIG)
    .update("enabled", enabled, vscode.ConfigurationTarget.Global);
  vscode.window.showInformationMessage(
    enabled ? "Error Sound unmuted 🔊" : "Error Sound muted 🔇"
  );
}

export function deactivate() {
  // nothing to clean up
}

function compilePattern(): RegExp {
  const raw = vscode.workspace
    .getConfiguration(CONFIG)
    .get<string>("errorPattern", DEFAULT_PATTERN)
    .trim();
  const source = raw.length > 0 ? raw : DEFAULT_PATTERN;
  try {
    return new RegExp(source, "i");
  } catch (err) {
    log.appendLine(
      `[warn] invalid errorSound.errorPattern (${String(err)}); using default.`
    );
    return new RegExp(DEFAULT_PATTERN, "i");
  }
}

function play(
  cfg: vscode.WorkspaceConfiguration,
  builtIns: Record<string, string>,
  force = false
): void {
  const now = Date.now();
  const debounceMs = cfg.get<number>("debounceMs", 400);
  if (!force && now - lastPlayed < debounceMs) {
    return;
  }
  lastPlayed = now;

  const soundPath = resolveSoundPath(cfg, builtIns);
  const volume = clamp(cfg.get<number>("volume", 0.1), 0, 1);

  log.appendLine(`[play] volume=${volume} sound=${soundPath}`);
  playNative(soundPath, volume);
}

function resolveSoundPath(
  cfg: vscode.WorkspaceConfiguration,
  builtIns: Record<string, string>
): string {
  const custom = cfg.get<string>("soundPath", "").trim();
  if (custom && fs.existsSync(custom)) {
    return custom;
  }
  const name = cfg.get<string>("sound", "error");
  return builtIns[name] ?? builtIns.error;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}
