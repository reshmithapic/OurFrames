// Windows Application Control on this machine blocks Next.js's native compiler
// (@next/swc-win32-x64-msvc). Next falls back to its WebAssembly compiler, but looks for it in
// node_modules/next/wasm/ and normally downloads it there on demand. This script copies the
// already-installed @next/swc-wasm-nodejs package there so builds work offline and repeatably.
// It is harmless on machines where the native binary works.
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const source = join("node_modules", "@next", "swc-wasm-nodejs");
const target = join("node_modules", "next", "wasm", "@next", "swc-wasm-nodejs");

if (!existsSync(source) || !existsSync(join("node_modules", "next"))) {
  console.log("setup-wasm-swc: packages not installed yet, skipping");
} else {
  mkdirSync(target, { recursive: true });
  cpSync(source, target, { recursive: true });
  console.log("setup-wasm-swc: WASM compiler ready");
}
