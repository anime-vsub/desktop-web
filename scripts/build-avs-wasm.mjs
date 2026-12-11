#!/usr/bin/env node
/**
 * Build the avs-core WASM asset for desktop-web.
 *
 * Pipeline:
 *  1. `wasm-pack build` the shared Rust crate in `src/logic/avs-core`
 *     (submodule of the private anime-vsub/avs-core repo) with the
 *     build-time secret baked in (`AVS_CORE_SECRET`).
 *  2. Obfuscate the module with WasmX (alias disruption + identifier
 *     encoding + debug stripping) and patch the wasm-bindgen glue
 *     with the generated correspondence map.
 *  3. Emit obfuscated binary to `public/avs-core/avs_core_bg-<hash>.wasm`
 *     (content hash in the filename: WasmX renames exports on every
 *     build, so glue and wasm must be versioned together or a stale
 *     precached shell pairs old glue with new wasm and init fails)
 *     and XOR secret shares to `src/logic/avs-secret.ts` (used by the
 *     TS loader to prove knowledge of the secret to `core_unlock`).
 *
 * Generated outputs (`avs-core-pkg/`, `public/avs-core/`,
 * `avs-secret.ts`) are gitignored build artifacts — never commit
 * `avs-secret.ts` for production builds, it contains the secret
 * shares. Set `WASMX_SKIP=1` to ship the plain wasm-pack output
 * (CI try-builds). Pass `--skip-if-fresh` to reuse existing outputs
 * when no `AVS_CORE_SECRET` env is set (used by dev/build scripts).
 *
 * Tool locations: `WASM_PACK`, `WASMX`, `WASM2WAT` env vars, then
 * PATH, then the local tool downloads under /tmp/opencode.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const crate = path.join(root, "src/logic/avs-core")
const pkgDir = path.join(root, "src/logic/avs-core-pkg")
const pkgJs = path.join(pkgDir, "avs_core.js")
const pkgWasm = path.join(pkgDir, "avs_core_bg.wasm")
const publicWasm = path.join(root, "public/avs-core/avs_core_bg.wasm")
const sharesTs = path.join(root, "src/logic/avs-secret.ts")
const wasmNameTs = path.join(root, "src/logic/avs-wasm-name.ts")

const DEV_SECRET = "avs-core-dev-only-secret-change-me"

function resolveTool(envName, candidates) {
  if (process.env[envName]) return process.env[envName]
  for (const candidate of candidates) {
    if (!candidate.includes("/") || fs.existsSync(candidate)) return candidate
  }
  return candidates[candidates.length - 1]
}

const wasmPack = resolveTool("WASM_PACK", [
  "/tmp/opencode/tools/wasm-pack-v0.15.1-x86_64-unknown-linux-musl/wasm-pack",
  "wasm-pack"
])
const wasm2wat = resolveTool("WASM2WAT", [
  "/tmp/opencode/tools/wabt-1.0.42/bin/wasm2wat",
  "wasm2wat"
])
const wasmx = resolveTool("WASMX", [
  "/tmp/opencode/wasmx-root/bin/wasmx",
  "wasmx"
])

function readSecret() {
  if (process.env.AVS_CORE_SECRET?.trim())
    return { secret: process.env.AVS_CORE_SECRET, source: "env" }
  const dotEnv = path.join(root, ".env")
  if (fs.existsSync(dotEnv)) {
    const match = /^AVS_CORE_SECRET=(.*)$/m.exec(
      fs.readFileSync(dotEnv, "utf8")
    )
    if (match?.[1]?.trim()) return { secret: match[1].trim(), source: ".env" }
  }
  const localProps = path.join(os.homedir(), "app/local.properties")
  if (fs.existsSync(localProps)) {
    const match = /^AVS_CORE_SECRET=(.*)$/m.exec(
      fs.readFileSync(localProps, "utf8")
    )
    if (match?.[1]?.trim())
      return { secret: match[1].trim(), source: "~/app/local.properties" }
  }
  return { secret: DEV_SECRET, source: "dev fallback (not locked)" }
}

function run(cmd, args, opts = {}) {
  console.log(`[avs-wasm] ${cmd} ${args.join(" ")}`)
  const res = spawnSync(cmd, args, { stdio: "inherit", ...opts })
  if (res.error) throw res.error
  if (res.status !== 0) throw new Error(`${cmd} exited with ${res.status}`)
}

const skipIfFresh = process.argv.includes("--skip-if-fresh")
const outputsFresh =
  fs.existsSync(pkgJs) &&
  fs.existsSync(sharesTs) &&
  (fs.existsSync(publicWasm) || fs.existsSync(wasmNameTs))
if (skipIfFresh && outputsFresh && !process.env.AVS_CORE_SECRET?.trim()) {
  console.log("[avs-wasm] outputs fresh, skipping build (avs:wasm to force)")
  process.exit(0)
}

const { secret, source } = readSecret()
console.log(`[avs-wasm] secret source: ${source}`)

if (!fs.existsSync(path.join(crate, "Cargo.toml"))) {
  if (outputsFresh) {
    // Release-branch trees ship without the avs-core source
    // submodule (removed during packaging); the committed Wasm
    // outputs are the build result there, so reuse them instead
    // of failing.
    console.log(
      "[avs-wasm] avs-core source absent but outputs exist; reusing committed outputs"
    )
    process.exit(0)
  }
  console.error(
    "[avs-wasm] src/logic/avs-core submodule is empty; run: git submodule update --init"
  )
  process.exit(1)
}

run(
  wasmPack,
  [
    "build",
    ".",
    "--target",
    "web",
    "--release",
    "--out-dir",
    "../avs-core-pkg",
    "--out-name",
    "avs_core",
    "--features",
    "wasm,pv,flow-obfuscate"
  ],
  { cwd: crate, env: { ...process.env, AVS_CORE_SECRET: secret } }
)

fs.mkdirSync(path.dirname(publicWasm), { recursive: true })

if (process.env.WASMX_SKIP === "1") {
  console.log("[avs-wasm] WASMX_SKIP=1, copying plain wasm")
  fs.copyFileSync(pkgWasm, publicWasm)
} else {
  // Scratch space lives inside the repo (not os.tmpdir()): the dev
  // machine's /tmp is a quota-limited tmpfs where wasm2wat silently
  // truncates the .wat output (fwrite EDQUOT, exit 0).
  const tmp = fs.mkdtempSync(path.join(root, ".avs-wasmx-"))
  const watPath = path.join(tmp, "avs.wat")
  run(wasm2wat, [pkgWasm, "-o", watPath])
  const watText = fs.readFileSync(watPath, "utf8")
  if (!watText.trimEnd().endsWith(")")) {
    throw new Error("wasm2wat output looks truncated (no closing paren)")
  }
  run(wasmx, ["-a", "-i", "-d", watPath, publicWasm], { cwd: tmp })
  if (!fs.existsSync(publicWasm) || fs.statSync(publicWasm).size === 0) {
    throw new Error("wasmx produced no output (see log above)")
  }

  const mapPath = path.join(tmp, "identifiers_name_map.json")
  const nameMap = JSON.parse(fs.readFileSync(mapPath, "utf8"))
  let glue = fs.readFileSync(pkgJs, "utf8")
  for (const [oldName, newName] of Object.entries(nameMap)) {
    glue = glue.split(`wasm.${oldName}`).join(`wasm.${newName}`)
  }
  fs.writeFileSync(pkgJs, glue)
  console.log(
    `[avs-wasm] patched ${Object.keys(nameMap).length} export names in glue`
  )
  fs.rmSync(tmp, { recursive: true, force: true })
}

// Rename the emitted binary to a content-addressed name and record
// it for the TS loader. WasmX export names are randomized per build,
// so glue and wasm from different builds are incompatible; a
// hash-suffixed filename makes each glue/wasm pair self-consistent
// and immune to stale precaches or CDNs serving a mix.
const wasmHash = createHash("sha256")
  .update(fs.readFileSync(publicWasm))
  .digest("hex")
  .slice(0, 12)
const hashedWasmName = `avs_core_bg-${wasmHash}.wasm`
const hashedWasmPath = path.join(path.dirname(publicWasm), hashedWasmName)
if (hashedWasmPath !== publicWasm) {
  fs.renameSync(publicWasm, hashedWasmPath)
  // Remove stale hashed builds from previous runs.
  for (const entry of fs.readdirSync(path.dirname(publicWasm))) {
    if (
      entry.startsWith("avs_core_bg-") &&
      entry.endsWith(".wasm") &&
      entry !== hashedWasmName
    ) {
      fs.rmSync(path.join(path.dirname(publicWasm), entry), { force: true })
    }
  }
}
fs.writeFileSync(
  wasmNameTs,
  `// @generated by scripts/build-avs-wasm.mjs — content hash of the\n` +
    `// obfuscated wasm binary; keep AVS_WASM_FILE in sync with public/avs-core/.\n` +
    `export const AVS_WASM_FILE = "${hashedWasmName}"\n`
)
console.log(`[avs-wasm] wasm file: ${hashedWasmName}`)

// The wasm-pack glue loads the binary by URL by default; our loader
// always passes explicit bytes from public/, so drop the duplicate.
fs.rmSync(pkgWasm, { force: true })

// XOR shares (even/odd positions, mask 0x5A+index) — must match the
// reconstruction in src/logic/avs-wasm.ts.
const secretBytes = Buffer.from(secret, "utf8")
const even = []
const odd = []
secretBytes.forEach((byte, index) => {
  const masked = byte ^ ((0x5a + index) & 0xff)
  ;(index % 2 === 0 ? even : odd).push(masked)
})
fs.writeFileSync(
  sharesTs,
  `// @generated by scripts/build-avs-wasm.mjs from AVS_CORE_SECRET.\n` +
    `// Do not edit and do not commit production shares.\n` +
    `export const AVS_SECRET_EVEN: readonly number[] = [${even.join(",")}]\n` +
    `export const AVS_SECRET_ODD: readonly number[] = [${odd.join(",")}]\n`
)

console.log("[avs-wasm] done ->", path.relative(root, publicWasm))
