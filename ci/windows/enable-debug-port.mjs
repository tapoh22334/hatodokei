// Adds the WebView2 remote debugging port to every window of a tauri.conf.json,
// for the CI build only. wry passes its own AdditionalBrowserArguments, so the
// WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS environment variable and the WebView2
// policy key never reach the browser (checked on windows-latest, Tauri 1 and 2).
//
// usage: node enable-debug-port.mjs <tauri.conf.json> <port>
import { readFileSync, writeFileSync } from "node:fs";

const [path, port] = process.argv.slice(2);
const conf = JSON.parse(readFileSync(path, "utf8"));
// Tauri 1 keeps windows under "tauri", Tauri 2 under "app".
const windows = conf.app?.windows ?? conf.tauri?.windows;
if (!windows?.length) throw new Error(`${path}: no windows`);
// wry's defaults, which an explicit value replaces.
const defaults = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection";
for (const w of windows) w.additionalBrowserArgs = `${defaults} --remote-debugging-port=${port}`;
writeFileSync(path, JSON.stringify(conf, null, 2));
console.log(`${path}: debug port ${port} on ${windows.length} window(s)`);
