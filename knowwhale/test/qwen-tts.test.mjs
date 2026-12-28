import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { Readable } from 'node:stream'
import tts from '../desktop/qwen-tts.cjs'
import voice from '../desktop/voice.cjs'

test('saved Qwen voices are preserved and legacy system selections are ignored', () => {
  const options = [{ id: 'qwen:dafeiyu' }, { id: 'qwen:serena' }, { id: 'qwen:vivian' }]
  assert.equal(voice.selectedVoice(options).id, 'qwen:serena')
  assert.equal(voice.selectedVoice(options, 'Meijia').id, 'qwen:serena')
  assert.equal(voice.selectedVoice(options, 'qwen:dafeiyu').id, 'qwen:dafeiyu')
  assert.equal(voice.selectedVoice([], 'Meijia'), undefined)
  assert.equal(voice.selectedVoice(options, 'qwen:vivian').id, 'qwen:vivian')
})

test('synthesis sends just the selected voice and response to fixed loopback', async () => {
  const signal = new AbortController().signal
  const response = Readable.from([Buffer.from([0, 0, 1, 1])])
  response.statusCode = 200
  response.headers = { 'content-type': 'audio/pcm', 'x-sample-rate': '24000' }
  const send = (options, callback) => {
    assert.equal(options.hostname, '127.0.0.1')
    assert.equal(options.port, 8083)
    assert.equal(options.path, '/v1/audio/speech')
    assert.equal(options.signal, signal)
    return Object.assign(new EventEmitter(), { end(data) {
      assert.deepEqual(JSON.parse(data), {
        model: 'Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit', input: '我在。', voice: 'serena', response_format: 'pcm',
      })
      callback(response)
    } })
  }
  assert.equal(await tts.openAudio('我在。', 'qwen:serena', signal, send), response)
  response.statusCode = 302
  await assert.rejects(tts.openAudio('我在。', 'qwen:serena', signal, send))
  assert.ok(response.destroyed)
  assert.throws(() => tts.openAudio('我在。', 'qwen:other', signal, send))
})

test('the pet reference selects Base without passing local audio or paths', async () => {
  const send = (options, callback) => Object.assign(new EventEmitter(), {
    end(data) {
      assert.equal(options.hostname, '127.0.0.1')
      assert.equal(options.port, 8083)
      assert.deepEqual(JSON.parse(data), {
        model: 'Qwen3-TTS-12Hz-1.7B-Base-4bit', voice: 'dafeiyu', input: '你好呀！', response_format: 'pcm',
      })
      callback({ statusCode: 200, headers: { 'content-type': 'audio/pcm', 'x-sample-rate': '24000' } })
    },
  })
  await tts.openAudio('你好呀！', 'qwen:dafeiyu', new AbortController().signal, send)
})
