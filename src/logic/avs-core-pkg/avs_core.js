/* @ts-self-types="./avs_core.d.ts" */

/**
 * Establish the unlocked session used by all other exports.
 * `proof_hex` must be HMAC-SHA256(secret,
 * "avs-core-v1|<origin>|web|<nonceHex>") hex-encoded, where `origin`
 * is `window.location.origin` and `nonce_hex` is 16 random bytes hex.
 * @param {string} proof_hex
 * @param {string} nonce_hex
 * @param {string} origin
 * @returns {boolean}
 */
export function core_unlock(proof_hex, nonce_hex, origin) {
    let ptr0, len0, ptr1, len1, ptr2, len2;
    try {
        ptr0 = passStringToWasm0(proof_hex, wasm.luab5ff9dbccba, wasm.nywr593e677685);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(nonce_hex, wasm.luab5ff9dbccba, wasm.nywr593e677685);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(origin, wasm.luab5ff9dbccba, wasm.nywr593e677685);
        len2 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr2) { wasm.qunmddc2fb59a7(ptr2, len2 * 1, 1); }
        if (ptr1) { wasm.qunmddc2fb59a7(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.qunmddc2fb59a7(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.dxigb3239920ce(ptr0, len0, ptr1, len1, ptr2, len2);
    return ret !== 0;
}

/**
 * @param {string} content_b64
 * @param {string} stag
 * @param {string} etag
 * @param {string} custom
 * @param {string} id
 * @param {boolean} harden
 * @returns {string}
 */
export function decrypt_envelope_content(content_b64, stag, etag, custom, id, harden) {
    let deferred8_0;
    let deferred8_1;
    try {
        const val6 = +harden;
        let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4;
        try {
            ptr0 = passStringToWasm0(content_b64, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(stag, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passStringToWasm0(etag, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passStringToWasm0(custom, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len3 = WASM_VECTOR_LEN;
            ptr4 = passStringToWasm0(id, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len4 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr4) { wasm.qunmddc2fb59a7(ptr4, len4 * 1, 1); }
            if (ptr3) { wasm.qunmddc2fb59a7(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.qunmddc2fb59a7(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.qunmddc2fb59a7(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.qunmddc2fb59a7(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.dkla567ab558e4(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, val6);
        var ptr7 = ret[0];
        var len7 = ret[1];
        if (ret[3]) {
            ptr7 = 0; len7 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred8_0 = ptr7;
        deferred8_1 = len7;
        return getStringFromWasm0(ptr7, len7);
    } finally {
        wasm.qunmddc2fb59a7(deferred8_0, deferred8_1, 1);
    }
}

/**
 * @param {string} body
 * @param {string} stag
 * @param {string} etag
 * @param {string} custom
 * @param {string} id
 * @param {boolean} harden
 * @param {boolean} harden_shadow
 * @param {string} origin
 * @returns {string}
 */
export function decrypt_playlist_text(body, stag, etag, custom, id, harden, harden_shadow, origin) {
    let deferred10_0;
    let deferred10_1;
    try {
        const val7 = +harden;
        const val8 = +harden_shadow;
        let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, ptr5, len5;
        try {
            ptr0 = passStringToWasm0(body, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(stag, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passStringToWasm0(etag, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passStringToWasm0(custom, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len3 = WASM_VECTOR_LEN;
            ptr4 = passStringToWasm0(id, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len4 = WASM_VECTOR_LEN;
            ptr5 = passStringToWasm0(origin, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len5 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr5) { wasm.qunmddc2fb59a7(ptr5, len5 * 1, 1); }
            if (ptr4) { wasm.qunmddc2fb59a7(ptr4, len4 * 1, 1); }
            if (ptr3) { wasm.qunmddc2fb59a7(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.qunmddc2fb59a7(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.qunmddc2fb59a7(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.qunmddc2fb59a7(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.pcxa0079e75d18(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, val7, val8, ptr5, len5);
        var ptr9 = ret[0];
        var len9 = ret[1];
        if (ret[3]) {
            ptr9 = 0; len9 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred10_0 = ptr9;
        deferred10_1 = len9;
        return getStringFromWasm0(ptr9, len9);
    } finally {
        wasm.qunmddc2fb59a7(deferred10_0, deferred10_1, 1);
    }
}

/**
 * @param {string} url
 * @param {string | null} [session_key]
 * @returns {string}
 */
export function decrypt_segment_url(url, session_key) {
    let deferred4_0;
    let deferred4_1;
    try {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(url, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len0 = WASM_VECTOR_LEN;
            ptr1 = isLikeNone(session_key) ? 0 : passStringToWasm0(session_key, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.qunmddc2fb59a7(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.qunmddc2fb59a7(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.tlcscdbc5237eb(ptr0, len0, ptr1, len1);
        var ptr3 = ret[0];
        var len3 = ret[1];
        if (ret[3]) {
            ptr3 = 0; len3 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred4_0 = ptr3;
        deferred4_1 = len3;
        return getStringFromWasm0(ptr3, len3);
    } finally {
        wasm.qunmddc2fb59a7(deferred4_0, deferred4_1, 1);
    }
}

/**
 * @param {string} content
 * @param {string} etag
 * @returns {string}
 */
export function descramble_content(content, etag) {
    let deferred3_0;
    let deferred3_1;
    try {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(content, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(etag, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.qunmddc2fb59a7(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.qunmddc2fb59a7(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.whdc3583de61a7(ptr0, len0, ptr1, len1);
        deferred3_0 = ret[0];
        deferred3_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.qunmddc2fb59a7(deferred3_0, deferred3_1, 1);
    }
}

/**
 * @param {string} html
 * @param {string} avs_token
 * @returns {string | undefined}
 */
export function eval_pv(html, avs_token) {
    let ptr0, len0, ptr1, len1;
    try {
        ptr0 = passStringToWasm0(html, wasm.luab5ff9dbccba, wasm.nywr593e677685);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(avs_token, wasm.luab5ff9dbccba, wasm.nywr593e677685);
        len1 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr1) { wasm.qunmddc2fb59a7(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.qunmddc2fb59a7(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.mxtx4b387dcaee(ptr0, len0, ptr1, len1);
    let v3;
    if (ret[0] !== 0) {
        v3 = getStringFromWasm0(ret[0], ret[1]);
        wasm.qunmddc2fb59a7(ret[0], ret[1] * 1, 1);
    }
    return v3;
}

/**
 * @param {string} html
 * @returns {string | undefined}
 */
export function extract_avs_kw(html) {
    const ptr0 = passStringToWasm0(html, wasm.luab5ff9dbccba, wasm.nywr593e677685);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.cweyd0d86b226c(ptr0, len0);
    let v2;
    if (ret[0] !== 0) {
        v2 = getStringFromWasm0(ret[0], ret[1]);
        wasm.qunmddc2fb59a7(ret[0], ret[1] * 1, 1);
    }
    return v2;
}

/**
 * Forward Rust panics to `console.error` so wasm traps are diagnosable
 * (call once after instantiation).
 */
export function install_panic_hook() {
    wasm.dbopf4f75e6793();
}

/**
 * @param {Uint8Array | number[]} kw
 * @param {string} seg_id
 * @param {Uint8Array | number[]} nonce
 * @returns {string}
 */
export function make_seg_proof(kw, seg_id, nonce) {
    let deferred4_0;
    let deferred4_1;
    try {
        let ptr0, len0, ptr1, len1, ptr2, len2;
        try {
            ptr0 = passArray8ToWasm0(kw, wasm.luab5ff9dbccba);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(seg_id, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passArray8ToWasm0(nonce, wasm.luab5ff9dbccba);
            len2 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr2) { wasm.qunmddc2fb59a7(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.qunmddc2fb59a7(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.qunmddc2fb59a7(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.nbvzb69dec53f1(ptr0, len0, ptr1, len1, ptr2, len2);
        deferred4_0 = ret[0];
        deferred4_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.qunmddc2fb59a7(deferred4_0, deferred4_1, 1);
    }
}

/**
 * @param {string} token
 * @returns {string}
 */
export function parse_envelope(token) {
    let deferred3_0;
    let deferred3_1;
    try {
        const ptr0 = passStringToWasm0(token, wasm.luab5ff9dbccba, wasm.nywr593e677685);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.wjnk698332a0e2(ptr0, len0);
        var ptr2 = ret[0];
        var len2 = ret[1];
        if (ret[3]) {
            ptr2 = 0; len2 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred3_0 = ptr2;
        deferred3_1 = len2;
        return getStringFromWasm0(ptr2, len2);
    } finally {
        wasm.qunmddc2fb59a7(deferred3_0, deferred3_1, 1);
    }
}

/**
 * @param {string} url
 * @returns {string | undefined}
 */
export function seg_key_id(url) {
    const ptr0 = passStringToWasm0(url, wasm.luab5ff9dbccba, wasm.nywr593e677685);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.qnow4036a55f9b(ptr0, len0);
    let v2;
    if (ret[0] !== 0) {
        v2 = getStringFromWasm0(ret[0], ret[1]);
        wasm.qunmddc2fb59a7(ret[0], ret[1] * 1, 1);
    }
    return v2;
}

/**
 * @param {Uint8Array | number[]} kw
 * @param {string} seg_id
 * @param {string} nonce_b64
 * @param {Uint8Array | number[]} resp
 * @returns {Uint8Array | undefined}
 */
export function unwrap_seg_key(kw, seg_id, nonce_b64, resp) {
    let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3;
    try {
        ptr0 = passArray8ToWasm0(kw, wasm.luab5ff9dbccba);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(seg_id, wasm.luab5ff9dbccba, wasm.nywr593e677685);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(nonce_b64, wasm.luab5ff9dbccba, wasm.nywr593e677685);
        len2 = WASM_VECTOR_LEN;
        ptr3 = passArray8ToWasm0(resp, wasm.luab5ff9dbccba);
        len3 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr3) { wasm.qunmddc2fb59a7(ptr3, len3 * 1, 1); }
        if (ptr2) { wasm.qunmddc2fb59a7(ptr2, len2 * 1, 1); }
        if (ptr1) { wasm.qunmddc2fb59a7(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.qunmddc2fb59a7(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.abjmc414dde7b1(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
    let v5;
    if (ret[0] !== 0) {
        v5 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.qunmddc2fb59a7(ret[0], ret[1] * 1, 1);
    }
    return v5;
}
function __wbg_get_imports() {
    const import0 = {
        __proto__: null,
        __wbg___wbindgen_is_undefined_be5b34249ff1fc15: function(arg0) {
            const ret = arg0 === undefined;
            return ret;
        },
        __wbg___wbindgen_throw_4c88d8bf264fd984: function(arg0, arg1) {
            throw new Error(getStringFromWasm0(arg0, arg1));
        },
        __wbg_error_757e9472f8410341: function(arg0, arg1) {
            let deferred0_0;
            let deferred0_1;
            try {
                deferred0_0 = arg0;
                deferred0_1 = arg1;
                console.error(getStringFromWasm0(arg0, arg1));
            } finally {
                wasm.qunmddc2fb59a7(deferred0_0, deferred0_1, 1);
            }
        },
        __wbg_getRandomValues_8b6f1f663e6f188d: function() { return handleError(function (arg0, arg1) {
            globalThis.crypto.getRandomValues(getArrayU8FromWasm0(arg0, arg1));
        }, arguments); },
        __wbg_getTime_edc91481cbc4cd78: function(arg0) {
            const ret = arg0.getTime();
            return ret;
        },
        __wbg_getTimezoneOffset_87127d92c2c117e9: function(arg0) {
            const ret = arg0.getTimezoneOffset();
            return ret;
        },
        __wbg_new_0_36d738a0c8cfac43: function() {
            const ret = new Date();
            return ret;
        },
        __wbg_new_3e95cd7386bb9a6c: function(arg0) {
            const ret = new Date(arg0);
            return ret;
        },
        __wbg_new_bb74001155cb8ca8: function() {
            const ret = new Error();
            return ret;
        },
        __wbg_now_463ac581d2fc7ea3: function() {
            const ret = Date.now();
            return ret;
        },
        __wbg_now_e7c6795a7f81e10f: function(arg0) {
            const ret = arg0.now();
            return ret;
        },
        __wbg_performance_7e4e4494fdc9d07a: function(arg0) {
            const ret = arg0.performance;
            return ret;
        },
        __wbg_stack_575c4e0918581b9c: function(arg0, arg1) {
            const ret = arg1.stack;
            const ptr1 = passStringToWasm0(ret, wasm.luab5ff9dbccba, wasm.nywr593e677685);
            const len1 = WASM_VECTOR_LEN;
            getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 1, len1, true);
            getDataViewMemory0().setInt32((arg0 >>> 0) + 4 * 0, ptr1, true);
        },
        __wbg_static_accessor_GLOBAL_THIS_003ee833af9699fc: function() {
            const ret = typeof globalThis === 'undefined' ? undefined : globalThis;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbg_static_accessor_GLOBAL_e4293fb22cbe77da: function() {
            const ret = typeof global === 'undefined' ? undefined : global;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbg_static_accessor_SELF_53bb20457401453d: function() {
            const ret = typeof self === 'undefined' ? undefined : self;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbg_static_accessor_WINDOW_b5e0810bfecb7feb: function() {
            const ret = typeof window === 'undefined' ? undefined : window;
            return isLikeNone(ret) ? 0 : addToExternrefTable0(ret);
        },
        __wbindgen_generic_0000000000000001: function(arg0) {
            // Cast intrinsic for `F64 -> Externref`.
            const ret = arg0;
            return ret;
        },
        __wbindgen_generic_0000000000000002: function(arg0, arg1) {
            // Cast intrinsic for `Ref(String) -> Externref`.
            const ret = getStringFromWasm0(arg0, arg1);
            return ret;
        },
        __wbindgen_init_externref_table: function() {
            const table = wasm.__wbindgen_externrefs;
            table.set(0, undefined);
            table.set(1024, undefined);
            table.set(1025, null);
            table.set(1026, true);
            table.set(1027, false);
        },
    };
    return {
        __proto__: null,
        "./avs_core_bg.js": import0,
    };
}

function addToExternrefTable0(obj) {
    const idx = wasm.sxkhd30e838b20();
    wasm.__wbindgen_externrefs.set(idx, obj);
    return idx;
}

function getArrayU8FromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return getUint8ArrayMemory0().subarray(ptr / 1, ptr / 1 + len);
}

let cachedDataViewMemory0 = null;
function getDataViewMemory0() {
    if (cachedDataViewMemory0 === null || cachedDataViewMemory0.buffer.detached === true || (cachedDataViewMemory0.buffer.detached === undefined && cachedDataViewMemory0.buffer !== wasm.memory.buffer)) {
        cachedDataViewMemory0 = new DataView(wasm.memory.buffer);
    }
    return cachedDataViewMemory0;
}

function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return decodeText(getUint8ArrayMemory0().subarray(ptr, ptr + len));
}

let cachedUint8ArrayMemory0 = null;
function getUint8ArrayMemory0() {
    if (cachedUint8ArrayMemory0 === null || cachedUint8ArrayMemory0.byteLength === 0) {
        cachedUint8ArrayMemory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8ArrayMemory0;
}

function handleError(f, args) {
    try {
        return f.apply(this, args);
    } catch (e) {
        const idx = addToExternrefTable0(e);
        wasm.fnrq7e5623db73(idx);
    }
}

function isLikeNone(x) {
    return x === undefined || x === null;
}

function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8ArrayMemory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}

function passStringToWasm0(arg, malloc, realloc) {
    if (realloc === undefined) {
        const buf = cachedTextEncoder.encode(arg);
        const ptr = malloc(buf.length, 1) >>> 0;
        getUint8ArrayMemory0().subarray(ptr, ptr + buf.length).set(buf);
        WASM_VECTOR_LEN = buf.length;
        return ptr;
    }

    let len = arg.length;
    let ptr = malloc(len, 1) >>> 0;

    const mem = getUint8ArrayMemory0();

    let offset = 0;

    for (; offset < len; offset++) {
        const code = arg.charCodeAt(offset);
        if (code > 0x7F) break;
        mem[ptr + offset] = code;
    }
    if (offset !== len) {
        if (offset !== 0) {
            arg = arg.slice(offset);
        }
        ptr = realloc(ptr, len, len = offset + arg.length * 3, 1) >>> 0;
        const view = getUint8ArrayMemory0().subarray(ptr + offset, ptr + len);
        const ret = cachedTextEncoder.encodeInto(arg, view);

        offset += ret.written;
        ptr = realloc(ptr, len, offset, 1) >>> 0;
    }

    WASM_VECTOR_LEN = offset;
    return ptr;
}

function takeFromExternrefTable0(idx) {
    const value = wasm.__wbindgen_externrefs.get(idx);
    wasm.ytbm5a5bb23c60(idx);
    return value;
}

let cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
cachedTextDecoder.decode();
const MAX_SAFARI_DECODE_BYTES = 2146435072;
let numBytesDecoded = 0;
function decodeText(bytes) {
    numBytesDecoded += bytes.length;
    if (numBytesDecoded >= MAX_SAFARI_DECODE_BYTES) {
        cachedTextDecoder = new TextDecoder('utf-8', { ignoreBOM: true });
        cachedTextDecoder.decode();
        numBytesDecoded = bytes.length;
    }
    return cachedTextDecoder.decode(bytes);
}

const cachedTextEncoder = new TextEncoder();

if (!('encodeInto' in cachedTextEncoder)) {
    cachedTextEncoder.encodeInto = function (arg, view) {
        const buf = cachedTextEncoder.encode(arg);
        view.set(buf);
        return {
            read: arg.length,
            written: buf.length
        };
    };
}

let WASM_VECTOR_LEN = 0;

let wasmModule, wasmInstance, wasm;
function __wbg_finalize_init(instance, module) {
    wasmInstance = instance;
    wasm = instance.exports;
    wasmModule = module;
    cachedDataViewMemory0 = null;
    cachedUint8ArrayMemory0 = null;
    wasm.zaxrcceecc5d7b();
    return wasm;
}

async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (!module.ok) {
            throw new Error(`failed to fetch Wasm: ${module.status} ${module.statusText} fetching '${module.url}'`);
        }

        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                const validResponse = expectedResponseType(module.type);

                if (validResponse && module.headers.get('Content-Type') !== 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);

                } else { throw e; }
            }
        }

        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);

        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }

    function expectedResponseType(type) {
        switch (type) {
            case 'basic': case 'cors': case 'default': return true;
        }
        return false;
    }
}

function initSync(module) {
    if (wasm !== undefined) return wasm;


    if (module !== undefined) {
        if (Object.getPrototypeOf(module) === Object.prototype) {
            ({module} = module)
        } else {
            console.warn('using deprecated parameters for `initSync()`; pass a single object instead')
        }
    }

    const imports = __wbg_get_imports();
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}

let __wbg_init_promise;
async function __wbg_init(module_or_path) {
    if (wasm !== undefined) return wasm;
    if (__wbg_init_promise === undefined) {
        __wbg_init_promise = __wbg_init_once(module_or_path);
        __wbg_init_promise.catch(() => { __wbg_init_promise = undefined; });
    }
    return __wbg_init_promise;
}

async function __wbg_init_once(module_or_path) {

    if (module_or_path !== undefined) {
        if (Object.getPrototypeOf(module_or_path) === Object.prototype) {
            ({module_or_path} = module_or_path)
        } else {
            console.warn('using deprecated parameters for the initialization function; pass a single object instead')
        }
    }

    if (module_or_path === undefined) {
        module_or_path = new URL('avs_core_bg.wasm', import.meta.url);
    }
    const imports = __wbg_get_imports();

    if (typeof module_or_path === 'string' || (typeof Request === 'function' && module_or_path instanceof Request) || (typeof URL === 'function' && module_or_path instanceof URL)) {
        module_or_path = fetch(module_or_path);
    }

    const { instance, module } = await __wbg_load(await module_or_path, imports);

    return __wbg_finalize_init(instance, module);
}

export { initSync, __wbg_init as default };
