import * as vscode from "vscode";

// Strips ANSI escape sequences (colors, cursor moves, OSC titles) so the regex
// matches the visible text rather than the raw control bytes. Built from a
// string of explicit \u escapes (the `ansi-regex` pattern) to avoid embedding
// literal control bytes in source.
const ANSI = new RegExp(
  "[\\u001B\\u009B][[\\]()#;?]*(?:(?:(?:;[-a-zA-Z\\d/#&.:=?%@~_]+)*|" +
    "[a-zA-Z\\d]+(?:;[-a-zA-Z\\d/#&.:=?%@~_]*)*)?\\u0007|" +
    "(?:\\d{1,4}(?:;\\d{0,4})*)?[\\dA-PR-TZcf-ntqry=><~])",
  "g"
);

function stripAnsi(s: string): string {
  return s.replace(ANSI, "");
}

/**
 * Watches integrated-terminal command output (via shell integration) and calls
 * `onError` whenever a line matches the configured error pattern.
 *
 * Requires shell integration, which VS Code injects automatically for common
 * shells (bash/zsh/fish/pwsh). If a terminal has no shell integration, its
 * `onDidStartTerminalShellExecution` never fires and that terminal is silent.
 */
export class TerminalErrorWatcher implements vscode.Disposable {
  private subs: vscode.Disposable[] = [];

  constructor(
    private readonly onTrigger: (reason: string) => void,
    private readonly getPattern: () => RegExp,
    private readonly isExitCodeEnabled: () => boolean,
    private readonly log: vscode.OutputChannel
  ) {}

  start(): void {
    if (typeof vscode.window.onDidStartTerminalShellExecution !== "function") {
      this.log.appendLine(
        "[warn] shell integration API unavailable; terminal triggering disabled."
      );
      return;
    }
    this.subs.push(
      vscode.window.onDidStartTerminalShellExecution((e) => this.consume(e))
    );
    if (typeof vscode.window.onDidEndTerminalShellExecution === "function") {
      this.subs.push(
        vscode.window.onDidEndTerminalShellExecution((e) => this.onEnd(e))
      );
    }
  }

  private onEnd(e: vscode.TerminalShellExecutionEndEvent): void {
    if (!this.isExitCodeEnabled()) {
      return;
    }
    // `exitCode` is undefined when the shell couldn't report one — don't guess.
    if (typeof e.exitCode === "number" && e.exitCode !== 0) {
      this.log.appendLine(`[exit] non-zero exit code ${e.exitCode}`);
      this.onTrigger(`non-zero exit code ${e.exitCode}`);
    }
  }

  private async consume(
    e: vscode.TerminalShellExecutionStartEvent
  ): Promise<void> {
    const pattern = this.getPattern();
    let buffer = "";
    try {
      for await (const chunk of e.execution.read()) {
        buffer += stripAnsi(chunk);
        let nl: number;
        while ((nl = buffer.indexOf("\n")) !== -1) {
          this.test(buffer.slice(0, nl), pattern);
          buffer = buffer.slice(nl + 1);
        }
      }
      if (buffer.length > 0) {
        this.test(buffer, pattern);
      }
    } catch (err) {
      this.log.appendLine(`[error] reading terminal stream: ${String(err)}`);
    }
  }

  private test(line: string, pattern: RegExp): void {
    // Reset lastIndex in case a global flag slipped into the user's pattern.
    pattern.lastIndex = 0;
    if (pattern.test(line)) {
      const trimmed = line.trim();
      this.log.appendLine(`[match] ${trimmed}`);
      this.onTrigger(trimmed);
    }
  }

  dispose(): void {
    for (const s of this.subs) {
      s.dispose();
    }
    this.subs = [];
  }
}
