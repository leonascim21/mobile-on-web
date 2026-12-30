# mobile-on-web

Turn a native iOS project into a demo that runs in the browser.

mobile-on-web compiles your app's own Swift code to WebAssembly with the official Swift compiler. Apple's frameworks are replaced by browser versions with the same names, from [swiftui-web](https://github.com/iamcgn/swiftui-web). The result is a folder of static files that you can put on a website, so people can try the app without installing it.

You don't need Xcode, a Mac or a simulator. Your project is only read, never changed.

## Quick start

You need macOS or Linux and Node 22 or newer. See [Requirements](#requirements) for the rest.

```sh
npx mobile-on-web setup              # once: installs the Swift compiler and the browser frameworks
npx mobile-on-web inspect ./MyApp    # says what the app uses and what has no browser version
npx mobile-on-web build ./MyApp      # makes the demo in ./MyApp-web
npx mobile-on-web preview ./MyApp    # opens it at http://127.0.0.1:8080
```

`setup` says what it will install and asks first. Everything goes into `~/.mobile-on-web`.

`inspect` takes a moment and compiles nothing. It compares framework names only, so a build can still find something missing.

A full build takes a while. For the open-source app Gosma (99 Swift files) it took 10 to 16 minutes on 4 cores, and the app came to 22 MB of WebAssembly before compression, about 6.5 MB with Brotli. Use `--fast` while you are trying things out. It skips the optimizer, so the files are several times bigger. Don't publish a fast build.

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

- Turn on Brotli or gzip compression for `.wasm` files if your host doesn't do it by itself.
- Some hosts limit the size of a single file. `REPORT.md` says how big the app is.
- Keep `site/NOTICES.txt`. It has the licences of what the demo is made of.

To embed it in another page, copy the code from `embed.html` and change the address:

```html
<iframe src="https://example.com/site/" title="MyApp"
  width="460" height="930" loading="lazy" allow="clipboard-write" style="border: 0"></iframe>
```

The demo has a plain phone frame around it when the page is at least 450 pixels wide and 500 pixels high, with the screen size, status bar and home indicator of an iPhone 17 Pro. The app sees them as its safe area, as on an iPhone. On a smaller page, or with `?frame=0`, there is only the app, and it gets the whole page.

## Start on another screen

If your app reads launch arguments, you can use them to open a certain screen or load sample data. Pass them in the address with `?args=`:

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
  ]
}
```

| Setting | What it does | Default |
|---|---|---|
| `name` | The name on the page and the loading screen | The app's display name in Xcode's build settings, or else the target's name |
| `target` | The app to build, if the project has more than one. `--target` wins over it | The only app |
| `arguments` | Launch arguments, as a list | None |
| `language` | The language the demo starts in, such as `de`. It has to be one of the app's | The one the visitor's browser prefers, or else the app's own |
| `overrides` | App files to replace or leave out | None |
| `requests` | Saved answers for network requests | None |

Any other setting is an error, so a typo doesn't go unnoticed.

### `overrides`

Replaces a Swift file of the app, or of one of its packages, in the demo only. This is the way around a login, or code that can't run in a browser.

- On the left is the file's path from the project folder. For a package from the web it is the path that messages show, such as `_packages/snapkit/Sources/Constraint.swift`.
- On the right is your replacement, with its path from the folder `mobile-on-web.json` is in. `null` leaves the file out, which also works for code that isn't Swift, but not for pictures and other resources.
- Only files that are part of the app can be replaced. You can't add new ones.
- Keep the replacements outside the folders Xcode compiles, or they end up in the app twice.

### `requests`

A demo has no internet connection. A request made with `URLSession`, or a picture loaded with `AsyncImage`, gets a saved answer from this list. Everything else fails as if the phone were offline. The browser's console shows each request that had no answer.

| Field | What it does | Default |
|---|---|---|
| `url` | The full address. `*` stands for any text. Without a `?` in it, the query doesn't matter | Required |
| `file` | The file with the answer. Needed for every request, but not sent with status 204, 205 or 304 | Required |
| `method` | The HTTP method | `GET` |
| `status` | The HTTP status, from 200 to 599. Pictures don't use it | `200` |

The first match in the list is used. The content type comes from the file's extension.

## Commands

| Command | Option | |
|---|---|---|
| `setup` | | Install the Swift compiler and the browser frameworks |
| | `--yes`, `-y` | Don't ask first |
| `inspect [folder]` | | Say what an iOS app uses and what has no browser version |
| | `--target <name>` | The app to look at, if the project has more than one |
| | `--config <file>` | Settings, if not `mobile-on-web.json` in the project |
| | `--json` | Print the full report as JSON |
| `build [folder]` | | Make the demo, in `<folder>-web` next to the project |
| | `--out <folder>` | Put it somewhere else |
| | `--config <file>` | Settings, if not `mobile-on-web.json` in the project |
| | `--target <name>` | The app to build, if the project has more than one |
| | `--fast` | Skip the optimizer, for trying things out |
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

Some frameworks are simulated, because a browser can't do what they do. With the Screen Time ones (FamilyControls, ManagedSettings and DeviceActivity), asking for access succeeds, the picker offers made-up apps, and nothing is blocked. For what needs an account or hardware, your app finds what it finds in the iPhone simulator, and shows what it shows there:

- MessageUI: no mail account, and messages can't be sent.
- VisionKit: no document camera, data scanner or Live Text.
- CoreBluetooth: Bluetooth is unsupported.
- GameController: nothing is connected.
- MetricKit: no reports arrive.

`REPORT.md` lists what is simulated in your demo.

An API can also exist but behave differently from Apple's. The build can't notice that, so go through the demo before you publish it.

## Requirements

- **System:** macOS, Ubuntu 22.04, Ubuntu 24.04 or Debian 12, and Linux systems made from those Ubuntu versions. On Windows, use WSL. So far it has only been tried on Ubuntu 24.04 with an x64 processor.
- **Node:** 22 or newer.
- **Tools:** `curl`, `tar`, `git` and `python3`. On Linux the Swift compiler also needs [some system libraries](https://www.swift.org/install/linux).
- **Chrome, Chromium or Edge:** optional, to check the finished demo.
- **Disk:** about 4 GB after `setup`, and more while it installs. Each app adds about 1 to 2.5 GB of build files in `~/.mobile-on-web/builds`.
- **Internet:** `setup` downloads about 1.2 GB. The first build of an app also downloads the Swift packages it uses, and a few that every demo needs.

After an update of mobile-on-web, `setup` removes the older browser frameworks it installed. To free more space, delete `~/.mobile-on-web/builds`. The next build then starts from the beginning. To remove everything, delete `~/.mobile-on-web`. Only the Swift compiler's own cache stays, in `~/.cache` on Linux, which other Swift projects use too.

## Known limits

**What a demo looks like**

- A text that isn't translated shows its default text or its key, as on an iPhone. Words and dates that come from the system, such as Edit, Done and Cancel, stay in English.
- In a right-to-left language, the cursor in a text field can be in the wrong place, and the `contentOffset` of a UIKit collection that scrolls sideways counts from the left.
- Code that a tool such as SwiftGen or R.swift writes during the build is missing if it isn't in the project folder. The names Xcode 26 makes for string catalogs are there.
- Icons come from [Lucide](https://lucide.dev) and are similar to SF Symbols, not the same. Apple's fonts can't be shipped either, and Apple's font files in a project are left out. Where the visitor's browser can't use Apple's own, text has a similar font: [Inter](https://rsms.me/inter/), or [Open Runde](https://github.com/lauridskern/open-runde) for the rounded design. Its letters are about as wide as on an iPhone, but a line can still break at another word.
- These two fonts only have Latin letters. Other alphabets use a font of the visitor's device. The rounded one has four weights, from regular to bold, so lighter or heavier text gets the nearest.
- PDF images in asset catalogs only work when you build on macOS. On Linux they are left out, and `REPORT.md` names them. PNG, JPEG and SVG work on both.

**Sheets and menus**

- Sheets can be dragged to another size or away, but they open and close without the slide, and a tap beside one doesn't close it.
- Menus open when the visitor holds a table row, a collection cell or a view with `.contextMenu`, with a finger or the mouse button, or right-clicks it. They open without the iPhone's lift and blur, and SwiftUI's `preview` isn't shown.
- A row of a UIKit list that has both a menu and a drag delegate opens the menu, and can't be dragged after a hold.

**What a browser can't do**

- There is no vibration, and no widgets, notifications or work in the background.
- Browsers don't play sound or video with sound before the visitor touches the page. What the app starts earlier begins at the first touch.
- A `WKWebView` shows web pages that are part of the app. Pages from the internet stay empty, and `takeSnapshot` fails.
- There are no live backends yet. Requests get a saved answer or fail.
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

**3D scenes**

- SceneKit scenes are drawn with WebGL. Lighting is simpler than Apple's: shadows come from one light only, and lighting environments made from a picture are ignored.

**Swift**

- `Int` is 32 bits in the browser, not 64. Where a number in the code is too big for that, the build does the calculation around it in `Int64`, so the result is the one an iPhone gives. A big number that the app keeps in an `Int` becomes a smaller one, and `REPORT.md` says where. A conversion such as `Int(date.timeIntervalSince1970 * 1000)` gives the low 31 bits instead of crashing. Sums and products of `Int` that get past 2,147,483,647 while the app runs still crash the demo: use `Int64` for these.
- There is no Objective-C runtime. Methods marked `@objc` and handed to UIKit with `#selector` are translated and work, and so do the outlets and actions of storyboards. Other uses, such as `NSClassFromString` or protocols with optional methods, stop the build.

**Which projects can be built**

- Only native iOS apps. Expo isn't supported yet.
- Only Swift. Objective-C, C, C++ and Metal files stop the build, unless you leave them out with `null` under `overrides`.
- Swift packages work, both local ones and those from the web, with C code and macros in them. The build uses the versions in the project's `Package.resolved`. Without that file it chooses versions as Xcode would, and the report says so. What it can't use is code in Objective-C and finished binaries, which some packages are made of. It then stops and says which package it is, and where the app uses it. Code that an app keeps behind `#if canImport` for such a package is left out instead, and the report says so.
- Firebase's core, analytics, crash reports, messaging and remote config are simulated: nothing is sent, and remote config has the app's default values. Its other parts, such as sign-in and Firestore, can't be built.
- SwiftUI's views have no UIKit views behind them here. A package that looks for those, such as SwiftUI Introspect, builds but finds none, so what the app does with them doesn't happen.
- For a few packages swiftui-web has its own version, such as SDWebImage. MapLibre is one of them, but its maps stay empty, because the demo's page doesn't load anything from other sites.
- Frameworks and libraries that are targets of the Xcode project don't work yet: move their code into a local package. CocoaPods aren't supported.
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
