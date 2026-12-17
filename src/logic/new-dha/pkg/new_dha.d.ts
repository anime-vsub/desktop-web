/* tslint:disable */
/* eslint-disable */

export function decrypt_segment(url: string): Promise<string>;

export function get_m3u8_content(raw_url: string): Promise<string>;

/**
 * Same as `get_m3u8_content`, but with host-supplied proof-of-view
 * values harvested from a real browser tab running the player page
 * (`window._avsPv` / `window._avsSk`).
 *
 * Newer player builds derive `pv` from real layout/environment
 * metrics, so it cannot be faithfully recomputed from the raw HTML
 * (DOMParser offsets are all zero) — the server rejects such values
 * with "Invalid session". Hosts that can run the page in a real tab
 * (browser extension, WebView) should pass the harvested pair here;
 * empty values fall back to the sandbox evaluation used by
 * `get_m3u8_content`.
 */
export function get_m3u8_content_with_proof(raw_url: string, pv: string, sk: string): Promise<string>;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly decrypt_segment: (a: number, b: number) => any;
    readonly get_m3u8_content: (a: number, b: number) => any;
    readonly get_m3u8_content_with_proof: (a: number, b: number, c: number, d: number, e: number, f: number) => any;
    readonly wasm_bindgen_8e82181a2de9efc___convert__closures_____invoke___wasm_bindgen_8e82181a2de9efc___JsValue__wasm_bindgen_8e82181a2de9efc___JsValue__u32__js_sys_eb2320f803bfc17___Array__wasm_bindgen_8e82181a2de9efc___JsValue__true_: (a: number, b: number, c: any, d: any, e: number, f: any) => any;
    readonly wasm_bindgen_8e82181a2de9efc___convert__closures_____invoke___wasm_bindgen_8e82181a2de9efc___JsValue__core_6a51abefd5362b2___result__Result_____wasm_bindgen_8e82181a2de9efc___JsError___true_: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen_8e82181a2de9efc___convert__closures_____invoke___js_sys_eb2320f803bfc17___Function_fn_wasm_bindgen_8e82181a2de9efc___JsValue_____wasm_bindgen_8e82181a2de9efc___sys__Undefined___js_sys_eb2320f803bfc17___Function_fn_wasm_bindgen_8e82181a2de9efc___JsValue_____wasm_bindgen_8e82181a2de9efc___sys__Undefined_______true_: (a: number, b: number, c: any, d: any) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_destroy_closure: (a: number, b: number) => void;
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
