'use strict';
// node --test test/   "Open with default app" (openfile.js) against a made-up file
// manager and shell: which file is opened, in place or as a copy, and what is refused.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const O = require('../openfile');

const FM = 'http://10.0.0.5:7701';
const revOf = (file) => { const st = fs.statSync(file, { bigint: true }); return `${st.mtimeNs}-${st.size}`; };

/** A stand-in for another computer's (or this one's) file manager and for the shell.
    `files`: path as the server sees it → { data, rev } or { status }. */
function world(t, files = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccd-open-'));
  t.after(() => { fs.chmodSync(dir, 0o700); fs.rmSync(dir, { recursive: true, force: true }); });
  const w = { dir, files, asked: [], opened: [], shown: [], fetching: [], openError: '', stats: 0 };
  w.request = async (url) => {
    const u = new URL(url);
    const abs = u.searchParams.get('abs');
    w.asked.push(`${u.pathname} ${abs}`);
    if (w.down) throw new Error('net::ERR_CONNECTION_REFUSED');
    const f = typeof files[abs] === 'function' ? files[abs](++w.stats) : files[abs];
    const answer = (status, body) => ({
      status,
      json: async () => { if (typeof body === 'string') throw new SyntaxError('not JSON'); return body; },
      save: async (file) => { await fsp.writeFile(file, f.data); },
      drop: () => {},
    });
    if (!f) return answer(404, { error: 'not a file', path: abs });
    if (f.status) return answer(f.status, f.body === undefined ? { error: 'x' } : f.body);
    if (u.pathname === '/api/stat') return answer(200, { mtime: 1, size: f.data.length, rev: f.rev, path: f.path || abs });
    if (u.pathname === '/api/file') return f.fileStatus ? answer(f.fileStatus, {}) : answer(200, null);
    return answer(404, 'page');
  };
  w.shell = {
    openPath: async (p) => { w.opened.push(p); return w.openError; },
    showItemInFolder: (p) => { w.shown.push(p); },
  };
  w.open = (target, platform = 'linux') => O.openFile({ fmOrigin: FM, target }, {
    request: w.request, shell: w.shell, fsp, copiesDir: path.join(dir, 'copies'), platform,
    onFetch: (name, size) => w.fetching.push([name, size]),
  });
  w.local = (name, data = 'local bytes', mode = 0o644) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, data, { mode });
    fs.chmodSync(file, mode);
    return file;
  };
  return w;
}

test('the file a link names', () => {
  assert.equal(O.linkTarget(`${FM}/?open=%2Fhome%2Fu%2Fa%20paper.pdf`), '/home/u/a paper.pdf');
  assert.equal(O.linkTarget(`${FM}/?open=~%2Fnotes.txt`), '~/notes.txt');
  assert.equal(O.linkTarget(`${FM}/?path=%2Ftmp%2Fplot.png`), '/tmp/plot.png');
  assert.equal(O.linkTarget(`${FM}/?file=file%3A%2F%2F%2Fhome%2Fu%2Fx.pdf`), 'file:///home/u/x.pdf');
  for (const not of [`${FM}/`, `${FM}/?open=`, `${FM}/?open=notes.txt`, `${FM}/api/file?path=%2Fx`, `${FM}/?open=https%3A%2F%2Fa.b%2Fc`,
    'mailto:a@b.c', 'nonsense']) assert.equal(O.linkTarget(not), '', not);
});

test('what a system would start instead of show', () => {
  assert.equal(O.runsAsProgram('paper.pdf', 'linux', 0o755), false);     // documents on a FAT disk all have the bit
  assert.equal(O.runsAsProgram('plot.png', 'darwin', 0o644), false);
  assert.equal(O.runsAsProgram('fit.py', 'linux', 0o644), false);        // opens in an editor
  assert.equal(O.runsAsProgram('fit.py', 'linux', 0o755), true);
  assert.equal(O.runsAsProgram('fit.py', 'win32', 0), true);             // the Python launcher runs it
  assert.equal(O.runsAsProgram('run', 'linux', 0o755), true);
  assert.equal(O.runsAsProgram('README', 'linux', 0o644), false);
  assert.equal(O.runsAsProgram('.bashrc', 'linux', 0o644), false);
  assert.equal(O.runsAsProgram('tool.AppImage', 'linux', 0), true);
  assert.equal(O.runsAsProgram('x.desktop', 'linux', 0), true);
  assert.equal(O.runsAsProgram('go.command', 'darwin', 0), true);
  assert.equal(O.runsAsProgram('setup.EXE', 'win32', 0), true);
  assert.equal(O.runsAsProgram('setup.exe', 'linux', 0), false);
  assert.equal(O.runsAsProgram('x.jar', 'darwin', 0), true);
});

