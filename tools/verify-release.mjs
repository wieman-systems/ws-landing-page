#!/usr/bin/env node
// Local-only release gate. No dependency installation, provider access, or deploy.
import { readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DATABASE_FILE = "commerce.postgres.test.mjs";
const DATABASE_SUITE = "real PostgreSQL commerce migration and authorization";
const RUNTIME_HELP = "Set COMMERCE_PGLITE_PATH to the installed @electric-sql/pglite dist/index.js file (for example in a separate temporary tooling directory), then rerun npm run test:release. This command does not install dependencies.";

export function releaseTestPlan({ root = ROOT, environment = process.env } = {}) {
  const configured = environment.COMMERCE_PGLITE_PATH;
  if (typeof configured !== "string" || !configured.trim()) throw new Error("Independent PostgreSQL verification is required. " + RUNTIME_HELP);
  const runtime = resolve(root, configured.trim());
  try {
    if (!statSync(runtime).isFile()) throw new Error("not a file");
  } catch {
    throw new Error("The configured PGlite runtime is not an accessible file. " + RUNTIME_HELP);
  }
  const names = readdirSync(join(root, "test")).filter(name => name.endsWith(".test.mjs")).sort();
  if (!names.includes(DATABASE_FILE)) throw new Error("The independent PostgreSQL test file is missing; release verification cannot pass.");
  return {
    command: process.execPath,
    args: ["--test", "--test-reporter=tap", ...names.map(name => join(root, "test", name))],
    options: { cwd: root, env: { ...environment, COMMERCE_PGLITE_PATH: runtime }, shell: false, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 },
  };
}

export function releaseResultFailure(result) {
  if (result.error || result.signal || result.status !== 0) return "The full test suite could not finish successfully. Fix the runtime or test failure shown above; release verification failed.";
  const output = String(result.stdout || "").replace(/\r\n/g, "\n");
  // A successful process alone is not enough: node:test exits zero for skipped
  // tests. Require the named DB suite to actually pass, plus zero skipped tests.
  const passedDatabase = new RegExp("^ok \\d+ - " + DATABASE_SUITE + "[ \\t]*$", "m").test(output);
  if (!passedDatabase) return "The independent PostgreSQL suite did not report an executed pass (missing or skipped). Release verification failed.";
  for (const field of ["fail", "cancelled", "skipped", "todo"]) {
    if (!new RegExp("^# " + field + " 0$", "m").test(output)) return "Release verification requires a complete test summary with zero failures, cancellations, skips, and TODOs.";
  }
  return null;
}

export function verifyRelease({ root = ROOT, environment = process.env, spawn = spawnSync, write = text => process.stdout.write(text), writeError = text => process.stderr.write(text) } = {}) {
  let plan;
  try { plan = releaseTestPlan({ root, environment }); }
  catch (error) { writeError("Release verification blocked: " + error.message + "\n"); return 1; }
  write("Running all storefront tests, including required independent PostgreSQL verification.\n");
  let result;
  try { result = spawn(plan.command, plan.args, plan.options); }
  catch { writeError("Release verification failed: the test process could not be started.\n"); return 1; }
  if (result.stdout) write(String(result.stdout));
  if (result.stderr) writeError(String(result.stderr));
  const failure = releaseResultFailure(result);
  if (failure) { writeError(failure + "\n"); return 1; }
  write("Release tests passed: full suite completed, independent PostgreSQL executed, no skipped tests. Live launch checks are still separate.\n");
  return 0;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) process.exitCode = verifyRelease();
