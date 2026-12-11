/* tslint:disable */
/* eslint-disable */
export const memory: WebAssembly.Memory;
export const core_unlock: (a: number, b: number, c: number, d: number, e: number, f: number) => number;
export const decrypt_envelope_content: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => [number, number, number, number];
export const decrypt_playlist_text: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number, number];
export const decrypt_segment_url: (a: number, b: number, c: number, d: number) => [number, number, number, number];
export const descramble_content: (a: number, b: number, c: number, d: number) => [number, number];
export const eval_pv: (a: number, b: number, c: number, d: number) => [number, number];
export const extract_avs_kw: (a: number, b: number) => [number, number];
export const install_panic_hook: () => void;
export const make_seg_proof: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number];
export const parse_envelope: (a: number, b: number) => [number, number, number, number];
export const seg_key_id: (a: number, b: number) => [number, number];
export const unwrap_seg_key: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
export const __wbindgen_free: (a: number, b: number, c: number) => void;
export const __wbindgen_exn_store: (a: number) => void;
export const __externref_table_alloc: () => number;
export const __wbindgen_externrefs: WebAssembly.Table;
export const __wbindgen_malloc: (a: number, b: number) => number;
export const __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
export const __externref_table_dealloc: (a: number) => void;
export const __wbindgen_start: () => void;
