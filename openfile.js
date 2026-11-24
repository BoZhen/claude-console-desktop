'use strict';
/*
 * "Open with default app": a file the chat links to, opened by the program this
 * computer uses for its type (the PDF reader, the picture viewer, …).
 *
 * The file is on the computer where the console runs. That may be this computer or
 * another one, and the address does not tell which: a console on this computer is often
 * reached at a network address, and a forwarded port makes another computer look local.
 * So the file manager there is asked for the file's size and time stamp
 * (api/stat?abs=…). A file at the same path here with exactly that size and time stamp
 * (to the nanosecond) is the file itself, and it is opened in place. Otherwise the file
 * is fetched (api/file?abs=…) into a folder of such copies and the copy is opened,
 * read-only, so that a change made to it is not taken for a change to the file.
 *
 * A file the system would start instead of show (an installer, a launcher, a script
 * that may run) is never opened. The links come from a model's replies, and on another
 * computer the model writes the files too: a link must not start a program here.
 *
 * Nothing here needs Electron: main.js passes in the request function, the shell and
 * the file system, and the tests pass in their own.
 */
const path = require('node:path');
const crypto = require('node:crypto');

/** The file a link names: <file manager>/?open=<path> → the path as the link has it
    (absolute, "~/…" or file://), else ''. */
function linkTarget(url) {
  let u;
  try { u = new URL(url); } catch { return ''; }
  if (!/^https?:$/.test(u.protocol) || u.pathname !== '/') return '';
  const p = (u.searchParams.get('open') || u.searchParams.get('path') || u.searchParams.get('file') || '').trim();
  return /^(\/|~\/|file:\/\/)/.test(p) ? p : '';
}

/* File types each system starts when asked to open them. */
const PROGRAMS = {
  win32: ['exe', 'com', 'bat', 'cmd', 'msi', 'msp', 'scr', 'pif', 'cpl', 'ps1', 'psm1', 'vbs', 'vbe', 'js', 'jse',
    'wsf', 'wsh', 'hta', 'lnk', 'url', 'reg', 'msc', 'scf', 'inf', 'jar', 'py', 'pyw', 'pyz', 'application',
    'gadget', 'appref-ms'],
  darwin: ['app', 'command', 'tool', 'pkg', 'mpkg', 'dmg', 'terminal', 'action', 'workflow', 'prefpane', 'jar',
    'inetloc', 'fileloc', 'webloc'],
  linux: ['desktop', 'appimage', 'run', 'bin', 'deb', 'rpm', 'jar', 'flatpakref', 'flatpakrepo', 'snap'],
};
/* On Linux and macOS a script opens in an editor unless it may be executed. */
const SCRIPTS = ['sh', 'bash', 'zsh', 'fish', 'csh', 'ksh', 'py', 'pl', 'rb', 'php', 'lua', 'tcl', 'out'];

/** Would this system start the file rather than show it? `mode` is the file's
    permission bits when it is on this computer (0 for a copy, which never has the
    execute bit). */
function runsAsProgram(name, platform, mode) {
  const dot = name.lastIndexOf('.');
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
  if ((PROGRAMS[platform] || PROGRAMS.linux).includes(ext)) return true;
  if (platform === 'win32') return false;
  return !!(Number(mode) & 0o111) && (!ext || SCRIPTS.includes(ext));
}

/** Where the copy of a file from another computer is kept: one place per file, so
    that opening it again replaces the copy and the reader finds its last page. */
