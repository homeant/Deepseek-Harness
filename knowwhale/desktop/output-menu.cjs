// Capture the selection when opening the menu. Background polling can update
// the active output while a submenu or the confirmation dialog is open.
function outputSelection(models = [], id = '') {
  const current = models.find(model => id.startsWith(model.id + ':'))
  const voices = current?.ready ? current.voices : []
  return { models, id, current, voices, speaker: voices.find(item => item.id === id) }
}

function shortName(model) {
  const name = model.name.replace(/^Qwen3-TTS-12Hz-1\.7B-(Base|CustomVoice)-4bit$/, 'Qwen3-TTS $1')
  return name.length > 32 ? name.slice(0, 30) + '…' : name
}

function outputMenu({ models, id, current, voices, speaker }, select) {
  const choices = [...models].sort((a, b) => Number(!!a.remote) - Number(!!b.remote))
  const modelItems = choices.map(model => {
    const checked = current === model
    const status = !model.ready ? ' · 未就绪' : !model.voices.length ? ' · 请先上传音色' : ''
    const host = model.host && (model.remote || models.some(m => m !== model && m.name === model.name))
    return {
      type: 'radio', checked, enabled: !status,
      label: (model.remote ? '远程' : '本机') + ' · ' + model.name + (host ? ' · ' + model.host : '') + status,
      click: () => {
        if (!checked && !status) return select('outputModel', id, model)
      },
    }
  })
  const voiceItems = voices.map(option => ({
    type: 'radio', label: option.label, checked: option === speaker,
    click: () => {
      if (option !== speaker) return select('speaker', id, option)
    },
  }))
  const modelLabel = current ? (current.remote ? '远程 · ' : '') + shortName(current)
    : id ? '模型不可用' : models.length ? '请选择' : '请先在设置中添加模型'
  const voiceLabel = speaker?.label || (!current ? '请先选择模型'
    : !current.ready ? '模型未就绪' : !voices.length ? '请先上传音色' : '请选择')
  return [
    { label: '语音输出模型 · ' + modelLabel, enabled: !!modelItems.length, submenu: modelItems },
    { label: '播报音色 · ' + voiceLabel, enabled: !!voiceItems.length, submenu: voiceItems },
  ]
}

module.exports = { outputSelection, outputMenu }
