## [1.12.1](https://github.com/anime-vsub/desktop-web/compare/v1.12.0...v1.12.1) (2026-12-21)

### Bug Fixes

* **player:** validate seg-keys and support v2 proof clock ([3eb7d72](https://github.com/anime-vsub/desktop-web/commit/3eb7d72a47d69dcfccd5c710ab161f85109e9972))

# [1.12.0](https://github.com/anime-vsub/desktop-web/compare/v1.11.3...v1.12.0) (2026-12-17)

### Bug Fixes

* **cards:** subscribe to q-menu show event directly ([f292088](https://github.com/anime-vsub/desktop-web/commit/f292088131ecd22273049b0f769e5eaf7e3fa47e))
* **dev:** exclude nested node_modules from windicss scan ([0329900](https://github.com/anime-vsub/desktop-web/commit/03299001b76b003c2b0d79843b77afb9544860d2))
* **player:** capture playlist without playing JWPlayer ([40af811](https://github.com/anime-vsub/desktop-web/commit/40af81160e5d26fc6142461eb24fd874904dddd7))
* **player:** resolve seg-keys in live rendered player session ([3dd0e59](https://github.com/anime-vsub/desktop-web/commit/3dd0e5942724f173c7a8439fd7ab152bd7b42663))
* **test:** hoist import above the mock factory ([4d3dd8a](https://github.com/anime-vsub/desktop-web/commit/4d3dd8ada58572f8a22288b0ef27e01509ce463d))

### Features

* **cards:** add follow toggle to the hover preview ([e0f72f7](https://github.com/anime-vsub/desktop-web/commit/e0f72f73699b82b3daa6c7647ea590e34ff2007d))
* **ext:** require extension version from one constant ([3945635](https://github.com/anime-vsub/desktop-web/commit/3945635a285eb914cb8fd978e64b66f8953d3976))

## [1.11.3](https://github.com/anime-vsub/desktop-web/compare/v1.11.2...v1.11.3) (2026-12-11)


### Bug Fixes

* **player:** keep seg-key kw paired with its pv/token source ([fcee146](https://github.com/anime-vsub/desktop-web/commit/fcee1461038f229fe7fc21593b4f530e9628fe9f))
* **pwa:** bump avs-core to pv parser auto-close fix ([b67657a](https://github.com/anime-vsub/desktop-web/commit/b67657a32273f270914014cef045b6695739a3d4))

## [1.11.2](https://github.com/anime-vsub/desktop-web/compare/v1.11.1...v1.11.2) (2026-12-09)


### Bug Fixes

* **pwa:** version avs-core wasm by content hash ([3f2c38f](https://github.com/anime-vsub/desktop-web/commit/3f2c38fa3d666008eaac2f834990767e2d5a2ae2))

## [1.11.1](https://github.com/anime-vsub/desktop-web/compare/v1.11.0...v1.11.1) (2026-12-08)


### Bug Fixes

* **lint:** clear ESLint errors from guest progress changes ([0205b88](https://github.com/anime-vsub/desktop-web/commit/0205b88db87e1d09cf40b73ec4ee2b896b7a106a))

# [1.11.0](https://github.com/anime-vsub/desktop-web/compare/v1.10.5...v1.11.0) (2026-12-08)


### Bug Fixes

* **ext:** require AnimeVsub Helper v1.1.5 ([09e1044](https://github.com/anime-vsub/desktop-web/commit/09e1044f520a730001c38488d0091739811db9ad))


### Features

* **history:** persist guest watch progress in IndexedDB ([efa02d2](https://github.com/anime-vsub/desktop-web/commit/efa02d2b1c21b041c64bb286727025e3744eb84d))

## [1.10.5](https://github.com/anime-vsub/desktop-web/compare/v1.10.4...v1.10.5) (2026-12-08)


### Bug Fixes

* **pv:** bump avs-core for dom_query selector engine ([4f63de1](https://github.com/anime-vsub/desktop-web/commit/4f63de1761bc4a8c05f26a985f4bc8ca95b251a3))

## [1.10.4](https://github.com/anime-vsub/desktop-web/compare/v1.10.3...v1.10.4) (2026-12-08)


### Bug Fixes

* **pv:** bump avs-core for attribute substring selector support ([0b26428](https://github.com/anime-vsub/desktop-web/commit/0b2642868c57311d404c75371ff7e9bd5a56a193))

## [1.10.3](https://github.com/anime-vsub/desktop-web/compare/v1.10.2...v1.10.3) (2026-12-08)


### Bug Fixes

* **player:** harvest the seg-key kw lazily instead of on every play ([9d6af25](https://github.com/anime-vsub/desktop-web/commit/9d6af258397d196a9242fd1beeee03d60f6a8e55))

## [1.10.2](https://github.com/anime-vsub/desktop-web/compare/v1.10.1...v1.10.2) (2026-12-08)


### Bug Fixes

* **player:** deliver frags whole to the decrypter and harvest the authoritative seg-key kw ([c91032c](https://github.com/anime-vsub/desktop-web/commit/c91032c26a089033da4767924196c0f759011931))

## [1.10.1](https://github.com/anime-vsub/desktop-web/compare/v1.10.0...v1.10.1) (2026-12-08)


### Bug Fixes

* **ci:** don't run source tests on the release artifact branch ([25ce6bc](https://github.com/anime-vsub/desktop-web/commit/25ce6bc7c9c02bfa5dbac1bdf38aa23f922ced57))

# [1.10.0](https://github.com/anime-vsub/desktop-web/compare/v1.9.2...v1.10.0) (2026-12-08)


### Bug Fixes

* **player:** name the player origin in adblock guidance ([e7ea63c](https://github.com/anime-vsub/desktop-web/commit/e7ea63c61483f9d3c261d59d25c6a54225bc81c8))


### Features

* **player:** explain adblocker blocks instead of bare 403 ([6d595b6](https://github.com/anime-vsub/desktop-web/commit/6d595b6b6679aa30a46c58dd2be002f045a1610d))

## [1.9.2](https://github.com/anime-vsub/desktop-web/compare/v1.9.1...v1.9.2) (2026-12-08)


### Bug Fixes

* **lint:** ignore extension submodule and generated avs-core pkg ([9f1d289](https://github.com/anime-vsub/desktop-web/commit/9f1d2895873a7915c69dfbfb541e1297bd996b50))

## [1.9.1](https://github.com/anime-vsub/desktop-web/compare/v1.9.0...v1.9.1) (2026-12-08)


### Bug Fixes

* **auth:** always re-check login with the site on startup ([7515ba5](https://github.com/anime-vsub/desktop-web/commit/7515ba58848f63659ea20584b5cd41ba30ebf546))
* **deps:** consume client-ext-animevsub-helper from our extension repo ([468e4b7](https://github.com/anime-vsub/desktop-web/commit/468e4b738d3544ed54284cb859a2010713c76abd))

# [1.9.0](https://github.com/anime-vsub/desktop-web/compare/v1.8.0...v1.9.0) (2026-12-08)


### Features

* **player:** warm up clearance via player tab when playlist is edge-blocked ([317d4c0](https://github.com/anime-vsub/desktop-web/commit/317d4c059db22c32426d51882c5436c73aa2289b))

# [1.8.0](https://github.com/anime-vsub/desktop-web/compare/v1.7.14...v1.8.0) (2026-12-07)


### Bug Fixes

* accessing a new episode for the first time will say not found because the cache already exists ([fa176a3](https://github.com/anime-vsub/desktop-web/commit/fa176a3b06172a64f2decb0a2287f4e4b0d26498))
* after pause in `mediaSession` and back to tab -> auto play ([c1c82a2](https://github.com/anime-vsub/desktop-web/commit/c1c82a2b653bad07092e5cecc4ca0ecbebf54fc8))
* auto import `useQuasar` lost on fullscreen ([c37ef5a](https://github.com/anime-vsub/desktop-web/commit/c37ef5af40b526c14205412bd2dfc78ded033098))
* build failed in Windows ([7c3ba77](https://github.com/anime-vsub/desktop-web/commit/7c3ba771eee6e6a35a19823fcd44e588963dc566))
* can't detect network slow ([7fa1b2b](https://github.com/anime-vsub/desktop-web/commit/7fa1b2b3398dba11b1344c1beee2c3688b18fb31))
* can't set progress watch if change anime ([053c7c3](https://github.com/anime-vsub/desktop-web/commit/053c7c35742748ab7d2330ed07a51627e28dd780))
* comment main not reactive ([65cb375](https://github.com/anime-vsub/desktop-web/commit/65cb37594c5839c19ad0488e8c30d9c09d195004))
* confused player shortcuts with `ctrlKey` and `altKey` ([c17874b](https://github.com/anime-vsub/desktop-web/commit/c17874bf1e07e8cce93d6287bb59f2a8468e8669))
* github ci fail ([ab609f4](https://github.com/anime-vsub/desktop-web/commit/ab609f4dcbba8a669ae2245f7310319c65800110))
* handle CSRF token requirement on login endpoint ([#170](https://github.com/anime-vsub/desktop-web/issues/170)) ([e16fc17](https://github.com/anime-vsub/desktop-web/commit/e16fc17a2fad89c3f1a1cca864e9375223959082))
* **host:** point HOST_CURL to animevietsub.zone ([68f149e](https://github.com/anime-vsub/desktop-web/commit/68f149e282cd3d16c977fa6b21f6e02a5c3d5a9c))
* https://github.com/anime-vsub/desktop-web/issues/142 ([f40fdfc](https://github.com/anime-vsub/desktop-web/commit/f40fdfc5e4771f94a95dea7dd003fd3e1557d501))
* idb save flag `__ONLINE__` ([f2dabde](https://github.com/anime-vsub/desktop-web/commit/f2dabdef0e4d8d42c615f472a3cf36380126853d))
* incorrect identification of cached data in the spa ([3890933](https://github.com/anime-vsub/desktop-web/commit/3890933f61d9f1cd7252814a23757be01d9589dc))
* leak memory ([01719a8](https://github.com/anime-vsub/desktop-web/commit/01719a8143dee1ffad230ceca928f26f927d4a0d))
* lint fail ([6f384e1](https://github.com/anime-vsub/desktop-web/commit/6f384e13c984ee05d40fdcb6dc7bdccebdaed02a))
* not reset mark online on change season ([5b1fdaa](https://github.com/anime-vsub/desktop-web/commit/5b1fdaa3fb29a307f742a49c9804101aae7caeed))
* not update idb ([03e7cf5](https://github.com/anime-vsub/desktop-web/commit/03e7cf507c17cfbec27ad727796628250244e107))
* offset point in player, two call fetch opend ([3c65b60](https://github.com/anime-vsub/desktop-web/commit/3c65b60ab493ed2117fc37a6cc82df5d06db7283))
* **parser:** update account info parser ([c9d98e1](https://github.com/anime-vsub/desktop-web/commit/c9d98e1f208ec358545a06af59f506a3c3aacb1e))
* parsing json fail ([c7c2560](https://github.com/anime-vsub/desktop-web/commit/c7c2560f7e3b728747a167b7b992e1f7c3d29424))
* patch mode can't login ([935865f](https://github.com/anime-vsub/desktop-web/commit/935865ff64be5a3bb21e268cb48e0b9587fad9ce))
* **player:** decrypt chunk-envelope playlists and fetch seg-keys via extension ([01481fe](https://github.com/anime-vsub/desktop-web/commit/01481fee9182ea71b155b51e64d87fb8c2bb7999))
* **player:** resolve wasm URL against origin; faster seg-key fetch ([ed31f65](https://github.com/anime-vsub/desktop-web/commit/ed31f65a4e9738333e83e495c6a4bf5f7097dfde))
* popup pauses even when the tab is inactive ([467f7cd](https://github.com/anime-vsub/desktop-web/commit/467f7cd11b235f54ee5ab766a3dd2fd19e61e9af))
* proxy not start on network slow ([f9dd1eb](https://github.com/anime-vsub/desktop-web/commit/f9dd1eb390f495c3e6e99979478e01bd220b06d6))
* release fail ([285ba44](https://github.com/anime-vsub/desktop-web/commit/285ba44e8389dedd543f071c9e5f174170878186))
* request realtime data play list not used ([ee51f9e](https://github.com/anime-vsub/desktop-web/commit/ee51f9e44d321f298effc516e87269d1ea4206e6))
* restore progress watch leak process ([8ad3047](https://github.com/anime-vsub/desktop-web/commit/8ad30473459eda25fc5b1a6c487a87333207b484))
* route not ready in boot `task-manager` ([1e2041b](https://github.com/anime-vsub/desktop-web/commit/1e2041b397b0639cdca40cd2f7816225460959ec))
* task manager can't start ([fa9e9d0](https://github.com/anime-vsub/desktop-web/commit/fa9e9d0e837a43a4659ea1f0e4280a8b3a8dfd13))
* test fail ([af8c6f2](https://github.com/anime-vsub/desktop-web/commit/af8c6f2980f686d624165a0ae9a2274caabbd388))
* title render by sw starts with `undefined` ([89f1b5c](https://github.com/anime-vsub/desktop-web/commit/89f1b5c5dbf2364c7fe9fb5513a82b809ef51181))
* turn off auto `components` ([0bd7cfc](https://github.com/anime-vsub/desktop-web/commit/0bd7cfc858b943a3a9160b582f47a8e1673beb4e))
* typo ([1738279](https://github.com/anime-vsub/desktop-web/commit/17382795c4fccdc7ca8adb2ed72ab3fe3921034f))
* typo ([014ee7b](https://github.com/anime-vsub/desktop-web/commit/014ee7bd52978e22712df77125a009524e0c7fb1))
* update extension version requirement to v1.0.41 in NotExistsExtension ([86329cd](https://github.com/anime-vsub/desktop-web/commit/86329cd3a26e490034b2024096271e427df6eaf2))
* use pnpm 8 ci ([5f34ad6](https://github.com/anime-vsub/desktop-web/commit/5f34ad69e300d0cf0ede6849ea51c2ab77c54e8e))


### Features

* add auto skip `opening` and `ending` ([906c4c9](https://github.com/anime-vsub/desktop-web/commit/906c4c9770cc4dc1be50a05a748820ac070298f2))
* add CI/CD workflows for automation and implement HLS to MP4 conversion logic with login API endpoint ([0aad3e9](https://github.com/anime-vsub/desktop-web/commit/0aad3e90b37763efcdc5b0161827ff8828516a44))
* add detect slow network ([3ba12fd](https://github.com/anime-vsub/desktop-web/commit/3ba12fd38472d4feb7a04f3cfe11a5ec3dcbc8d1))
* add option show current on player ([0153abc](https://github.com/anime-vsub/desktop-web/commit/0153abc9a1f09cdb979df18981d22055dcf09ea8))
* **comments:** integrate custom comment API ([4743d83](https://github.com/anime-vsub/desktop-web/commit/4743d838f59699506078c4d271fc425a9f6f4a3e))
* convert pre-search to fetch API ([9b66206](https://github.com/anime-vsub/desktop-web/commit/9b6620683249979cc7957412cd991352802d93bf))
* de-crease size with pre-render list language ([d228b98](https://github.com/anime-vsub/desktop-web/commit/d228b981c330a19c9987c81207119474e227e308))
* **extension:** require AnimeVsub Helper v1.0.50 or newer ([f311a09](https://github.com/anime-vsub/desktop-web/commit/f311a09eafde142076ce71728acf9c75dd9a74f7))
* fix category not found ([205bb6e](https://github.com/anime-vsub/desktop-web/commit/205bb6e31605b66c93e82308fd4e1f97533cd201))
* fix firestore realtime not reactive ([4b4181b](https://github.com/anime-vsub/desktop-web/commit/4b4181b4884574cd07a06cdb82bc4f75afd2442c))
* **hls:** decrypt segments before fetching ([2c947cb](https://github.com/anime-vsub/desktop-web/commit/2c947cbceadf4e58c25297fe5e78554c28def31b))
* **host:** auto-detect the site domain from transform.json ([f65ea30](https://github.com/anime-vsub/desktop-web/commit/f65ea308457bc2239c224590f4d43e2fef504f09))
* implement custom BrtPlayer component, video playback page, and VDM store for enhanced media control ([a8dfdb6](https://github.com/anime-vsub/desktop-web/commit/a8dfdb63352fbdc7e4b016cb3c635bad6de3e216))
* implement main layout and browser-specific extension installation guide with helper logic and project configuration ([623b4cc](https://github.com/anime-vsub/desktop-web/commit/623b4cc880065f3ec6556f432c3d1718481cfe6a))
* lazy update current time ([3102414](https://github.com/anime-vsub/desktop-web/commit/3102414fb9324e58369f797bae499e0cdd3e454a))
* no hidden log error player ([01955b7](https://github.com/anime-vsub/desktop-web/commit/01955b799490a1fae0d17e6f637ca0e1429d6af8))
* not save history view if <5s ([29dda3f](https://github.com/anime-vsub/desktop-web/commit/29dda3faa512f145ede80543718f309856074acc))
* **player:** background transport first, no player tab needed ([3b05218](https://github.com/anime-vsub/desktop-web/commit/3b052180f552c69fa4daea5b5dfde05377842e82))
* **player:** cache decrypted playlist in IndexedDB for 60 days ([7f9d8f2](https://github.com/anime-vsub/desktop-web/commit/7f9d8f202f9cb9b8bef4fc8eed7431b03d6f2986))
* **player:** decrypt 1.35 playlists/segments and play in-page ([297105d](https://github.com/anime-vsub/desktop-web/commit/297105dec039481ad1d65189eace5485a790bffd))
* **player:** decrypt 1.35 via shared avs-core WASM (WasmX-obfuscated) ([5247872](https://github.com/anime-vsub/desktop-web/commit/524787259a277ab7a149e772ae3f10e3bdc5ce99))
* service worker use getMany ([ab68e0a](https://github.com/anime-vsub/desktop-web/commit/ab68e0ab9f81112aa2cff87490ae824c3426a5c1))
* support patch mode animevietsub ([db55b62](https://github.com/anime-vsub/desktop-web/commit/db55b62e644ae1bee62b3c86822499976073fd98))
* typo & lint ([953b4b8](https://github.com/anime-vsub/desktop-web/commit/953b4b86de90e6570282d88afc48688c358bae63))
* use `unplugin-auto-import` and `unplugin-vue-components` ([16392b3](https://github.com/anime-vsub/desktop-web/commit/16392b3f0e384231cbb2ef6dd41fc7d5eae05237))
* use native api req player url ([5948215](https://github.com/anime-vsub/desktop-web/commit/5948215b01e40de3457a840177b73e016794ad04))
* use proxy if network to google slow ([f4b70a0](https://github.com/anime-vsub/desktop-web/commit/f4b70a018548115478ff5e4d0e078ac88b9d5418))
* wrong ep restore ([3905896](https://github.com/anime-vsub/desktop-web/commit/3905896816135c24929239189c56d9a91b820cb1))
