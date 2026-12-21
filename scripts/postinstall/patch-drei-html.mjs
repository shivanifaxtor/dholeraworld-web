// drei <Html> unmounts its inner React root synchronously inside a layout-effect
// cleanup. With React 19 (and Strict Mode in dev) this logs "Attempted to
// synchronously unmount a root while React was already rendering".
// Fix: reuse one root per element, and unmount it later only if the element
// really left the page. Idempotent: safe to run on every install.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let file;
try {
  file = require.resolve("@react-three/drei/web/Html.js");
} catch {
  process.exit(0);
}
if (!existsSync(file)) process.exit(0);
let src = readFileSync(file, "utf8");
const MARK = "/* dholera-patch */";
if (src.includes(MARK)) process.exit(0);

const createFrom = "const currentRoot = root.current = ReactDOM.createRoot(el);";
const createTo = `${MARK} const currentRoot = root.current = el.__dwRoot || (el.__dwRoot = ReactDOM.createRoot(el));`;
const unmountTo = "queueMicrotask(() => { if (!el.isConnected && el.__dwRoot === currentRoot) { el.__dwRoot = null; currentRoot.unmount(); } });";
const unmountFrom = [/queueMicrotask\(\(\) => currentRoot\.unmount\(\)\);/, /currentRoot\.unmount\(\);/];

if (!src.includes(createFrom)) {
  console.warn("drei Html patch: source changed, skipped");
  process.exit(0);
}
src = src.replace(createFrom, createTo);
const re = unmountFrom.find((r) => r.test(src));
if (re) src = src.replace(re, unmountTo);
writeFileSync(file, src);
console.log("patched @react-three/drei Html root handling");
