/* tslint:disable */
/* eslint-disable */

export function build_playlist_url(player_url: string, file_id: string, token: string, pv: string): string;

export function capture_agent_script(): string;

export function capture_profile(): string;

export function capture_should_block(url: string, accept: string, dest: string): boolean;

export function classify_response(status: number, headers_json: string, body: string): string;

/**
 * Establish the unlocked session used by all other exports.
 * `proof_hex` must be HMAC-SHA256(secret,
 * "avs-core-v1|<origin>|web|<nonceHex>") hex-encoded, where `origin`
 * is `window.location.origin` and `nonce_hex` is 16 random bytes hex.
 */
export function core_unlock(proof_hex: string, nonce_hex: string, origin: string): boolean;

export function decrypt_envelope_content(content_b64: string, stag: string, etag: string, custom: string, id: string, harden: boolean): string;

export function decrypt_playlist_from_headers(body: string, headers_json: string, harden: boolean, harden_shadow: boolean, origin: string): string;

export function decrypt_playlist_text(body: string, stag: string, etag: string, custom: string, id: string, harden: boolean, harden_shadow: boolean, origin: string): string;

export function decrypt_segment_url(url: string, session_key?: string | null): string;

export function descramble_content(content: string, etag: string): string;

export function eval_pv(html: string, avs_token: string): string | undefined;

export function extract_avs_kw(html: string): string | undefined;

export function extract_player_info(html: string): string | undefined;

/**
 * Forward Rust panics to `console.error` so wasm traps are diagnosable
 * (call once after instantiation).
 */
export function install_panic_hook(): void;

export function looks_like_adblock_warning(text: string): boolean;

export function make_seg_proof(kw: Uint8Array | number[], seg_id: string, nonce: Uint8Array | number[], b3: string): string;

export function parse_envelope(token: string): string;

export function playlist_key_slots(text: string): string;

export function seg_key_id(url: string): string | undefined;

export function seg_key_request_headers(proof?: string | null, env?: string | null): string;

/**
 * Decrypt a fetched segment head with a candidate AES key and require
 * a valid MPEG-TS or fMP4 container signature.
 */
export function segment_decrypts_to_media(key: Uint8Array | number[], data: Uint8Array | number[]): boolean;

export function unwrap_seg_key(kw: Uint8Array | number[], seg_id: string, nonce_b64: string, b3: string, resp: Uint8Array | number[]): Uint8Array | undefined;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly build_playlist_url: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number, number];
    readonly capture_agent_script: () => [number, number];
    readonly capture_profile: () => [number, number];
    readonly capture_should_block: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly classify_response: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly core_unlock: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
    readonly decrypt_envelope_content: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number, number, number];
    readonly decrypt_playlist_from_headers: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number, number, number];
    readonly decrypt_playlist_text: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number, number];
    readonly decrypt_segment_url: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly descramble_content: (a: number, b: number, c: number, d: number) => [number, number];
    readonly eval_pv: (a: number, b: number, c: number, d: number) => [number, number];
    readonly extract_avs_kw: (a: number, b: number) => [number, number];
    readonly extract_player_info: (a: number, b: number) => [number, number];
    readonly install_panic_hook: () => void;
    readonly looks_like_adblock_warning: (a: number, b: number) => number;
    readonly make_seg_proof: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly parse_envelope: (a: number, b: number) => [number, number, number, number];
    readonly playlist_key_slots: (a: number, b: number) => [number, number];
    readonly seg_key_id: (a: number, b: number) => [number, number];
    readonly seg_key_request_headers: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly segment_decrypts_to_media: (a: number, b: number, c: number, d: number) => number;
    readonly unwrap_seg_key: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number) => [number, number];
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
