"""End to end, "Open with default app" in the link menu, under Xvfb: the real app, the
real file manager (../web-file-manager, or WEBFM_DIR) and two stand-in consoles.
  python test/e2e_openfile.py        (Python with tornado; Electron from node_modules)
Near is a computer whose file manager serves a throwaway home on this computer, behind a
login. Far stands for another computer: its file manager answers for files that are not
on this one. The menus are read, and their items clicked, through the main process's
inspector, where the system's "open" and "show in folder" are replaced by recorders.
A: a link to a file gets the item, between "Open in browser" and "Copy link address";
   a web link and the file manager's own address do not.
B: the first use asks for the file manager's login (the app's own dialog); then the file
   on this computer is opened in place, by its real path, and nothing is copied.
C: "~/…" is the server's home; a script that may run is shown in its folder, not started;
   a folder is not a file.
D: a file on Far is fetched and its copy opened: the same bytes, read-only, under the
   app's own folder, with a note that says so; opened again, it is not fetched again.
E: a program on Far is refused without being fetched; a missing file is reported."""
import asyncio, json, os, shutil, socket, stat, subprocess, sys, tempfile, threading, time, urllib.parse, urllib.request
import tornado.web, tornado.ioloop
from tornado.websocket import websocket_connect

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ELECTRON = os.path.join(REPO, "node_modules", "electron", "dist", "electron")
WEBFM = os.path.join(os.environ.get("WEBFM_DIR") or os.path.join(REPO, "..", "web-file-manager"), "web_file_manager.py")
W = tempfile.mkdtemp(prefix="ccd-open-")
DISPLAY = ":94"

def free():
    with socket.socket() as s: s.bind(("127.0.0.1", 0)); return s.getsockname()[1]
DPORT, IPORT = free(), free()
PORTS = {n: {"console": free(), "fm": free()} for n in ("near", "far")}
URL = {n: f"http://127.0.0.1:{p['console']}/" for n, p in PORTS.items()}
FM = {n: f"http://127.0.0.1:{p['fm']}" for n, p in PORTS.items()}

# ------------------------------------------------------------------ the files
HOME = os.path.join(W, "home")
os.makedirs(os.path.join(HOME, "papers")); os.makedirs(os.path.join(HOME, "figs"))
PDF = os.path.join(HOME, "papers", "a paper.pdf")
PNG = os.path.join(HOME, "plot.png")
SH = os.path.join(HOME, "train.sh")
open(PDF, "wb").write(b"%PDF-1.7 near")
open(PNG, "wb").write(b"\x89PNG near")
open(SH, "w").write("#!/bin/sh\n"); os.chmod(SH, 0o755)
FAR_FILES = {"/home/far/report.pdf": b"%PDF-1.7 the report on the far computer", "/home/far/tool.desktop": b"[Desktop Entry]\nExec=true\n"}
FAR_ASKED = []

def link(fm, path): return f"{fm}/?open={urllib.parse.quote(path, safe='')}"
LINKS = {
    "near": {"pdf": link(FM["near"], PDF), "pic": link(FM["near"], "~/plot.png"), "sh": link(FM["near"], SH),
             "dir": link(FM["near"], os.path.join(HOME, "figs")), "web": "https://example.org/x.pdf", "fm": FM["near"] + "/"},
    "far": {"pdf": link(FM["far"], "/home/far/report.pdf"), "app": link(FM["far"], "/home/far/tool.desktop"),
            "gone": link(FM["far"], "/home/far/gone.pdf")},
}

# ------------------------------------------------------------------ the stand-ins
class Console(tornado.web.RequestHandler):
    def initialize(self, name): self.name = name
    def get(self, *_):
        links = "".join(f'<p><a id="{k}" href="{u}" target="_blank">{k} link</a></p>' for k, u in LINKS[self.name].items())
        self.write(f"""<!doctype html><title>Stand-in {self.name}</title>
<header style="background:#f4f1ea;color:#222">Stand-in {self.name}</header>{links}
<script>function webfmBase() {{ return {json.dumps(FM[self.name])}; }}</script>""")

class FarManager(tornado.web.RequestHandler):
    """The file manager of a computer whose files are not on this one."""
    def get(self, what):
        path = self.get_argument("abs", "")
        if what: FAR_ASKED.append((what, path))
        data = FAR_FILES.get(path)
        if what not in ("api/stat", "api/file"):
            self.write("<!doctype html><title>Far files</title>")
        elif data is None:
            self.set_status(404); self.write({"error": "not a file", "path": path})
        elif what == "api/stat":
            self.write({"mtime": 1794000000, "size": len(data), "rev": f"1794000000123456789-{len(data)}", "path": path})
        else:
            self.set_header("Content-Type", "application/octet-stream"); self.write(data)

