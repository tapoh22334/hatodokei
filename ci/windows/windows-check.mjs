// Windows end-to-end check, run on a GitHub Actions Windows runner.
//
// 1. Starts the previous release (v2.3.0, Tauri 1) and writes a distinctive
//    setting into its WebView2 localStorage through the remote debugging port.
// 2. Starts the current build and checks that it reads the same setting:
//    same origin, same storage, so existing users keep their settings.
// 3. Shows each version's settings window and saves screenshots.
//
// usage: node windows-check.mjs <old.exe> <new.exe> <out-dir>
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";

const [oldExe, newExe, outDir] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const PORT = 9222;
const IDENTIFIER = "jp.tapoh.hatodokeijihou";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log("[windows-check]", ...a);

const MARK_VOLUME = 37;
const MARK_ROW = { time: 900, active: false, effect: false, voice: "ずんだもん-ノーマル", volume: 55 };

async function launch(exe) {
  const proc = spawn(exe, [], {
    // The debug port comes from additionalBrowserArgs (ci/windows/enable-debug-port.mjs).
    stdio: ["ignore", "pipe", "pipe"],
    detached: false,
  });
  let output = "";
  proc.stdout.on("data", (d) => (output += d));
  proc.stderr.on("data", (d) => (output += d));
  let exited = null;
  proc.on("exit", (code) => (exited = code));
  let ready = false;
  for (let i = 0; i < 90 && !ready; i++) {
    try {
      ready = (await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok;
    } catch {}
    if (exited !== null) break;
    if (!ready) await sleep(1000);
  }
  if (!ready) {
    const name = exe.split(/[\\/]/).pop();
    log(`debug port not open for ${name}; exit code ${exited}`);
    log("output:", output.slice(-3000));
    const psq = (cmd) => {
      try {
        return execFileSync("powershell", ["-NoProfile", "-Command", cmd], { encoding: "utf8" });
      } catch (e) {
        return `failed: ${e.message}`;
      }
    };
    log("processes:\n" + psq(
      "Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'webview|old-release|app.exe' } | " +
      "ForEach-Object { \"$($_.ProcessId) $($_.ParentProcessId) $($_.Name) :: $($_.CommandLine)\" }"));
    log("listening:\n" + psq(
      "Get-NetTCPConnection -State Listen | Where-Object { $_.LocalPort -gt 1024 } | " +
      "ForEach-Object { \"$($_.LocalAddress):$($_.LocalPort) pid=$($_.OwningProcess)\" }"));
    log("DevToolsActivePort:\n" + psq(
      "Get-ChildItem $env:LOCALAPPDATA -Recurse -Filter DevToolsActivePort -ErrorAction SilentlyContinue | " +
      "ForEach-Object { $_.FullName; Get-Content $_.FullName }"));
    execFileSync("powershell", ["-NoProfile", "-Command",
      `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height; [System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen(0,0,0,0,$bmp.Size); $bmp.Save('${join(outDir, "desktop-on-failure.png").replace(/'/g, "''")}')`]);
    throw new Error(`${name}: WebView2 debug port did not open`);
  }
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  let page;
  for (let i = 0; i < 60 && !page; i++) {
    page = browser.contexts().flatMap((c) => c.pages()).find((p) => !p.url().includes("licenses"));
    if (!page) await sleep(1000);
  }
  if (!page) throw new Error(`no page in ${exe}`);
  await page.waitForLoadState("load");
  await page.waitForFunction(() => document.querySelector("#root")?.children.length > 0, null, { timeout: 30000 });
  return { proc, browser, page };
}

function showWindow(outName, pid) {
  // The settings window starts hidden in the tray; show it with Win32 to capture it.
  execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
    join(import.meta.dirname, "show-window.ps1"), String(pid), join(outDir, outName)], { stdio: "inherit" });
}

function ps(script) {
  return execFileSync("powershell", ["-NoProfile", "-Command", script], { encoding: "utf8" }).trim();
}

// auto-launch writes to HKLM when the process may (the CI runner is elevated)
// and falls back to HKCU otherwise, so look in both and report which.
function runEntry(exe) {
  const name = exe.split(/[\\/]/).pop();
  const out = ps(`foreach ($h in 'HKCU','HKLM') { (Get-ItemProperty "$($h):\\Software\\Microsoft\\Windows\\CurrentVersion\\Run" -ErrorAction SilentlyContinue).PSObject.Properties | Where-Object { "$($_.Value)" -like '*${name}*' } | ForEach-Object { $h + ':' + $_.Name + '=' + $_.Value } }`);
  return out || null;
}

function processCount(exe) {
  const name = exe.split(/[\\/]/).pop().replace(/\.exe$/i, "");
  return Number(ps(`@(Get-Process -Name '${name}' -ErrorAction SilentlyContinue).Count`));
}

function windowAction(pid, action) {
  return execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
    join(import.meta.dirname, "show-window.ps1"), "-ProcessId", String(pid), "-Action", action], { encoding: "utf8" }).trim();
}

