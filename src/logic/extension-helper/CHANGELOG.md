## [1.2.1](https://github.com/anime-vsub/extension-animevsub-helper/compare/v1.2.0...v1.2.1) (2026-12-21)


### Bug Fixes

* **capture:** collect _avsKwT clock and page XHR seg-keys ([8b571bc](https://github.com/anime-vsub/extension-animevsub-helper/commit/8b571bc657e9b80dc4c6afd951f84ce4b7e09f2a))

# [1.2.0](https://github.com/anime-vsub/extension-animevsub-helper/compare/v1.1.6...v1.2.0) (2026-12-17)


### Bug Fixes

* **capture:** sync agent without JWPlayer play nudge, mute player ([d7009e0](https://github.com/anime-vsub/extension-animevsub-helper/commit/d7009e0b31ccf1d50f8f8fdb08e53404dfdac7f4))
* **capture:** sync page agent alias for iframe windows ([211154a](https://github.com/anime-vsub/extension-animevsub-helper/commit/211154a5435db8f6505ee987e459dae4d33f99a1))


### Features

* **capture:** add live player session capture for playlist and seg-keys ([8a27bea](https://github.com/anime-vsub/extension-animevsub-helper/commit/8a27bea611ccbc08e7b7f23ef70a89e787057bb8))

## [1.1.6](https://github.com/anime-vsub/extension-animevsub-helper/compare/v1.1.5...v1.1.6) (2026-12-11)


### Bug Fixes

* **tab:** embed player in iframe for tab transport harvest ([904369e](https://github.com/anime-vsub/extension-animevsub-helper/commit/904369e3af8c5b55c66683ea9a5f7b7d88180c44))

## [1.1.5](https://github.com/anime-vsub/extension-animevsub-helper/compare/v1.1.4...v1.1.5) (2026-12-08)


### Bug Fixes

* **tab:** bound tab transport waits and auto-close anchor tabs ([c20d0eb](https://github.com/anime-vsub/extension-animevsub-helper/commit/c20d0eb39f0ff4f1a4926ab1423196320b6638fc))

## [1.1.4](https://github.com/anime-vsub/extension-animevsub-helper/compare/v1.1.3...v1.1.4) (2026-12-08)


### Bug Fixes

* **tab:** close orphaned anchor tabs after service worker restart ([1223552](https://github.com/anime-vsub/extension-animevsub-helper/commit/12235523ac2dd66ef49b24b0a7243b53a570aee0))

## [1.1.3](https://github.com/anime-vsub/extension-animevsub-helper/compare/v1.1.2...v1.1.3) (2026-12-08)


### Bug Fixes

* **build:** normalize rule installs to promises for the DTS build ([e0c0090](https://github.com/anime-vsub/extension-animevsub-helper/commit/e0c009099a4788719d8ed75b4696832faa2adf5a))
* **fetch:** tag adblocker-blocked background fetches ([b6e9890](https://github.com/anime-vsub/extension-animevsub-helper/commit/b6e98905eee6906f6a11a3e221294afec1e38eae))
* **rules:** serialize dynamic-rule installs and fix allowlist entry ([13089a8](https://github.com/anime-vsub/extension-animevsub-helper/commit/13089a878f5d2939fc1ebb9dffb330daebd1590c))
* **tab:** detect provider adblock warning in the player tab ([016d0d7](https://github.com/anime-vsub/extension-animevsub-helper/commit/016d0d7a928e3fc8a2491f33680a527a85b6be72))

## [1.1.2](https://github.com/anime-vsub/extension-animevsub-helper/compare/v1.1.1...v1.1.2) (2026-12-08)


### Bug Fixes

* **tab-request:** detect JS-gate shells and activate tab during challenge ([977d0fc](https://github.com/anime-vsub/extension-animevsub-helper/commit/977d0fc351e4ae444d2e0f7dd9de4e613e387a07))

## [1.1.1](https://github.com/anime-vsub/extension-animevsub-helper/compare/v1.1.0...v1.1.1) (2026-12-08)


### Bug Fixes

* allow skip npm release ([a0f5b7c](https://github.com/anime-vsub/extension-animevsub-helper/commit/a0f5b7cbfbfd988d1e9f97c9a65309e724a6f16d))

# [1.1.0](https://github.com/anime-vsub/extension-animevsub-helper/compare/v1.0.50...v1.1.0) (2026-12-08)


### Features

* **http:** handle Cloudflare challenges and JS gates via background tabs ([4e5062c](https://github.com/anime-vsub/extension-animevsub-helper/commit/4e5062c30c867b48a0c10f98331d382d9b92a462))
* **http:** pass player routes past Cloudflare, harvest pv/token ([8c0bafa](https://github.com/anime-vsub/extension-animevsub-helper/commit/8c0bafaafab4787fb7f91221b0957bf80798e7d7))
* **tab-request:** harvest _avsKw and widen media CORS rules ([c70983d](https://github.com/anime-vsub/extension-animevsub-helper/commit/c70983d14c8544562dff23298a9dcf8e663bc3f6))
