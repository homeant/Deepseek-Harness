import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { PassThrough } from 'node:stream'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { setImmediate as tick } from 'node:timers/promises'
import test from 'node:test'
import shortcuts from '../desktop/voice-shortcut.cjs'
import voice from '../desktop/voice.cjs'

test('registers one shortcut, rejects stale events, reports conflicts and releases on pause', async () => {
  const changes = []
  let listener, taps = 0
  const child = Object.assign(new EventEmitter(), {
    stdout: new PassThrough(), kill() { changes.push('kill'); this.emit('exit') },
  })
  const shortcut = new shortcuts.VoiceShortcut({
    register(key, callback) { listener = callback; return key !== 'Control+X' },
    unregister(key) { changes.push('-' + key) },
  }, () => taps++, (key, status) => changes.push(key + ' ' + status), async () => child)
  shortcut.configure('Fn')
  await tick()
  child.stdout.write('ready\nt')
  child.stdout.write('ap\n')
  assert.equal(taps, 1)
  shortcut.configure('Command+Shift+K')
  shortcut.configure('Command+Shift+K')
  child.stdout.write('tap\n')
  listener()
  assert.equal(taps, 2)
  shortcut.configure('Command+Shift+K', 'paused')
  listener()
  assert.equal(taps, 2)
  shortcut.configure('Control+X')
  shortcut.configure('off')
  shortcut.close()
  assert.deepEqual(changes, ['Fn ready', 'kill', 'Command+Shift+K ready', '-Command+Shift+K',
    'Command+Shift+K paused', 'Control+X conflict', 'off off'])
})

test('changing the preference while Fn compiles cannot leave a listener behind', async () => {
  let stopped = false
  const shortcut = new shortcuts.VoiceShortcut({}, assert.fail, () => {}, async () =>
    Object.assign(new EventEmitter(), { kill() { stopped = true } }))
  shortcut.configure('Fn')
  shortcut.configure('off')
  await tick()
  assert.equal(stopped, true)
})

test('shortcut skips wake recognition, keeps one conversation and restores the original mic mode', async () => {
  for (const temporary of [false, true]) {
    const questions = []
    const answers = ['今天几号', '休息吧']
    const session = new voice.VoiceSession({}, () => {}, {
      transcribe: async (_samples, _signal, _config, wake) => {
        assert.equal(wake, false)
        return answers.shift()
      },
      chat: async question => { questions.push(question); return '今天是星期二' },
      speak: async () => {},
    })
    session.temporary = temporary
    session.ready()
    if (!temporary) {
      assert.equal(session.phase, 'standby')
      const check = session.check = new AbortController()
      session.shortcut()
      assert.equal(check.signal.aborted, true)
    }
    assert.equal(session.phase, 'listening')
    const pending = session.receive(new Int16Array(100))
    session.shortcut()
    assert.equal(session.phase, 'recognizing')
    await pending
    assert.deepEqual(questions, ['今天几号'])
    assert.equal(session.phase, 'listening')
    await session.receive(new Int16Array(100))
    assert.equal(session.phase, temporary ? 'off' : 'standby')
    assert.equal(session.conversation, null)
    session.stop()
  }
})

test('a single shortcut press does not leave the mic on after silence', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const session = new voice.VoiceSession({}, () => {})
  session.temporary = true
  session.ready()
  t.mock.timers.tick(15000)
  assert.equal(session.phase, 'off')
})

test('native Fn watcher starts and filters chords, arrow keys and long presses',
  { skip: process.platform !== 'darwin', timeout: 35000 }, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'kw-fn-test-'))
    t.after(() => rm(dir, { recursive: true, force: true }))
    const child = await shortcuts.startFn(dir)
    t.after(() => child.kill())
    assert.equal(String((await once(child.stdout, 'data'))[0]).trim(), 'ready')
    const binary = join(dir, 'tap-test')
    execFileSync('/usr/bin/clang', ['-DTEST_TAP', '-include',
      fileURLToPath(new URL('../desktop/fn-key.c', import.meta.url)), '-x', 'c', '-', '-o', binary], {
      input: `#include <assert.h>
        int main(void) {
          Tap tap = {0};
          assert(!sample(&tap, true, false, 0, 100));
          assert(sample(&tap, false, false, 0, 170));
          assert(!sample(&tap, false, false, 0, 180));
          sample(&tap, true, false, 0, 200);
          sample(&tap, true, false, 1, 210);
          assert(!sample(&tap, false, false, 2, 220));
          sample(&tap, true, false, 3, 240);
          assert(!sample(&tap, false, false, 3, 270));
          sample(&tap, true, true, 3, 300);
          assert(!sample(&tap, false, false, 3, 380));
          sample(&tap, true, false, 3, 400);
          assert(!sample(&tap, false, false, 3, 1100));
        }`,
    })
    execFileSync(binary)
  })
