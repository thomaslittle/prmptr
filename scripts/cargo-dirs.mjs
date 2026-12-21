#!/usr/bin/env node
// sherpa-rs-sys copies its libraries into target/<profile>/deps and /examples
// and assumes Cargo already made them. Newer Cargo versions don't, so a fresh
// checkout fails to build. Runs after `npm install`.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";

const target = process.env.CARGO_TARGET_DIR ?? join(resolve(import.meta.dirname, ".."), "src-tauri", "target");
for (const profile of ["debug", "release"]) {
    for (const dir of ["deps", "examples"]) mkdirSync(join(target, profile, dir), { recursive: true });
}
