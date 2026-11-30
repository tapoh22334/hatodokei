# Shows the hidden settings window of a process and saves a screenshot of it,
# or with -Action hide / visible, hides it or prints whether it is visible.
# usage: show-window.ps1 <process id> <out.png> [show|hide|visible]
#
# The window is found by process id and size, not by title: a Japanese title
# passed on the command line did not match on the runner.
param([int]$ProcessId, [string]$Out, [string]$Action = "show")
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class W {
  public delegate bool EnumProc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  public static List<IntPtr> Of(uint pid) {
    var found = new List<IntPtr>();
    EnumWindows((h, l) => { uint p; GetWindowThreadProcessId(h, out p); if (p == pid) found.Add(h); return true; }, IntPtr.Zero);
    return found;
  }
}
"@
function Size($h) { $r = New-Object W+RECT; [W]::GetWindowRect($h, [ref]$r) | Out-Null; $r }

# The settings window is 720 logical px wide; allow for the frame and up to 150% scaling.
$h = [IntPtr]::Zero
for ($i = 0; $i -lt 30 -and $h -eq [IntPtr]::Zero; $i++) {
  foreach ($c in [W]::Of([uint32]$ProcessId)) {
    $r = Size $c; $w = $r.R - $r.L
    if ($w -ge 700 -and $w -le 1120) { $h = $c; break }
  }
  if ($h -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 500 }
}
if ($h -eq [IntPtr]::Zero) {
  foreach ($c in [W]::Of([uint32]$ProcessId)) { $r = Size $c; Write-Output "candidate $c $($r.L),$($r.T) $($r.R - $r.L)x$($r.B - $r.T)" }
  Write-Error "settings window of process $ProcessId not found"; exit 1
}
if ($Action -eq "hide") { [W]::ShowWindow($h, 0) | Out-Null; exit 0 }
if ($Action -eq "visible") { Write-Output ([W]::IsWindowVisible($h)); exit 0 }
[W]::ShowWindow($h, 5) | Out-Null
[W]::SetForegroundWindow($h) | Out-Null
Start-Sleep -Seconds 3
$r = Size $h
$w = $r.R - $r.L; $hgt = $r.B - $r.T
$bmp = New-Object System.Drawing.Bitmap $w, $hgt
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($r.L, $r.T, 0, 0, $bmp.Size)
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
Write-Output "saved $Out (${w}x${hgt})"
