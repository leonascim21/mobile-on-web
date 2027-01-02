# Third-party notices

mobile-on-web has the MIT licence (see `LICENSE`), except for the parts below.

## swiftui-web

https://github.com/iamcgn/swiftui-web, Apache License 2.0. The full licence is in `patches/LICENSE` and the project's own notice in `patches/NOTICE`.

- `patches/swiftui-web.patch` contains parts of swiftui-web's source, together with the changes mobile-on-web makes to it. The patch says which files are changed and how. It has the same licence as swiftui-web.
- `src/generate/source.ts` follows the rules of swiftui-web's `scripts/ios-conditions.py`, and `src/generate/package.ts` uses patterns from its `Tools/Traits/traits.py`. Both were rewritten in TypeScript.

swiftui-web itself isn't in this package. `mobile-on-web setup` downloads it.

## Apple Lossless Audio Codec

https://github.com/macosforge/alac, Copyright Apple Inc., Apache License 2.0 (the same text as `patches/LICENSE`).

- `src/sound/alac.ts` is a decoder written in TypeScript from Apple's reference decoder.

## SQLite

https://sqlite.org, public domain.

- `shims/Expo/native/sqlite/wasm.js` is SQLite as WebAssembly, unchanged from [@sqlite.org/sqlite-wasm](https://github.com/sqlite/sqlite-wasm). `scripts/sqlite.mjs` writes it. The JavaScript around it is ours.

## noble

`shims/Expo/native/crypto/noble` has hashes, ciphers and elliptic curves of [noble-hashes](https://github.com/paulmillr/noble-hashes), [noble-ciphers](https://github.com/paulmillr/noble-ciphers) and [noble-curves](https://github.com/paulmillr/noble-curves), Copyright Paul Miller, Copyright Thomas Pornin, MIT licence. `scripts/crypto.mjs` packs them, otherwise unchanged. The code around them is ours. The licence is in `shell/licences/noble.txt`.

## Inter and Open Runde

Two fonts with the SIL Open Font License 1.1. A demo uses them where the browser can't use Apple's.

- `shell/fonts/inter.woff2` is made from [Inter](https://github.com/rsms/inter), Copyright 2020 The Inter Project Authors. The licence is in `shell/licences/inter.txt`.
- `shell/fonts/open-runde-*.woff2` are made from [Open Runde](https://github.com/lauridskern/open-runde), a rounded version of Inter, Copyright 2016 The Inter Project Authors. The licence is in `shell/licences/open-runde.txt`.

Both are changed: they have fewer characters, and another size and spacing. `scripts/fonts.py` in the repository does that.

## react-native-web

`shims/Expo/react-native/View.js` and `shims/Expo/react-native/Text.js` are made after the same parts of [react-native-web](https://github.com/necolas/react-native-web), Copyright Nicolas Gallagher, Copyright Meta Platforms, Inc. and affiliates, MIT licence. The licence is in `shell/licences/react-native-web.txt`.

## Lucide

`shims/Expo/symbols/table.json` has drawings of [Lucide](https://lucide.dev), ISC licence, which stand for SF Symbols in demos of Expo apps. `scripts/symbols.mjs` writes it. The licence is in `shell/licences/lucide.txt`.

## World Atlas

`shims/Expo/kit/map/land.json` has the coasts, borders and names of countries for drawn maps, made by `scripts/land.mjs` from [world-atlas](https://github.com/topojson/world-atlas), Copyright 2013-2019 Michael Bostock, ISC licence. The licence is in `shell/licences/world-atlas.txt`.

The data itself is [Natural Earth](https://www.naturalearthdata.com)'s, which is in the public domain.

## BlurHash and ThumbHash

`shims/Expo/kit/hashes.js` reads and writes the blurred pictures of [BlurHash](https://github.com/woltapp/blurhash), Copyright 2018 Wolt Enterprises, and [ThumbHash](https://github.com/evanw/thumbhash), Copyright 2023 Evan Wallace, and is made after their own code. Both have the MIT licence, which is in `shell/licences/hashes.txt`.

## DGCharts

`shims/Expo/modules/charts.js` and `shims/Expo/kit/chart-maths.js` draw charts as [DGCharts](https://github.com/ChartsOrg/Charts) does, by the same rules, written anew in JavaScript. Copyright 2016-2019 Daniel Cohen Gindi & Philipp Jahoda, Apache licence 2.0, which is in `shell/licences/dgcharts.txt`.

## In a finished demo

A demo contains compiled parts of other projects. The build puts their licences in `site/NOTICES.txt`, which has to stay with the demo. `shell/licences` has some of them. Of wasi-libc there is only the licence in this package, nothing of the project itself.
