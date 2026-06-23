import { spawn } from "child_process";

/**
 * Plays a sound by shelling out to the OS audio player:
 *   - macOS:   afplay (volume via -v; plays wav/mp3/etc.)
 *   - Windows: PowerShell WPF MediaPlayer (volume via .Volume; plays wav/mp3)
 *   - Linux:   paplay, falling back to aplay (WAV; no volume control)
 */
export function playNative(soundPath: string, volume: number): void {
  let command: string;
  let args: string[];

  switch (process.platform) {
    case "darwin":
      command = "afplay";
      args = ["-v", String(volume), soundPath];
      break;
    case "win32":
      command = "powershell";
      args = [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        windowsScript(soundPath, volume),
      ];
      break;
    default:
      command = "sh";
      args = [
        "-c",
        `paplay "${soundPath}" 2>/dev/null || aplay "${soundPath}" 2>/dev/null`,
      ];
      break;
  }

  try {
    const child = spawn(command, args, { stdio: "ignore" });
    child.on("error", (err) =>
      console.error(`[error-sound] native play failed: ${err.message}`)
    );
  } catch (err) {
    console.error(`[error-sound] spawn error:`, err);
  }
}

/**
 * WPF MediaPlayer honors a Volume (0..1) and plays wav/mp3, unlike
 * Media.SoundPlayer. Play() is async, so we wait for the clip to load, then
 * sleep its duration to keep the process alive until playback finishes.
 */
function windowsScript(soundPath: string, volume: number): string {
  const escaped = soundPath.replace(/'/g, "''");
  // `volume` is a JS number; String() yields an invariant-culture literal.
  const vol = String(Math.max(0, Math.min(1, volume)));
  return [
    "Add-Type -AssemblyName presentationCore;",
    "$p = New-Object System.Windows.Media.MediaPlayer;",
    `$p.Open([uri]::new('${escaped}'));`,
    `$p.Volume = ${vol};`,
    "$p.Play();",
    "$n = 0; while (-not $p.NaturalDuration.HasTimeSpan -and $n -lt 40) { Start-Sleep -Milliseconds 25; $n++ };",
    "if ($p.NaturalDuration.HasTimeSpan) { Start-Sleep -Milliseconds ([int]$p.NaturalDuration.TimeSpan.TotalMilliseconds + 200) } else { Start-Sleep -Milliseconds 1500 };",
    "$p.Close();",
  ].join(" ");
}
