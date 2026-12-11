# avs-core

Shared Rust decryption core for AnimeVietsub playback, used by:

- **desktop-web** (WASM, replacing `src/logic/new-dha`)
- **android app** (`~/app`, UniFFI into the `api_hidden` submodule)

Reference semantics are ported from the **Kotlin implementation** in
`~/app/app/src/main/java/git/shin/animevsub/data/remote/api_hidden/`
(`ApiHiddenPv`, `SegmentDecryptUtil`, `AnimeApiCore`), which is the
working standard. The older TypeScript/Rust desktop implementations are
known broken (pv layout cannot be recomputed there, seg-key fetched
without proof) and are not the reference.

## Modules

| Module | Contents |
|---|---|
| `crypto` | HMAC-SHA256, FNV-1a PRNG (`f2`), LCG (`f7`), descramble (`f8`), XOR permute (`f3`), `f10` jti-odd extraction, USDK envelope parse (`f4`) |
| `playlist` | Envelope playlist decryption: `_t` payload assembly, AES-256-GCM (`f9` equivalent), harden permute/noise fallback |
| `segment` | Placeholder segment URL resolution (`/hls/{id}.ts?e=&i=`) via AES-CTR `url-cipher|<fileId>` |
| `segkey` | `X-Seg-Proof` computation (`kwh1|` HMAC proof) and 17-byte wrapped-key XOR unwrap (`kwm1|`) |
| `pv` (feature `pv`) | Runs the player's inline `_avsPv` script in **Boa** against a DOM/CSS shim; layout metrics from **Taffy** via a host callback. Returns pv + transformed `_avsSk`. Also `extract_avs_kw` |

## Features

- `pv` (default): Boa + Taffy pv evaluation.
- `wasm`: wasm-bindgen exports (`eval_pv`, `decrypt_playlist_text`,
  `decrypt_segment_url`, `make_seg_proof`, `unwrap_seg_key`,
  `seg_key_id`, `extract_avs_kw`) for desktop-web.
- `uniffi`: UniFFI exports for Android.

## Builds (verified 2026-12-06)

```bash
cargo test                                                    # host, fixtures in tests/fixtures
cargo build --target wasm32-unknown-unknown --features wasm   # desktop-web
CARGO_TARGET_AARCH64_LINUX_ANDROID_LINKER=$NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/aarch64-linux-android24-clang \
  cargo build --target aarch64-linux-android --features uniffi # android .so
```

Notes:

- wasm32 needs the getrandom JS backends (see the
  `cfg(target_arch = "wasm32")` dependencies in `Cargo.toml`).
- Debug artifacts are huge (Boa); ship `--release` (+ `wasm-opt` for
  wasm, strip for Android).
- UniFFI Kotlin bindings are not generated yet; generate from the
  Android `.so` with `uniffi-bindgen generate --library libavs_core.so
  --language kotlin` during app integration.

## Integration plan

- **desktop-web**: point `new-dha` at this crate (path dep), build with
  `wasm-pack`/cargo wasm features; `player-link.ts` uses `eval_pv` from
  WASM instead of extension harvesting (keep harvest as fallback), and
  the HLS loader rewrites seg-key requests using `extract_avs_kw` +
  `make_seg_proof` + `unwrap_seg_key`.
- **android**: generate UniFFI Kotlin bindings, call from
  `api_hidden` behind the existing Kotlin implementations during
  migration, then remove the duplicated Kotlin ports.
