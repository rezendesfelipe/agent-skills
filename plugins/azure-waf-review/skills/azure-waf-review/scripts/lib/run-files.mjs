// Central filesystem boundary for the collector, its state and staging folders.
// Check existing components before each operation, including dangling links.
// Node's path-based APIs cannot prevent a concurrent ancestor swap after lstat.
import { chmodSync, cpSync, lstatSync, mkdirSync, mkdtempSync, readlinkSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

export function assertNotLink(path) {
  const file = resolve(path);
  const parent = dirname(file);
  if (parent !== file) assertNotLink(parent);
  const st = lstatSync(file, { throwIfNoEntry: false });
  if (!st) return;
  if (st.isSymbolicLink()) {
    // macOS exposes its system temporary directories through these aliases.
    if (process.platform === "darwin" && (file === "/tmp" || file === "/var") &&
        resolve(parent, readlinkSync(file)) === "/private" + file) return;
    throw Object.assign(new Error(`${file} is a symbolic link`), { code: "ELOOP" });
  }
  if (st.isFile() && st.nlink > 1)
    throw Object.assign(new Error(`${file} has multiple hard links`), { code: "ENOTREG" });
}

export function makeDirectory(dir, options) {
  assertNotLink(dir);
  mkdirSync(dir, options);
  assertNotLink(dir);
}

export function makeTempDirectory(prefix) {
  assertNotLink(dirname(prefix));
  return mkdtempSync(prefix);
}

export function setPermissions(file, mode) {
  assertNotLink(file);
  chmodSync(file, mode);
}

// All direct writes create a new file. Replacements use a temporary file and rename.
export function writeNew(file, data, options) {
  assertNotLink(file);
  writeFileSync(file, data, { ...options, flag: "wx" });
}

export function moveFile(from, to) {
  assertNotLink(from);
  assertNotLink(to);
  renameSync(from, to);
}

// Rename an existing report entry itself, even if it is a symlink. Never traverse it.
export function moveOldReport(runDir, backup) {
  assertNotLink(runDir);
  assertNotLink(backup);
  renameSync(resolve(runDir, "report"), backup);
}

export function copyReport(from, to) {
  assertNotLink(from);
  assertNotLink(to);
  cpSync(from, to, { recursive: true, force: false, errorOnExist: true, filter(src, dest) {
    assertNotLink(src);
    assertNotLink(dest);
    return true;
  } });
}

// Unlinking a leaf (including a stale link) does not follow it. Check its parents.
export function removeEntry(file, options) {
  assertNotLink(dirname(file));
  rmSync(file, options);
}
