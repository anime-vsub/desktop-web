/* @ts-self-types="./avs_core.d.ts" */

/**
 * @param {string} player_url
 * @param {string} file_id
 * @param {string} token
 * @param {string} pv
 * @returns {string}
 */
export function build_playlist_url(player_url, file_id, token, pv) {
    let deferred6_0;
    let deferred6_1;
    try {
        let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3;
        try {
            ptr0 = passStringToWasm0(player_url, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(file_id, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passStringToWasm0(token, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passStringToWasm0(pv, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len3 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr3) { wasm.bktlb70960ebec(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.bktlb70960ebec(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.nrjt00f5e8e383(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        var ptr5 = ret[0];
        var len5 = ret[1];
        if (ret[3]) {
            ptr5 = 0; len5 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred6_0 = ptr5;
        deferred6_1 = len5;
        return getStringFromWasm0(ptr5, len5);
    } finally {
        wasm.bktlb70960ebec(deferred6_0, deferred6_1, 1);
    }
}

/**
 * @returns {string}
 */
export function capture_agent_script() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.dryj68963380fd();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.bktlb70960ebec(deferred1_0, deferred1_1, 1);
    }
}

/**
 * @returns {string}
 */
export function capture_profile() {
    let deferred1_0;
    let deferred1_1;
    try {
        const ret = wasm.lttm54e4173774();
        deferred1_0 = ret[0];
        deferred1_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.bktlb70960ebec(deferred1_0, deferred1_1, 1);
    }
}

/**
 * @param {string} url
 * @param {string} accept
 * @param {string} dest
 * @returns {boolean}
 */
export function capture_should_block(url, accept, dest) {
    let ptr0, len0, ptr1, len1, ptr2, len2;
    try {
        ptr0 = passStringToWasm0(url, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(accept, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(dest, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        len2 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr2) { wasm.bktlb70960ebec(ptr2, len2 * 1, 1); }
        if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.scso3a0e959489(ptr0, len0, ptr1, len1, ptr2, len2);
    return ret !== 0;
}

/**
 * @param {number} status
 * @param {string} headers_json
 * @param {string} body
 * @returns {string}
 */
export function classify_response(status, headers_json, body) {
    let deferred4_0;
    let deferred4_1;
    try {
        const val3 = +status;
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = passStringToWasm0(headers_json, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(body, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.gird59eefc02a9(val3, ptr0, len0, ptr1, len1);
        deferred4_0 = ret[0];
        deferred4_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.bktlb70960ebec(deferred4_0, deferred4_1, 1);
    }
}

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
        ptr0 = passStringToWasm0(proof_hex, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(nonce_hex, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(origin, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        len2 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr2) { wasm.bktlb70960ebec(ptr2, len2 * 1, 1); }
        if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.uwxb7a7f1b9718(ptr0, len0, ptr1, len1, ptr2, len2);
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
            ptr0 = passStringToWasm0(content_b64, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(stag, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passStringToWasm0(etag, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passStringToWasm0(custom, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len3 = WASM_VECTOR_LEN;
            ptr4 = passStringToWasm0(id, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len4 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr4) { wasm.bktlb70960ebec(ptr4, len4 * 1, 1); }
            if (ptr3) { wasm.bktlb70960ebec(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.bktlb70960ebec(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.wzcx967f351280(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, val6);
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
        wasm.bktlb70960ebec(deferred8_0, deferred8_1, 1);
    }
}

/**
 * @param {string} body
 * @param {string} headers_json
 * @param {boolean} harden
 * @param {boolean} harden_shadow
 * @param {string} origin
 * @returns {string}
 */
export function decrypt_playlist_from_headers(body, headers_json, harden, harden_shadow, origin) {
    let deferred7_0;
    let deferred7_1;
    try {
        const val4 = +harden;
        const val5 = +harden_shadow;
        let ptr0, len0, ptr1, len1, ptr2, len2;
        try {
            ptr0 = passStringToWasm0(body, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(headers_json, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passStringToWasm0(origin, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len2 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr2) { wasm.bktlb70960ebec(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.ytzc61c02b1e8e(ptr0, len0, ptr1, len1, val4, val5, ptr2, len2);
        var ptr6 = ret[0];
        var len6 = ret[1];
        if (ret[3]) {
            ptr6 = 0; len6 = 0;
            throw takeFromExternrefTable0(ret[2]);
        }
        deferred7_0 = ptr6;
        deferred7_1 = len6;
        return getStringFromWasm0(ptr6, len6);
    } finally {
        wasm.bktlb70960ebec(deferred7_0, deferred7_1, 1);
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
            ptr0 = passStringToWasm0(body, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(stag, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passStringToWasm0(etag, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passStringToWasm0(custom, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len3 = WASM_VECTOR_LEN;
            ptr4 = passStringToWasm0(id, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len4 = WASM_VECTOR_LEN;
            ptr5 = passStringToWasm0(origin, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len5 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr5) { wasm.bktlb70960ebec(ptr5, len5 * 1, 1); }
            if (ptr4) { wasm.bktlb70960ebec(ptr4, len4 * 1, 1); }
            if (ptr3) { wasm.bktlb70960ebec(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.bktlb70960ebec(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.uplw31fb161536(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4, val7, val8, ptr5, len5);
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
        wasm.bktlb70960ebec(deferred10_0, deferred10_1, 1);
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
            ptr0 = passStringToWasm0(url, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len0 = WASM_VECTOR_LEN;
            ptr1 = isLikeNone(session_key) ? 0 : passStringToWasm0(session_key, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.hbejfd84dfa14b(ptr0, len0, ptr1, len1);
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
        wasm.bktlb70960ebec(deferred4_0, deferred4_1, 1);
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
            ptr0 = passStringToWasm0(content, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(etag, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.hlwk44ea699236(ptr0, len0, ptr1, len1);
        deferred3_0 = ret[0];
        deferred3_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.bktlb70960ebec(deferred3_0, deferred3_1, 1);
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
        ptr0 = passStringToWasm0(html, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(avs_token, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        len1 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.ajlcbf17e06b78(ptr0, len0, ptr1, len1);
    let v3;
    if (ret[0] !== 0) {
        v3 = getStringFromWasm0(ret[0], ret[1]);
        wasm.bktlb70960ebec(ret[0], ret[1] * 1, 1);
    }
    return v3;
}

/**
 * @param {string} html
 * @returns {string | undefined}
 */
export function extract_avs_kw(html) {
    const ptr0 = passStringToWasm0(html, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.cevr47ad04f86f(ptr0, len0);
    let v2;
    if (ret[0] !== 0) {
        v2 = getStringFromWasm0(ret[0], ret[1]);
        wasm.bktlb70960ebec(ret[0], ret[1] * 1, 1);
    }
    return v2;
}

/**
 * @param {string} html
 * @returns {string | undefined}
 */
export function extract_player_info(html) {
    const ptr0 = passStringToWasm0(html, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.zvxy4c8752c2ce(ptr0, len0);
    let v2;
    if (ret[0] !== 0) {
        v2 = getStringFromWasm0(ret[0], ret[1]);
        wasm.bktlb70960ebec(ret[0], ret[1] * 1, 1);
    }
    return v2;
}

/**
 * Forward Rust panics to `console.error` so wasm traps are diagnosable
 * (call once after instantiation).
 */
export function install_panic_hook() {
    wasm.vlxqc9cc883c23();
}

/**
 * @param {string} text
 * @returns {boolean}
 */
export function looks_like_adblock_warning(text) {
    const ptr0 = passStringToWasm0(text, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.nlat19db25b30b(ptr0, len0);
    return ret !== 0;
}

/**
 * @param {Uint8Array | number[]} kw
 * @param {string} seg_id
 * @param {Uint8Array | number[]} nonce
 * @param {string} b3
 * @returns {string}
 */
export function make_seg_proof(kw, seg_id, nonce, b3) {
    let deferred5_0;
    let deferred5_1;
    try {
        let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3;
        try {
            ptr0 = passArray8ToWasm0(kw, wasm.tvok461153a10f);
            len0 = WASM_VECTOR_LEN;
            ptr1 = passStringToWasm0(seg_id, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len1 = WASM_VECTOR_LEN;
            ptr2 = passArray8ToWasm0(nonce, wasm.tvok461153a10f);
            len2 = WASM_VECTOR_LEN;
            ptr3 = passStringToWasm0(b3, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len3 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr3) { wasm.bktlb70960ebec(ptr3, len3 * 1, 1); }
            if (ptr2) { wasm.bktlb70960ebec(ptr2, len2 * 1, 1); }
            if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.kkwk51ed98c6f8(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3);
        deferred5_0 = ret[0];
        deferred5_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.bktlb70960ebec(deferred5_0, deferred5_1, 1);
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
        const ptr0 = passStringToWasm0(token, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.hhca0456141e63(ptr0, len0);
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
        wasm.bktlb70960ebec(deferred3_0, deferred3_1, 1);
    }
}

/**
 * @param {string} text
 * @returns {string}
 */
export function playlist_key_slots(text) {
    let deferred2_0;
    let deferred2_1;
    try {
        const ptr0 = passStringToWasm0(text, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        const len0 = WASM_VECTOR_LEN;
        const ret = wasm.uami2fae77c8dd(ptr0, len0);
        deferred2_0 = ret[0];
        deferred2_1 = ret[1];
        return getStringFromWasm0(ret[0], ret[1]);
    } finally {
        wasm.bktlb70960ebec(deferred2_0, deferred2_1, 1);
    }
}

/**
 * @param {string} url
 * @returns {string | undefined}
 */
export function seg_key_id(url) {
    const ptr0 = passStringToWasm0(url, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.zxnm272729469f(ptr0, len0);
    let v2;
    if (ret[0] !== 0) {
        v2 = getStringFromWasm0(ret[0], ret[1]);
        wasm.bktlb70960ebec(ret[0], ret[1] * 1, 1);
    }
    return v2;
}

/**
 * @param {string | null} [proof]
 * @param {string | null} [env]
 * @returns {string}
 */
export function seg_key_request_headers(proof, env) {
    let deferred4_0;
    let deferred4_1;
    try {
        let ptr0, len0, ptr1, len1;
        try {
            ptr0 = isLikeNone(proof) ? 0 : passStringToWasm0(proof, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len0 = WASM_VECTOR_LEN;
            ptr1 = isLikeNone(env) ? 0 : passStringToWasm0(env, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
            len1 = WASM_VECTOR_LEN;
        } catch (e) {
            if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
            if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
            throw e;
        }
        const ret = wasm.efpu53af2a9192(ptr0, len0, ptr1, len1);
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
        wasm.bktlb70960ebec(deferred4_0, deferred4_1, 1);
    }
}

/**
 * Decrypt a fetched segment head with a candidate AES key and require
 * a valid MPEG-TS or fMP4 container signature.
 * @param {Uint8Array | number[]} key
 * @param {Uint8Array | number[]} data
 * @returns {boolean}
 */
export function segment_decrypts_to_media(key, data) {
    let ptr0, len0, ptr1, len1;
    try {
        ptr0 = passArray8ToWasm0(key, wasm.tvok461153a10f);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passArray8ToWasm0(data, wasm.tvok461153a10f);
        len1 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.biihd218054573(ptr0, len0, ptr1, len1);
    return ret !== 0;
}

/**
 * @param {Uint8Array | number[]} kw
 * @param {string} seg_id
 * @param {string} nonce_b64
 * @param {string} b3
 * @param {Uint8Array | number[]} resp
 * @returns {Uint8Array | undefined}
 */
export function unwrap_seg_key(kw, seg_id, nonce_b64, b3, resp) {
    let ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4;
    try {
        ptr0 = passArray8ToWasm0(kw, wasm.tvok461153a10f);
        len0 = WASM_VECTOR_LEN;
        ptr1 = passStringToWasm0(seg_id, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        len1 = WASM_VECTOR_LEN;
        ptr2 = passStringToWasm0(nonce_b64, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        len2 = WASM_VECTOR_LEN;
        ptr3 = passStringToWasm0(b3, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
        len3 = WASM_VECTOR_LEN;
        ptr4 = passArray8ToWasm0(resp, wasm.tvok461153a10f);
        len4 = WASM_VECTOR_LEN;
    } catch (e) {
        if (ptr4) { wasm.bktlb70960ebec(ptr4, len4 * 1, 1); }
        if (ptr3) { wasm.bktlb70960ebec(ptr3, len3 * 1, 1); }
        if (ptr2) { wasm.bktlb70960ebec(ptr2, len2 * 1, 1); }
        if (ptr1) { wasm.bktlb70960ebec(ptr1, len1 * 1, 1); }
        if (ptr0) { wasm.bktlb70960ebec(ptr0, len0 * 1, 1); }
        throw e;
    }
    const ret = wasm.dyzee6fb0456aa(ptr0, len0, ptr1, len1, ptr2, len2, ptr3, len3, ptr4, len4);
    let v6;
    if (ret[0] !== 0) {
        v6 = getArrayU8FromWasm0(ret[0], ret[1]).slice();
        wasm.bktlb70960ebec(ret[0], ret[1] * 1, 1);
    }
    return v6;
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
                wasm.bktlb70960ebec(deferred0_0, deferred0_1, 1);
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
            const ptr1 = passStringToWasm0(ret, wasm.tvok461153a10f, wasm.zdrpf61b3b149a);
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
    const idx = wasm.iyza7d541c4bc1();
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
        wasm.jpmv8d453db9b2(idx);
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
    wasm.yihf6f15f32763(idx);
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
    wasm.cwmt8b6d7e9a6e();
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
