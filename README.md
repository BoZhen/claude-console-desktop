# Claude Console desktop

English | [简体中文](README.zh-CN.md)

A desktop window for [Claude Console](https://github.com/BoZhen/claude-console) with the
[web file manager](https://github.com/BoZhen/web-file-manager) built in, instead of a browser tab for the
console and one more for every file the chat links to. Electron 44, for Linux
(KDE, X11) and macOS.

The console can run on another computer, a server the app connects to, or on this
computer: then the app starts Claude Console and the file manager itself, with this
computer's `claude` CLI, and stops them when it quits (see [This computer](#this-computer)).
The app can hold several computers at once, each with its own console: one is shown,
the others keep running, and the rail switches between them (see
[Several computers](#several-computers)).

<p align="center">
  <img src="https://raw.githubusercontent.com/BoZhen/claude-console/main/figs/desktop-chat-side-chat.png" width="96%"
       alt="Claude Console: the plan pinned above an answer with KaTeX math and file links; a formula selected with the Ask in side chat popup over it, and the side chat about it docked on the right">
</p>
<p align="center">
  <sub>Claude Console, which the window shows: the plan pinned above an answer with
  KaTeX math and file links, and a side chat about the selected formula on the right.
  In the app, a file path in the chat opens the file in the side pane, next to
  <b>Files</b>, the file manager. More in
  <a href="https://github.com/BoZhen/claude-console#readme">Claude Console's README</a>.</sub>
</p>

## Download and install

The [latest release](https://github.com/BoZhen/claude-console-desktop/releases/latest)
has the packages for macOS and Linux, and `SHA256SUMS` with their checksums.

**macOS** (Apple silicon): download `Claude-Console-mac-arm64.dmg` and open it. In
the window that opens, drag Claude Console onto Applications, then eject the disk and
start Claude Console from Applications. The first start needs one approval, because
the app is not notarized by Apple; see [macOS](#macos).

**Linux: Ubuntu, Debian, KDE neon, Linux Mint and the like** (x86-64): download
`claude-console_<version>_amd64.deb`, then in a terminal, in the folder it was saved to:

```bash
sudo apt install ./claude-console_1.2.0_amd64.deb
```

It puts the app in `/opt/claude-console`, with a menu entry and icons; start Claude
Console from the menu. A newer `.deb` installs over it the same way. `sudo apt remove
claude-console` uninstalls it, and the settings in `~/.config/Claude Console` stay.
apt also installs `python3-venv`, which [This computer](#this-computer) needs where
uv is not installed.

**Linux: other distributions** (x86-64): download `Claude-Console-linux-x64.tar.gz`,
then in a terminal, in the folder it was saved to:

```bash
tar xzf Claude-Console-linux-x64.tar.gz
claude-console-linux-x64/install.sh
```

`install.sh` copies the app to `~/.local/opt/claude-console` and adds Claude Console
to the applications menu, with its icons. Where the system restricts user namespaces
(Ubuntu 23.10 and later) it also installs an AppArmor profile, so sudo asks for your
password once (see [Linux: this computer](#linux-this-computer-from-the-checkout) for
why). Then start Claude Console from the menu. The unpacked folder is no longer
needed. A newer package installs the same way and keeps the settings;
`claude-console-linux-x64/install.sh --remove` takes the app away again, and the
settings in `~/.config/Claude Console` stay.

To check a download: `shasum -a 256 -c SHA256SUMS` on macOS, `sha256sum -c SHA256SUMS`
on Linux, in the folder with the files (a file not downloaded is reported missing).

On first start the app asks [where the console runs](#where-the-console-runs). These
packages carry no update key, so they do not update themselves: a newer version comes
as a new release. An Intel Mac build is `ARCHS=x64 scripts/build-mac.sh` from a checkout.

## What goes where

- **File paths in the chat** (and 📂 Open folder, and image thumbnails) open in the
  **side pane** on the right, one tab per file. Clicking the same path again shows
  that tab and reloads it, since Claude may have changed the file. Keyboard focus
  stays in the console.
- The pane's first tab, **Files**, is the file manager itself. It cannot be closed.
- The **rail** on the right edge: Files opens the
  pane; the chat bubble opens the console's **Side chats** in its drawer; the robot
  below it opens the drawer's **Agents** tab, the subagents of the session shown, and
  its badge counts those still running (consoles without an Agents tab show no robot);
  the gear at the foot opens the console's **Settings** (Appearance, Accounts, About).
  A second press closes any of them, and the button of the drawer tab on screen is
  lit. With one computer the rail is hidden while the pane is open, and the pane's
  tab bar has the same Side chats, Agents and Settings buttons; with
  [several](#several-computers) the rail stays beside it. The tab bar has **Close all**
  while any file tab is open (Files stays).
- **Open with default app** (right-click a file link, or a picture in the chat): the
  file opens in this computer's own program for its type, the PDF reader for a PDF,
  the picture viewer for a picture. A file that is on this computer is opened where
  it is. A file on another computer is fetched first and opened as a read-only copy,
  and a note at the bottom says so. A program, or a script that may run, is never
  started: on this computer it is shown in its folder instead. This needs a web file
  manager recent enough to look a file up by its path; with an older one a note says so.
- **Links to other sites** open in the system browser.
- **Downloads** (session export, the file manager's download button) go straight to
  Downloads, never over an existing file (`name (1).ext`); a note at the bottom
  offers to show the file in its folder.
- **HTTP login** (the file manager's Basic Auth): a sign-in dialog. "Remember on this
  computer" stores the login encrypted with the system keyring (KWallet on KDE,
  Keychain on macOS). If no keyring is available, the box is disabled and the login
  lasts until the app quits.
- The console and the file manager are often plain `http` on a private network. The
  app treats those two origins as secure (Chromium switch
  `unsafely-treat-insecure-origin-as-secure`), so the console's 🎙 voice input and
  clipboard buttons work, which they do not in a browser tab on a plain `http`
  address. The switch is set at start, so an address entered for the first time gets
  it from the next start on.
- The pane's tab bar and borders take the colours of the console's header and follow
  its theme setting.
- If the console cannot be reached, a screen with the error retries every 5 s and has
  **Edit computer…**.

The window size, the pane width, and for each computer whether its pane is open and its tabs are restored at the
next start; restored tabs load when first shown.

## Keys

| Key | Does |
|---|---|
| Ctrl+1 … Ctrl+9 (⌘1 … ⌘9) | show computer 1 … 9 of the rail (only with several computers) |
| Ctrl+\\ (⌘\\) | show / hide the side pane |
| Ctrl+F (⌘F) | find in the console or in the pane tab, whichever was clicked last; Enter / Shift+Enter: next / previous; Esc closes |
| Ctrl+W (⌘W) | close the pane tab (never the window) |
| Ctrl+Tab, Ctrl+Shift+Tab | next / previous pane tab |
| Ctrl+R, F5 (⌘R) | reload the console or the pane tab; with Shift, without cache |
| Ctrl+= / Ctrl+- / Ctrl+0 | zoom that page |
| Alt+← / Alt+→ (⌘[ ⌘]), mouse back / forward | history of that page |
| F12, Ctrl+Shift+I | developer tools for that page |

Esc is never taken by the app: in the console, Esc interrupts a running turn.
Middle-click closes a pane tab; right-click on a tab: reload, open in browser, copy
address, close, close the others, close all file tabs. Right-click in a page: open a link in the pane or
the browser, open a linked file with its default app, copy, paste, save an image, inspect.

## Where the console runs

On first start the app asks: **This computer** or **Another computer** (an address).

<p align="center">
  <img src="figs/first-start.png" width="60%"
       alt="The first start asks where Claude Console runs: this computer or another computer">
</p>

The choice can be changed in the console's **Settings → About → Server → Change…**,
from the menu **File → Edit computer…** (Alt shows the menu bar on Linux), or with
the button on the "cannot reach" and "did not start" screens.

Another computer: a build can carry addresses in `config.json` (see below), tried in
order until one answers: for example the console over a VPN first, then the same
console over another network, so a laptop on either network connects without setup.
Such a build starts on them without asking; `config.json` can also name several
computers. Tabs restored from the other address move to the one in use. An empty
address in the dialog goes back to trying the ones in `config.json`.
`--url=http://host:port/` (also `CLAUDE_CONSOLE_URL`) shows only that address for a
single run and leaves the saved computers alone, `--local` (also
`CLAUDE_CONSOLE_LOCAL=1`) only this computer; `CLAUDE_CONSOLE_URLS` (comma-separated)
replaces the addresses in `config.json`. The file manager address is the console's
own (`CLAUDE_CONSOLE_WEBFM_URL`, else the console host on port 7701).

Settings and stored logins: `~/.config/Claude Console/` (`settings.json`,
`logins.json`); on macOS `~/Library/Application Support/Claude Console/`.

## Several computers

The computer icon with a plus at the top of the rail (with one computer the rail
shows while the side pane is closed), or **File → Add computer…**, adds another
computer: a name for its button, and this computer or an address. Each computer has its own Claude Console page
and its own side-pane tabs. The one shown fills the window; the others keep running
behind it, so their sessions go on and stay connected.

- **The rail** on the right shows a button per computer, with its initials, while there
  are two or more, and then stays beside the open pane. Click a button or press
  Ctrl+1 … Ctrl+9 (⌘1 … ⌘9) to switch; the window title names the computer shown.
- **A red dot with a number** on a button: approvals or questions waiting on that
  computer. **A grey dot**: a turn finished there while it was not shown. They come
  from the console's `api/notify/stream`, the feed the phone app's notifications use;
  a console without it shows no dots.
- **Right-click a button** to edit the computer (its name, where it runs), reload its
  console, or remove it. Removing asks first, and only takes the computer out of the
  app: its console keeps running there. The last computer stays.
- **This computer** can be one of them, once. Its console and file manager run while
  the app runs, shown or not.
- A file path in a console opens in that computer's pane, from that computer's file
  manager.
- The list, the computer shown and each one's pane tabs are kept in `settings.json`.
  The settings of a version with one server become a list with that one computer.
- A computer added at a plain-http address gets the microphone and the clipboard
  buttons after the app restarts: Chromium treats such an address as secure only when
  the app starts with it.

## This computer

For whoever has the `claude` CLI on the computer the app runs on. The app carries
the code of Claude Console and of the web file manager (`scripts/stage-server.sh`
copies it into the package from [claude-console](https://github.com/BoZhen/claude-console)
and [web-file-manager](https://github.com/BoZhen/web-file-manager) checked out beside this
repository, or from `CLAUDE_CONSOLE_DIR` and `WEBFM_DIR`), and runs both on 127.0.0.1:

- **What it needs**: the `claude` CLI, signed in once in a terminal, and
  [uv](https://docs.astral.sh/uv/) or Python 3.10 or newer. The first start makes a
  Python environment in `<settings folder>/server/venv` with tornado, the Claude
  Agent SDK and `mcp` below 2 (`server-requirements.txt`). With uv this takes about
  20 s, and uv fetches a Python if the computer has none recent enough. Later starts
  take a second or two. The environment is made again when the requirements change,
  or when it stops working (its Python was removed).
- **Its environment** is the one a terminal would have: the app reads it from the
  login shell (`$SHELL -ilc env`), since a program started from the Dock or a menu
  gets a bare PATH without Homebrew or `~/.local/bin`.
- **Ports** 17703 (console) and 17701 (file manager), so a console you run yourself
  on 7703 can stay. `"localPorts": {"console": …, "fm": …}` in `settings.json` moves
  them.
- **The file manager** gets a login made up on first start
  (`<settings folder>/server/webfm-login`, owner-only); the app signs in itself.
- **Quitting the app stops both**, and with them any Claude session still running.
  Servers left over from a run that was killed are stopped at the next start.
- **When it does not start**, a screen says why (no `claude` CLI, no uv or Python, a
  port in use) with **Try again**. The servers' output is in
  `<settings folder>/server/logs/console.log` and `webfm.log`, the previous run's in
  `.log.1`.
- The console keeps its state in `~/.claude`, like a console you start yourself; run
  only one of them on the same account at a time.

## Updates

An installed app (a package, below) updates its own code from the console; the
Electron runtime inside it stays. On this computer:

```bash
scripts/publish.sh ["what changed"]   # the code as an update, on the console
```

It packs the app's code (`main.js`, `computers.js`, `updater.js`, `bundle-pick.js`, `localserver.js`, `openfile.js`, the preloads,
`shell/`, the icon; `scripts/stage.sh` lists them) into an asar archive with
`bundle.json` naming its version, the date and minute (`2026.10.23.0612`), signs it
with an Ed25519 key and puts it in `~/.local/share/claude-console/desktop`. The
console serves it at `api/desktop/latest` (version, size, SHA-256, signature, the
Electron it needs) and `api/desktop/bundle/<version>`. An app that runs the console
on [this computer](#this-computer) asks that console, which offers what was published
on this same computer, usually nothing: such an install updates by installing a newer
package. With [several computers](#several-computers) the app asks the one shown.

The app asks 15 s after it starts and every 6 hours, or from the console's
**Settings → About → Check for updates**. A newer version is downloaded into
`<settings folder>/updates`, and kept only if its size, SHA-256 and signature check
out. Then a green arrow in a circle appears on the rail above the gear (and in the
pane's tab bar); a click restarts the app into it, as does **Restart to update** in
About. `loader.js`, the app's entry point, starts the newest such update at every
start and the built-in code otherwise.

- **The key**: `scripts/make-update-key.sh` makes it once, in
  `~/.config/claude-console-desktop/update-signing-key.pem` (owner-only), and writes
  its public half into `config.json` as `updateKey`, from where it goes into every
  package built from this checkout. The installed app reads it from its own package,
  never from an update, and refuses a bundle signed with any other key, so a bundle
  is only as trusted as this computer. Keep a copy of the key: without it no
  installed app accepts an update, and each would need the next package installed
  by hand. A build without `updateKey`, a `--public` one for instance, takes no
  updates; About says so.
- **A broken update** cannot lock the app out. A version that throws while loading
  is set aside at once and the app restarts on the built-in code; a version whose
  start never reaches the window is set aside at the next start. Set-aside versions
  are not downloaded again.
- **A new Electron** (a new `electron` in `package.json`) comes only with a new
  package: About says so, and the code waits.
- **Run from this checkout** (`npm start`, the menu entry from
  `scripts/install-linux.sh`) the app runs the checkout's own code and never updates.

Tests: `npm test` (which update is run and trusted); `test/e2e_update.py <unpacked
package>` runs a packaged app under Xvfb against a stand-in console and updates it
once, with a forged and a broken bundle (Python with tornado, the console's tests).

## Linux: another computer

```bash
scripts/build-linux.sh            # two packages of the same app, for x86-64:
                                  #   dist/claude-console_<version>_amd64.deb
                                  #   dist/Claude-Console-linux-x64.tar.gz
```

On the other computer, in a terminal, one of:

```bash
sudo apt install ./claude-console_1.2.0_amd64.deb   # Ubuntu, Debian and the like
                                                    # (sudo apt remove claude-console)
tar xzf Claude-Console-linux-x64.tar.gz             # any distribution
claude-console-linux-x64/install.sh                 # (./install.sh --remove)
```

The `.deb` (`scripts/linux-deb.sh`) puts the app in `/opt/claude-console`, a link in
`/usr/bin`, a menu entry and icons. Its `chrome-sandbox` is setuid root, as in
Chrome's and VS Code's packages: where the system restricts user namespaces, Chromium's
sandbox runs through it. It depends on the libraries the app links against, by the
names Debian 12 and Ubuntu 22.04 use (Ubuntu 24.04's renamed `t64` packages provide
them), and recommends `python3-venv`, `libsecret-1-0` and `libnotify4`.

The tar.gz installs the app in `~/.local/opt/claude-console`, a menu entry and icons,
and on Ubuntu 23.10 and later an AppArmor profile for
`~/.local/opt/claude-console/claude-console` (sudo asks for the password; see below
for why). Either package, installed again in a newer version, replaces the app and
keeps the settings. With **Another computer** this computer must reach
that console (the same network, or a VPN). A package built with an update key (see
[Updates](#updates)) then updates itself from the console.

## Linux: this computer (from the checkout)

```bash
npm install                       # Electron and the packager (a registry mirror, if you need one, goes in your .npmrc)
npm run fetch-electron            # the Electron binary itself (newer Electron fetches it on first use)
scripts/install-linux.sh          # menu entry "Claude Console", icons, AppArmor profile (sudo once)
```

`scripts/install-linux.sh` writes `~/.local/share/applications/claude-console.desktop`
and the icons under `~/.local/share/icons/hicolor/`. On Ubuntu 23.10 and later it also
installs `/etc/apparmor.d/claude-console-desktop`, an unconfined profile with `userns`
for `node_modules/electron/dist/electron`, the same kind Ubuntu ships for VS Code.
Ubuntu lets a program create user namespaces only with such a profile, and Chromium's
sandbox needs them; without it Electron stops at start ("The SUID sandbox helper binary
was found, but is not configured correctly"). `--no-sudo` skips the profile; `--remove`
takes everything away again.

`npm start` runs the app from a terminal.

## macOS

```bash
scripts/mac-tools.sh              # once: the tools for the disk image, see below
scripts/build-mac.sh              # dist/Claude-Console-mac-arm64.dmg (Apple silicon)
```

This builds the app on Linux with `@electron/packager` (Electron for macOS from
`ELECTRON_MIRROR` or `config.json`'s `electronMirror`, else Electron's default), for Apple silicon only (`ARCHS="arm64 x64"` adds an Intel
build), signs it ad hoc and puts it in a disk image.

On the Mac, open the `.dmg`. The window shows Claude Console, an arrow and the
Applications folder: drag the app onto Applications (choose **Replace** if an older
copy is there), eject the disk, and open Claude Console from Applications.

The first start of a downloaded copy needs one approval, because the app is signed
ad hoc and not notarized by Apple. macOS says it cannot verify the app: click
**Done** (not Move to Trash). Then in **System Settings → Privacy & Security** click
**Open Anyway** and confirm in the dialog that follows. Close the first alert before
clicking Open Anyway, or the confirmation stays hidden behind it. Later starts and
the app's own updates need no approval. The background of the disk image window
says the same in Chinese and English.

The Mac must reach the console. Updates then come from the console like on Linux;
they live in `~/Library/Application Support/Claude Console/updates`, outside the app,
so the installed app and its signature are never touched.

### The disk image

`scripts/mac-dmg.js` makes it on Linux, where Apple's `hdiutil` and `codesign` do not
exist (on a Mac it uses those instead):

1. `rcodesign` signs the app ad hoc.
2. `xorriso` writes the app, a link to `/Applications`, the background and a
   placeholder Finder layout into an HFS+ volume; only that volume is kept.
3. `hfs-layout-meta.c` (compiled against libdmg-hfsplus at build time) clears the
   Finder type and creator xorriso gives every file. The Mac shows them as
   `com.apple.FinderInfo`, and `codesign --verify --strict` then rejects the app.
   It also reads the catalog IDs and dates of the background file.
4. `make-mac-layout.py` writes the real `.DS_Store` from them: icon view, window
   size, icon places, and the background as a Finder alias, which must name this
   volume's own IDs to show.
5. The volume gets a random volume ID and opens at its root. `dmg` from
   libdmg-hfsplus compresses it to a UDIF image, which replaces the previous one
   only when every step succeeded.

Nothing in the build clears the quarantine or touches Gatekeeper.

`scripts/mac-tools.sh` fetches and builds the tools into
`~/.cache/claude-console-desktop/mac-tools` (`MAC_TOOLS` moves it):
- rcodesign 0.29.0, checked against its SHA-256;
- libdmg-hfsplus at a fixed commit;
- the Python packages `ds-store` and `mac-alias`.

It needs git, cmake, a C compiler with the zlib, bzip2 and OpenSSL headers, and a
Python with pip (`DMG_PYTHON`, else `python3`). `xorriso` comes from apt.
`RCODESIGN`, `XORRISO`, `HFSPLUS_TOOL`, `DMG_TOOL` and `HFSPLUS_SOURCE` point the build
at other copies.

The window's look:
- `scripts/mac-dmg-background.html` is rendered to `assets/mac-dmg-background.png`
  (760 × 560) by `scripts/make-mac-background.sh` with headless Chrome. It stops if a
  line of text is wider than the window.
- `scripts/make-mac-layout.py` with no arguments rewrites `assets/mac-dmg.DS_Store`,
  the template that reserves the layout's space in the volume.

Run them after changing the page or the layout, then rebuild.

Checks:
- `npm test` covers the image logic on made-up volumes.
- `node test/mac-dmg-roundtrip.js` unpacks the built image and compares it with the
  signed app: every file, mode and symlink, the layout against the volume's catalog,
  the volume headers and the signature hashes.

On a Mac, the authority is
`hdiutil verify` and `codesign --verify --deep --strict` on the mounted image, and a
look at the window.

## Local settings: `config.json` and your own icon

Settings of your own do not belong in the repository. They go in `config.json` at the
top of the checkout, which git ignores (`config.example.json` is the template):

```json
{
  "urls": ["http://192.168.1.10:7703/", "https://console.example.ts.net:7703/"],
  "updateKey": "-----BEGIN PUBLIC KEY-----\n…\n-----END PUBLIC KEY-----",
  "electronMirror": "https://npmmirror.com/mirrors/electron/"
}
```

- `urls`: one computer's console addresses, tried in order until one answers, when
  none was chosen in the dialog. Or `computers`, for several:

  ```json
  "computers": [
    { "name": "Office", "urls": ["http://192.168.1.10:7703/", "https://office.example.ts.net:7703/"] },
    { "name": "Lab", "urls": ["http://192.168.1.20:7703/"] }
  ]
  ```

  They join the app's list on its first start; one added to `config.json` later joins
  at the next start, and one you remove in the app stays removed.
- `updateKey`: the public key updates must be signed with; `scripts/make-update-key.sh`
  writes it (see Updates).
- `electronMirror`: where the build scripts download Electron from, when
  `ELECTRON_MIRROR` is not set.

npm's own settings, such as a registry mirror, go in `.npmrc`, which git ignores too. Running from the
checkout reads the file directly; `scripts/stage.sh` copies it into every package
and update built from this checkout. A build without the file has no addresses and
asks on first start where the console runs, offering this computer first.

Your own icon: an `icon.png` (1024 px) and an `icon.icns` in `assets/local/`, which git
also ignores, replace the repository's icon in packages and updates built from this
checkout, in the menu entry of `scripts/install-linux.sh`, and in the window when the
app runs from the checkout.

To hand a package to someone else, build it with `--public`:
`scripts/build-mac.sh --public` or `scripts/build-linux.sh --public` leave
`config.json` and your own icon out, whatever the checkout has, and write to
`dist/public/`. Such a package has no server addresses and no update key.

## Files

| File | Holds |
|---|---|
| `config.json` | your computers' addresses; local, ignored by git (template: `config.example.json`) |
| `loader.js` | the entry point: starts the newest trusted update, else the built-in code |
| `bundle-pick.js` | which update to run, and whether it may be trusted (the public key) |
| `updater.js` | checks the console, downloads and checks an update, restarts into it |
| `localserver.js` | "This computer": the Python environment, starting and stopping the console and file manager |
| `server-requirements.txt` | the Python packages for them; `scripts/stage-server.sh` copies their code into a package |
| `computers.js` | the list of computers: from `settings.json`, `config.json` and the command line, the single-server settings moved over, names and initials |
| `openfile.js` | "Open with default app": whether a linked file is on this computer, the copy of one that is not, and what is never started |
| `main.js` | window, link routing, logins, downloads, permissions, context menu, keys, menu, the streams of the computers not shown |
| `shell/index.html`, `shell.css`, `shell.js` | the window's own page: a console `<webview>` per computer, the rail and its computers, side pane with tabs, splitter, find bar, dialogs |
| `preload-shell.js` | the calls the window's page may make to `main.js` |
| `preload-guest.js` | runs in the console and file manager pages: reports the header colours, mouse back / forward; `window.ClaudeConsoleDesktop` for Settings → About |
| `assets/icon.png`, `icon.icns` | the app icon, a pixel C and a cursor as clay blocks, rendered in 3D by `scripts/make-icons.py` (numpy, Pillow) |
| `assets/local/` | your own icon for your own builds; local, ignored by git |
| `scripts/install-linux.sh`, `build-mac.sh`, `mac-Info.plist` | install and packaging |
| `scripts/mac-dmg.js`, `hfs-layout-meta.c`, `make-mac-layout.py`, `mac-tools.sh` | the macOS disk image |
| `scripts/mac-dmg-background.html`, `make-mac-background.sh`; `assets/mac-dmg-*` | the disk image window: background page and image, layout template |
| `scripts/build-linux.sh`, `linux-deb.sh`, `linux-install.sh` | the Linux packages: the `.deb`, and the tar.gz with its `install.sh` |
| `scripts/stage.sh`, `publish.sh`, `make-update-key.sh` | the app's code as an update, signed, on the console |
| `test/` | `npm test` (with `computers.test.js`); `e2e_update.py`, `e2e_config.py`, `e2e_computers.py` (several computers, against stand-in consoles), `e2e_agents.py` (the Agents button, the real console page from the checkout beside this one), `e2e_local.py` (this computer, with the real servers), `e2e_openfile.py` ("Open with default app", with the real file manager from the checkout beside this one); `mac-dmg-roundtrip.js` (with `mac-layout-check.py`, `mac-signatures.py`); `readme_shots.py` (`figs/first-start.png`) |

`CCD_DEBUG=1` prints the keys `main.js` handles and the context menus it opens.

## License

MIT, see [LICENSE](LICENSE). The packages also carry Electron, and the code of
Claude Console and of the web file manager with the libraries they use, each under
its own license: see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
