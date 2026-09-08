import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { releaseTestPlan, releaseResultFailure, verifyRelease } from "../tools/verify-release.mjs";

const root = mkdtempSync(join(tmpdir(), "wieman-release-test-"));
mkdirSync(join(root, "test")); mkdirSync(join(root, "tooling with spaces"));
const runtime = join(root, "tooling with spaces", "index.js");
writeFileSync(runtime, "// synthetic runtime path; no code is executed\n");
for (const name of ["commerce.postgres.test.mjs", "other.test.mjs", "not-a-test.txt"]) writeFileSync(join(root, "test", name), "");
test.after(() => {
  assert.ok(resolve(root).startsWith(resolve(tmpdir()) + requireSeparator()), "only remove this test's validated temporary directory");
  rmSync(root, { recursive: true, force: true });
});
function requireSeparator() { return process.platform === "win32" ? "\\" : "/"; }
const output = "TAP version 13\nok 1 - real PostgreSQL commerce migration and authorization\n1..1\n# tests 12\n# pass 12\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n";
const passed = { status: 0, stdout: output, stderr: "" };

test("ordinary developer tests are preserved and release verification has its own explicit command", () => {
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.equal(pkg.scripts.test, "node --test test/*.test.mjs");
  assert.equal(pkg.scripts["test:release"], "node tools/verify-release.mjs");
});
test("missing, blank, nonexistent and directory runtime paths fail before starting a process", () => {
  for (const value of [undefined, "", "  ", join(root, "missing.js"), root]) {
    let spawned = false, error = "";
    assert.equal(verifyRelease({ root, environment: { COMMERCE_PGLITE_PATH: value }, spawn() { spawned = true; }, write() {}, writeError(text) { error += text; } }), 1);
    assert.equal(spawned, false); assert.match(error, /COMMERCE_PGLITE_PATH/); assert.match(error, /does not install/);
  }
});
test("portable plan enumerates the full suite, resolves paths with spaces and invokes node without a shell", () => {
  const plan = releaseTestPlan({ root, environment: { COMMERCE_PGLITE_PATH: "tooling with spaces/index.js", EXAMPLE_SETTING: "preserved" } });
  assert.equal(plan.command, process.execPath); assert.equal(plan.options.shell, false);
  assert.deepEqual(plan.args, ["--test", "--test-reporter=tap", join(root, "test", "commerce.postgres.test.mjs"), join(root, "test", "other.test.mjs")]);
  assert.equal(plan.options.env.COMMERCE_PGLITE_PATH, runtime); assert.equal(plan.options.env.EXAMPLE_SETTING, "preserved");
});
test("a missing independent DB test file blocks the release plan", () => {
  const empty = join(root, "empty"); mkdirSync(empty); mkdirSync(join(empty, "test"));
  assert.throws(() => releaseTestPlan({ root: empty, environment: { COMMERCE_PGLITE_PATH: runtime } }), /test file is missing/);
});
test("exit zero cannot hide a skipped, missing or failed PostgreSQL suite or incomplete test run", () => {
  assert.equal(releaseResultFailure(passed), null);
  for (const result of [
    { ...passed, status: 1 }, { ...passed, signal: "SIGTERM" }, { ...passed, error: new Error("spawn failed") },
    { ...passed, stdout: output.replace("authorization\n", "authorization # SKIP\n") },
    { ...passed, stdout: output.replace("ok 1 -", "not ok 1 -") },
    { ...passed, stdout: output.replace("real PostgreSQL commerce migration and authorization", "another test") },
    ...["fail", "cancelled", "skipped", "todo"].map(field => ({ ...passed, stdout: output.replace("# " + field + " 0", "# " + field + " 1") })),
    { ...passed, stdout: "ok 1 - real PostgreSQL commerce migration and authorization\n" },
  ]) assert.ok(releaseResultFailure(result));
  assert.equal(releaseResultFailure({ ...passed, stdout: output.replaceAll("\n", "\r\n") }), null);
});
test("successful full run returns zero while child startup/runtime failures remain nonzero", () => {
  let stdout = "", stderr = "", invocations = 0;
  const options = { root, environment: { COMMERCE_PGLITE_PATH: runtime }, write(text) { stdout += text; }, writeError(text) { stderr += text; } };
  assert.equal(verifyRelease({ ...options, spawn() { invocations++; return passed; } }), 0);
  assert.equal(invocations, 1); assert.match(stdout, /independent PostgreSQL executed/); assert.equal(stderr, "");
  assert.equal(verifyRelease({ ...options, spawn() { throw new Error("startup failure"); } }), 1);
  assert.equal(verifyRelease({ ...options, spawn() { return { status: 1, stderr: "PGlite runtime unavailable\n" }; } }), 1);
  assert.match(stderr, /could not be started/); assert.match(stderr, /PGlite runtime unavailable/);
});
