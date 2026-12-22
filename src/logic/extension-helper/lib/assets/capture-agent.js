/* eslint-disable no-undef */
// Shared data-driven player-session capture agent.
//
// Canonical source: avs-core/src/capture_agent.js. Extension bundles a synced
// static copy (injected via chrome.scripting.executeScript files, which
// bypasses page CSP); Android obtains the same source through UniFFI.
// Every provider-specific detail (globals, headers, URL patterns, selectors,
// response headers, markers) comes from the capture profile JSON.
(function (root) {
  "use strict";

  function readPath(obj, path) {
    try {
      var parts = String(path || "").split(".");
      var value = obj;
      for (var i = 0; i < parts.length; i++) {
        if (value == null) return undefined;
        var key = parts[i];
        if (key === "window") continue;
        value = value[key];
      }
      return value;
    } catch (e) {
      return undefined;
    }
  }

  function createAgent(w) {
    if (!w) w = root;
    if (w.__avsPageAgentInstance) return w.__avsPageAgentInstance;
    var doc = w.document;
    var state = {
      profile: null,
      hooksInstalled: false,
      playlistUrl: "",
      segEnv: "",
      captureResult: null,
      captureStarted: false,
      captureStartedAt: 0,
      captureFailed: false,
      readyAt: 0,
      pauseTimer: null
    };

    function playlistConfig() {
      return (state.profile && state.profile.playlist) || {};
    }

    function sessionConfig() {
      return (state.profile && state.profile.session) || {};
    }

    function patterns() {
      var list = playlistConfig().urlPatterns || [];
      var out = [];
      for (var i = 0; i < list.length; i++) {
        try {
          out.push(new RegExp(String(list[i]), "i"));
        } catch (e) {
          // Ignore invalid patterns from a malformed profile.
        }
      }
      return out;
    }

    function matchesUrl(value) {
      if (typeof value !== "string" || !value) return false;
      var list = patterns();
      for (var i = 0; i < list.length; i++) {
        if (list[i].test(value)) return true;
      }
      return false;
    }

    function absUrl(value) {
      try {
        return new w.URL(value, w.location && w.location.href).href;
      } catch (e) {
        return value;
      }
    }

    function recordCandidate(value) {
      if (state.playlistUrl) return;
      if (!matchesUrl(String(value || ""))) return;
      state.playlistUrl = absUrl(String(value));
    }

    function headerValue(headers, wanted) {
      if (!headers || !wanted) return "";
      var lower = String(wanted).toLowerCase();
      try {
        if (typeof headers.get === "function") {
          var direct = headers.get(wanted);
          if (direct) return String(direct);
          return String(headers.get(lower) || "");
        }
        if (Array.isArray(headers)) {
          for (var i = 0; i < headers.length; i++) {
            if (String(headers[i][0]).toLowerCase() === lower)
              return String(headers[i][1]);
          }
          return "";
        }
        if (typeof headers === "object") {
          var keys = Object.keys(headers);
          for (var k = 0; k < keys.length; k++) {
            if (keys[k].toLowerCase() === lower)
              return String(headers[keys[k]]);
          }
        }
      } catch (e) {
        // Ignore header inspection failures.
      }
      return "";
    }

    function installHooks(profile) {
      if (state.hooksInstalled) return;
      state.hooksInstalled = true;
      var envHeader = (profile && profile.session && profile.session.envHeader) || "";
      try {
        var originalFetch = w.fetch;
        if (typeof originalFetch === "function") {
          w.fetch = function (input, init) {
            var url = typeof input === "string" ? input : input && input.url;
            try {
              recordCandidate(url);
              var headers = (init && init.headers) || (input && input.headers);
              var env = headerValue(headers, envHeader);
              if (env) state.segEnv = env;
            } catch (e) {
              // Ignore hook failures.
            }
            var result = originalFetch.apply(this, arguments);
            try {
              if (result && typeof result.then === "function") {
                return result.then(function (res) {
                  try {
                    if (matchesUrl(String(url || ""))) {
                      var envResp = headerValue(res && res.headers, envHeader);
                      if (envResp) state.segEnv = envResp;
                    }
                  } catch (e) {
                    // Ignore hook failures.
                  }
                  return res;
                });
              }
            } catch (e) {
              // Ignore hook failures.
            }
            return result;
          };
        }
      } catch (e) {
        // Ignore fetch hook failures.
      }
      try {
        var XHR = w.XMLHttpRequest;
        if (XHR && XHR.prototype && XHR.prototype.open) {
          var open = XHR.prototype.open;
          var setRequestHeader = XHR.prototype.setRequestHeader;
          if (typeof setRequestHeader === "function") {
            XHR.prototype.setRequestHeader = function (name, value) {
              try {
                if (
                  String(name).toLowerCase() === String(envHeader).toLowerCase() &&
                  value
                )
                  state.segEnv = String(value);
              } catch (e) {
                // Ignore hook failures.
              }
              return setRequestHeader.apply(this, arguments);
            };
          }
          XHR.prototype.open = function (_method, url) {
            try {
              recordCandidate(String(url));
            } catch (e) {
              // Ignore hook failures.
            }
            return open.apply(this, arguments);
          };
        }
      } catch (e) {
        // Ignore XHR hook failures.
      }
    }

    function player() {
      try {
        var name = playlistConfig().playerGlobal;
        var fn = name && readPath(w, name);
        if (typeof fn === "function") return fn.call(w);
      } catch (e) {
        // Ignore player inspection failures.
      }
      return null;
    }

    // Idempotent: only issue a pause when something is actually
    // playing. JWPlayer counts every pause() it receives while already
    // paused as a seek request, and a steady stream of those trips its
    // "seeking too fast" guard, which leaves the player permanently
    // stuck and stops the playlist/segment capture.
    function pauseMedia() {
      var cfg = playlistConfig();
      var wasPlaying = false;
      try {
        var p = player();
        var method = cfg.playerPauseMethod;
        if (p && method && typeof p[method] === "function") {
          var playerState = "";
          try {
            playerState =
              typeof p.getState === "function" ? String(p.getState()) : "";
          } catch (e) {
            // Ignore state read failures; fall back to the media element.
            playerState = "";
          }
          if (playerState === "paused" || playerState === "idle") return;
          p[method]();
          wasPlaying = true;
        }
      } catch (e) {
        // Ignore player pause failures.
      }
      try {
        var selector = cfg.mediaSelector || "video, audio";
        var media = doc && doc.querySelectorAll ? doc.querySelectorAll(selector) : [];
        for (var i = 0; i < media.length; i++) {
          try {
            // Muted media never trips Chrome autoplay blocking.
            if (!media[i].muted) media[i].muted = true;
            if (!media[i].paused) {
              media[i].pause();
              wasPlaying = true;
            }
          } catch (e) {
            // Ignore pause failures.
          }
        }
      } catch (e) {
        // Ignore DOM failures.
      }
      if (!wasPlaying) return;
      try {
        var activePlayer = player();
        var muteMethod = cfg.playerMuteMethod;
        if (
          activePlayer &&
          muteMethod &&
          typeof activePlayer[muteMethod] === "function"
        )
          activePlayer[muteMethod](true);
      } catch (e) {
        // Ignore player mute failures.
      }
    }

    function startPausing() {
      pauseMedia();
      if (!state.pauseTimer) {
        var interval = Number(playlistConfig().pauseIntervalMs) || 500;
        var deadline = Date.now() + (Number(playlistConfig().pauseMaxMs) || 120000);
        state.pauseTimer = w.setInterval(function () {
          if (Date.now() > deadline) {
            stopPausing();
            return;
          }
          pauseMedia();
        }, interval);
      }
    }

    function stopPausing() {
      if (!state.pauseTimer) return;
      try {
        w.clearInterval(state.pauseTimer);
      } catch (e) {
        // Ignore timer clear failures.
      }
      state.pauseTimer = null;
    }

    function scanPlayerValue(value, fields, depth) {
      if (depth > 5 || value == null) return "";
      if (typeof value === "string")
        return matchesUrl(value) ? absUrl(value) : "";
      if (Array.isArray(value)) {
        for (var i = 0; i < value.length; i++) {
          var fromArray = scanPlayerValue(value[i], fields, depth + 1);
          if (fromArray) return fromArray;
        }
        return "";
      }
      if (typeof value === "object") {
        for (var j = 0; j < fields.length; j++) {
          var field = fields[j];
          if (value[field] != null) {
            var fromField = scanPlayerValue(value[field], fields, depth + 1);
            if (fromField) return fromField;
          }
        }
      }
      return "";
    }

    function discoverPlaylist() {
      if (state.playlistUrl) return state.playlistUrl;
      var cfg = playlistConfig();
      var fields = cfg.playerItemFields || [];
      try {
        var p = player();
        var methods = cfg.playerMethods || [];
        for (var i = 0; i < methods.length; i++) {
          var method = methods[i];
          if (p && typeof p[method] === "function") {
            var found = scanPlayerValue(p[method](), fields, 0);
            if (found) return found;
          }
        }
      } catch (e) {
        // Ignore player discovery failures.
      }
      var globals = cfg.urlGlobals || [];
      for (var g = 0; g < globals.length; g++) {
        var value = readPath(w, globals[g]);
        if (typeof value === "string" && matchesUrl(value)) return absUrl(value);
      }
      try {
        var entries =
          (w.performance && w.performance.getEntriesByType
            ? w.performance.getEntriesByType("resource")
            : []) || [];
        for (var k = entries.length - 1; k >= 0; k--) {
          var name = entries[k] && entries[k].name;
          if (typeof name === "string" && matchesUrl(name)) return absUrl(name);
        }
      } catch (e) {
        // Ignore performance entry failures.
      }
      return "";
    }

    function readGlobals() {
      var globals = sessionConfig().globals || {};
      return {
        kw: String(readPath(w, globals.kw) || ""),
        kwT: readPath(w, globals.kwT) || "",
        pv: String(readPath(w, globals.pv) || ""),
        sk: String(readPath(w, globals.sk) || ""),
        probeEnv: String(readPath(w, globals.probeEnv) || ""),
        harden: Boolean(readPath(w, globals.harden)),
        hardenShadow: Boolean(readPath(w, globals.hardenShadow))
      };
    }

    function readSession(spec) {
      init(spec);
      var current = readGlobals();
      current.origin = "";
      try {
        current.origin = (w.location && w.location.origin) || "";
      } catch (e) {
        // Ignore location failures.
      }
      return current;
    }

    function init(spec) {
      var s = spec || {};
      var profile = s.profile;
      if (!profile && (s.session || s.playlist || s.markers)) profile = s;
      state.profile = profile || state.profile || {};
      installHooks(state.profile);
      return true;
    }

    function capturePlaylist(spec) {
      var s = spec || {};
      init(s);
      var sessionTimeoutMs = s.timeoutMs;
      startPausing();
      if (state.captureResult) {
        stopPausing();
        return state.captureResult;
      }
      var cfg = playlistConfig();
      var current = readGlobals();
      var candidate = discoverPlaylist();
      if (!current.kw || !candidate) {
        var readyState = (doc && doc.readyState) || "";
        if (readyState === "complete" && !state.readyAt) state.readyAt = Date.now();
        // Never play or seek the embedded player: the playlist URL is
        // learned passively from fetch/XHR hooks, player config reads
        // and page globals. Pausing is the only control we issue, and
        // it is idempotent so it cannot trip the "seeking too fast"
        // guard.
        return {
          pending: true,
          diag: {
            pending: true,
            hasKw: Boolean(current.kw),
            hasPlaylist: Boolean(candidate),
            hasProbe: Boolean(current.probeEnv),
            hasPlayer: Boolean(player()),
            readyState: readyState,
            title: (doc && doc.title) || "",
            href: (w.location && w.location.href) || ""
          }
        };
      }
      if (state.captureStarted) {
        var captureTimeoutMs = Number(sessionTimeoutMs) || 30000;
        if (Date.now() - Number(state.captureStartedAt || 0) > captureTimeoutMs) {
          stopPausing();
          return { error: "playlist-fetch-timeout" };
        }
        return { pending: true, inFlight: true };
      }
      state.captureStarted = true;
      state.captureStartedAt = Date.now();
      var responseHeaders = cfg.responseHeaders || [];
      var envHeader = sessionConfig().envHeader || "";
      var envValue = current.probeEnv || state.segEnv || "";
      var kwAtStart = current.kw;
      var kwTAtStart = current.kwT;
      void (async function () {
        try {
          var requestHeaders = {};
          if (envHeader && envValue) requestHeaders[envHeader] = envValue;
          var res = await w.fetch(candidate, {
            headers: requestHeaders,
            credentials: "include",
            cache: "no-store"
          });
          var headers = {};
          for (var i = 0; i < responseHeaders.length; i++) {
            var name = responseHeaders[i];
            var value = "";
            try {
              if (res.headers && typeof res.headers.get === "function")
                value = res.headers.get(name) || "";
            } catch (e) {
              // Ignore header failures.
            }
            headers[name] = value;
          }
          var body = await res.text();
          if (!res.ok) {
            state.captureFailed = true;
            state.captureResult = {
              error: "playlist HTTP " + res.status,
              status: res.status,
              body: body.slice(0, 200),
              diag: {
                href: (w.location && w.location.href) || "",
                title: (doc && doc.title) || ""
              }
            };
            return;
          }
          var after = readGlobals();
          var envHash = String(
            state.segEnv ||
              after.probeEnv ||
              headerValue(headers, envHeader) ||
              ""
          );
          if (envHash) state.segEnv = envHash;
          state.playlistUrl = res.url || candidate;
          state.captureResult = {
            playlist: {
              body: body,
              headers: headers,
              kw: kwAtStart,
              kwT: kwTAtStart,
              envHash: envHash,
              origin: (w.location && w.location.origin) || "",
              playlistUrl: res.url || candidate,
              harden: after.harden,
              hardenShadow: after.hardenShadow
            }
          };
        } catch (error) {
          state.captureFailed = true;
          state.captureResult = {
            error: "playlist fetch failed: " + String(error)
          };
        }
      })();
      return { pending: true, inFlight: true };
    }

    function fetchResources(spec) {
      var s = spec || {};
      init(s.profile);
      startPausing();
      var globals = sessionConfig().globals || {};
      if (s.expectedKw) {
        var currentKw = String(readPath(w, globals.kw) || "");
        if (currentKw !== s.expectedKw)
          return { ok: false, error: "session-changed" };
      }
      var items = s.items || [];
      return (async function () {
        var results = [];
        for (var i = 0; i < items.length; i++) {
          var item = items[i] || {};
          try {
            var target = item.url;
            try {
              target = new w.URL(item.url, w.location && w.location.href).href;
            } catch (e) {
              // Keep the raw URL when it cannot be resolved.
            }
            var headers = item.headers;
            if (!headers) {
              headers = {};
              var session = sessionConfig();
              // `X-Avs-Direct` makes the edge skip proof validation and
              // answer with the static decoy key, so only send it without
              // a proof.
              if (item.proof && session.proofHeader)
                headers[session.proofHeader] = String(item.proof);
              else if (session.directHeader)
                headers[session.directHeader] = String(session.directValue || "");
              if (item.env && session.envHeader)
                headers[session.envHeader] = String(item.env);
            }
            var res = await w.fetch(target, {
              headers: headers,
              credentials: "include",
              cache: "no-store"
            });
            if (!res.ok) {
              results.push({ url: item.url, ok: false, status: res.status });
              continue;
            }
            var bytes = new Uint8Array(await res.arrayBuffer());
            var binary = "";
            var chunkSize = 0x8000;
            for (var j = 0; j < bytes.length; j += chunkSize)
              binary += String.fromCharCode.apply(
                null,
                bytes.subarray(j, j + chunkSize)
              );
            results.push({
              url: item.url,
              ok: true,
              status: res.status,
              data: w.btoa(binary)
            });
          } catch (error) {
            results.push({ url: item.url, ok: false, error: String(error) });
          }
        }
        return { ok: true, resources: results };
      })();
    }

    // Fetch resources through the page's own XMLHttpRequest constructor.
    // The player loader hooks XHR.prototype to attach its proof headers
    // and transform seg-key responses, so requests created here receive
    // the same page-visible 16-byte keys as the player itself.
    function fetchViaPageXhr(spec) {
      var s = spec || {};
      init(s.profile);
      var XHR = w.XMLHttpRequest;
      if (!XHR) return Promise.resolve({ ok: false, error: "no-xhr" });
      var envHeader = sessionConfig().envHeader || "";
      var items = s.items || [];
      return (async function () {
        var results = [];
        for (var i = 0; i < items.length; i++) {
          var item = items[i] || {};
          var target = item.url;
          try {
            target = new w.URL(item.url, w.location && w.location.href).href;
          } catch (e) {
            // Keep the raw URL when it cannot be resolved.
          }
          try {
            var res = await new Promise(function (resolve) {
              var x = new XHR();
              x.open("GET", target, true);
              // Mirror the player's hls.js xhrSetup, which binds the
              // seg-key proof to the rendered environment hash.
              var envValue = readGlobals().probeEnv || state.segEnv || "";
              if (envHeader && envValue)
                x.setRequestHeader(envHeader, envValue);
              x.responseType = "arraybuffer";
              x.onload = function () {
                try {
                  var buffer = x.response;
                  if (!buffer || typeof buffer.byteLength !== "number") {
                    resolve({ ok: false, status: x.status, error: "no-buffer" });
                    return;
                  }
                  var bytes = new Uint8Array(buffer);
                  var binary = "";
                  var chunkSize = 0x8000;
                  for (var j = 0; j < bytes.length; j += chunkSize)
                    binary += String.fromCharCode.apply(
                      null,
                      bytes.subarray(j, j + chunkSize)
                    );
                  resolve({
                    ok: x.status >= 200 && x.status < 300,
                    status: x.status,
                    data: w.btoa(binary)
                  });
                } catch (e) {
                  resolve({ ok: false, status: x.status, error: String(e) });
                }
              };
              x.onerror = function () {
                resolve({ ok: false, status: x.status, error: "xhr-error" });
              };
              x.onabort = function () {
                resolve({ ok: false, status: x.status, error: "xhr-abort" });
              };
              x.send();
            });
            res.url = item.url;
            results.push(res);
          } catch (error) {
            results.push({ url: item.url, ok: false, error: String(error) });
          }
        }
        return { ok: true, resources: results };
      })();
    }

    function fetchWithHarvest(spec) {
      var s = spec || {};
      init(s.profile);
      var body;
      if (s.body && s.body.kind === "form") {
        body = new w.FormData();
        var entries = s.body.entries || [];
        for (var i = 0; i < entries.length; i++)
          body.append(entries[i][0], entries[i][1]);
      } else if (s.body && s.body.kind === "text") {
        body = s.body.text;
      }
      return w
        .fetch(s.url, {
          method: s.method || "GET",
          headers: s.headers || {},
          body: body,
          credentials: "include"
        })
        .then(function (res) {
          var headers = {};
          try {
            res.headers.forEach(function (value, key) {
              headers[key] = value;
            });
          } catch (e) {
            // Ignore header failures.
          }
          var harvest = sessionConfig().harvestHeaders || [];
          for (var h = 0; h < harvest.length; h++) {
            var item = harvest[h] || {};
            var value = readPath(w, item.global);
            if (typeof value === "string" && value)
              headers[item.header] = value;
          }
          if (s.responseType === "arraybuffer") {
            return res.arrayBuffer().then(function (buffer) {
              var bytes = new Uint8Array(buffer);
              var binary = "";
              var chunkSize = 0x8000;
              for (var j = 0; j < bytes.length; j += chunkSize)
                binary += String.fromCharCode.apply(
                  null,
                  bytes.subarray(j, j + chunkSize)
                );
              return {
                status: res.status,
                url: res.url,
                headers: headers,
                data: w.btoa(binary)
              };
            });
          }
          return res.text().then(function (text) {
            return {
              status: res.status,
              url: res.url,
              headers: headers,
              data: text
            };
          });
        });
    }

    function includesAny(text, needles) {
      var lower = String(text || "").toLowerCase();
      var list = needles || [];
      for (var i = 0; i < list.length; i++) {
        if (lower.indexOf(String(list[i]).toLowerCase()) >= 0) return true;
      }
      return false;
    }

    function probeMarkers(spec) {
      init(spec);
      var markers = (state.profile && state.profile.markers) || {};
      var title = (doc && doc.title) || "";
      var body = "";
      try {
        body = (doc && doc.body && doc.body.innerText) || "";
      } catch (e) {
        // Ignore body read failures.
      }
      var challengeCfg = markers.challenge || {};
      var challenge =
        includesAny(title, challengeCfg.titleIncludes) ||
        includesAny(body, challengeCfg.bodyIncludes);
      if (!challenge && challengeCfg.selectors) {
        for (var i = 0; i < challengeCfg.selectors.length; i++) {
          try {
            if (doc && doc.querySelector && doc.querySelector(challengeCfg.selectors[i])) {
              challenge = true;
              break;
            }
          } catch (e) {
            // Ignore selector failures.
          }
        }
      }
      if (
        !challenge &&
        challengeCfg.emptyShell &&
        title === "" &&
        String(body).trim() === ""
      )
        challenge = true;
      var adblockCfg = markers.adblock || {};
      var adblock = includesAny(body, adblockCfg.bodyIncludes);
      return { challenge: challenge, adblock: adblock };
    }

    var agent = {
      init: init,
      readSession: readSession,
      capturePlaylist: capturePlaylist,
      fetchResources: fetchResources,
      fetchViaPageXhr: fetchViaPageXhr,
      fetchWithHarvest: fetchWithHarvest,
      probeMarkers: probeMarkers
    };
    try {
      w.__avsPageAgentInstance = agent;
      // Callers that create the agent for another window via the
      // factory look up __avsPageAgent on that window, so alias it.
      if (!w.__avsPageAgent) w.__avsPageAgent = agent;
    } catch (e) {
      // Ignore readonly window properties.
    }
    return agent;
  }

  try {
    root.__avsCreatePageAgent = createAgent;
    root.__avsPageAgent = createAgent(root);
  } catch (e) {
    // Ignore initialization failures on restricted pages.
  }
})(window);
