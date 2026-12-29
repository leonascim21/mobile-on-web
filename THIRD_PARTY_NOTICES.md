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

## Inter and Open Runde

Two fonts with the SIL Open Font License 1.1. A demo uses them where the browser can't use Apple's.

- `shell/fonts/inter.woff2` is made from [Inter](https://github.com/rsms/inter), Copyright 2020 The Inter Project Authors. The licence is in `shell/licences/inter.txt`.
- `shell/fonts/open-runde-*.woff2` are made from [Open Runde](https://github.com/lauridskern/open-runde), a rounded version of Inter, Copyright 2016 The Inter Project Authors. The licence is in `shell/licences/open-runde.txt`.

Both are changed: they have fewer characters, and another size and spacing. `scripts/fonts.py` in the repository does that.

## In a finished demo

A demo contains compiled parts of other projects. The build puts their licences in `site/NOTICES.txt`, which has to stay with the demo. `shell/licences` has some of them. Of Lucide and wasi-libc there is only the licence in this package, nothing of the projects themselves.