def serve():
    asyncio.set_event_loop(asyncio.new_event_loop())
    for n in PORTS:
        tornado.web.Application([(r"/(.*)", Console, {"name": n})]).listen(PORTS[n]["console"], address="127.0.0.1")
    tornado.web.Application([(r"/(.*)", FarManager)]).listen(PORTS["far"]["fm"], address="127.0.0.1")
    tornado.ioloop.IOLoop.current().start()
threading.Thread(target=serve, daemon=True).start()

webfm = subprocess.Popen([sys.executable, WEBFM], stdout=open(os.path.join(W, "webfm.log"), "w"), stderr=subprocess.STDOUT,
                         env={**os.environ, "HOME": HOME, "WEBFM_PORT": str(PORTS["near"]["fm"]), "WEBFM_BIND": "127.0.0.1",
                              "WEBFM_AUTH": "tester:secret"})

# ------------------------------------------------------------------ the app
def stage():
    out = os.path.join(W, "app")
    r = subprocess.run([os.path.join(REPO, "scripts", "stage.sh"), out, "2026.1.1.0", "--with-loader"], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    cfg = os.path.join(out, "config.json")
    if os.path.exists(cfg): os.remove(cfg)
    return out

xvfb = subprocess.Popen(["Xvfb", DISPLAY, "-screen", "0", "1400x900x24", "-nolisten", "tcp"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
XDG = os.path.join(W, "xdg")
USERDATA = os.path.join(XDG, "Claude Console")

def launch(app):
    env = {k: v for k, v in os.environ.items() if not k.startswith("CLAUDE_CONSOLE")}
    env.update(DISPLAY=DISPLAY, XDG_CONFIG_HOME=XDG, HOME=os.path.join(W, "apphome"), CCD_DEBUG="1")
    return subprocess.Popen([ELECTRON, "--no-sandbox", "--disable-gpu", "--password-store=basic", f"--inspect={IPORT}",
                             f"--remote-debugging-port={DPORT}", app],
                            env=env, stdout=open(os.path.join(W, "app.log"), "a"), stderr=subprocess.STDOUT)

class CDP:
    def __init__(self, ws): self.ws, self.seq, self.pending = ws, 0, {}; asyncio.create_task(self.read())
    async def read(self):
        while (m := await self.ws.read_message()) is not None:
            d = json.loads(m); f = self.pending.pop(d.get("id"), None)
            if f and not f.done(): f.set_result(d)
    async def call(self, method, **p):
        self.seq += 1; f = asyncio.get_running_loop().create_future(); self.pending[self.seq] = f
        await self.ws.write_message(json.dumps({"id": self.seq, "method": method, "params": p}))
        r = await asyncio.wait_for(f, 30)
        if "error" in r: raise RuntimeError(r["error"])
        return r.get("result", {})
    async def js(self, src):
        r = await self.call("Runtime.evaluate", expression=src, returnByValue=True, awaitPromise=True, includeCommandLineAPI=True)
        if r.get("exceptionDetails"): raise RuntimeError(json.dumps(r["exceptionDetails"])[:600])
        return r["result"].get("value")

def targets(port=None):
    return json.load(urllib.request.urlopen(f"http://127.0.0.1:{port or DPORT}/json", timeout=2))

async def attach(kind, prefix, ready="document.readyState==='complete'", timeout=30):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            t = next((t for t in targets() if t["type"] == kind and t["url"].startswith(prefix)), None)
            if t:
                c = CDP(await websocket_connect(t["webSocketDebuggerUrl"]))
                if await c.js(ready): return c
        except Exception:
            pass
        await asyncio.sleep(0.4)
    return None

async def until(c, cond, timeout=15):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            if await c.js(cond): return True
        except Exception:
            pass
        await asyncio.sleep(0.2)
    return False

async def close(p):
    v = json.load(urllib.request.urlopen(f"http://127.0.0.1:{DPORT}/json/version", timeout=2))
    b = CDP(await websocket_connect(v["webSocketDebuggerUrl"]))
    try: await b.call("Browser.close")
    except Exception: pass
    p.wait(timeout=30)

# In the main process: menus are recorded instead of shown, and so is what the system is asked to open.
RECORD = """(() => {
  const { Menu, shell } = require('electron');
  globalThis.__t = { menus: [], opened: [], shown: [] };
  Menu.prototype.popup = function () { __t.menus.push(this); };
  shell.openPath = async (p) => { __t.opened.push(p); return ''; };
  shell.showItemInFolder = (p) => { __t.shown.push(p); };
  return shell.openPath.toString().includes('__t') && Menu.prototype.popup.toString().includes('__t');
})()"""

async def menu(main, guest, link_id):
    """Right-clicks a link in a console page; answers the labels of the menu it gets."""
    n = await main.js("__t.menus.length")
    x, y = json.loads(await guest.js(f"(()=>{{const r=document.getElementById({json.dumps(link_id)}).getBoundingClientRect();return JSON.stringify([r.left+r.width/2,r.top+r.height/2]);}})()"))
    for typ in ("mousePressed", "mouseReleased"):
        await guest.call("Input.dispatchMouseEvent", type=typ, x=x, y=y, button="right", clickCount=1)
    assert await until(main, f"__t.menus.length>{n}"), f"no menu for {link_id}"
    return json.loads(await main.js("JSON.stringify(__t.menus.at(-1).items.filter(i=>i.type!=='separator').map(i=>i.label))"))

async def choose(main, label="Open with default app"):
    await main.js(f"(()=>{{__t.menus.at(-1).items.find(i=>i.label==={json.dumps(label)}).click();return true;}})()")

async def seen(main): return json.loads(await main.js("JSON.stringify({opened:__t.opened,shown:__t.shown})"))
async def toast(sh): return await sh.js("$('toast').hidden?'':$('toast').textContent")
async def no_toast(sh): await sh.js("$('toast').hidden=true")

async def key(sh, digit):
    for t in ("rawKeyDown", "keyUp"):
        await sh.call("Input.dispatchKeyEvent", type=t, modifiers=2, key=str(digit), code=f"Digit{digit}",
                      windowsVirtualKeyCode=48 + digit, nativeVirtualKeyCode=48 + digit)

def copies():
    d = os.path.join(USERDATA, "opened")
    return sorted(os.path.join(r, f) for r, _, fs in os.walk(d) for f in fs if f != ".rev") if os.path.isdir(d) else []

async def main():
    checks = {}
    app = stage()
    os.makedirs(USERDATA)
    json.dump({"computers": [{"id": "c1", "name": "Near", "kind": "remote", "url": URL["near"]},
                             {"id": "c2", "name": "Far", "kind": "remote", "url": URL["far"]}],
               "current": "c1", "bounds": {"x": 0, "y": 0, "width": 1300, "height": 850}}, open(os.path.join(USERDATA, "settings.json"), "w"))
    checks["the package's file list has the new module"] = os.path.exists(os.path.join(app, "openfile.js"))
    p = launch(app)
    try:
        sh = await attach("page", "file:", "document.readyState==='complete'&&typeof comps!=='undefined'&&comps.length===2&&cur&&cur.answered")
        assert sh, "the window"
        near = await attach("webview", URL["near"]); far = await attach("webview", URL["far"])
        assert near and far, "the console pages"
        t0 = time.time()
        while True:
            try: main_target = targets(IPORT)[0]; break
            except Exception:
                assert time.time() - t0 < 15, "the main process's inspector"; await asyncio.sleep(0.3)
        main = CDP(await websocket_connect(main_target["webSocketDebuggerUrl"]))
        assert await main.js(RECORD), "recorders in the main process"
        await asyncio.sleep(1.0)     # the pages have reported their file managers

        # A: which links get the item
        labels = await menu(main, near, "pdf")
        print("A: menu of a file link:", labels)
        checks["A: a file link: the item, between 'Open in browser' and 'Copy link address'"] = \
            labels[:4] == ["Open in side pane", "Open in browser", "Open with default app", "Copy link address"]
        web = await menu(main, near, "web"); root = await menu(main, near, "fm")
        print("A: web link:", web[:3], "| file manager's address:", root[:3])
        checks["A: a web link has no such item"] = "Open with default app" not in web and "Open in browser" in web
        checks["A: nor has the file manager's own address"] = "Open with default app" not in root

        # B: the login, then the file itself
        await menu(main, near, "pdf"); await choose(main)
        asked = await until(sh, "!$('auth').hidden")
        host = await sh.js("$('auth-host').textContent")
        await sh.js("$('auth-user').value='tester';$('auth-pass').value='secret';$('auth-remember').checked=false;$('auth-form').requestSubmit()")
        ok = await until(main, "__t.opened.length===1")
        s = await seen(main)
        print("B: login asked:", asked, host, "| opened:", s["opened"], "| toast:", repr(await toast(sh)), "| copies:", copies())
        checks["B: the file manager's login is asked for in the app's own dialog"] = asked and str(PORTS["near"]["fm"]) in (host or "")
        checks["B: the file on this computer is opened in place, by its real path"] = ok and s["opened"] == [PDF]
        checks["B: nothing was copied and nothing is announced"] = copies() == [] and await toast(sh) == ""

        # C: ~/…, a script, a folder
        await menu(main, near, "pic"); await choose(main)
        ok = await until(main, "__t.opened.length===2")
        checks["C: '~/…' is the server's home"] = ok and (await seen(main))["opened"][-1] == PNG
        await menu(main, near, "sh"); await choose(main)
        ok = await until(main, "__t.shown.length===1") and await until(sh, "!$('toast').hidden")
        s = await seen(main); t = await toast(sh)
        print("C: script: shown", s["shown"], "| opened", len(s["opened"]), "| toast:", repr(t))
        checks["C: a script that may run is shown in its folder, not started"] = ok and s["shown"] == [SH] and len(s["opened"]) == 2 \
            and t == "train.sh is a program: shown in its folder, not started"
        await no_toast(sh); await menu(main, near, "dir"); await choose(main)
        ok = await until(sh, "!$('toast').hidden"); t = await toast(sh)
        print("C: folder toast:", repr(t))
        checks["C: a folder is not a file"] = ok and t == "No file figs on Near" and len((await seen(main))["opened"]) == 2

        # D: a file on another computer
        await no_toast(sh); await key(sh, 2)
        assert await until(sh, "cur.id==='c2'"), "Far shown"
        await asyncio.sleep(0.5)
        labels = await menu(main, far, "pdf"); await choose(main)
        ok = await until(main, "__t.opened.length===3") and await until(sh, "!$('toast').hidden")
        s = await seen(main); t = await toast(sh); c = copies()
        copy = s["opened"][-1] if ok else ""
        print("D:", labels[:4], "| opened:", copy.replace(W, "<tmp>"), "| toast:", repr(t), "| asked:", FAR_ASKED)
        checks["D: the far file's copy is opened, from the app's own folder"] = ok and c == [copy] \
            and copy.startswith(os.path.join(USERDATA, "opened") + os.sep) and os.path.basename(copy) == "report.pdf"
        checks["D: the copy has the far file's bytes and is read-only"] = ok and open(copy, "rb").read() == FAR_FILES["/home/far/report.pdf"] \
            and stat.S_IMODE(os.stat(copy).st_mode) == 0o400
        checks["D: a note says it is a copy and where the file is"] = t == "Opened a copy of report.pdf: the file is on Far · show in folder"
        await no_toast(sh); await menu(main, far, "pdf"); await choose(main)
        ok = await until(main, "__t.opened.length===4")
        files = [a for a in FAR_ASKED if a[0] == "api/file"]
        print("D: again:", (await seen(main))["opened"][-1] == copy, "| fetches:", files)
        checks["D: opened again, unchanged there: the same copy, not fetched again"] = ok and (await seen(main))["opened"][-1] == copy \
            and files == [("api/file", "/home/far/report.pdf")]

        # E: a program there, a missing file
        await no_toast(sh); await menu(main, far, "app"); await choose(main)
        ok = await until(sh, "!$('toast').hidden"); t = await toast(sh)
        print("E: program toast:", repr(t))
        checks["E: a program on the other computer is refused, and not fetched"] = ok and t == "tool.desktop is a program on Far: not opened here" \
            and not any(a == ("api/file", "/home/far/tool.desktop") for a in FAR_ASKED) and copies() == [copy]
        await no_toast(sh); await menu(main, far, "gone"); await choose(main)
        ok = await until(sh, "!$('toast').hidden"); t = await toast(sh)
        print("E: missing toast:", repr(t))
        checks["E: a missing file is reported"] = ok and t == "No file gone.pdf on Far"
        s = await seen(main)
        checks["nothing else was opened or shown"] = len(s["opened"]) == 4 and s["shown"] == [SH]
    finally:
        try: await close(p)
        except Exception: p.kill()
    print("\n".join(("PASS " if v else "FAIL ") + k for k, v in checks.items()))
    print("ALL PASS" if all(checks.values()) else "SOME FAILED")
    return all(checks.values())

try:
    good = asyncio.run(main())
finally:
    webfm.terminate(); xvfb.terminate()
    if os.environ.get("KEEP"): print("kept", W)
    else: shutil.rmtree(W, ignore_errors=True)
sys.exit(0 if good else 1)