function copyPath(dir, origin, remotePath) {
  const key = crypto.createHash('sha256').update(`${origin}\n${remotePath}`).digest('hex').slice(0, 16);
  // eslint-disable-next-line no-control-regex
  const name = remotePath.split(/[\\/]/).pop().replace(/[<>:"|?*\x00-\x1f]/g, '_').replace(/^\.+$/, '') || 'file';
  return path.join(dir, key, name);
}

const inFlight = new Map();   // copy path → the fetch under way

/**
 * Opens the file a link names. `deps`:
 *   request(url) → Promise<{ status, json(), save(file), drop() }>   a GET to the file manager
 *   shell        openPath(file) → Promise<error text or ''>, showItemInFolder(file)
 *   fsp          node:fs/promises
 *   copiesDir    the folder of copies
 *   platform     process.platform
 *   onFetch(name, size)   a copy is about to be fetched
 * Answers { how, name, path?, error? } with how one of
 *   'file'     the file itself was opened            'copy'     a copy was opened
 *   'shown'    a program: shown in its folder        'refused'  a program on another computer
 *   'error'    error is 'unreachable' | 'login' | 'outside' | 'missing' | 'old', or the system's text
 */
async function openFile({ fmOrigin, target }, deps) {
  const { request, shell, fsp, copiesDir, platform } = deps;
  const q = `abs=${encodeURIComponent(target)}`;
  let name = target.split('/').pop() || target;
  const fail = (error) => ({ how: 'error', name, error });

  // The file there, and the file at that path here. Asked twice at most: a file being
  // written changes between the two looks.
  let there = null;
  let here = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    let res;
    try { res = await request(`${fmOrigin}/api/stat?${q}`); } catch { return fail('unreachable'); }
    let body = null;
    try { body = await res.json(); } catch { /* not JSON: a page, from a version without api/stat */ }
    if (res.status === 401) return fail('login');
    if (res.status === 403) return fail('outside');
    if (res.status === 404) return fail(body && body.path ? 'missing' : 'old');
    if (res.status !== 200 || !body || typeof body.path !== 'string' || typeof body.rev !== 'string') return fail('old');
    there = body;
    name = there.path.split('/').pop() || name;
    try { here = await fsp.stat(there.path, { bigint: true }); } catch { here = null; }
    if (!here || !here.isFile()) { here = null; break; }
    if (`${here.mtimeNs}-${here.size}` === there.rev) break;
    here = null;
  }

  if (runsAsProgram(name, platform, here ? Number(here.mode) : 0)) {
    if (!here) return { how: 'refused', name };
    shell.showItemInFolder(there.path);
    return { how: 'shown', name, path: there.path };
  }

  if (here) {
    const error = await shell.openPath(there.path);
    return error ? fail(error) : { how: 'file', name, path: there.path };
  }

  const file = copyPath(copiesDir, fmOrigin, there.path);
  let fetching = inFlight.get(file);
  if (!fetching) {
    fetching = fetchCopy(file, `${fmOrigin}/api/file?${q}`, there, name, deps).finally(() => inFlight.delete(file));
    inFlight.set(file, fetching);
  }
  const problem = await fetching;
  if (problem) return fail(problem);
  const error = await shell.openPath(file);
  return error ? fail(error) : { how: 'copy', name, path: file };
}

/** Puts the file's bytes at `file` unless the copy there is of this revision already.
    Answers '' or what went wrong. */
async function fetchCopy(file, url, there, name, { request, fsp, onFetch }) {
  const dir = path.dirname(file);
  const mark = path.join(dir, '.rev');
  try {
    const [rev, st] = await Promise.all([fsp.readFile(mark, 'utf8'), fsp.stat(file)]);
    if (rev === there.rev && st.size === Number(there.size)) {
      await fsp.utimes(dir, new Date(), new Date()).catch(() => {});   // in use: keep it (see cleanCopies)
      return '';
    }
  } catch { /* no copy yet */ }

  if (onFetch) onFetch(name, Number(there.size));
  let res;
  try { res = await request(url); } catch { return 'unreachable'; }
  if (res.status !== 200) {
    if (res.drop) res.drop();
    return res.status === 401 ? 'login' : res.status === 403 ? 'outside' : res.status === 404 ? 'missing' : `HTTP ${res.status}`;
  }
  const part = `${file}.part`;
  try {
    await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
    await fsp.rm(mark, { force: true });
    await res.save(part);
    await fsp.chmod(file, 0o600).catch(() => {});   // the copy before this one is read-only
    await fsp.rm(file, { force: true });
    await fsp.rename(part, file);
    await fsp.chmod(file, 0o400);
    await fsp.writeFile(mark, there.rev, { mode: 0o600 });
  } catch (e) {
    await fsp.rm(part, { force: true }).catch(() => {});
    return (e && e.message) || 'could not save the copy';
  }
  return '';
}

/** Removes the copies not opened for `maxAgeMs` (a copy's folder is touched each time
    it is opened). */
async function cleanCopies(dir, fsp, maxAgeMs, now = Date.now()) {
  let names;
  try { names = await fsp.readdir(dir); } catch { return 0; }
  let removed = 0;
  for (const n of names) {
    if (!/^[0-9a-f]{16}$/.test(n)) continue;
    const d = path.join(dir, n);
    try {
      const st = await fsp.stat(d);
      if (!st.isDirectory() || now - st.mtimeMs < maxAgeMs) continue;
      await fsp.rm(d, { recursive: true, force: true });
      removed++;
    } catch { /* in use, or gone meanwhile */ }
  }
  return removed;
}

module.exports = { linkTarget, runsAsProgram, copyPath, openFile, cleanCopies };
