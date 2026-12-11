# Extension AnimeVsub Helper

[![GitHub license](https://img.shields.io/github/license/anime-vsub/extension-animevsub-helper)](https://github.com/anime-vsub/extension-animevsub-helper/blob/main/LICENSE) 
![Release](https://img.shields.io/github/package-json/v/anime-vsub/extension-animevsub-helper?color=b)

> [!IMPORTANT]
> 
> Extension is helper for animevsub [dekstop website](https://github.com/anime-vsub/desktop-web).
> *The web version of the app won't work without this extension*

Although this extension is called `AnimeVsub Helper` it can provide complete API cors for any website.


## Install

| <a href="./install-on-chrome.md"><img src="./logos/chrome.svg" width="42px" /><br /><span>Chrome</span></a> | <a href="https://microsoftedge.microsoft.com/addons/detail/endghpbficnpbadbdalhbpecpgdcojig"><img src="./logos/edge.svg" width="42px" /><br /><span>Edge</span></a> | <a href="https://addons.mozilla.org/vi/firefox/addon/animevsub-helper/"><img src="./logos/firefox.svg" width="42px" /><br /><span>Firefox</span></a> | <a href="https://addons.mozilla.org/vi/android/addon/animevsub-helper/"><img src="./logos/firefox.svg" width="42px" /><br /><span>Firefox Android</span></a> | <a href="./install-on-chrome.md"><img src="./logos/brave.svg" width="42px" /><br /><span>Brave</span></a> | <a href="./install-on-chrome.md"><img src="./logos/opera.svg" width="42px" /><br /><span>Opera</span></a> |
| ---- | ---- | ---- | ---- | ---- | ---- |

Install for
- [Desktop](./xtension-animevsub-helper/blob/main/install-on-chrome.md#desktop-install-extension-for-chromium-chrome-opera-brave-avas-) - Chrome, Edge, Vilvadi, Firefox...
- [Android](./install-on-chrome.md#mobile-install-extension-for-lemur-kiwi-flow-mises-yandex-optima-) - Lemur, Kiwi, Flow, Mies, Yandex, Optima...

### Why can't I see Chrome? Can i use this utility on Chrome (Chromium)?
- Yes, you can use this utility on Chrome. But I haven't uploaded it to Chrome Store so you need to [install this extension manually](./install-on-chrome.md)
- The main reason I don't upload this extension to `Chrome Store` is because Google charges `$5` when I want to sign up for an account to upload, and I don't want to
- If someone wants to upload this utility to the `Chrome Store` just do so you don't have to get permission from anyone. But then send a pull request that includes a link to the utility and your name to this repo to share it with everyone.

## Inject window.Http
> [!CAUTION]
> 
> Since stable version `1.0.1` utility will not inject code anymore use npm package [client-ext-animevsub-helper](https://npmjs.org/package/client-ext-animevsub-helper) replaceable

~~Here is the API that this extension embeds in websites~~

~~Use them by calling `window.Http.get` or `window.Http.post` in your website~~

## Cloudflare handling & tab fallback

When a background fetch hits a bot wall, the extension reacts by
classification (mirroring the Android app's WebView bypass detection):

- **Cloudflare challenge** (`cf-mitigated: challenge`, "Just a moment",
  `cf-challenge`/`ray-id` on an error status): the request is failed
  with a `CLOUDFLARE_CHALLENGE` error and the target page is opened in a
  new focused tab so the user can solve it manually.
- **Empty body / JavaScript gate** (empty 200 body, `<title></title>`
  shell, `_cf_chl_opt`): a background tab on the target origin is
  opened, waited on, and the request is retried from inside that page.
  If it is still blocked afterwards, the tab is focused and the
  request fails the same way.

For requests that can never work from the background, pass
`forceTab: true` in the request options to always send from a
background tab on the target origin, without any classification
condition:

```ts
await Http.get({ url: "https://example.com/api", forceTab: true })
```

## Development

This project uses [Bun](https://bun.sh) as the package manager. Install Bun
**1.4.4 or newer** first.

1. Install dependencies:
```bash
bun install
```
2. Next, for manifest v2 run `cd manifest-v2`. For manifest v3 run `cd manifest-v3`
3. Run:
```bash
bun run dev
```
4. New Terminal run:
```bash
bun run start:chromium # open chromium/chrome
bun run start:firefox # open firefox
```
