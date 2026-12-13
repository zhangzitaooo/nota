import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
const root = resolve(import.meta.dirname, "..");
function run(binary, args) {
  const r = spawnSync(binary, args, { cwd: root, stdio: "inherit" });
  if (r.error) throw r.error;
  if (r.status !== 0) process.exit(r.status || 1);
}
const python = resolve(root, process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python");
if (process.argv.includes("--test")) {
  run(python, ["-X", "utf8", "tests/test_pdf_batches.py"]);
  process.exit(0);
}
if (!existsSync(python))
  run(process.env.PYTHON_BIN || (process.platform === "win32" ? "python" : "python3"), ["-m", "venv", ".venv"]);
run(python, [
  "-m",
  "pip",
  "install",
  "-r",
  "server/requirements.txt",
]);
