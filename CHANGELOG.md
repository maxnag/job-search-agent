# Changelog

## [0.57.0](https://github.com/maxnag/job-search-agent/compare/v0.56.0...v0.57.0) (2026-12-26)


### Features

* **discovery:** go through the web searches in turn and search Workable ([#220](https://github.com/maxnag/job-search-agent/issues/220)) ([0e311ae](https://github.com/maxnag/job-search-agent/commit/0e311aeb2aeae36890d9051616a364bc0b5ab3b7))

## [0.56.0](https://github.com/maxnag/job-search-agent/compare/v0.55.0...v0.56.0) (2026-12-26)


### Features

* **discovery:** check the known boards every day without the web search ([#218](https://github.com/maxnag/job-search-agent/issues/218)) ([637c0c0](https://github.com/maxnag/job-search-agent/commit/637c0c0f7613f4c194bcd057c8bb3cc6e5701d6a))

## [0.55.0](https://github.com/maxnag/job-search-agent/compare/v0.54.2...v0.55.0) (2026-12-24)


### Features

* **web:** show only slow queries on the System page, after the charts ([#216](https://github.com/maxnag/job-search-agent/issues/216)) ([6d6ad7f](https://github.com/maxnag/job-search-agent/commit/6d6ad7fcfc776e032cabf87b207d6dcf62c31a3b))

## [0.54.2](https://github.com/maxnag/job-search-agent/compare/v0.54.1...v0.54.2) (2026-12-23)


### Bug Fixes

* **web:** build with log sending turned on ([#214](https://github.com/maxnag/job-search-agent/issues/214)) ([82e7315](https://github.com/maxnag/job-search-agent/commit/82e7315d27a6b94a3409c51197b3447e01285ade))

## [0.54.1](https://github.com/maxnag/job-search-agent/compare/v0.54.0...v0.54.1) (2026-12-23)


### Bug Fixes

* **web:** refuse requests under a foreign host ([#210](https://github.com/maxnag/job-search-agent/issues/210)) ([2d14b3c](https://github.com/maxnag/job-search-agent/commit/2d14b3cc1091ba7c1c255445d6445eec98164084))

## [0.54.0](https://github.com/maxnag/job-search-agent/compare/v0.53.1...v0.54.0) (2026-12-23)


### Features

* analyse a vacancy pasted into a browser extension ([#208](https://github.com/maxnag/job-search-agent/issues/208)) ([8adbdea](https://github.com/maxnag/job-search-agent/commit/8adbdeae0871263569117fdb366410f6d43a6f22))

## [0.53.1](https://github.com/maxnag/job-search-agent/compare/v0.53.0...v0.53.1) (2026-12-23)


### Bug Fixes

* **web:** remember the fold of each filter panel apart ([#205](https://github.com/maxnag/job-search-agent/issues/205)) ([3c7502f](https://github.com/maxnag/job-search-agent/commit/3c7502f07fc029dff1f896319cf9b494c8cbd739))

## [0.53.0](https://github.com/maxnag/job-search-agent/compare/v0.52.0...v0.53.0) (2026-12-22)


### Features

* **search:** follow a "Load more" link to the next page ([#203](https://github.com/maxnag/job-search-agent/issues/203)) ([a3c1e47](https://github.com/maxnag/job-search-agent/commit/a3c1e473f735175fd7f684bafc7f2e50a8e03a1d))

## [0.52.0](https://github.com/maxnag/job-search-agent/compare/v0.51.1...v0.52.0) (2026-12-22)


### Features

* **ats:** read Workable boards through their public API ([#201](https://github.com/maxnag/job-search-agent/issues/201)) ([a48c3f8](https://github.com/maxnag/job-search-agent/commit/a48c3f84ffb6118c1e6d073ceb333af83007f6ff))

## [0.51.1](https://github.com/maxnag/job-search-agent/compare/v0.51.0...v0.51.1) (2026-12-22)


### Bug Fixes

* **deps:** move cheerio to a patched parse5 ([#199](https://github.com/maxnag/job-search-agent/issues/199)) ([187ebb1](https://github.com/maxnag/job-search-agent/commit/187ebb1ce37455e8141d5611f2fd472de7bbe1b2))

## [0.51.0](https://github.com/maxnag/job-search-agent/compare/v0.50.0...v0.51.0) (2026-12-20)


### Features

* **health:** name the service that is down ([#194](https://github.com/maxnag/job-search-agent/issues/194)) ([d06c532](https://github.com/maxnag/job-search-agent/commit/d06c53236f4d88114ee203ced3821ea1fe6b9547))

## [0.50.0](https://github.com/maxnag/job-search-agent/compare/v0.49.0...v0.50.0) (2026-12-20)


### Features

* **metrics:** measure Postgres and Redis with the shared templates ([#192](https://github.com/maxnag/job-search-agent/issues/192)) ([7697be5](https://github.com/maxnag/job-search-agent/commit/7697be50d0ad82c6672b18239a3617230532dd5f))

## [0.49.0](https://github.com/maxnag/job-search-agent/compare/v0.48.0...v0.49.0) (2026-12-20)


### Features

* **metrics:** measure Docker with the shared collector and dashboard ([#189](https://github.com/maxnag/job-search-agent/issues/189)) ([8e7cca7](https://github.com/maxnag/job-search-agent/commit/8e7cca73387682dd3bf20fa642b8804f0dcfa554))

## [0.48.0](https://github.com/maxnag/job-search-agent/compare/v0.47.0...v0.48.0) (2026-12-20)


### Features

* **web:** add the page System ([#187](https://github.com/maxnag/job-search-agent/issues/187)) ([66c5074](https://github.com/maxnag/job-search-agent/commit/66c50744342f7cf92951bf2b3ecea7bd0dbda4b9))

## [0.47.0](https://github.com/maxnag/job-search-agent/compare/v0.46.0...v0.47.0) (2026-12-20)


### Features

* **metrics:** account every LLM call and measure the crawler and Docker ([#185](https://github.com/maxnag/job-search-agent/issues/185)) ([87fbba3](https://github.com/maxnag/job-search-agent/commit/87fbba3d37c45d3cf5e2ab17ea69fa6456bec307))

## [0.46.0](https://github.com/maxnag/job-search-agent/compare/v0.45.0...v0.46.0) (2026-12-20)


### Features

* **metrics:** send system metrics to Prometheus and show them in Grafana ([#183](https://github.com/maxnag/job-search-agent/issues/183)) ([e8c9571](https://github.com/maxnag/job-search-agent/commit/e8c9571633a6fed38ca3d7541d1c8abdaaeb07a8))

## [0.45.0](https://github.com/maxnag/job-search-agent/compare/v0.44.0...v0.45.0) (2026-12-19)


### Features

* **redis:** keep the queues safe and stop presses waiting for Redis ([#181](https://github.com/maxnag/job-search-agent/issues/181)) ([8f91809](https://github.com/maxnag/job-search-agent/commit/8f918095ae2801fc7d07580336568bd7f286c608))

## [0.44.0](https://github.com/maxnag/job-search-agent/compare/v0.43.3...v0.44.0) (2026-12-15)


### Features

* **web:** add a home page with charts of applications and vacancies ([#177](https://github.com/maxnag/job-search-agent/issues/177)) ([f46c377](https://github.com/maxnag/job-search-agent/commit/f46c377198a602520f836474038a1eddeaec54a7))

## [0.43.3](https://github.com/maxnag/job-search-agent/compare/v0.43.2...v0.43.3) (2026-12-15)


### Bug Fixes

* **search:** stop sending already read listing links to the LLM ([#175](https://github.com/maxnag/job-search-agent/issues/175)) ([022dbed](https://github.com/maxnag/job-search-agent/commit/022dbed05aa168ca15c591842719bc0f75a0ae4d))

## [0.43.2](https://github.com/maxnag/job-search-agent/compare/v0.43.1...v0.43.2) (2026-12-15)


### Bug Fixes

* **web:** put the summary next to the apply panel on a vacancy card ([#173](https://github.com/maxnag/job-search-agent/issues/173)) ([8d68fb3](https://github.com/maxnag/job-search-agent/commit/8d68fb32f22de68d9315b7e58f38149e6bdde9d1))

## [0.43.1](https://github.com/maxnag/job-search-agent/compare/v0.43.0...v0.43.1) (2026-12-15)


### Bug Fixes

* **job-mail:** take an e-mail from a known reply domain for a reply ([#171](https://github.com/maxnag/job-search-agent/issues/171)) ([032d616](https://github.com/maxnag/job-search-agent/commit/032d6163a00f586a2cefd5ff85be6b779e168daf))

## [0.43.0](https://github.com/maxnag/job-search-agent/compare/v0.42.3...v0.43.0) (2026-12-15)


### Features

* **applications:** tie an unmatched mail reply by the vacancy link ([#169](https://github.com/maxnag/job-search-agent/issues/169)) ([9eae17d](https://github.com/maxnag/job-search-agent/commit/9eae17dfbf70e2173e050f59329480e4091a9c6b))

## [0.42.3](https://github.com/maxnag/job-search-agent/compare/v0.42.2...v0.42.3) (2026-12-15)


### Bug Fixes

* **notify:** use schema column for current resume filter ([#167](https://github.com/maxnag/job-search-agent/issues/167)) ([3ec999e](https://github.com/maxnag/job-search-agent/commit/3ec999ed2bf0aec19eb23a5ad31bce27743d7d5f))

## [0.42.2](https://github.com/maxnag/job-search-agent/compare/v0.42.1...v0.42.2) (2026-12-13)


### Bug Fixes

* tag the logs of the launchd services as production ([#162](https://github.com/maxnag/job-search-agent/issues/162)) ([f455ac5](https://github.com/maxnag/job-search-agent/commit/f455ac501f5c210a98569ae4653d523bc19e2022))

## [0.42.1](https://github.com/maxnag/job-search-agent/compare/v0.42.0...v0.42.1) (2026-12-12)


### Bug Fixes

* stop the API at once and make mac:stop wait for it ([#160](https://github.com/maxnag/job-search-agent/issues/160)) ([82b51c2](https://github.com/maxnag/job-search-agent/commit/82b51c252a64612d6ee0eb8a4bedea983f62679f))

## [0.42.0](https://github.com/maxnag/job-search-agent/compare/v0.41.1...v0.42.0) (2026-12-12)


### Features

* **web:** mark the searched text in the lists of vacancies and companies ([#158](https://github.com/maxnag/job-search-agent/issues/158)) ([b2e4905](https://github.com/maxnag/job-search-agent/commit/b2e4905ef49b27d49b5e4917ff129ed935858ea3))

## [0.41.1](https://github.com/maxnag/job-search-agent/compare/v0.41.0...v0.41.1) (2026-12-12)


### Bug Fixes

* show the vacancies with no country in the default lists ([#156](https://github.com/maxnag/job-search-agent/issues/156)) ([63547cd](https://github.com/maxnag/job-search-agent/commit/63547cdad8078b860e2ba33e93c441ebe9d3108a))

## [0.41.0](https://github.com/maxnag/job-search-agent/compare/v0.40.1...v0.41.0) (2026-12-12)


### Features

* tell in Telegram when a paid API runs out of funds ([#154](https://github.com/maxnag/job-search-agent/issues/154)) ([fdc31e0](https://github.com/maxnag/job-search-agent/commit/fdc31e08b109378b940bc97156b322d539a17368))

## [0.40.1](https://github.com/maxnag/job-search-agent/compare/v0.40.0...v0.40.1) (2026-12-10)


### Bug Fixes

* **job-mail:** drop the greeting above the first card of a LinkedIn alert ([#151](https://github.com/maxnag/job-search-agent/issues/151)) ([997d362](https://github.com/maxnag/job-search-agent/commit/997d3629c48728bd98050ec013fcc10f1245f59b))

## [0.40.0](https://github.com/maxnag/job-search-agent/compare/v0.39.0...v0.40.0) (2026-12-10)


### Features

* **sources:** read vacancies from RSS and Atom feeds ([#149](https://github.com/maxnag/job-search-agent/issues/149)) ([3a1bca6](https://github.com/maxnag/job-search-agent/commit/3a1bca6ba0e500ea3fc6d2c775f50e5816df09b2))

## [0.39.0](https://github.com/maxnag/job-search-agent/compare/v0.38.1...v0.39.0) (2026-12-10)


### Features

* **logging:** move logs to the shared logging standard ([#147](https://github.com/maxnag/job-search-agent/issues/147)) ([510b95c](https://github.com/maxnag/job-search-agent/commit/510b95c92ad8791ee9bc9dbc8735f3d45b8646d5))

## [0.38.1](https://github.com/maxnag/job-search-agent/compare/v0.38.0...v0.38.1) (2026-12-09)


### Bug Fixes

* **job-mail:** take a company reply for a reply, not other mail ([#145](https://github.com/maxnag/job-search-agent/issues/145)) ([d5dbe1a](https://github.com/maxnag/job-search-agent/commit/d5dbe1af05d630eb538d7c1b86e6baf72db53a2d))

## [0.38.0](https://github.com/maxnag/job-search-agent/compare/v0.37.1...v0.38.0) (2026-12-09)


### Features

* **applications:** warn of an application to a similar position ([#143](https://github.com/maxnag/job-search-agent/issues/143)) ([7b05f48](https://github.com/maxnag/job-search-agent/commit/7b05f48030d9acedb040b3649df8172c71f0a130))

## [0.37.1](https://github.com/maxnag/job-search-agent/compare/v0.37.0...v0.37.1) (2026-12-09)


### Bug Fixes

* **web:** load a page and its API reads only on a click ([#141](https://github.com/maxnag/job-search-agent/issues/141)) ([e1b40db](https://github.com/maxnag/job-search-agent/commit/e1b40db67b19c46447a9d6ae542423e6310aab1b))

## [0.37.0](https://github.com/maxnag/job-search-agent/compare/v0.36.0...v0.37.0) (2026-12-09)


### Features

* **job-mail:** leave unmatched replies for the owner to tie in the web ([#139](https://github.com/maxnag/job-search-agent/issues/139)) ([b2256d7](https://github.com/maxnag/job-search-agent/commit/b2256d74d662c3d6711748a856767fb2b0c40d66))

## [0.36.0](https://github.com/maxnag/job-search-agent/compare/v0.35.1...v0.36.0) (2026-12-08)


### Features

* **queues:** rest the schedulers in quiet hours ([#137](https://github.com/maxnag/job-search-agent/issues/137)) ([c697784](https://github.com/maxnag/job-search-agent/commit/c697784ac2d86cc0f8fca6723d61f0bbcddbd942))

## [0.35.1](https://github.com/maxnag/job-search-agent/compare/v0.35.0...v0.35.1) (2026-12-08)


### Bug Fixes

* **notify:** send nothing about a vacancy the owner skipped last ([#135](https://github.com/maxnag/job-search-agent/issues/135)) ([d80de3a](https://github.com/maxnag/job-search-agent/commit/d80de3a884a09085eed5fb43fa0bdee6556741f0))

## [0.35.0](https://github.com/maxnag/job-search-agent/compare/v0.34.0...v0.35.0) (2026-12-08)


### Features

* **web:** show applications with a new reply as not opened ([#133](https://github.com/maxnag/job-search-agent/issues/133)) ([84ff766](https://github.com/maxnag/job-search-agent/commit/84ff766723a14f1499da51b869b81857ea527532))

## [0.34.0](https://github.com/maxnag/job-search-agent/compare/v0.33.0...v0.34.0) (2026-12-08)


### Features

* **web:** show the request id with every failed save ([#131](https://github.com/maxnag/job-search-agent/issues/131)) ([37a1749](https://github.com/maxnag/job-search-agent/commit/37a174991a64529ae03282d198370dd784eb927a))

## [0.33.0](https://github.com/maxnag/job-search-agent/compare/v0.32.0...v0.33.0) (2026-12-08)


### Features

* **grafana:** lay the log dashboard out from counts to one chain ([#129](https://github.com/maxnag/job-search-agent/issues/129)) ([4a9d053](https://github.com/maxnag/job-search-agent/commit/4a9d05370b09536cd2c364c459984e12e83d941f))

## [0.32.0](https://github.com/maxnag/job-search-agent/compare/v0.31.0...v0.32.0) (2026-12-08)


### Features

* **web:** start the request chain in the web and log it to Loki ([#127](https://github.com/maxnag/job-search-agent/issues/127)) ([9563d3b](https://github.com/maxnag/job-search-agent/commit/9563d3b9442c90188227526295c440942141e496))

## [0.31.0](https://github.com/maxnag/job-search-agent/compare/v0.30.0...v0.31.0) (2026-12-08)


### Features

* **api:** carry one request id through a chain of requests and jobs ([#125](https://github.com/maxnag/job-search-agent/issues/125)) ([9a1ba1f](https://github.com/maxnag/job-search-agent/commit/9a1ba1f7912a40cd380ccd9e73f0b4eaea6f1edd))

## [0.30.0](https://github.com/maxnag/job-search-agent/compare/v0.29.0...v0.30.0) (2026-12-08)


### Features

* **api:** tag every job log line with its queue, name and id ([#123](https://github.com/maxnag/job-search-agent/issues/123)) ([5838985](https://github.com/maxnag/job-search-agent/commit/58389855c8f063aa3a6c0303583d81a2e91f7c54))

## [0.29.0](https://github.com/maxnag/job-search-agent/compare/v0.28.3...v0.29.0) (2026-12-08)


### Features

* **api:** name log lines after the process that wrote them ([#121](https://github.com/maxnag/job-search-agent/issues/121)) ([f747ae8](https://github.com/maxnag/job-search-agent/commit/f747ae856bbe037c59c32a7ddea3f44c7446fcce))

## [0.28.3](https://github.com/maxnag/job-search-agent/compare/v0.28.2...v0.28.3) (2026-12-08)


### Bug Fixes

* **api:** keep Bull Board requests out of the logs ([#119](https://github.com/maxnag/job-search-agent/issues/119)) ([0c4da57](https://github.com/maxnag/job-search-agent/commit/0c4da57d4bf0e6222b29d0ac5401b7e12a9a7e29))

## [0.28.2](https://github.com/maxnag/job-search-agent/compare/v0.28.1...v0.28.2) (2026-12-07)


### Refactoring

* **web:** share the plumbing of the paged lists ([#117](https://github.com/maxnag/job-search-agent/issues/117)) ([d816c0a](https://github.com/maxnag/job-search-agent/commit/d816c0a2791c41b40b529b0b7b7dae39d939dc11))

## [0.28.1](https://github.com/maxnag/job-search-agent/compare/v0.28.0...v0.28.1) (2026-12-07)


### Bug Fixes

* **web:** drop the Show closed switch from the vacancy filters ([#115](https://github.com/maxnag/job-search-agent/issues/115)) ([a0b5d9e](https://github.com/maxnag/job-search-agent/commit/a0b5d9ea3caecc3b0213636e33b0cea79835721e))

## [0.28.0](https://github.com/maxnag/job-search-agent/compare/v0.27.1...v0.28.0) (2026-12-07)


### Features

* **web:** show Interested / Skip in every row of the vacancy list ([#113](https://github.com/maxnag/job-search-agent/issues/113)) ([73788b8](https://github.com/maxnag/job-search-agent/commit/73788b8ab5a6399b6c5feccaa11f363c932970ca))

## [0.27.1](https://github.com/maxnag/job-search-agent/compare/v0.27.0...v0.27.1) (2026-12-07)


### Bug Fixes

* **web:** open a company whose name has several words ([#111](https://github.com/maxnag/job-search-agent/issues/111)) ([0278e9f](https://github.com/maxnag/job-search-agent/commit/0278e9f66c507233f1445142ad7071b0f39b98b7))

## [0.27.0](https://github.com/maxnag/job-search-agent/compare/v0.26.2...v0.27.0) (2026-12-07)


### Features

* **web:** show versions and uptime in the tooltip of the API badge ([#109](https://github.com/maxnag/job-search-agent/issues/109)) ([949d262](https://github.com/maxnag/job-search-agent/commit/949d262bf4de0944f40779bc181acab2894f44c1))

## [0.26.2](https://github.com/maxnag/job-search-agent/compare/v0.26.1...v0.26.2) (2026-12-07)


### Bug Fixes

* **notify:** show what the owner already did in every vacancy message ([#106](https://github.com/maxnag/job-search-agent/issues/106)) ([28000c8](https://github.com/maxnag/job-search-agent/commit/28000c8eb225268dc583b0d430d859ae333420fd))

## [0.26.1](https://github.com/maxnag/job-search-agent/compare/v0.26.0...v0.26.1) (2026-12-07)


### Bug Fixes

* **web:** check the chosen stages in the stage filter ([#104](https://github.com/maxnag/job-search-agent/issues/104)) ([6892d90](https://github.com/maxnag/job-search-agent/commit/6892d90f93edda48e62f8a957edfa0bbea030ab1))

## [0.26.0](https://github.com/maxnag/job-search-agent/compare/v0.25.0...v0.26.0) (2026-12-07)


### Features

* put the vacancy id in Telegram and find a vacancy by it ([#102](https://github.com/maxnag/job-search-agent/issues/102)) ([9d62c8a](https://github.com/maxnag/job-search-agent/commit/9d62c8ad727b9511c22e0e265b06af751f1bd43b))

## [0.25.0](https://github.com/maxnag/job-search-agent/compare/v0.24.0...v0.25.0) (2026-12-07)


### Features

* **web:** show a company page in the countries of the search by default ([#100](https://github.com/maxnag/job-search-agent/issues/100)) ([9fa3b7d](https://github.com/maxnag/job-search-agent/commit/9fa3b7d64e79e1b59d6574a0f223891c9e952434))

## [0.24.0](https://github.com/maxnag/job-search-agent/compare/v0.23.0...v0.24.0) (2026-12-07)


### Features

* **web:** refresh open pages when their data changes ([#98](https://github.com/maxnag/job-search-agent/issues/98)) ([ea33416](https://github.com/maxnag/job-search-agent/commit/ea33416d4cc17a01eeed884bc97e92c1b414275d))

## [0.23.0](https://github.com/maxnag/job-search-agent/compare/v0.22.0...v0.23.0) (2026-12-06)


### Features

* **web:** add Interested / Skip buttons to rows of a no-fit list ([#95](https://github.com/maxnag/job-search-agent/issues/95)) ([712f518](https://github.com/maxnag/job-search-agent/commit/712f518b8047c176de931af341af3a8cfaed3a29))

## [0.22.0](https://github.com/maxnag/job-search-agent/compare/v0.21.0...v0.22.0) (2026-12-05)


### Features

* **web:** remember list filters, theme and filter panel in Redis ([#93](https://github.com/maxnag/job-search-agent/issues/93)) ([3190227](https://github.com/maxnag/job-search-agent/commit/3190227ecafbc28b244065a7d0a213ac3b815ca8))

## [0.21.0](https://github.com/maxnag/job-search-agent/compare/v0.20.1...v0.21.0) (2026-12-05)


### Features

* **job-mail:** send LinkedIn vacancies as cards without a description ([#91](https://github.com/maxnag/job-search-agent/issues/91)) ([105830a](https://github.com/maxnag/job-search-agent/commit/105830a3e5e7aad805d11fcdd7ce5363a5702bc5))

## [0.20.1](https://github.com/maxnag/job-search-agent/compare/v0.20.0...v0.20.1) (2026-12-05)


### Bug Fixes

* **ats:** read boards of every region of a system ([#89](https://github.com/maxnag/job-search-agent/issues/89)) ([c09b77e](https://github.com/maxnag/job-search-agent/commit/c09b77e3c8c22d2e089109e92c7db1f00bc44dbf))

## [0.20.0](https://github.com/maxnag/job-search-agent/compare/v0.19.2...v0.20.0) (2026-12-05)


### Features

* **job-mail:** read replies to applications and archive handled e-mails ([#87](https://github.com/maxnag/job-search-agent/issues/87)) ([9721301](https://github.com/maxnag/job-search-agent/commit/9721301197d0b5c6643af91699ae81522f15e8fe))

## [0.19.2](https://github.com/maxnag/job-search-agent/compare/v0.19.1...v0.19.2) (2026-12-05)


### Bug Fixes

* **queues:** keep only the message of a coded job error in production ([#83](https://github.com/maxnag/job-search-agent/issues/83)) ([c0bfb39](https://github.com/maxnag/job-search-agent/commit/c0bfb39eea5c8dfcccd2d34a04819f5fae48575a))

## [0.19.1](https://github.com/maxnag/job-search-agent/compare/v0.19.0...v0.19.1) (2026-12-05)


### Bug Fixes

* **extraction:** read career-page vacancy links from their board or a browser ([#81](https://github.com/maxnag/job-search-agent/issues/81)) ([3a8f4c3](https://github.com/maxnag/job-search-agent/commit/3a8f4c3d1ffa3a9d083db5c2b132ee75e41f989f))

## [0.19.0](https://github.com/maxnag/job-search-agent/compare/v0.18.0...v0.19.0) (2026-12-05)


### Features

* **web:** fold the menu of a computer into a strip of icons ([#79](https://github.com/maxnag/job-search-agent/issues/79)) ([2d1aae7](https://github.com/maxnag/job-search-agent/commit/2d1aae754dccd4c11975fd338bb0b85318a5339f))

## [0.18.0](https://github.com/maxnag/job-search-agent/compare/v0.17.0...v0.18.0) (2026-12-03)


### Features

* switch sources on and off in the web ([#77](https://github.com/maxnag/job-search-agent/issues/77)) ([390088b](https://github.com/maxnag/job-search-agent/commit/390088bbb672537fb89547fb47369d0436ee4ec0))

## [0.17.0](https://github.com/maxnag/job-search-agent/compare/v0.16.0...v0.17.0) (2026-12-03)


### Features

* add sources and switch them on or off through MCP ([#75](https://github.com/maxnag/job-search-agent/issues/75)) ([775b25e](https://github.com/maxnag/job-search-agent/commit/775b25ed521fb1161e40dacd55bf59bef70c17a0))

## [0.16.0](https://github.com/maxnag/job-search-agent/compare/v0.15.5...v0.16.0) (2026-12-03)


### Features

* mark opened records and show ids in the lists ([#72](https://github.com/maxnag/job-search-agent/issues/72)) ([979dea3](https://github.com/maxnag/job-search-agent/commit/979dea3fd1e54c3e35c2c7e7c9af802d2288ce81))

## [0.15.5](https://github.com/maxnag/job-search-agent/compare/v0.15.4...v0.15.5) (2026-12-01)


### Bug Fixes

* store the keys of vacancy_data in snake_case ([#65](https://github.com/maxnag/job-search-agent/issues/65)) ([41a87ec](https://github.com/maxnag/job-search-agent/commit/41a87ec2d7d82d88d786aadb0ef2139de149e4a1))

## [0.15.4](https://github.com/maxnag/job-search-agent/compare/v0.15.3...v0.15.4) (2026-12-01)


### Bug Fixes

* send snake_case names in the input and answers of MCP tools ([#63](https://github.com/maxnag/job-search-agent/issues/63)) ([d391b96](https://github.com/maxnag/job-search-agent/commit/d391b9664d3223dd35b7aa1b13c113cafe53c258))

## [0.15.3](https://github.com/maxnag/job-search-agent/compare/v0.15.2...v0.15.3) (2026-12-01)


### Bug Fixes

* send snake_case names in the data and results of queue jobs ([#61](https://github.com/maxnag/job-search-agent/issues/61)) ([ba53509](https://github.com/maxnag/job-search-agent/commit/ba53509b19c9b0f61aeb5f442319b40bdff52e64))

## [0.15.2](https://github.com/maxnag/job-search-agent/compare/v0.15.1...v0.15.2) (2026-12-01)


### Bug Fixes

* send snake_case names over HTTP between the web and the API ([#59](https://github.com/maxnag/job-search-agent/issues/59)) ([502e4bc](https://github.com/maxnag/job-search-agent/commit/502e4bc956f98af041b1570e197bd2c12df683f4))

## [0.15.1](https://github.com/maxnag/job-search-agent/compare/v0.15.0...v0.15.1) (2026-12-01)


### Bug Fixes

* **deps:** update cross-spawn to 7.1.2 for GHSA-ghv9-86vm-4v8m ([#54](https://github.com/maxnag/job-search-agent/issues/54)) ([00209cc](https://github.com/maxnag/job-search-agent/commit/00209cccb827093f9d7d6ee02126cb296edfe209))

## [0.15.0](https://github.com/maxnag/job-search-agent/compare/v0.14.0...v0.15.0) (2026-11-29)


### Features

* pick the fetch mode by code, close SIGTERM and DNS rebinding gaps, flowcharts ([#49](https://github.com/maxnag/job-search-agent/issues/49)) ([9a6ebac](https://github.com/maxnag/job-search-agent/commit/9a6ebac1a36b8c5ea65a23b341adfcb968c22af4))

## [0.14.0](https://github.com/maxnag/job-search-agent/compare/v0.13.2...v0.14.0) (2026-11-29)


### Features

* fill in ATS application forms from the web ([#47](https://github.com/maxnag/job-search-agent/issues/47)) ([26f5b34](https://github.com/maxnag/job-search-agent/commit/26f5b347d6c6ec2514e81de8d3306cf57c6e6bcb))

## [0.13.2](https://github.com/maxnag/job-search-agent/compare/v0.13.1...v0.13.2) (2026-11-29)


### Refactoring

* **web:** split the api client by section ([#45](https://github.com/maxnag/job-search-agent/issues/45)) ([fd2066a](https://github.com/maxnag/job-search-agent/commit/fd2066a7ddfe20e05d616d8129d4b9de65ab9472))

## [0.13.1](https://github.com/maxnag/job-search-agent/compare/v0.13.0...v0.13.1) (2026-11-29)


### Bug Fixes

* listing step reuses what the LLM already read ([#43](https://github.com/maxnag/job-search-agent/issues/43)) ([7859b7a](https://github.com/maxnag/job-search-agent/commit/7859b7a9a363a855212989bd9022340834037ec6))

## [0.13.0](https://github.com/maxnag/job-search-agent/compare/v0.12.0...v0.13.0) (2026-11-29)


### Features

* applications with status history, apply panel and resume contacts ([#41](https://github.com/maxnag/job-search-agent/issues/41)) ([9eb50bd](https://github.com/maxnag/job-search-agent/commit/9eb50bd58ea7933eead6834f38659660bf87e434))

## [0.12.0](https://github.com/maxnag/job-search-agent/compare/v0.11.1...v0.12.0) (2026-11-28)


### Features

* run the api and the web on the mac by command ([#39](https://github.com/maxnag/job-search-agent/issues/39)) ([9dbc351](https://github.com/maxnag/job-search-agent/commit/9dbc3511ee8748b1e23ef5be75e9b42da5f82d2a))

## [0.11.1](https://github.com/maxnag/job-search-agent/compare/v0.11.0...v0.11.1) (2026-11-28)


### Bug Fixes

* **api:** report truncated ollama answers as LLM_OUTPUT_TRUNCATED ([#37](https://github.com/maxnag/job-search-agent/issues/37)) ([f70454f](https://github.com/maxnag/job-search-agent/commit/f70454f87661c3120278a588b78f6f9a1016d08e))

## [0.11.0](https://github.com/maxnag/job-search-agent/compare/v0.10.0...v0.11.0) (2026-11-28)


### Features

* **web:** companies, sources and resumes in the web ui ([#35](https://github.com/maxnag/job-search-agent/issues/35)) ([df46349](https://github.com/maxnag/job-search-agent/commit/df463491dbd84f365922a6e9313f4d3d5350141e))

## [0.10.0](https://github.com/maxnag/job-search-agent/compare/v0.9.2...v0.10.0) (2026-11-27)


### Features

* **web:** vacancy list, card and actions with telegram sync ([#33](https://github.com/maxnag/job-search-agent/issues/33)) ([143a4d5](https://github.com/maxnag/job-search-agent/commit/143a4d5de0c13baa134e3090dff9ae03f91383b2))

## [0.9.2](https://github.com/maxnag/job-search-agent/compare/v0.9.1...v0.9.2) (2026-11-27)


### Bug Fixes

* **db:** seed ollama llm settings for every step  ([#31](https://github.com/maxnag/job-search-agent/issues/31)) ([82c27b6](https://github.com/maxnag/job-search-agent/commit/82c27b6a680cc7ec36d778cf073f876137739663))

## [0.9.1](https://github.com/maxnag/job-search-agent/compare/v0.9.0...v0.9.1) (2026-11-27)


### Bug Fixes

* **api:** ollama thinking and keep-alive from step params ([#29](https://github.com/maxnag/job-search-agent/issues/29)) ([be6192a](https://github.com/maxnag/job-search-agent/commit/be6192a74cfb0cf38d8e5f41c2ed0b51c4889d73))

## [0.9.0](https://github.com/maxnag/job-search-agent/compare/v0.8.0...v0.9.0) (2026-11-26)


### Features

* **web:** next.js web ui skeleton with mantine and two languages ([#27](https://github.com/maxnag/job-search-agent/issues/27)) ([fe02e16](https://github.com/maxnag/job-search-agent/commit/fe02e166a4d4d40713e882f00d4a3d67a0e5c201))

## [0.8.0](https://github.com/maxnag/job-search-agent/compare/v0.7.0...v0.8.0) (2026-11-26)


### Features

* **api:** jobs-db MCP server over stdio ([#22](https://github.com/maxnag/job-search-agent/issues/22)) ([462f763](https://github.com/maxnag/job-search-agent/commit/462f763fa2d58dd593750245724d22c7e9bb936c))


### Bug Fixes

* **api:** record a repeated vacancy action once ([#26](https://github.com/maxnag/job-search-agent/issues/26)) ([74da8c8](https://github.com/maxnag/job-search-agent/commit/74da8c865a1a5f5d6bda2c68f68fe79f751851ef))

## [0.7.0](https://github.com/maxnag/job-search-agent/compare/v0.6.0...v0.7.0) (2026-11-24)


### Features

* **api:** read job-alert e-mails over IMAP ([#20](https://github.com/maxnag/job-search-agent/issues/20)) ([ba593d9](https://github.com/maxnag/job-search-agent/commit/ba593d98ab4efa66000f56dc3d3d5ae7a366f000))

## [0.6.0](https://github.com/maxnag/job-search-agent/compare/v0.5.1...v0.6.0) (2026-11-24)


### Features

* **api:** follow numbered pagination of a listing  ([#18](https://github.com/maxnag/job-search-agent/issues/18)) ([12723be](https://github.com/maxnag/job-search-agent/commit/12723bee43e6c08dbd0ae80c9702054c8f59bb90))

## [0.5.1](https://github.com/maxnag/job-search-agent/compare/v0.5.0...v0.5.1) (2026-11-24)


### Bug Fixes

* **api:** an incomplete listing closes no vacancies ([#16](https://github.com/maxnag/job-search-agent/issues/16)) ([af8cd09](https://github.com/maxnag/job-search-agent/commit/af8cd09cd793feb175720917ddfa1f03c07d8bd9))

## [0.5.0](https://github.com/maxnag/job-search-agent/compare/v0.4.0...v0.5.0) (2026-11-24)


### Features

* **api:** command help, typo hints and report filters ([#14](https://github.com/maxnag/job-search-agent/issues/14)) ([c8b9850](https://github.com/maxnag/job-search-agent/commit/c8b98503da79cb8cbfd762d1ecd62d39a1d3c8ff))

## [0.4.0](https://github.com/maxnag/job-search-agent/compare/v0.3.0...v0.4.0) (2026-11-24)


### Features

* **api:** career pages on ATS boards and company discovery ([#12](https://github.com/maxnag/job-search-agent/issues/12)) ([32eae06](https://github.com/maxnag/job-search-agent/commit/32eae06957fd234e0c977f632212189faab03c95))

## [0.3.0](https://github.com/maxnag/job-search-agent/compare/v0.2.0...v0.3.0) (2026-11-23)


### Features

* vacancy digest from career pages ([#10](https://github.com/maxnag/job-search-agent/issues/10)) ([a1994e8](https://github.com/maxnag/job-search-agent/commit/a1994e884783b2398cc265f0d424247d616661b9))

## [0.2.0](https://github.com/maxnag/job-search-agent/compare/v0.1.1...v0.2.0) (2026-11-23)


### Features

* profile from a resume ([#8](https://github.com/maxnag/job-search-agent/issues/8)) ([e3c87e7](https://github.com/maxnag/job-search-agent/commit/e3c87e758ceab00c3daf313892f568166db4cd29))

## [0.1.1](https://github.com/maxnag/job-search-agent/compare/v0.1.0...v0.1.1) (2026-11-23)


### Bug Fixes

* **docker:** drop npm and yarn from the runtime image ([#4](https://github.com/maxnag/job-search-agent/issues/4)) ([a229a14](https://github.com/maxnag/job-search-agent/commit/a229a14ff400286dbbe3e25670cb78567553949a))

## 0.1.0 (2026-11-22)


### Features

* project scaffold — monorepo, docker, ci, versioning ([#1](https://github.com/maxnag/job-search-agent/issues/1)) ([b9408db](https://github.com/maxnag/job-search-agent/commit/b9408dbb1b013102552e4b86533423edef291d51))