test('the place of a copy: one per file and computer, a name every system takes', () => {
  const a = O.copyPath('/c', FM, '/home/u/a paper.pdf');
  assert.equal(path.basename(a), 'a paper.pdf');
  assert.match(path.basename(path.dirname(a)), /^[0-9a-f]{16}$/);
  assert.equal(a, O.copyPath('/c', FM, '/home/u/a paper.pdf'));
  assert.notEqual(a, O.copyPath('/c', 'http://10.0.0.6:7701', '/home/u/a paper.pdf'));
  assert.notEqual(a, O.copyPath('/c', FM, '/home/v/a paper.pdf'));
  assert.equal(path.basename(O.copyPath('/c', FM, '/x/a:b?"c".pdf')), 'a_b__c_.pdf');
  assert.equal(path.basename(O.copyPath('/c', FM, '/x/..')), 'file');
});

test('a file on this computer is opened in place', async (t) => {
  const w = world(t);
  const file = w.local('paper.pdf');
  w.files[file] = { data: 'local bytes', rev: revOf(file) };
  assert.deepEqual(await w.open(file), { how: 'file', name: 'paper.pdf', path: file });
  assert.deepEqual(w.opened, [file]);
  assert.deepEqual(w.asked, [`/api/stat ${file}`]);            // nothing fetched
  assert.equal(fs.existsSync(path.join(w.dir, 'copies')), false);
});

test('"~/…" is the server\'s home: the path it answers is the one opened', async (t) => {
  const w = world(t);
  const file = w.local('notes.txt');
  w.files['~/notes.txt'] = { data: 'local bytes', rev: revOf(file), path: file };
  assert.deepEqual(await w.open('~/notes.txt'), { how: 'file', name: 'notes.txt', path: file });
});

test('a file on another computer is fetched and the copy opened, read-only', async (t) => {
  const w = world(t, { '/home/far/paper.pdf': { data: 'far bytes', rev: '1700000000000000000-9' } });
  const r = await w.open('/home/far/paper.pdf');
  const copy = O.copyPath(path.join(w.dir, 'copies'), FM, '/home/far/paper.pdf');
  assert.deepEqual(r, { how: 'copy', name: 'paper.pdf', path: copy });
  assert.equal(fs.readFileSync(copy, 'utf8'), 'far bytes');
  assert.equal(fs.statSync(copy).mode & 0o777, 0o400);
  assert.equal(fs.statSync(path.dirname(copy)).mode & 0o777, 0o700);
  assert.deepEqual(w.opened, [copy]);
  assert.deepEqual(w.fetching, [['paper.pdf', 9]]);
  assert.deepEqual(fs.readdirSync(path.dirname(copy)).sort(), ['.rev', 'paper.pdf']);   // no .part left

  // again, unchanged there: the copy is used as it is
  await w.open('/home/far/paper.pdf');
  assert.equal(w.asked.filter((a) => a.startsWith('/api/file')).length, 1);
  assert.deepEqual(w.opened, [copy, copy]);

  // changed there: fetched again, over the read-only copy
  w.files['/home/far/paper.pdf'] = { data: 'newer far bytes', rev: '1700000000000000001-15' };
  await w.open('/home/far/paper.pdf');
  assert.equal(fs.readFileSync(copy, 'utf8'), 'newer far bytes');
  assert.equal(w.asked.filter((a) => a.startsWith('/api/file')).length, 2);
});

test('the same path here with other contents is another computer\'s file: a copy', async (t) => {
  const w = world(t);
  const file = w.local('paper.pdf', 'what this computer has there');
  w.files[file] = { data: 'what the other computer has', rev: '1700000000000000000-27' };
  const r = await w.open(file);
  assert.equal(r.how, 'copy');
  assert.notEqual(r.path, file);
  assert.equal(fs.readFileSync(r.path, 'utf8'), 'what the other computer has');
  assert.equal(fs.readFileSync(file, 'utf8'), 'what this computer has there');
  assert.equal(w.asked.filter((a) => a.startsWith('/api/stat')).length, 2);   // looked twice before deciding
});

