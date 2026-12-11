'use strict';

var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));

// ../node_modules/js-base64/base64.mjs
typeof TextDecoder === "function" ? new TextDecoder("utf-8", { ignoreBOM: true }) : void 0;
typeof TextEncoder === "function" ? new TextEncoder() : void 0;
var b64ch = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
var b64chs = Array.prototype.slice.call(b64ch);
var b64tab = ((a) => {
  let tab = {};
  a.forEach((c, i) => tab[c] = i);
  return tab;
})(b64chs);
var b64re = /^(?:[A-Za-z\d+\/]{4})*?(?:[A-Za-z\d+\/]{2}(?:==)?|[A-Za-z\d+\/]{3}=?)?$/;
var _fromCC = String.fromCharCode.bind(String);
typeof Uint8Array.from === "function" ? Uint8Array.from.bind(Uint8Array) : (it) => new Uint8Array(Array.prototype.slice.call(it, 0));
var _tidyB64 = (s) => s.replace(/[^A-Za-z0-9\+\/]/g, "");
var btoaPolyfill = (bin) => {
  let u32, c0, c1, c2, asc = "";
  const pad = bin.length % 3;
  for (let i = 0; i < bin.length; ) {
    if ((c0 = bin.charCodeAt(i++)) > 255 || (c1 = bin.charCodeAt(i++)) > 255 || (c2 = bin.charCodeAt(i++)) > 255)
      throw new TypeError("invalid character found");
    u32 = c0 << 16 | c1 << 8 | c2;
    asc += b64chs[u32 >> 18 & 63] + b64chs[u32 >> 12 & 63] + b64chs[u32 >> 6 & 63] + b64chs[u32 & 63];
  }
  return pad ? asc.slice(0, pad - 3) + "===".substring(pad) : asc;
};
var _btoa = typeof btoa === "function" ? (bin) => btoa(bin) : btoaPolyfill;
typeof Uint8Array.prototype.toBase64 === "function" ? Function.prototype.call.bind(Uint8Array.prototype.toBase64) : (u8a) => {
  const maxargs = 4096;
  let strs = [];
  for (let i = 0, l = u8a.length; i < l; i += maxargs) {
    strs.push(_fromCC.apply(null, u8a.subarray(i, i + maxargs)));
  }
  return _btoa(strs.join(""));
};
var atobPolyfill = (asc) => {
  asc = asc.replace(/\s+/g, "");
  if (!b64re.test(asc))
    throw new TypeError("malformed base64.");
  asc += "==".slice(2 - (asc.length & 3));
  let u24, r1, r2;
  let binArray = [];
  for (let i = 0; i < asc.length; ) {
    u24 = b64tab[asc.charAt(i++)] << 18 | b64tab[asc.charAt(i++)] << 12 | (r1 = b64tab[asc.charAt(i++)]) << 6 | (r2 = b64tab[asc.charAt(i++)]);
    if (r1 === 64) {
      binArray.push(_fromCC(u24 >> 16 & 255));
    } else if (r2 === 64) {
      binArray.push(_fromCC(u24 >> 16 & 255, u24 >> 8 & 255));
    } else {
      binArray.push(_fromCC(u24 >> 16 & 255, u24 >> 8 & 255, u24 & 255));
    }
  }
  return binArray.join("");
};
var _atob = typeof atob === "function" ? (asc) => atob(_tidyB64(asc)) : atobPolyfill;

// ../lib/logic/base64ToArrayBuffer.ts
function base64ToArrayBuffer(base64) {
  const binary_string = _atob(base64);
  const len = binary_string.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++)
    bytes[i] = binary_string.charCodeAt(i);
  return bytes.buffer;
}

// ../lib/env.ts
var isFirefox = (
  // eslint-disable-next-line no-undef
  typeof navigator !== "undefined" && (navigator == null ? void 0 : navigator.userAgent.includes("Firefox"))
);

// ../lib/logic/encoder-detail.ts
var decodeDetail = !isFirefox ? (data) => data : (data) => JSON.parse(data);

// ../lib/logic/randomUUID.ts
var randomUUID = typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID.bind(crypto) : () => {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(
    /[xy]/g,
    function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === "x" ? r : r & 3 | 8;
      return v.toString(16);
    }
  );
};

// ../package.json
var version = "1.1.3";

// src/index.ts
function createPorter(method, options) {
  const rqOptions = __spreadProps(__spreadValues({}, options), {
    method
  });
  return new Promise((resolve, reject) => {
    const id = randomUUID();
    const handler = ({
      detail
    }) => {
      detail = decodeDetail(detail);
      if (detail.id === id) {
        if (detail.ok) {
          if (detail.isBuffer)
            detail.res.data = base64ToArrayBuffer(detail.res.data);
          resolve(detail.res);
        } else {
          reject(detail.res);
        }
        document.removeEventListener("http:response", handler);
      }
    };
    document.addEventListener("http:response", handler);
    if (options.signal) {
      if (options.signal.aborted) {
        rqOptions.signalId = true;
      } else {
        const signalId = randomUUID();
        options.signal.onabort = () => document.dispatchEvent(
          new CustomEvent("http:aborted", { detail: { signalId } })
        );
        rqOptions.signalId = signalId;
      }
      delete rqOptions.signal;
    }
    document.dispatchEvent(
      new CustomEvent("http:request", {
        detail: { id, req: rqOptions }
      })
    );
  });
}
var notAllow = () => Promise.reject(
  Object.assign(
    new Error("Your domain is not permission to access the Http API"),
    {
      code: "NOT_ALLOW_PREMISSION"
    }
  )
);
var _a;
var allowedRoot = JSON.parse(
  (_a = document.documentElement.dataset.httpAllow) != null ? _a : "false"
);
var _a2;
var version2 = (_a2 = document.documentElement.dataset.httpVersion) != null ? _a2 : null;
var Http = {
  get: !allowedRoot ? notAllow : (options) => createPorter("get", options),
  post: !allowedRoot ? notAllow : (options) => createPorter("post", options),
  version: version2,
  versionClient: version,
  allowedRoot
};
var _a3;
var customReferer = JSON.parse(
  (_a3 = document.documentElement.dataset.customReferer) != null ? _a3 : "false"
);
function setReferrers(referrers) {
  if (!customReferer)
    throw new Error("Version extension not support setReferrers api.");
  const id = randomUUID();
  return new Promise((resolve) => {
    const handler = ({ detail }) => {
      detail = decodeDetail(detail);
      if (detail.id === id) {
        document.removeEventListener("res:set:referrers", handler);
        resolve();
      }
    };
    document.addEventListener("res:set:referrers", handler);
    document.dispatchEvent(
      new CustomEvent("set:referrers", {
        detail: { id, referrers }
      })
    );
  });
}

exports.Http = Http;
exports.customReferer = customReferer;
exports.setReferrers = setReferrers;
