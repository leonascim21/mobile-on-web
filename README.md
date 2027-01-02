# mobile-on-web

Turn a native iOS, Expo or React Native project into a demo that runs in the browser.

The demo is your app's own code, not a copy someone wrote:

- **Native iOS:** your Swift code is compiled to WebAssembly with the official Swift compiler. Apple's frameworks are replaced by browser versions with the same names, from [swiftui-web](https://github.com/iamcgn/swiftui-web).
- **Expo:** your JavaScript or TypeScript code is built with your project's own version of Expo. It looks and behaves as it does on an iPhone, not like a website. See [Expo apps](#expo-apps).
- **React Native without Expo:** works in the same way, from version 0.73 on. See [React Native apps without Expo](#react-native-apps-without-expo).

The result is a folder of static files that you can put on a website, so people can try the app without installing it.

You don't need Xcode, a Mac or a simulator. Your project is only read, never changed.

## Quick start

You need macOS or Linux and Node 22 or newer. See [Requirements](#requirements) for the rest.

```sh
npx mobile-on-web setup              # once, and only for native apps: installs the Swift compiler and the browser frameworks
npx mobile-on-web inspect ./MyApp    # says what the app uses and what has no browser version
npx mobile-on-web build ./MyApp      # makes the demo in ./MyApp-web
npx mobile-on-web preview ./MyApp    # opens it at http://127.0.0.1:8080
```

`setup` says what it will install and asks first. Everything goes into `~/.mobile-on-web`.

`inspect` takes a moment and compiles nothing. It compares the names of frameworks and packages only, so a build can still find something missing.

An Expo or React Native app builds in about a minute. A native one takes a while. For the open-source app Gosma (99 Swift files) it took 10 to 16 minutes on 4 cores, and the app came to 22 MB of WebAssembly before compression, about 6.5 MB with Brotli. Use `--fast` while you are trying things out. It doesn't make the files small, so those of a native app are several times bigger. Don't publish a fast build.

## What you get

```
MyApp-web/
  site/         the demo: static files for any host
  embed.html    the code to put the demo in another page
  REPORT.md     size, whether it runs, and what isn't real
  preview.png   a picture of the first screen
```

After compiling, the build opens the demo once in Chrome and writes the outcome in `REPORT.md`. If Chrome isn't installed or doesn't start, this step is skipped and there is no `preview.png`. Only the first screen is checked. Try the others yourself.

If the demo crashes, stops responding or doesn't finish loading, the files are still written so you can look into it, but the command ends with an error code.

Building again replaces the whole output folder. If the folder has the project or files of your own in it, the build stops instead. A hidden file, `.mobile-on-web`, lists what the build wrote, so that the next one can tell.

## Put it on your site

Upload the `site` folder to any static host. All addresses in it are relative, so it can be in any folder. It has to come from a web server: opening `index.html` from your disk doesn't work.

- Turn on Brotli or gzip compression for `.wasm` and `.js` files if your host doesn't do it by itself.
- Some hosts limit the size of a single file. `REPORT.md` says how big the app is.
- Keep `site/NOTICES.txt`. It has the licences of what the demo is made of.

To embed it in another page, copy the code from `embed.html` and change the address:

```html
<iframe src="https://example.com/site/" title="MyApp"
  width="460" height="930" loading="lazy" allow="clipboard-write" style="border: 0"></iframe>
```

If you add the `sandbox` attribute to the frame, it needs `allow-scripts` and `allow-same-origin`.

The demo has a plain phone frame around it when the page is at least 450 pixels wide and 500 pixels high, with the screen size, status bar and home indicator of an iPhone 17 Pro. The app sees them as its safe area, as on an iPhone. On a smaller page, or with `?frame=0`, there is only the app, and it gets the whole page.

## Start on another screen

For an Expo or React Native app see [below](#expo-apps). If your native app reads launch arguments, you can use them to open a certain screen or load sample data. Pass them in the address with `?args=`:

```
https://example.com/site/?args=-screen%20settings
https://example.com/site/?frame=0&args=-screen%20settings
```

The app sees them as it would on a phone: in `CommandLine.arguments`, and `-key value` pairs also in `UserDefaults`.

```swift
if UserDefaults.standard.string(forKey: "screen") == "settings" { /* open settings */ }
```

`?args=` replaces the `arguments` from `mobile-on-web.json`. It is split at spaces, except inside `( )`, so any other value that has a space in it can only go in the file.

## Show another language

A demo shows your app's own texts: string catalogs, `.strings` and `.stringsdict` files, and those of your Swift packages. It opens in the language the visitor's browser prefers, if the app has it, or else in the app's own. To choose one, add `?lang=` to the address, or set `language` in `mobile-on-web.json`. The address wins.

```
https://example.com/site/?lang=de
```

`REPORT.md` lists the languages of the app. A language the app has saved itself (`AppleLanguages`), or the launch argument `-AppleLanguages (de)`, wins over both.

In Arabic, Hebrew and other right-to-left languages the screens are mirrored, in SwiftUI and in UIKit.

## Expo apps

Everything above works for Expo projects too, and they don't need `setup`. Demos work with Expo SDK 50 and later. Most was tested with 51, 54 and 58, with Expo Router and with React Navigation.

**What your code sees**

Your own code runs as on an iPhone: `Platform.OS` is `ios`, and a file that ends in `.ios.tsx` or `.native.tsx` is used instead of the plain one. Files that end in `.web.tsx` are left out if there is another. The packages you use run their versions for browsers. Where a package has none, or one that doesn't look like iOS, mobile-on-web has its own for the most used ones.

**Packages**

If your project has its `node_modules`, the build uses them and changes nothing in there. If not, it installs them in `~/.mobile-on-web`, in the versions of your lock file, with the npm, yarn, pnpm or bun it is for. Scripts that packages run when they are installed don't run, except for `patch-package`. `react-native-web` and `react-dom` are added for the demo if your project doesn't have them. For an app in a monorepo, it installs those of the whole workspace.

Your settings count as well: `app.json` or `app.config`, `metro.config`, `babel.config` and the `.env` files. They are code of yours that runs on your computer, as in any build with Expo.

**Another screen**

With Expo Router, or with links set up in React Navigation, add `?path=` to the address of the demo, or set `path` in `mobile-on-web.json`:

```
https://example.com/site/?path=/settings
```

**What is real, and what only looks like it**

`REPORT.md` names every package of your app that isn't what it is on a phone, and what happens instead. The most used ones:

| | In a demo |
| --- | --- |
| React Native's own views, alerts, lists, gestures, Reanimated, React Navigation, Expo Router, bottom sheets | Work and look as on an iPhone: with the iOS 26 look from SDK 54 on, and the one before it for older apps |
| Files, SQLite, MMKV, AsyncStorage, SecureStore | Work, and stay in the visitor's browser. Nothing is encrypted |
| Sound, films, speech, Lottie, Skia, SVG | Work. Sound and films from a server need it under [`live`](#live) |
| WebView | Shows the app's own pages. One from the internet needs a saved answer, or its host under [`live`](#live) |
| NativeWind, Uniwind, Unistyles, Tamagui, Paper, RNEUI, Gluestack | Work, with their iPhone styles |
| SF Symbols | Similar icons from [Lucide](https://lucide.dev). A name that has nothing like it shows a dashed square |
| `@expo/ui`, blur, Liquid Glass, pickers, menus | Drawn for the browser. A few rare modifiers of `@expo/ui` do nothing |
| Maps | Drawn. Coasts, countries and large cities are real, streets and small places are made up |
| Camera, photos, contacts, calendar, location, health, sensors | Made up. Visitors can also choose their own photos and files |
| Permissions, Face ID | Always given, and always recognises the visitor |
| Purchases, subscriptions, Stripe, ads | Made-up products and prices. Every purchase goes through and nothing is charged |
| Signing in with Apple or Google | Always succeeds, with a made-up person. Other services end as if the visitor cancelled |
| Supabase, Clerk, the Firebase JS SDK | Run, but nobody can sign in and no data loads unless their server is under [`live`](#live) |
| `@react-native-firebase` | Auth, Firestore, Storage and Functions fail with an error that says why. They can't be made live |
| Notifications | Only while the demo is open. None come from a server |
| Incoming calls, mail, messages, printing | Show sheets like those of an iPhone. Nothing is sent |
| WebRTC, LiveKit, Stream | A call connects only if its servers are under [`live`](#live). The camera films a drawn scene. Calls with Agora show their screens, and those with Daily can't be joined |
| PDF files, Rive, charts, maps of MapLibre and Mapbox | Work. Maps are drawn in the look of Apple's, whatever their style says |
| WatermelonDB, op-sqlite and other SQLite packages | Work, and stay in the visitor's browser. Realm has no version for browsers, so it stops the build |
| Cryptography, such as `react-native-quick-crypto` | Gives real results, but slower than on a phone |
| FFmpeg, ExecuTorch, TensorFlow Lite | Don't run. Your app gets an error that it can handle |
| Analytics, crash reports | Count and report nothing |
| Bluetooth, NFC, haptics, work in the background | Do nothing, as if no device were near |

**Good to know**

- The API routes of your app (`+api.ts`) aren't in the demo. Save their answers under [`requests`](#requests), or list their server under [`live`](#live).
- CSS files are left out, as on a phone, unless your app uses NativeWind or something like it.
- An app in Arabic or Hebrew is mirrored if it says so itself: in `app.json`, with its languages in Xcode if it is without Expo, or with `I18nManager.forceRTL`.
- `?lang=de` has the app see a phone that is set to that language, also for dates and numbers. `REPORT.md` doesn't say which languages an Expo app has.
- No keyboard is drawn. On a phone, the visitor's own one comes up. Words of the system, such as Back and Cancel, are always in English.
- React Native's `Share` shows an iPhone's share sheet, in which only Copy does something.
- Pictures that need request headers, and those that an Expo app names from the iOS asset catalog, don't load.
- Put the demo on a host with `https`. Without it, hashes (`expo-crypto`) fail and the clipboard may not work.
- HTML that your app gives to a WebView runs as part of the demo. Only list servers under [`live`](#live) that you trust.
- If a build with SDK 52 or 53 can't find `query-string`, run `npm install query-string@7.1.3` in your app. Newer versions of React Navigation no longer bring it along.

**When something is missing**

A package with native code and nothing for a browser stops the build, which says where you use it. Write a small replacement that exports what your app needs, and name it under `overrides`:

```json
{ "overrides": { "react-native-some-scanner": "demo/scanner.js" } }
```

**Secrets**

Expo puts every variable that starts with `EXPO_PUBLIC_` and that your code uses into the app. `inspect` and `build` name the ones that look like keys. In a demo on a website they are easier to find than in an app, so use a key made for the demo, or a saved answer under `requests`. Everything under `extra` in your settings is in the demo as well.

## React Native apps without Expo

These work from React Native 0.73 on, and need no `setup` either. All that is said about [Expo apps](#expo-apps) goes for them too, but what Expo takes from `app.json` comes from the Xcode project here. Apps made with 0.80 and later have the iOS 26 look, older ones the one before it. The build adds Expo's tools in its own folder, in the versions that go with the app's React Native. Your project isn't changed, and you don't have to add Expo to it.

Point mobile-on-web at the folder with `package.json`, not at its `ios` folder.

**What comes from the Xcode project**

- The name, version, icon, colours, fonts, languages and the way the screen turns. If there are several apps or schemes, choose one with `--target`, such as `--target Staging`.
- The file that starts the app, the name it registers and its first properties, as your `AppDelegate` or `SceneDelegate` names them. Properties that it works out while it runs are missing, and the build says so.
- The pictures and colours of the asset catalogs, also those for dark mode, and files that Xcode puts in the app. PDF and HEIC pictures aren't shown.

Your Babel and Metro settings count as well, such as those for Reanimated, NativeWind, SVG files or other names for folders. With `react-native-config`, what is in `.env` is in the demo, where anyone can read it.

**Your own native code**

Swift and Objective-C code in `ios` doesn't run in the demo. `inspect` and `REPORT.md` name each native module and view with its file and line. Their functions do nothing and their views are empty. To have one do something, write a replacement in JavaScript:

```json
{ "overrides": { "NativeModules.Printer": "demo/printer.js", "NativeViews.Chart": "demo/chart.js" } }
```

The file exports what the app would get, best as its default: an object with the functions of the module, or a component for the view. The names are the ones that `inspect` shows. A replacement of a whole file of the app, or of a package, goes there as well: see [`overrides`](#overrides).

**Navigation**

React Navigation works as in an Expo app, and so does `react-native-navigation` by Wix, in versions 7 and 8. With the one by Wix, your own animations between screens are shown as a fade or a slide, top tabs show only their first screen, and screens in native code are empty.

**Packages**

They can be installed with npm, Yarn, pnpm or Bun, also in a workspace and with Yarn Plug'n'Play. If they aren't installed, the build installs them in its own folder from your lock file. Most packages with native code that are common in these apps have a version made for demos. `REPORT.md` says what is only simulated in yours.

## Settings: `mobile-on-web.json`

This file is optional. Put it in the project folder, or anywhere else and pass it with `--config`.

```json
{
  "name": "My App",
  "arguments": ["-screen", "home"],
  "overrides": {
    "MyApp/Login/LoginService.swift": "demo/LoginService.swift",
    "MyApp/Debug/Experiments.swift": null
  },
  "requests": [
    { "url": "https://api.example.com/items", "file": "demo/items.json" },
    { "url": "https://api.example.com/items/*", "method": "DELETE", "status": 204, "file": "demo/empty.json" }
  ],
  "live": ["api.example.com"]
}
```

| Setting | What it does | Default |
|---|---|---|
| `name` | The name on the page and the loading screen | The app's display name in Xcode, or else the target's name. For an Expo app, its name in `app.json` |
| `target` | The app to build, if the project has more than one. For React Native without Expo, a scheme too. `--target` wins over it | The only app |
| `arguments` | Launch arguments, as a list. Only for native apps | None |
| `path` | The screen to open, such as `"/settings"`. Only for Expo and React Native apps | The first one |
| `language` | The language the demo starts in, such as `de`. In a native app it has to be one of the app's | The one the visitor's browser prefers, or else the app's own |
| `overrides` | App files to replace or leave out | None |
| `requests` | Saved answers for network requests | None |
| `live` | Servers the demo may really talk to | None |

Any other setting is an error, so a typo doesn't go unnoticed.

### `overrides`

Replaces a file of the app, or of one of its packages or pods, in the demo only. This is the way around a login, or code that can't run in a browser.

- On the left is the file's path from the project folder. For a package from the web it is the path that messages show, such as `_packages/snapkit/Sources/Constraint.swift`. For a pod it starts with the pod's name: `_packages/SnapKit/Sources/Constraint.swift`.
- On the right is your replacement, with its path from the folder `mobile-on-web.json` is in. `null` leaves the file out, which also works for code that isn't Swift, but not for pictures and other resources.
- In an Expo or React Native app the left side is either a file of the app or the name of a package, such as `"react-native-maps"`. Without Expo it can also be [native code of your own](#react-native-apps-without-expo).
- Only files that are part of the app can be replaced. You can't add new ones.
- Keep the replacements outside the folders Xcode compiles, or they end up in the app twice.

### `requests`

A demo has no internet connection unless you list servers under [`live`](#live). A request made with `URLSession`, `Data(contentsOf:)` or `AsyncImage`, or with `fetch`, `axios` or `<Image>` in an Expo or React Native app, gets a saved answer from this list, and so does a web page that a `WKWebView` opens. Everything else fails as if the phone were offline. The browser's console shows each request that had no answer, and `REPORT.md` lists those of the first screen.

| Field | What it does | Default |
|---|---|---|
| `url` | The full address, or only a path such as `/api/items` for an Expo app's own API routes. `*` stands for any text. Without a `?` in it, the query doesn't matter | Required |
| `file` | The file with the answer. Needed for every request, but not sent with status 204, 205 or 304 | Required |
| `method` | The HTTP method | `GET` |
| `status` | The HTTP status, from 200 to 599. Pictures don't use it | `200` |

The first match in the list is used. The content type comes from the file's extension.

A saved web page is closed in like the demo itself: its scripts run, but what it wants from other servers doesn't load. Save it as one file, with its pictures and styles inside.

### `live`

Servers the demo may really talk to. Without this setting it talks to nobody.

```json
"live": ["api.example.com", "*.example.org", "localhost:3000", { "host": "api.me.com", "cookies": true }]
```

- An entry is a host, with a port if it needs one, without `https://` and without a path. `*.example.org` stands for every name under `example.org`, but not for `example.org` itself. There is no way to allow every server. If a server sends the app on to another host, list that one too.
- Where anyone can get a name, such as `*.vercel.app` or `*.amazonaws.com`, a wildcard is refused. Name your own server there.
- The API routes of an Expo app (`+api.ts`) are on the server you gave `expo-router` as its `origin` in `app.json`. List that server here, or save their answers.
- Saved answers win over live servers. That can make a demo safer: a saved answer for `https://api.example.com/*` with the method `DELETE` and the status `403` means the app can't delete anything through the demo.
- A live server can give the demo data, pictures, sounds, videos and web pages, but never code.
- A web view can't show the site the demo itself is on. If a wildcard also stands for that site, list the host a web view needs by itself as well.
- Requests go over `https`, also where the app writes `http`. Only `localhost` can do without, and it only counts in a preview on the same computer.
- Cookies aren't sent with requests unless you set `"cookies": true`, and then they are the visitor's own for that server. Pictures, sounds, videos and WebSockets always go with the cookies the browser has.
- Add `?live=0` to the address to open a demo without its live servers. The check at the end of a build does that too, so it orders and deletes nothing. Use `mobile-on-web preview` to try the real thing.

**The server has to allow it.** A browser only lets a page read another server's answers if that server says so (CORS). It has to send `Access-Control-Allow-Origin` with the address the demo is on, such as `https://your-site`. This is not the address of a page that embeds the demo. To try it out, also allow `http://127.0.0.1:8080`. When a server refuses, the app sees "Could not connect to the server." and the browser's console says which headers are missing. If the server isn't yours, you can:

- use a saved answer, or
- put a small function on a server of your own that holds the key and asks the other service, and have the app call that, with `overrides`.

Don't use a public CORS proxy: whoever runs it sees every key and every answer.

**What visitors do is real.** Anyone who opens the demo can read what is in it and send what the app sends, also without the demo. Take keys and tokens out first. The build lists what looks like one, but can't find them all.

For maps, `"live": ["tile.openstreetmap.org"]` shows OpenStreetMap's tiles. Read its [tile usage policy](https://operations.osmfoundation.org/policies/tiles/) before you publish: it isn't meant for busy sites.

## Commands

| Command | Option | |
|---|---|---|
| `setup` | | Install the Swift compiler and the browser frameworks. Only needed for native apps |
| | `--yes`, `-y` | Don't ask first |
| `inspect [folder]` | | Say what an app uses and what has no browser version |
| | `--target <name>` | The app to look at, if the project has more than one. For React Native without Expo, a scheme too |
| | `--config <file>` | Settings, if not `mobile-on-web.json` in the project |
| | `--json` | Print the full report as JSON |
| `build [folder]` | | Make the demo, in `<folder>-web` next to the project |
| | `--out <folder>` | Put it somewhere else |
| | `--config <file>` | Settings, if not `mobile-on-web.json` in the project |
| | `--target <name>` | The app to build, if the project has more than one. For React Native without Expo, a scheme too |
| | `--fast` | Don't make it small, for trying things out |
| `preview [folder]` | | Open a demo on this computer. Takes the project or the demo's folder. If you built with `--out`, give it that folder |
| | `--port <number>` | 8080 unless you say otherwise |

The folder is the current one if you leave it out.

Two environment variables: `MOBILE_ON_WEB_HOME` is where `setup` and builds put their files, instead of `~/.mobile-on-web`. `CHROME_PATH` is the browser that checks the demo, if it isn't found by itself.

## When something isn't supported

The build stops if the app uses something with no browser version, and says where:

```
The app doesn't compile for the browser:
  MyApp/Home.swift:12:5
    value of type 'some View' has no member 'someModifier'
```

If you had a demo already, it stays as it was. You can then:

- replace the file with a simpler one under `overrides`,
- leave it out with `null`, if nothing else needs it,
- or put the code in your app behind `#if !os(WASI)`.

Some frameworks are simulated, because a browser can't do what they do. Your app finds what it would find on a phone without the hardware, the account or the permission, and shows what it shows there. `REPORT.md` lists what is simulated in your demo.

**No device is there**

- CoreBluetooth, NearbyInteraction, WiFiAware and ProximityReader are unsupported.
- GameController, ExternalAccessory, MultipeerConnectivity, CoreAudioKit and CarPlay never find or connect anything. DeviceDiscoveryUI shows what your app has for a phone without it.
- CoreMIDI works inside your app, but no instrument is connected.
- CoreNFC can't read tags, and CryptoTokenKit finds no smart cards. Making and reading NDEF messages and TLV records works.
- HomeKit has one home without accessories. Rooms, scenes and automations last until the page is closed.
- VisionKit has no document camera, data scanner or Live Text.

**There is no account, or access is declined**

- MessageUI has no mail account and can't send messages. Social has no accounts either.
- MusicKit and AddressBook: access is declined. ShazamKit recognizes no song.
- AppTrackingTransparency declines tracking, the identifier of AdSupport is all zeros, and AdServices has no token.
- PassKit has no cards and takes no payments. The payment sheet closes without paying.
- GroupActivities: SharePlay is never available.
- DeviceCheck, AutomaticAssessmentConfiguration and ImagePlayground aren't available.

**It seems to work, but nothing happens outside the app**

- CallKit makes calls without the system's call screen. An incoming call is answered by itself after five seconds.
- NetworkExtension can save a VPN and switch it on, but nothing goes through it. Joining a Wi-Fi network is declined. `NWEndpoint` is always the enum of the Network framework, also in a file that imports only NetworkExtension, where an iPhone has an older class of that name.
- With the Screen Time frameworks (FamilyControls, ManagedSettings and DeviceActivity), asking for access succeeds, the picker offers made-up apps, and nothing is blocked.
- AlarmKit alarms can be set, paused and stopped, but none rings.
- ExposureNotification can be switched on, but finds no exposures.
- ClassKit, FileProvider and FileProviderUI keep what your app adds until the page is closed, and no other app gets it.
- JournalingSuggestions opens its picker without suggestions.

**Nothing arrives, or nothing is found**

- PushKit, MetricKit and SafetyKit report nothing, and AppClip has no App Clip code that opened the app.
- SoundAnalysis, SensitiveContentAnalysis and IdentityLookup find and filter nothing.
- DataDetection finds links, email addresses, phone numbers, amounts of money, measurements and dates, but no postal addresses, flights or parcels.
- MediaToolbox: audio taps get no sound.

**It can't be done in a page**

- CoreML loads no models. See [Core ML](#known-limits) below.
- ReplayKit doesn't record the screen, and VideoToolbox doesn't encode or decode video.
- MetalPerformanceShaders finds no Metal device.
- CFNetwork: looking up a host fails. HTTP messages work.
- MarketplaceKit can't install other apps.
- What an app shows outside of its own screens isn't there: stickers and extensions of Messages, old Today widgets (NotificationCenter), notification screens of your own (UserNotificationsUI) and the camera on the Lock Screen (LockedCameraCapture).
- The settings of Accessibility are those of a phone where nothing was changed. Announcements reach the visitor's screen reader.
- IOSurface and ColorSync only know what your app itself makes.

An API can also exist but behave differently from Apple's. The build can't notice that, so go through the demo before you publish it.

## Requirements

- **System:** macOS, Ubuntu 22.04, Ubuntu 24.04 or Debian 12, and Linux systems made from those Ubuntu versions. On Windows, use WSL. So far it has only been tried on Ubuntu 24.04 with an x64 processor.
- **Node:** 22 or newer.
- **Tools:** `curl`, `tar`, `git` and `python3`. On Linux the Swift compiler also needs [some system libraries](https://www.swift.org/install/linux).
- **For Expo and React Native apps** only Node is needed, and the package manager your project uses.
- **Chrome, Chromium or Edge:** optional, to check the finished demo.
- **Disk:** about 4 GB after `setup`, and more while it installs. Each native app adds about 1 to 2.5 GB of build files in `~/.mobile-on-web/builds`. An Expo or React Native app adds less than 100 MB, or about 400 MB if the build has to install its packages.
- **Internet:** `setup` downloads about 1.2 GB. The first build of an app also downloads the Swift packages and pods it uses, and a few packages that every demo needs.

After an update of mobile-on-web, `setup` removes the older browser frameworks it installed. To free more space, delete `~/.mobile-on-web/builds`. The next build then starts from the beginning. To remove everything, delete `~/.mobile-on-web`. Only the Swift compiler's own cache stays, in `~/.cache` on Linux, which other Swift projects use too.

## Known limits

These are about native apps, except for the browsers and the size of a demo. For others, see [Expo apps](#expo-apps) and [React Native apps without Expo](#react-native-apps-without-expo).

**What a demo looks like**

- A text that isn't translated shows its default text or its key, as on an iPhone. Words and dates that come from the system, such as Edit, Done and Cancel, stay in English.
- In a right-to-left language, the cursor in a text field can be in the wrong place, and the `contentOffset` of a UIKit collection that scrolls sideways counts from the left.
- Code that a tool such as SwiftGen or R.swift writes during the build is missing if it isn't in the project folder. The names Xcode 26 makes for string catalogs are there.
- Icons come from [Lucide](https://lucide.dev) and are similar to SF Symbols, not the same. Apple's fonts can't be shipped either, and Apple's font files in a project are left out. Where the visitor's browser can't use Apple's own, text has a similar font: [Inter](https://rsms.me/inter/), or [Open Runde](https://github.com/lauridskern/open-runde) for the rounded design. Its letters are about as wide as on an iPhone, but a line can still break at another word.
- These two fonts only have Latin letters. Other alphabets use a font of the visitor's device. The rounded one has four weights, from regular to bold, so lighter or heavier text gets the nearest.
- PDF images in asset catalogs only work when you build on macOS. On Linux they are left out, and `REPORT.md` names them. PNG, JPEG and SVG work on both.

**Sheets and menus**

- Sheets can be dragged to another size or away, and those that UIKit code presents only away. They open and close without the slide, and a tap beside one from SwiftUI doesn't close it.
- Menus open when the visitor holds a table row, a collection cell or a view with `.contextMenu`, with a finger or the mouse button, or right-clicks it. They open without the iPhone's lift and blur, and SwiftUI's `preview` isn't shown.
- A row of a UIKit list that has both a menu and a drag delegate opens the menu, and can't be dragged after a hold.

**What a browser can't do**

- There is no vibration, and no widgets, push notifications or work in the background. A notification that the app schedules itself comes only while the demo is open and if the visitor's browser allows it, and a repeating one comes once.
- Browsers don't play sound or video with sound before the visitor touches the page. What the app starts earlier begins at the first touch.
- A `WKWebView` shows web pages that are part of the app. Pages from the internet stay empty unless they have a saved answer, or their host is under `live` and the site allows being shown in a frame. `takeSnapshot` fails.
- In the app's own web pages there is no WebRTC, and no shared or service workers from files. `window.open` only opens other sites.
- A web page of the app with a security policy of its own has to allow `blob:` for its workers (`worker-src blob:`).
- With live servers, a WebSocket sends no headers such as `Authorization`, uploads show no progress, and the app isn't asked about redirects or certificates. `Data(contentsOf:)` with a web address stops the page until the answer is there. Raw sockets (`NWConnection`) don't work.
- Text is read aloud with the voices of the visitor's browser. Without any, the app hears that it was spoken, but there is no sound.
- An app can write a video, but without sound, and only in browsers that can encode one (WebCodecs, which needs `https`). Reading single frames through `AVAssetReader` and cutting a video fail, with the errors iOS has for them.
- Printing isn't available, and an app can't turn the screen.
- Files that the C library opens (`fopen`, `open`) aren't the app's own. `FileManager`, `Data` and `FileHandle` are.

**Core Data**

- Data models work, in the app and in Swift packages, with the classes Xcode writes for them and with your own `@NSManaged` ones.
- What the app saves stays in the visitor's browser and is there on the next visit. CloudKit doesn't sync.
- A browser has room for about 5 MB, and pictures count. When it is full, the demo goes on, but what it saves from then on is gone after a reload. The console says so.
- When you publish a new build with a changed model, the rows a visitor already has are adapted as in a lightweight migration. Where that isn't possible, the demo starts with an empty store and says so in the console. Mapping models and your own migration code aren't used.
- There is no SQLite, so a filled `.sqlite` file that comes with the app can't be opened. To show a demo with something in it, let the app add sample data when its store is empty, for example behind a launch argument.
- A fetched results controller can make sections from a property of the model, but not from one your class computes: then everything is in one section without a name.
- The limits a model can set for a value, such as the smallest or biggest, aren't checked.

**Core ML**

- Your `.mlmodel` and `.mlpackage` files are read, and your app gets the same Swift classes Xcode writes for them, also in packages and pods. The models themselves aren't in the demo, because a browser can't run them. `REPORT.md` names each one. Only a model in a folder that the app or a package takes along as it is stays there as a file.
- Loading a model fails with an error, also through Vision, and your app does what it does when a model can't be loaded. An app that loads its model with `try!` stops there. Handle the error, or swap that file under `overrides`.
- Multi arrays, shaped arrays, tensors and feature values work.

**Games and 3D scenes**

- GameplayKit works, except for scenes made in Xcode's editor (`.sks`) and saved decision trees. Random numbers repeat for the same seed, but aren't those an iPhone gives.
- SceneKit scenes are drawn with WebGL. Lighting is simpler than Apple's: shadows come from one light only, and lighting environments made from a picture are ignored.

**Swift**

- `Int` is 32 bits in the browser, not 64. Where a number in the code is too big for that, the build does the calculation around it in `Int64`, so the result is the one an iPhone gives. A big number that the app keeps in an `Int` becomes a smaller one, and `REPORT.md` says where. A conversion such as `Int(date.timeIntervalSince1970 * 1000)` gives the low 31 bits instead of crashing. Sums and products of `Int` that get past 2,147,483,647 while the app runs still crash the demo: use `Int64` for these.
- There is no Objective-C runtime. Methods marked `@objc` and handed to UIKit with `#selector` are translated and work, and so do the outlets and actions of storyboards. Protocols with optional methods work if each of those gives back nothing or an optional. Other uses, such as `NSClassFromString`, stop the build.
- An error can be caught or cast as an `NSError` in the usual ways, also in a `switch`. Three patterns only find one that already is an `NSError`, not an error of your own or another in Swift: `if case .failure(let e as NSError)`, `catch SomeError.x(let inner as NSError)`, and two cases joined by `fallthrough` if only one of them has the `as NSError`. Take the error out first and cast it then. An `NSError` made from an error of your own can't be cast back to it.

**Which projects can be built**

- Native iOS apps, Expo apps from SDK 50 on, and React Native apps from 0.73 on.
- Only Swift. Objective-C, C, C++ and Metal files stop the build, unless you leave them out with `null` under `overrides`.
- Swift packages work, both local ones and those from the web, with C code and macros in them. The build uses the versions in the project's `Package.resolved`. Without that file it chooses versions as Xcode would, and the report says so. What it can't use is code in Objective-C and finished binaries, which some packages are made of. It then stops and says which package it is, and where the app uses it. Code that an app keeps behind `#if canImport` for such a package is left out instead, and the report says so.
- Only build projects and packages you trust. Macros of a package run on your computer, as in Xcode, and its C code can have the compiler put a file of your computer into the demo, where every visitor can read it.
- Firebase's core, analytics, crash reports, messaging and remote config are simulated: nothing is sent, and remote config has the app's default values. Its other parts, such as sign-in and Firestore, can't be built.
- SwiftUI's views have no UIKit views behind them here. A package that looks for those, such as SwiftUI Introspect, builds but finds none, so what the app does with them doesn't happen.
- For a few packages swiftui-web has its own version, such as SDWebImage. MapLibre is one of them, but its maps stay empty, because it needs a script from another site, and the demo never loads one.
- Frameworks and libraries that are targets of the Xcode project don't work yet: move their code into a local package.
- Pods from CocoaPods work if they are written in Swift. The build reads `Podfile.lock`, so run `pod install` once if there is none. It takes the code from the `Pods` folder if that is up to date, and downloads it otherwise. Ruby isn't needed, and nothing from the Podfile or a pod is run: what a `post_install` or `prepare_command` changes is missing.
- A pod with Objective-C or C code in it, or one that is a finished binary, can't be built. The build then stops and names the pod, unless it has its own version of the library. It uses these versions for the Swift packages of the same libraries too:
  - SVProgressHUD, MBProgressHUD, JGProgressHUD, Toast, DZNEmptyDataSet, BEMCheckBox 1, HMSegmentedControl, ActionSheetPicker and UITextView+Placeholder show what they show on an iPhone, though details can differ. BEMCheckBox is only replaced in its versions 1.x, which are in Objective-C: from 2.0 on it is in Swift, and its own code is built.
  - MJRefresh works by dragging. A mouse wheel doesn't pull.
  - Reachability says Wi-Fi when the browser is online. CocoaLumberjack logs to the browser's console and writes no files.
  - `IQKeyboardManagerSwift` hides the keyboard and moves on to the next field, but doesn't move the page. `IQKeyboardManager` does nothing.
  - GoogleSignIn says that the visitor cancelled. Crashlytics, Fabric, App Center and Bugsnag send nothing, and FLEX never opens.
- A pod from a private list needs the `Pods` folder that `pod install` makes, because the list itself isn't read. The folder has to be from the same `pod install` as `Podfile.lock`.
- A pod of your own with the name of one of these libraries is built from its own code if it is all in Swift. For one from a private list or a `:git` address, that can only be seen in an up-to-date `Pods` folder. Without that folder the version from here takes its place.
- Libraries built with Carthage don't work: use the library's Swift package or pod instead.
- RxCocoa works, except that `methodInvoked` and `sentMessage` never send anything for an app's own methods, such as `viewDidLoad`. The console says so.
- Storyboards and xib files work, in the app and in its packages: outlets, actions, constraints, table and collection cells, navigation and tab controllers, and segues. A missing storyboard or identifier stops the demo, as on an iPhone. A class, outlet or action that isn't in the code prints a line in the browser's console, and the demo goes on.
- Storyboards for the Mac, the Watch or Apple TV, launch screens, and files in the format of Xcode 4 aren't read. `REPORT.md` says what was left out, and names each class, outlet or action that can't be used.
- In a storyboard, size class variations are chosen when a view loads and don't change when the page is resized. A custom class for a navigation bar, tab bar, toolbar or constraint is ignored. A view with no web version, such as `PDFView`, is empty.
- Siri intent definitions and Core Data mapping models (`.xcmappingmodel`) aren't compiled, so what is in them is missing. `inspect` and `REPORT.md` name them.
- The app is built with its Debug settings, and code for the simulator is included. It finds the values of its `Info.plist` as on a phone, except for dates, data and what only iOS itself needs, such as the launch screen and the orientations. The device it runs on says it is an iPhone 17 Pro with iOS 26.

**Where it has been tested**

- Demos have only been tested in Chromium on a desktop computer. They haven't been tested in Safari, in Firefox or on a real phone.

## Before you publish

Visitors can download the compiled app, as with any website. Anyone can read what is in it, including API keys, passwords and web addresses in the code and in `Info.plist`. `inspect` and `REPORT.md` point at lines that look like secrets, but they can't find them all.

## Development

```sh
npm install
npm run typecheck
npm test
npm run build         # compiles src/ to dist/
npm run test:build    # real builds: needs setup and Chrome, and takes a while
```

## Credits and licence

The browser versions of SwiftUI, UIKit and the other frameworks are the work of [swiftui-web](https://github.com/iamcgn/swiftui-web) (Apache License 2.0). `setup` downloads a fixed version of it and applies the changes in `patches/`.

mobile-on-web itself has the [MIT licence](LICENSE). Parts that come from other projects are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

This project has no connection with Apple. SwiftUI, UIKit, Xcode and SF Symbols are names of Apple Inc.