test('a file being written: the second look matches, and it is opened in place', async (t) => {
  const w = world(t);
  const file = w.local('run.log');
  w.files[file] = (n) => ({ data: 'local bytes', rev: n === 1 ? '1-1' : revOf(file) });
  assert.equal((await w.open(file)).how, 'file');
  assert.deepEqual(w.opened, [file]);
});

test('a program is never started: shown in its folder here, refused from another computer', async (t) => {
  const w = world(t, { '/home/far/setup.desktop': { data: '[Desktop Entry]', rev: '1-15' } });
  const script = w.local('train.sh', '#!/bin/sh\n', 0o755);
  w.files[script] = { data: '#!/bin/sh\n', rev: revOf(script) };
  assert.deepEqual(await w.open(script), { how: 'shown', name: 'train.sh', path: script });
  assert.deepEqual(await w.open('/home/far/setup.desktop'), { how: 'refused', name: 'setup.desktop' });
  assert.deepEqual([w.opened, w.shown], [[], [script]]);
  assert.equal(w.asked.some((a) => a.startsWith('/api/file')), false);        // not even fetched
  // the same script without the execute bit opens in an editor
  fs.chmodSync(script, 0o644);
  assert.equal((await w.open(script)).how, 'file');
});

test('what can go wrong is told apart', async (t) => {
  const w = world(t, {
    '/a/login.pdf': { status: 401 },
    '/etc/passwd': { status: 403 },
    '/a/older.pdf': { status: 404, body: { error: 'not a file' } },     // a file manager without ?abs=
    '/a/oldest.pdf': { status: 200, body: '<!doctype html>' },          // one without api/stat: its page
    '/a/broken.pdf': { data: 'x', rev: '1-1', fileStatus: 500 },
  });
  const err = async (target) => { const r = await w.open(target); assert.equal(r.how, 'error', target); return r.error; };
  assert.equal(await err('/a/login.pdf'), 'login');
  assert.equal(await err('/etc/passwd'), 'outside');
  assert.equal(await err('/a/gone.pdf'), 'missing');
  assert.equal(await err('/a/older.pdf'), 'old');
  assert.equal(await err('/a/oldest.pdf'), 'old');
  assert.equal(await err('/a/broken.pdf'), 'HTTP 500');
  w.down = true;
  assert.equal(await err('/a/any.pdf'), 'unreachable');
  assert.deepEqual(w.opened, []);
});

test('the system\'s own refusal is passed on', async (t) => {
  const w = world(t);
  const file = w.local('data.xyz');
  w.files[file] = { data: 'local bytes', rev: revOf(file) };
  w.openError = 'No application is registered as handling this file';
  assert.deepEqual(await w.open(file), { how: 'error', name: 'data.xyz', error: 'No application is registered as handling this file' });
});

test('opened twice at once, a file is fetched once', async (t) => {
  const w = world(t, { '/home/far/big.pdf': { data: 'far bytes', rev: '5-9' } });
  const [a, b] = await Promise.all([w.open('/home/far/big.pdf'), w.open('/home/far/big.pdf')]);
  assert.deepEqual([a.how, b.how, a.path], ['copy', 'copy', b.path]);
  assert.equal(w.asked.filter((x) => x.startsWith('/api/file')).length, 1);
});

test('copies not opened for a while are removed', async (t) => {
  const w = world(t, { '/home/far/old.pdf': { data: 'far bytes', rev: '5-9' }, '/home/far/new.pdf': { data: 'far bytes', rev: '6-9' } });
  const copies = path.join(w.dir, 'copies');
  const old = (await w.open('/home/far/old.pdf')).path;
  const fresh = (await w.open('/home/far/new.pdf')).path;
  fs.mkdirSync(path.join(copies, 'something else'));
  const day = 24 * 3600 * 1000;
  const longAgo = new Date(Date.now() - 20 * day);
  fs.utimesSync(path.dirname(old), longAgo, longAgo);
  assert.equal(await O.cleanCopies(copies, fsp, 14 * day), 1);
  assert.deepEqual([fs.existsSync(old), fs.existsSync(fresh), fs.existsSync(path.join(copies, 'something else'))], [false, true, true]);
  assert.equal(await O.cleanCopies(path.join(w.dir, 'no such folder'), fsp, day), 0);
  // opening a copy again keeps it
  fs.utimesSync(path.dirname(fresh), longAgo, longAgo);
  await w.open('/home/far/new.pdf');
  assert.equal(await O.cleanCopies(copies, fsp, 14 * day), 0);
});
