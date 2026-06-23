# Error Sound 🔊

A VS Code extension that plays a sound whenever **error output appears in the
integrated terminal** — exceptions, stack traces, `npm ERR!`, anything matching
the error pattern, plus any command that exits with a non-zero code.

## How it works

The extension uses VS Code's **shell integration** API
(`onDidStartTerminalShellExecution`) to read each command's output stream. It
strips ANSI color codes, then tests every line against a configurable regex
(`errorSound.errorPattern`). A match plays the sound, debounced so a flood of
error lines doesn't machine-gun the speakers.

It also listens to `onDidEndTerminalShellExecution` and fires when a command
exits with a **non-zero exit code** (toggle with `errorSound.exitCode`) —
catching failures that don't print the word "error". The debounce means a
command that both logs an error and exits non-zero only plays once.

Shell integration is injected automatically for bash/zsh/fish/pwsh. A terminal
without shell integration produces no events, so it stays silent.

## Playback

Audio plays through the native OS player:

| Platform | Player | Formats | Volume |
| --- | --- | --- | --- |
| macOS | `afplay` | wav, mp3, … | ✅ |
| Windows | PowerShell WPF `MediaPlayer` | wav, mp3 | ✅ |
| Linux | `paplay` → `aplay` | wav | ❌ |

Two sounds ship built in (`media/error.wav`, `media/explosion.wav`), both 16-bit
PCM WAV. Pick one with `errorSound.sound` or the **Choose Sound** command.

## Develop / run

```bash
npm install
npm run compile
```

Then press <kbd>F5</kbd> in VS Code to launch the **Extension Development Host**.
In its integrated terminal, run something that logs an error (e.g.
`node -e "console.error('Error: boom')"`) to hear it. Or run the command
**Error Sound: Play Test Sound** from the Command Palette.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `errorSound.enabled` | `true` | Master on/off. |
| `errorSound.errorPattern` | `\b(error\|exception\|uncaught\|unhandled\|fatal)\b\|err!\|✖` | Case-insensitive regex; matching terminal lines trigger the sound. |
| `errorSound.exitCode` | `true` | Also fire when a command exits with a non-zero code. |
| `errorSound.sound` | `"error"` | Built-in sound: `error` (short blip) or `explosion` (boom). Ignored if `soundPath` is set. |
| `errorSound.volume` | `0.1` | 0–1 volume (macOS/Windows; not honored on Linux). |
| `errorSound.soundPath` | `""` | Absolute path to a custom sound (wav/mp3 on macOS/Windows; WAV on Linux). |
| `errorSound.debounceMs` | `400` | Minimum gap between sounds. |

## Commands

Open with <kbd>Ctrl</kbd>/<kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>P</kbd>:

- **Error Sound: Choose Sound** — pick a built-in sound from a list; previews on select.
- **Error Sound: Play Test Sound** — plays the sound immediately.
- **Error Sound: Mute** — silences it (`enabled` → false).
- **Error Sound: Unmute** — turns it back on.
- **Error Sound: Toggle Enabled** — flips between the two.
