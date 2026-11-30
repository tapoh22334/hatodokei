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
const TITLE = "鳩時計時報";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log("[windows-check]", ...a);

const MARK_VOLUME = 37;
const MARK_ROW = { time: 900, active: false, effect: false, voice: "ずんだもん-ノーマル", volume: 55 };

// Tauri 1 (wry 0.24) sets its own browser arguments through the WebView2 API,
// which hides WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS. The per-executable policy
// key takes precedence over both, so it opens the debug port in either version.
const WEBVIEW2_ARGS_KEY = "HKCU\\Software\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments";

async function launch(exe) {
  const exeName = exe.split(/[\\/]/).pop();
  execFileSync("reg", ["add", WEBVIEW2_ARGS_KEY, "/v", exeName, "/t", "REG_SZ",
    "/d", `--remote-debugging-port=${PORT}`, "/f"]);
  const proc = spawn(exe, [], {
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` },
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
    log("policy:\n" + psq(`reg query "${WEBVIEW2_ARGS_KEY}"`));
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

function showWindow(outName) {
  // The settings window starts hidden in the tray; show it with Win32 to capture it.
  execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File",
    join(import.meta.dirname, "show-window.ps1"), TITLE, join(outDir, outName)], { stdio: "inherit" });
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
  showWindow("old.png");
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
  showWindow("new.png");
  await cur.page.screenshot({ path: join(outDir, "new-page.png") }).catch((e) => log("page screenshot failed", e.message));
  await stop(cur);
} finally {
  writeFileSync(join(outDir, "result.json"), JSON.stringify(result, null, 2));
}

log(JSON.stringify(result));
const failures = [];
if (result.oldOrigin !== result.newOrigin) failures.push(`origin changed: ${result.oldOrigin} -> ${result.newOrigin}`);
if (result.volume !== MARK_VOLUME) failures.push(`master volume not kept: ${result.volume}`);
if (JSON.stringify(result.row) !== JSON.stringify(MARK_ROW)) failures.push(`9:00 row not kept: ${JSON.stringify(result.row)}`);
if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
log("settings saved by v2.3.0 are kept");