async function stop({ proc, browser }) {
  await browser.close().catch(() => {});
  try { execFileSync("taskkill", ["/PID", String(proc.pid), "/T", "/F"]); } catch {}
  await sleep(3000);
}

const result = {};
try {
  rmSync(join(process.env.LOCALAPPDATA, IDENTIFIER), { recursive: true, force: true });

  log("starting previous release", oldExe);
  const old = await launch(oldExe);
  result.oldOrigin = await old.page.evaluate(() => location.origin);
  await old.page.evaluate(({ vol, row }) => {
    const table = JSON.parse(localStorage.getItem("hatodokeiTimeTable2.0"));
    const i = table.findIndex((r) => r.time === row.time);
    table[i] = row;
    localStorage.setItem("hatodokeiTimeTable2.0", JSON.stringify(table));
    localStorage.setItem("hatodokeiMasterVolume", JSON.stringify(vol));
  }, { vol: MARK_VOLUME, row: MARK_ROW });
  await old.page.reload();
  await old.page.waitForFunction(() => document.querySelector("#root")?.children.length > 0);
  showWindow("old.png", old.proc.pid);
  // Give WebView2 time to commit localStorage to disk before the process is killed.
  await sleep(15000);
  await stop(old);

  log("starting current build", newExe);
  const cur = await launch(newExe);
  result.newOrigin = await cur.page.evaluate(() => location.origin);
  const stored = await cur.page.evaluate(() => ({
    volume: JSON.parse(localStorage.getItem("hatodokeiMasterVolume")),
    table: JSON.parse(localStorage.getItem("hatodokeiTimeTable2.0")),
  }));
  result.volume = stored.volume;
  result.row = stored.table?.find((r) => r.time === MARK_ROW.time);
  await sleep(2000);
  showWindow("new.png", cur.proc.pid);
  await cur.page.screenshot({ path: join(outDir, "new-page.png") }).catch((e) => log("page screenshot failed", e.message));

  // #24 A1: the start-at-login switch registers and unregisters the app with Windows.
  cur.page.on("console", (m) => log(`console.${m.type()}`, m.text()));
  const toggle = cur.page.getByRole("checkbox", { name: "OS ログイン時に起動" });
  // The switch is controlled by what the OS reports, so it flips only after the
  // plugin call returns; Playwright's check() would assert too early.
  const setToggle = async (want) => {
    if ((await toggle.isChecked()) !== want) await toggle.click();
    await cur.page.waitForFunction(
      ([sel, w]) => document.querySelector(sel)?.checked === w,
      ['input[aria-label="OS ログイン時に起動"]', want],
      { timeout: 10000 },
    );
  };
  await toggle.waitFor({ timeout: 15000 });
  result.autostartInitially = await toggle.isChecked();
  await setToggle(true);
  await sleep(2000);
  result.autostartRunEntryAfterOn = runEntry(newExe);
  await cur.page.reload();
  await toggle.waitFor({ timeout: 15000 });
  await sleep(2000);
  result.autostartShownAfterReload = await toggle.isChecked();
  await setToggle(false);
  await sleep(2000);
  result.autostartRunEntryAfterOff = runEntry(newExe);

  // #24 A2: a second launch leaves one process and shows the settings window.
  windowAction(cur.proc.pid, "hide");
  const second = spawn(newExe, [], { stdio: "ignore" });
  await sleep(8000);
  result.secondLaunchExited = second.exitCode !== null;
  result.processCount = processCount(newExe);
  result.windowShownBySecondLaunch = windowAction(cur.proc.pid, "visible") === "True";

  await stop(cur);
} finally {
  writeFileSync(join(outDir, "result.json"), JSON.stringify(result, null, 2));
}

log(JSON.stringify(result));
const failures = [];
if (result.oldOrigin !== result.newOrigin) failures.push(`origin changed: ${result.oldOrigin} -> ${result.newOrigin}`);
if (result.volume !== MARK_VOLUME) failures.push(`master volume not kept: ${result.volume}`);
if (JSON.stringify(result.row) !== JSON.stringify(MARK_ROW)) failures.push(`9:00 row not kept: ${JSON.stringify(result.row)}`);
if (result.autostartInitially !== false) failures.push(`start at login was on before the user enabled it`);
if (!result.autostartRunEntryAfterOn) failures.push("enabling start at login did not add a Run entry");
if (result.autostartShownAfterReload !== true) failures.push("the switch does not show the registered state");
if (result.autostartRunEntryAfterOff) failures.push(`disabling start at login left ${result.autostartRunEntryAfterOff}`);
if (!result.secondLaunchExited) failures.push("the second launch kept running");
if (result.processCount !== 1) failures.push(`expected 1 process after a second launch, found ${result.processCount}`);
if (!result.windowShownBySecondLaunch) failures.push("the second launch did not show the settings window");
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
log("settings saved by v2.3.0 are kept; start at login and single instance work");
