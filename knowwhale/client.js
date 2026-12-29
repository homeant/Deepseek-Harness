window.__ModuleLoader__.load({
  id: 'knowwhale',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useRef, useState } = React;

    const NS = 'knowwhale';
    const PANEL_ID = NS;
    const API_BASE = '/api/' + NS;
    const POS_KEY = NS + '.pet.position';
    const FALLBACK_LOGO = 'data:image/png;base64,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';

    const STRING_TABLE = [
      ['panel', '知鲸', 'KnowWhale'],
      ['previewVersion', '{version} 体验版', '{version} Preview'],
      ['overview', '探索概览', 'Overview'],
      ['filesRead', '已读文件', 'Files read'],
      ['lastExplore', '上次探索 {time}', 'Last explored {time}'],
      ['schedule', '每 {n} 分钟自动探索', 'Auto-explore every {n} min'],
      ['manual', '自动探索已关闭', 'Auto-explore off'],
      ['settings', '设置', 'Settings'],
      ['back', '返回概览', 'Back to overview'],
      ['runAI', '开始蒸馏', 'Start AI distillation'],
      ['offline', '连接中断', 'Offline'],
      ['cancel', '取消', 'Cancel'],
      ['recentLimit', '仅显示最近 {n} 条', 'Showing the latest {n} entries'],
      ['loading', '正在唤醒知鲸…', 'Waking KnowWhale…'],
      ['loadError', '面板暂时打不开：{error}', 'The panel could not load: {error}'],
      ['retry', '再试一次', 'Try again'],
      ['rootsTitle', '探索目录', 'Folders'],
      ['rootsSub', '仅以只读方式访问已授权目录', 'Read-only access to approved folders'],
      ['rootsEmpty', '添加第一个目录，知鲸就能从文件中整理记忆和技能草稿。', 'Add a folder so KnowWhale can turn files into memories and skill drafts.'],
      ['rootsPathPlaceholder', '目录路径，例如 ~/Projects', 'Folder path, e.g. ~/Projects'],
      ['rootsLabelPlaceholder', '目录名称（可选）', 'Folder name (optional)'],
      ['rootsAdd', '添加目录', 'Add folder'],
      ['rootsAdding', '在认路…', 'Finding the way…'],
      ['rootsRemove', '移除', 'Remove'],
      ['rootsRemoveConfirm', '不再让知鲸探索「{label}」？已经整理出的记忆会保留。', 'Stop exploring “{label}”? Memories already kept will remain.'],
      ['rootsKnown', '候选 {n}', '{n} candidates'],
      ['rootsExplored', '已读 {n}', '{n} read'],
      ['rootsMissing', '目录不见了', 'Folder is missing'],
      ['rootsMore', '这棵目录树有点大，只看了前面一部分。', 'This folder tree is large; I looked at the first part only.'],
      ['actionsExplore', '立即探索', 'Explore now'],
      ['actionsExploring', '探索中', 'Exploring'],
      ['actionsLocal', '本机整理', 'Sort locally'],
      ['actionsLocalBusy', '整理中', 'Sorting'],
      ['actionsAi', 'AI 深度蒸馏', 'AI distillation'],
      ['actionsAiBusy', '蒸馏中', 'Distilling'],
      ['actionsNote', '探索和本机整理不消耗模型额度。', 'Exploration and local sorting use no model quota.'],
      ['modelLabel', '蒸馏模型', 'Distillation model'],
      ['modelDefault', '跟随 DSH 默认模型', 'Follow DSH default'],
      ['modelDsh', '蒸馏时会把资料摘录发送到 {model}。网络模型可能产生费用。', 'Distillation sends excerpts to {model}. Online models may incur charges.'],
      ['modelRefresh', '刷新列表', 'Refresh list'],
      ['modelFetching', '同步中…', 'Syncing…'],
      ['modelManage', '管理 DSH 模型', 'Manage DSH models'],
      ['modelSource', '对话和蒸馏模型来自 DSH「设置 → 模型」。语音识别可选本机引擎或 DSH「语音输入」提供的远程服务。', 'Chat and distillation use DSH Settings → Models. For speech, choose an on-device engine or a remote provider from DSH Voice Input.'],
      ['modelMissing', '列表中未找到 · {model}', 'Not in catalog · {model}'],
      ['modelCost', '使用网络模型会向对应供应商发送数据，可能产生费用。桌宠空闲时也会按设定间隔请求模型。', 'Online models send data to the selected provider and may incur charges, including scheduled idle requests.'],
      ['distillHint', '仅在 AI 蒸馏时发送资料摘录。', 'Excerpts are sent only during AI distillation.'],
      ['voiceModel', '语音对话', 'Voice chat'],
      ['recognitionLocal', '本机识别', 'On-device recognition'],
      ['recognitionRemote', '远程识别', 'Remote recognition'],
      ['remoteSpeech', '{name} · 远程', '{name} · Remote'],
      ['needLogin', '需登录或配置 API Key', 'Sign-in or API key required'],
      ['noRemote', '需要 DSH 语音输入', 'Requires DSH Voice Input'],
      ['speechPlugin', 'DSH 语音输入', 'DSH Voice Input'],
      ['speechInstall', '安装', 'Install'],
      ['speechStart', '启动', 'Start'],
      ['speechRetry', '重试', 'Retry'],
      ['speechManage', '查看插件', 'View plugin'],
      ['speechWorking', '处理中…', 'Working…'],
      ['setup_checking', '正在检查插件和本机模型…', 'Checking plugin and model…'],
      ['setup_start', '插件已安装，启动后即可使用语音识别。已有的模型会保留。', 'Start the installed plugin to use speech recognition. Existing models are kept.'],
      ['setup_component', '本机识别组件未启用，启动后即可使用。', 'The local recognition component is disabled. Start it to use it.'],
      ['setup_install', '安装并启用 DSH 官方语音输入插件。', 'Install and enable the official DSH Voice Input plugin.'],
      ['setup_model', '插件已启动。安装 SenseVoiceSmall (INT8) 会下载约 230 MB 的本机模型。', 'The plugin is active. Installing SenseVoiceSmall (INT8) downloads about 230 MB.'],
      ['setup_retry', 'SenseVoice 准备失败。重试时会复用已有文件，缺少的部分将重新下载。', 'Setup failed. Retry to reuse existing files and download missing assets.'],
      ['setup_preparing', '正在检查或加载 SenseVoice 模型…', 'Checking or loading SenseVoice…'],
      ['setup_downloading', '正在下载 SenseVoice 模型…', 'Downloading SenseVoice…'],
      ['setup_running', '正在处理，请稍候…', 'Applying changes…'],
      ['setup_starting', '插件正在启动…', 'Starting plugin…'],
      ['setup_ready', '模型已就绪，正在刷新…', 'Ready. Refreshing…'],
      ['setup_restart', '设置已保存，重启 DSH 后生效。', 'Settings saved. Restart DSH to apply them.'],
      ['setup_manage', '请在 DSH「插件 → 语音输入」检查组件状态。', 'Check the components under Plugins → Voice Input in DSH.'],
      ['setup_error', '操作未完成，请重试或在插件详情中检查。', 'Could not finish setup. Retry or check the plugin details.'],
      ['missingSpeech', '服务不可用 · {id}', 'Unavailable · {id}'],
      ['remoteWakeHint', '待机时检测到的每段语音都会上传，包括未说唤醒词的片段。', 'Every detected speech segment in standby is uploaded, even without the wake word.'],
      ['remoteFollowHint', '桌宠显示「正在听」时，追问录音会上传到所选服务。', 'Follow-up recordings are uploaded to this service while the pet is listening.'],
      ['confirmSpeech', '要使用 {name} 进行{stage}吗？\n\n{detail}\n可能产生费用。开启语音唤醒后，这项设置会持续生效，直到你更改它。', 'Use {name} for {stage}?\n\n{detail}\nCharges may apply. This choice stays in effect while voice wake is enabled until you change it.'],
      ['wakeWord', '唤醒词', 'Wake word'],
      ['wakeWordHelp', '保存后，下次说这个名字就能唤醒桌宠。', 'Save a name to use the next time you call your pet.'],
      ['wakeStep', '唤醒桌宠', 'Wake the pet'],
      ['voiceShortcut', '语音聊天快捷键', 'Voice chat shortcut'],
      ['shortcutHelp', '轻按后直接说话，无需唤醒词。临时收音会在本轮结束后关闭。', 'Tap to speak without the wake word. A temporary mic closes when the conversation ends.'],
      ['shortcutFn', 'Fn（默认）', 'Fn (default)'],
      ['shortcutReset', '恢复 Fn', 'Reset to Fn'],
      ['shortcutChange', '自定义', 'Customize'],
      ['shortcutDisable', '关闭', 'Disable'],
      ['shortcutRecord', '请按组合键', 'Press a shortcut'],
      ['shortcutKeys', '用 ⌘、⌃ 或 ⌥ 搭配字母、数字或空格，也可用 F1–F19。Esc 取消。', 'Use ⌘, ⌃ or ⌥ with a letter, number or Space, or use F1–F19. Esc cancels.'],
      ['shortcut_ready', '已生效', 'Active'],
      ['shortcut_off', '已关闭', 'Off'],
      ['shortcut_wait', '正在应用…', 'Applying…'],
      ['shortcut_desktop', '需开启 macOS 桌面浮窗', 'Requires the macOS desktop pet'],
      ['shortcut_model', '请先选择语音对话模型', 'Select a voice chat model first'],
      ['shortcut_speaker', '请选择可用的播报模型和音色', 'Select an available speech model and voice'],
      ['shortcut_paused', '已暂停', 'Paused'],
      ['shortcut_conflict', '快捷键被占用或不可用，请换一个', 'Shortcut unavailable or in use. Choose another.'],
      ['shortcut_unavailable', 'Fn 启动失败，请检查 Xcode 命令行工具或改用组合键', 'Fn unavailable. Check Xcode Command Line Tools or choose a key combination.'],
      ['followStep', '连续追问', 'Ask a follow-up'],
      ['outputStep', '语音播报', 'Speak the reply'],
      ['alignmentStep', '中文口型同步', 'Chinese lip sync'],
      ['alignOptional', '可选 · 本机运行', 'Optional · On device'],
      ['align_unsupported', '逐字对齐需要 Apple 芯片的 Mac。当前使用拼音估算口型。', 'Word alignment requires a Mac with Apple silicon. Using estimated lip movements.'],
      ['align_missing', '未安装', 'Not installed'],
      ['align_needsRuntime', '缺少运行环境', 'Runtime required'],
      ['align_disabled', '已关闭', 'Off'],
      ['align_standby', '待机', 'Standby'],
      ['align_loading', '加载中', 'Loading'],
      ['align_running', '运行中', 'Running'],
      ['align_fault', '需要修复', 'Needs repair'],
      ['alignToggle', '按汉字发音时间同步口型', 'Match lip movements to each spoken character'],
      ['alignHint', '播报时自动启动，空闲约 90 秒后退出。关闭后仍可使用拼音估算口型。', 'Starts with speech and stops after 90 seconds idle. When off, timing is estimated from pinyin.'],
      ['alignSize', '从 Hugging Face 下载约 {size} GB，安装并检测通过后自动启用。', 'Download about {size} GB from Hugging Face. Enables automatically after testing.'],
      ['alignEnv', '还需联网安装独立 Python 环境。', 'An isolated Python runtime will also be downloaded.'],
      ['alignInstall', '安装并启用', 'Install and enable'],
      ['alignRuntime', '安装运行环境并启用', 'Set up runtime and enable'],
      ['alignChoose', '使用已有模型', 'Use existing model'],
      ['alignChange', '更改目录', 'Change folder'],
      ['alignPath', '模型文件夹路径', 'Model folder path'],
      ['alignApply', '验证并启用', 'Verify and enable'],
      ['alignCheck', '检测模型', 'Test model'],
      ['alignPassed', '检测通过', 'Test passed'],
      ['align_download', '正在下载模型', 'Downloading model'],
      ['align_verify', '正在校验模型文件…', 'Verifying model files…'],
      ['align_runtime', '正在安装 Python 和依赖…', 'Installing Python and dependencies…'],
      ['align_test', '正在测试本机推理…', 'Testing local inference…'],
      ['align_saving', '正在保存设置…', 'Saving settings…'],
      ['alignError_selection', '目录校验失败，请选择完整的 Qwen3-ForcedAligner-0.6B-8bit 文件夹。原设置已保留。', 'Choose the complete Qwen3-ForcedAligner-0.6B-8bit folder. Previous settings retained.'],
      ['alignError_invalid', '模型文件缺失或损坏。可重新安装或更改目录。', 'Model files missing or damaged. Reinstall or change the folder.'],
      ['alignError_integrity', '下载文件校验失败，已丢弃该文件，请重试。', 'File verification failed. The download was discarded. Try again.'],
      ['alignError_runtime', '运行环境安装或检测失败。请检查网络和磁盘空间后重试。', 'Runtime setup or test failed. Check your connection and disk space, then retry.'],
      ['alignError_download', '下载失败，请检查网络后重试。已校验的文件可复用。', 'Download failed. Check your connection and retry. Verified files will be reused.'],
      ['alignError_save', '设置保存失败，请检查插件目录的写入权限。', 'Could not save settings. Check write access to plugin data.'],
      ['alignError_space', '磁盘空间不足，请清理后重试。', 'Free up disk space and retry.'],
      ['outputModel', '语音输出模型', 'Speech output model'],
      ['outputLocal', '本机合成', 'On-device synthesis'],
      ['outputCloud', '远程合成', 'Cloud synthesis'],
      ['outputVoice', '播报音色', 'Voice'],
      ['outputPreview', '试听', 'Preview'],
      ['outputPlaying', '停止试听', 'Stop preview'],
      ['outputHint', '切换音色从下一句生效，试听无需开启麦克风。', 'Changes apply to the next reply. Preview without a microphone.'],
      ['outputAdd', '添加模型', 'Add model'],
      ['outputOrigin', '模型来源', 'Model source'],
      ['outputLocalService', '本机', 'Local'],
      ['outputProvider', '供应商', 'Provider'],
      ['outputProviderPick', '选择供应商', 'Choose provider'],
      ['outputProviderCustom', '自定义供应商', 'Custom provider'],
      ['outputProviderHint', '请选择支持 PCM 输出的 OpenAI 兼容语音服务。可获取模型列表，也可手填模型和音色 ID。', 'Use an OpenAI-compatible speech service with PCM output. Fetch the models or enter model and voice IDs manually.'],
      ['outputProviderBound', '使用该供应商在 DSH 中配置的地址和凭据。请确认服务支持 OpenAI 兼容语音合成和 PCM 输出。', 'Uses this provider’s address and credentials in DSH. Check that it supports OpenAI-compatible speech synthesis with PCM output.'],
      ['outputKey', 'API Key（可选）', 'API key (optional)'],
      ['outputKeyHint', '保存在 DSH 凭据服务中', 'Stored by DSH credentials'],
      ['outputVoiceIds', '音色 ID', 'Voice IDs'],
      ['outputVoiceExample', '填写供应商提供的音色 ID，多个用逗号分隔', 'Voice IDs separated by commas'],
      ['outputAutoVoice', '使用服务返回的音色', 'Use voices from the service'],
      ['outputProviderModel', '输入语音合成模型 ID', 'Enter a speech model ID'],
      ['outputProviderUpload', '将参考录音和逐字台词上传并保存到 {address}？请确认你有权使用这段录音。', 'Upload and store the reference recording and transcript at {address}? Confirm you have permission to use the recording.'],
      ['outputManual', '手动输入', 'Enter manually'],
      ['outputAddSave', '添加并使用', 'Add and use'],
      ['outputPick', '请选择模型', 'Choose a model'],
      ['outputEmpty', '可添加本机或供应商的语音模型，也可启用 DSH 语音朗读。', 'Add a local or provider speech model, or enable DSH Read Aloud.'],
      ['outputAddress', '服务地址', 'Service URL'],
      ['outputAddressHelp', '填写本机 HTTP 地址，输入完整的模型名称，或点击「获取模型」后选择。', 'Enter a local HTTP URL and the exact model name, or fetch the list and choose one.'],
      ['outputModelName', '模型名称', 'Model name'],
      ['outputTypeModel', '例如 Qwen3-TTS-12Hz-1.7B-Base-4bit', 'e.g. Qwen3-TTS-12Hz-1.7B-Base-4bit'],
      ['outputFetch', '获取模型', 'Fetch models'],
      ['outputRemove', '移除模型', 'Remove model'],
      ['outputRemoveConfirm', '移除「{name}」的配置？模型文件和音色会保留。', 'Remove the configuration for {name}? Model files and voices will be kept.'],
      ['outputCancel', '取消', 'Cancel'],
      ['outputUpload', '上传音色', 'Upload voice'],
      ['outputUploadHelp', '选择一段有权使用的单人录音（1–30 秒，最多 16 MB）。录音和对应台词将保存到 {address}。', 'Choose 1–30 seconds of one speaker you have permission to use (up to 16 MB). Audio and transcript are saved at {address}.'],
      ['outputAudioError', '请提供 1–30 秒、16 MB 以内的可解码音频。', 'Choose a decodable 1–30 second audio file up to 16 MB.'],
      ['outputName', '音色名称', 'Voice name'],
      ['outputNameExample', '给新音色起个名字', 'Name the new voice'],
      ['outputAudio', '参考录音', 'Reference audio'],
      ['outputTranscript', '录音台词', 'Transcript'],
      ['outputTranscriptHelp', '逐字填写录音中说的话', 'Enter exactly what the speaker says'],
      ['outputUploadSave', '上传并使用', 'Upload and use'],
      ['outputNeedsVoice', '请先为该模型上传音色。', 'Upload a voice for this model.'],
      ['outputDsh', '由 DSH 在本机合成播报音频。', 'Synthesized on this device by DSH.'],
      ['outputRemote', '播报和试听文字会发送给 {name}，可能产生费用。', 'Reply and preview text goes to {name}. Charges may apply.'],
      ['outputConfirm', '使用 {name} 远程合成语音吗？之后的播报和试听文字会发送给该服务，可能产生费用。合成请求不含录音，上传音色需另行确认。', 'Use {name} for speech? Reply and preview text will go to this service and may incur charges. Synthesis sends no recordings. Voice uploads require separate confirmation.'],
      ['outputUnavailable', '当前输出不可用，已保留选择。请检查模型、服务和 ffplay。', 'Selection retained. Check the model, service and ffplay.'],
      ['outputPlugin', 'DSH 语音朗读', 'DSH Read Aloud'],
      ['outputSetup', '可选。启用后可选 DeepSeek 远程合成，当前音色保持不变。', 'Optional. Enable DeepSeek cloud synthesis without changing the current voice.'],
      ['outputManage', '请在 DSH「插件 → 语音朗读」检查服务状态。', 'Check Plugins → Read Aloud in DSH.'],
      ['replyStep', '模型回答', 'Generate a reply'],
      ['wakeExample', '“{word}，今天几号？”', '“{word}, what’s the date?”'],
      ['followExample', '“那明天呢？”', '“And tomorrow?”'],
      ['speechOffHint', '先在下方选择对话模型，再右键桌宠开启语音唤醒。', 'Choose a chat model below, then right-click the pet to enable voice wake.'],
      ['voiceAnswer', '对话模型', 'Chat model'],
      ['voiceMemory', '自动召回探索记忆', 'Recall exploration notes'],
      ['voiceMemoryHint', '每次提问最多发送 5 条相关记忆给对话模型。查天气时会记住你答复的城市或区县，可在记忆中忘掉。使用云端模型时，相关内容会上传。', 'Send up to 5 matching notes per question to the chat model. Weather queries can remember your city or district. Remove it in Memories. Cloud models receive this information online.'],
      ['appleVocabulary', 'Apple 听写提示词', 'Apple Dictation vocabulary'],
      ['hintOptional', '选填', 'Optional'],
      ['localAudio', '录音仅在本机识别', 'On-device recognition'],
      ['cloudWake', '待机录音远程识别', 'Remote wake recognition'],
      ['cloudFollow', '追问录音远程识别', 'Remote follow-up recognition'],
      ['cloudBoth', '唤醒和追问录音远程识别', 'Remote wake and follow-up recognition'],
      ['wakeWordInput', '输入唤醒词，如知鲸', 'Enter a wake word'],
      ['wakeWordReset', '恢复 DeepSeek', 'Reset to DeepSeek'],
      ['saveWakeWord', '保存', 'Save'],
      ['wakeAppleHints', '唤醒提示词', 'Wake phrases'],
      ['followupAppleHints', '追问提示词', 'Follow-up phrases'],
      ['hintNote', '填入易听错的词，如“火山方舟”。不会增加唤醒词。', 'Add names or terms Apple often mishears. These phrases won’t wake your pet.'],
      ['hintExample', '输入词语，多个用逗号分隔', 'Names or terms, separated by commas'],
      ['hintAdd', '添加', 'Add'],
      ['hintDelete', '移除提示词「{hint}」', 'Remove “{hint}”'],
      ['hintDefault', '自动加入', 'Automatic'],
      ['wakeRecognizer', '唤醒识别', 'Wake recognition'],
      ['wakeHint', '识别你叫它的名字和紧接着说的问题。', 'Recognizes the wake word and any question in the same utterance.'],
      ['followupRecognizer', '追问识别', 'Follow-up recognition'],
      ['followupHint', '桌宠显示「正在听」时使用，无需再说唤醒词。', 'Used while the pet is listening. No wake word needed.'],
      ['engineApple', 'Apple 听写 · 普通话', 'Apple Dictation · Mandarin'],
      ['engineSense', 'SenseVoiceSmall · INT8 中文', 'SenseVoiceSmall · INT8 Chinese'],
      ['engineWhisper', 'Whisper · 中文', 'Whisper · Chinese'],
      ['recognizerUnavailable', '未就绪', 'Unavailable'],
      ['recommendedSpeech', '恢复本机推荐组合', 'Restore on-device defaults'],
      ['speechPair', '使用 Apple 听写唤醒，用 SenseVoice 识别追问', 'Use Apple Dictation for wake and SenseVoice for follow-ups'],
      ['senseSetup', 'SenseVoice 暂不可用，当前选择已保留。', 'SenseVoice is unavailable. Your selection is saved.'],
      ['appleSetup', 'Apple 听写需要 macOS 26、Swift 编译工具和普通话听写模型。', 'Apple Dictation requires macOS 26, Swift build tools and the Mandarin dictation model.'],
      ['whisperSetup', 'Whisper 需要本机安装 whisper-cli 和多语言模型。', 'Whisper needs whisper-cli and a multilingual model on this computer.'],
      ['voiceDisabled', '关闭语音对话', 'Voice chat off'],
      ['voiceHint', '回答问题、调用工具，并根据对话语境和情绪选择桌宠动作。对话文字保存在 DSH。', 'Answers questions, uses tools and chooses gestures based on the conversation and tone. Transcripts are saved in DSH.'],
      ['chatterHint', '小剧场开启后，交替生成一句短台词。', 'Alternates with stories when pet stories are enabled.'],
      ['modelPartial', '部分供应商的模型列表暂时不可用。', 'Some providers could not list their models.'],
      ['modelEmpty', '未找到其他可选模型。', 'No additional models found.'],
      ['modelReload', '请重新加载知鲸插件后再配置模型。', 'Reload the KnowWhale plugin to configure a model.'],
      ['actionsWanderFirst', '先探索目录，读到文件后即可整理。', 'Explore a folder first to collect files.'],
      ['actionsIdle', '空闲中', 'Idle'],
      ['busyHint', '知鲸正在忙，等它做完再改这里。', 'KnowWhale is busy; wait for it to finish before changing this.'],
      ['memoryTitle', '记忆', 'Memories'],
      ['memoryEmpty', '还没有记忆。探索目录后，点击「本机整理」生成记忆。', 'No memories yet. Explore a folder, then select “Sort locally”.'],
      ['memoryOriginLocal', '本机整理', 'Local distill'],
      ['memoryOriginAi', 'AI 蒸馏', 'AI distill'],
      ['memoryOriginVoice', '语音确认', 'Confirmed by voice'],
      ['memoryOriginManual', '手写', 'Manual'],
      ['memoryForget', '忘掉', 'Forget'],
      ['memoryForgetConfirm', '真的要让知鲸忘掉「{title}」吗？', 'Really let KnowWhale forget “{title}”?'],
      ['memorySources', '来源', 'Sources'],
      ['memoryMore', '展开全部 {n} 条', 'Show all {n}'],
      ['skillTitle', '技能草稿', 'Skill drafts'],
      ['skillEmpty', '还没有技能草稿。给我一点带步骤或命令的资料。', 'No skill drafts yet. Give me notes with steps or commands.'],
      ['skillWhen', '什么时候用', 'When to use'],
      ['skillSteps', '步骤', 'Steps'],
      ['skillPitfalls', '注意', 'Watch out'],
      ['skillInstall', '装进 DSH 技能库', 'Install into DSH skills'],
      ['skillInstalled', '已装进技能库', 'Installed in DSH skills'],
      ['skillInstalling', '正在安装…', 'Installing…'],
      ['skillUpdate', '更新技能库副本', 'Update installed copy'],
      ['skillUpdateConfirm', '用最新草稿更新「{name}」的已安装副本吗？会覆盖 {dir} 里由知鲸安装的同名技能。', 'Replace the installed copy of “{name}” with the latest draft? This overwrites the copy installed by KnowWhale under {dir}.'],
      ['skillOutdated', '有更新', 'Update available'],
      ['skillUpdated', '已更新技能库副本。', 'Installed copy updated.'],
      ['skillMore', '展开全部 {n} 个', 'Show all {n}'],
      ['skillInstallConfirm', '把「{name}」安装到 {dir}？安装后会成为可被会话发现的技能；请先确认步骤和来源。', 'Install “{name}” into {dir}? It will become discoverable by sessions; check its steps and sources first.'],
      ['skillForget', '移除草稿', 'Remove draft'],
      ['skillForgetConfirm', '移除「{name}」这份草稿？已装进技能库的副本不会自动删除。', 'Remove the “{name}” draft? An already-installed copy stays in your skill library.'],
      ['activityTitle', '最近动态', 'Activity'],
      ['motionsTitle', '已学动作', 'Learned moves'],
      ['motionsIntro', '学会后自动加入桌宠右键菜单「日常动作」。知鲸会在空闲时随机表演，对话模型也能选择一个动作在说完后播放。', 'New moves appear in the Daily actions menu. KnowWhale can perform them while idle or after a voice reply when chosen by the chat model.'],
      ['motionsUnavailable', '动作库暂时无法读取，请检查知鲸数据目录。', 'Cannot read the motion library. Check the KnowWhale data folder.'],
      ['motionsEmpty', '还没学会新动作', 'No moves learned yet'],
      ['motionsHow', '右键桌宠，开启语音唤醒后选择「现在提议一个新动作」。同意生图后，学会的动作会出现在这里。', 'Right-click the desktop pet, enable voice wake, then choose “Suggest a new move now”. Moves learned after your approval will appear here.'],
      ['motionLearned', '{time} 学会', 'Learned {time}'],
      ['motionPreview', '预览', 'Preview'],
      ['motionPause', '暂停', 'Pause'],
      ['motionFailed', '预览不可用', 'Preview unavailable'],
      ['motionDelete', '删除', 'Delete'],
      ['motionConfirm', '删除「{name}」？', 'Delete “{name}”?'],
      ['motionWarning', '将删除动画文件并停止表演，保留豆包原图。', 'The animation will be deleted and will no longer play. The original Doubao image stays.'],
      ['motionRemove', '确认删除', 'Confirm deletion'],
      ['motionRemoved', '已删除「{name}」，豆包原图已保留。', 'Deleted “{name}”. The original Doubao image was kept.'],
      ['motionMore', '查看更多动作', 'Show more moves'],
      ['usageTitle', 'Token 用量', 'Token usage'],
      ['usageByModel', '按模型统计', 'Usage by model'],
      ['usagePeriod', '统计周期', 'Time range'],
      ['usageToday', '今天', 'Today'],
      ['usageWeek', '近 7 天', 'Last 7 days'],
      ['usageMonth', '近 30 天', 'Last 30 days'],
      ['usageAll', '累计', 'All time'],
      ['usagePurpose', '用途', 'Purpose'],
      ['usageAny', '全部用途', 'All purposes'],
      ['usageTotal', '总 Token', 'Total tokens'],
      ['usageInput', '总输入', 'Total input'],
      ['usageUncached', '未缓存输入', 'Uncached input'],
      ['usageCacheRead', '缓存读取', 'Cache reads'],
      ['usageCacheWrite', '缓存写入', 'Cache writes'],
      ['usageUnsplit', '旧版未拆分', 'Legacy input'],
      ['usageOutput', '输出', 'Output'],
      ['usageCalls', '模型调用', 'Model calls'],
      ['usageCount', '{n} 次调用', '{n} calls'],
      ['usageMissing', '有 {n} 次调用未返回用量，仅计入调用次数。', '{n} calls returned no usage and only count toward calls.'],
      ['usageUnknown', '未上报', 'Unreported'],
      ['usageNote', '缓存读写已计入总输入。语音对话统计回答模型的每次调用，不含语音识别和播报。', 'Cache reads and writes are included in total input. Voice chat counts each call to the chat model and excludes transcription and speech synthesis.'],
      ['usageEmpty', '当前范围内没有模型调用。', 'No model calls for these filters.'],
      ['activityEmpty', '还没有动静。', 'Nothing yet.'],
      ['settingsTitle', '显示与作息', 'Display & routines'],
      ['settingsAutoExplore', '自动探索', 'Auto-explore'],
      ['settingsAutoDistill', '探索后自动在本机整理', 'Sort locally after each exploration'],
      ['settingsPetDisplay', '显示位置', 'Display location'],
      ['settingsPetDisplayHint', '应用内浮层、桌面独立浮窗，或两处同时显示。桌面浮窗始终置顶，可拖动。', 'Show KnowWhale inside DSH, as a separate always-on-top desktop window, both, or hide it.'],
      ['petDisplayInApp', '仅应用内', 'In DSH only'],
      ['petDisplayDesktop', '仅桌面', 'Desktop only'],
      ['petDisplayBoth', '应用内 + 桌面', 'Both DSH and desktop'],
      ['petDisplayOff', '不显示', 'Hidden'],
      ['desktopActivity', '桌宠活跃度', 'Desktop pet activity'],
      ['desktopVoice', 'macOS 可右键桌宠开启语音唤醒。说「{word}」开始聊天，说「休息吧」结束对话。右键关闭后释放麦克风。', 'On macOS, right-click the desktop pet to enable voice wake. Say “{word}” to chat and “休息吧” to end the conversation. Right-click to turn off the microphone.'],
      ['desktopReload', '重启 DSH 后可设置桌宠活跃度和小剧场。', 'Restart DSH to configure pet activity and stories.'],
      ['desktopActivityHint', '空闲时知鲸会自己编排动作和特效。轻点逗它玩，拖动可换位置。安静模式关闭自主表演。', 'KnowWhale choreographs its own moves and effects while idle. Tap to play or drag to move. Quiet mode stops spontaneous play.'],
      ['activityLively', '活泼', 'Lively'],
      ['activityRelaxed', '悠闲', 'Relaxed'],
      ['activityQuiet', '安静', 'Quiet'],
      ['desktopModel', '桌宠小剧场', 'Pet stories'],
      ['desktopRandom', '本机编排', 'Local choreography'],
      ['desktopModelHint', '默认由本机设计动作和特效，不消耗 Token。选择模型后，它会根据台词设计动作，缺少的部分由本机补上。', 'Local choreography uses no tokens. A selected model can match moves and effects to dialogue. Missing choreography is filled in locally.'],
      ['profiles', '模型配置', 'Models'],
      ['saveProfile', '保存', 'Save'],
      ['roles', '模型分配', 'Model assignments'],
      ['behaviour', '自主行为', 'Pet behavior'],
      ['speech', '主动说话频率', 'Idle speech'],
      ['silent', '安静', 'Silent'],
      ['normal', '适中', 'Moderate'],
      ['chatty', '话痨', 'Chatty'],
      ['speechHint', '安静时只做动作，点击反馈和工作提示照常显示。', 'Silent mode keeps gestures, tap reactions and task updates.'],
      ['chatterModel', '日常碎碎念', 'Idle remarks'],
      ['follow', '跟随小剧场', 'Use story model'],
      ['storyInterval', '思考间隔', 'Planning interval'],
      ['autoPace', '智能调节', 'Adaptive'],
      ['paceHint', '小剧场和碎碎念轮流生成。智能模式根据活跃度和说话频率，在 1 到 5 分钟之间调节。', 'Scenes and remarks alternate. Adaptive timing ranges from 1 to 5 minutes based on activity and speech.'],
      ['personality', '性格设定', 'Personality'],
      ['personaPlaceholder', '好奇、贪吃、有点懒，偶尔犯傻。喜欢给海底的朋友们起外号。', 'Curious, snack-loving and a little lazy. Loves nicknames for underwater friends.'],
      ['personaHint', '最多 300 字，会发给所选桌宠和语音模型。留空使用默认性格。', 'Up to 300 characters, sent to the selected pet and voice models. Leave blank for the default.'],
      ['enableDesktop', '在「显示与作息」里开启桌面浮窗后，自主行为才会生效。', 'Enable the desktop pet in Display & routines to use these settings.'],
      ['enableModel', '在「模型配置」里给小剧场选择模型，即可设置思考间隔和性格。', 'Select a story model in Models to adjust timing and personality.'],
      ['desktopStarting', '桌面浮窗正在启动…', 'Starting desktop pet…'],
      ['desktopRunning', '桌面浮窗正在运行 · 可拖动调整位置', 'Desktop pet is running · drag to move'],
      ['desktopError', '桌面浮窗没有启动：{error}', 'Desktop pet did not start: {error}'],
      ['settingsInterval', '自动探索间隔', 'Exploration interval'],
      ['settingsMinutes', '{n} 分钟', '{n} minutes'],
      ['settingsMaxFiles', '每轮文件上限', 'Files per exploration'],
      ['settingsMaxFilesHint', '越少越轻，越多越容易翻到新东西。', 'Less is lighter; more finds more.'],
      ['footMemory', '记忆文件', 'Memory file'],
      ['footSkills', 'DSH 技能库', 'DSH skill library'],
      ['footTitle', '模型概览', 'Model overview'],
      ['footEdit', '修改模型配置', 'Edit models'],
      ['footDefault', 'DSH 默认', 'DSH default'],
      ['footUnset', '未配置', 'Not configured'],
      ['footNoVoice', '待上传音色', 'Voice upload needed'],
      ['footLocal', '本机', 'Local'],
      ['footRemote', '远程', 'Remote'],
      ['footModelUnavailable', 'AI 蒸馏现在不可用', 'AI distill is unavailable right now'],
      ['copy', '复制路径', 'Copy path'],
      ['copied', '路径已复制。', 'Path copied.'],
      ['copyFailed', '没能复制路径，请手动复制。', 'Could not copy the path; copy it manually.'],
      ['collapse', '收起', 'Collapse'],
      ['toastAdded', '已添加探索目录。', 'Folder added.'],
      ['toastRemoved', '已移除这个目录，记忆还留着。', 'Folder removed; memories remain.'],
      ['toastForgotten', '忘掉了这一条。', 'Forgotten.'],
      ['toastInstalled', '已经装进 DSH 技能库：{name}', 'Installed into the DSH skill library: {name}'],
      ['toastSaved', '设置已保存。', 'Settings saved.'],
      ['toastDistilled', '整理好了：{summary}', 'Distilled: {summary}'],
      ['toastAiWarn', 'AI 深度蒸馏没有成功：{error}', 'AI deep distill did not succeed: {error}'],
      ['petAria', '知鲸：拖动挪位置，点击打开探路面板', 'KnowWhale: drag to move, click to open the explorer'],
      ['petOpen', '拖鱼身或气泡 · 点击打开', 'Drag the whale or bubble · Click to open'],
      ['petImageAltAnimated', '知鲸：一只会动的蓝色小鲸鱼', 'KnowWhale: an animated little blue whale'],
      ['petImageAltStatic', '知鲸：蓝色小鲸鱼（动态素材未载入）', 'KnowWhale: a little blue whale (animation not loaded)'],
      ['petExploring', '在目录里翻宝贝…', 'Rummaging through folders…'],
      ['petSorting', '在整理记忆和技能…', 'Sorting memories and skills…'],
      ['petThinking', '在想怎么蒸馏…', 'Thinking about how to distill…'],
      ['petCelebrating', '整理好啦，舒服！', 'All sorted — nice!'],
      ['petOops', '呜哇，刚才被卡了一下…', 'Whoa — that slipped.'],
      ['petIdle1', '展开记忆，就能看看来源。', 'Open a memory to check its sources.'],
      ['petIdle2', '有新的文件夹给我逛吗？', 'Any new folders for me to wander?'],
      ['petIdle3', '今天的 Token 也要省着吃。', 'Rationing today’s tokens, as one does.'],
      ['petIdle4', '要不要让我记点东西？', 'Shall I remember something?'],
      ['petIdle5', '只读，不捣乱。', 'Read-only. No mischief.'],
      ['petOffline', '信号有点弱，点我看看。', 'Signal’s weak — click to take a look.'],
      ['unknownError', '遇到了一点小故障。', 'Something went sideways.'],
    ];
    const ZH = Object.fromEntries(STRING_TABLE.map(item => [item[0], item[1]]));
    const EN = Object.fromEntries(STRING_TABLE.map(item => [item[0], item[2]]));

    const CSS = `
.dyx-page {
  --ink: var(--dsw-alias-label-primary, #202838);
  --muted: var(--dsw-alias-label-secondary, #5a6679);
  --line: var(--dsw-alias-border-l2, #e5e9f1);
  --paper: var(--dsw-alias-bg-base, white);
  --surface: var(--dsw-alias-bg-layer-1, white);
  --blue: color-mix(in srgb, #3970ed 78%, var(--ink));
  --tint: color-mix(in srgb, #4886ff 8%, var(--paper));
  height: 100%;
  overflow: auto;
  container-type: inline-size;
  color: var(--ink);
  background: var(--paper);
  font: inherit;
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  overflow-wrap: anywhere;
}
.dyx-page *, .dyx-pet-layer * { box-sizing: border-box; }
.dyx-inner { width: 100%; max-width: 1060px; margin: 0 auto; padding: 30px 36px 72px; }
.dyx-page svg { flex: none; display: block; }
.dyx-header, .dyx-status, .dyx-schedule, .dyx-toolbar, .dyx-tab, .dyx-caption, .dyx-stat-label {
  display: flex; align-items: center; gap: 7px;
}
.dyx-header { gap: 16px; margin-bottom: 21px; flex-wrap: wrap; }
.dyx-version { font-size: 12px; color: var(--muted); white-space: nowrap; }
.dyx-header h1 { margin: 0; font-size: 24px; line-height: 1.3; font-weight: 680; letter-spacing: -.025em; }
.dyx-status, .dyx-schedule, .dyx-caption { font-size: 13px; color: var(--muted); }
.dyx-status { margin-right: auto; }
.dyx-dot { width: 7px; height: 7px; border-radius: 50%; background: #22b484; box-shadow: 0 0 0 3px #22b4841a; }
.dyx-dot.is-busy { background: #4886ff; box-shadow: 0 0 0 3px #4886ff22; animation: dyx-pulse 1.1s ease-in-out infinite; }
.dyx-dot.is-offline { background: #df8530; box-shadow: none; }
.dyx-overview {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  padding: 32px 36px;
  border-radius: 20px;
  background: linear-gradient(175deg, #b6d9ff 8%, #def6ff 72%);
}
.dyx-sea { position: absolute; right: 0; bottom: 0; height: 100%; width: auto; z-index: -3; }
body[data-ds-dark-theme] .dyx-page { --blue: #91b3ff; }
body[data-ds-dark-theme] .dyx-overview { background: linear-gradient(170deg, #162b5a 20%, #3861a9); }
body[data-ds-dark-theme] .dyx-sea { opacity: .42; }
.dyx-overview::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -2;
  background: linear-gradient(105deg, var(--tint) 4%, color-mix(in srgb, var(--tint) 94%, transparent) 37%, transparent 76%);
}
.dyx-hero-art { position: absolute; z-index: -1; right: 11%; top: 51%; transform: translateY(-50%); }
.dyx-stats { display: flex; margin: 0 0 26px; max-width: 65%; }
.dyx-stat { min-width: 0; }
.dyx-stat + .dyx-stat { margin-left: clamp(24px, 4cqi, 52px); padding-left: clamp(24px, 4cqi, 52px); position: relative; }
.dyx-stat + .dyx-stat::before { content: ''; width: 1px; position: absolute; left: 0; inset-block: 12%; background: color-mix(in srgb, #678ac8 23%, transparent); }
.dyx-stat-label { color: var(--muted); font-size: 13px; font-weight: 500; }
.dyx-stat-label svg { color: var(--blue); }
.dyx-stat dd { font-size: 34px; font-weight: 650; line-height: 1.15; margin: 6px 0 0; font-variant-numeric: tabular-nums; letter-spacing: -.035em; }
.dyx-actions { display: flex; gap: 10px; flex-wrap: wrap; }
.dyx-page button { cursor: pointer; font-family: inherit; }
.dyx-btn, .dyx-mini, .dyx-link, .dyx-tab {
  background: none; border: 0; padding: 0; font-size: 13px; color: var(--ink);
}
.dyx-btn, .dyx-mini, .dyx-link {
  display: inline-flex; align-items: center; justify-content: center; gap: 7px;
  min-height: 36px; padding: 7px 14px; border-radius: 9px;
  line-height: 1.4; font-weight: 550; transition: background .15s ease, border-color .15s ease;
}
.dyx-btn { background: var(--surface); border: 1px solid var(--line); }
.dyx-actions .dyx-btn { min-height: 40px; border-color: #678ac825; box-shadow: 0 2px 5px #254b910a; padding-inline: 16px; }
.dyx-btn.is-small { min-height: 32px; padding: 6px 11px; }
.dyx-btn:hover:not(:disabled), .dyx-mini:hover:not(:disabled), .dyx-btn[aria-expanded="true"] { color: var(--blue); background: var(--tint); border-color: #618dff60; }
.dyx-btn.is-primary, .dyx-btn.is-primary:hover:not(:disabled) { color: white; border-color: transparent; background: #3568e7; box-shadow: 0 3px 7px #285cd525; }
.dyx-btn.is-primary:hover:not(:disabled) { background: #2656ca; }
.dyx-mini { min-height: 32px; padding: 6px 8px; color: var(--muted); font-size: 12px; }
.dyx-mini.is-danger:hover:not(:disabled) { color: var(--dsw-alias-state-error-primary); background: #e6545410; }
.dyx-link { color: var(--blue); padding-inline: 2px; }
.dyx-link:hover { text-decoration: underline; }
.dyx-page :disabled { cursor: default; opacity: .55; }
.dyx-page :focus-visible, .dyx-pet-layer:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary, #477aff); outline-offset: 2px; }
.dyx-toolbar { margin-top: 22px; justify-content: space-between; flex-wrap: wrap; border-bottom: 1px solid var(--line); }
.dyx-tabs { display: flex; gap: clamp(18px, 3.3cqi, 38px); }
.dyx-tab { padding: 16px 0; font-size: 14px; font-weight: 540; color: var(--muted); position: relative; }
.dyx-tab:hover, .dyx-tab[aria-pressed="true"] { color: var(--blue); }
.dyx-tab[aria-pressed="true"] { font-weight: 630; }
.dyx-tab[aria-pressed="true"]::after { content: ''; position: absolute; inset: auto 0 -1px; height: 3px; background: currentColor; border-radius: 2px; }
.dyx-count { padding: 1px 6px; border-radius: 6px; font-size: 12px; font-variant-numeric: tabular-nums; background: var(--tint); }
.dyx-toolbar .dyx-btn { color: var(--blue); }
.dyx-toolbar .dyx-tabs { max-width: 100%; flex-wrap: wrap; row-gap: 0; }
.dyx-toolbar .dyx-tab { white-space: nowrap; }
.dyx-motion-list { list-style: none; margin: 0; padding: 0; }
.dyx-motion { display: grid; grid-template-columns: 126px minmax(0, 1fr) auto; align-items: center; gap: 18px; padding: 16px 0; border-bottom: 1px solid var(--line); }
.dyx-motion-art { display: grid; place-items: center; overflow: hidden; border-radius: 14px; height: 108px; color: var(--muted); background: radial-gradient(ellipse at 50% 90%, #67cddd29, transparent 68%), var(--tint); font-size: 12px; }
.dyx-motion-art video { display: block; width: 100%; height: 108px; object-fit: cover; object-position: 50% 50%; }
.dyx-motion.is-playing .dyx-motion-art { box-shadow: inset 0 0 0 1.5px var(--blue); }
.dyx-motion strong { font-size: 15px; font-weight: 600; }
.dyx-motion small { display: block; margin-top: 5px; color: var(--muted); font-size: 13px; }
.dyx-motion-buttons { display: flex; gap: 10px; align-items: center; }
.dyx-motion-buttons .dyx-btn { color: var(--blue); }
.dyx-motion-buttons .dyx-mini { min-width: 68px; }
.dyx-motion-buttons .dyx-remove, .dyx-motion-buttons .dyx-remove:hover:not(:disabled) { background: #c43939; color: white; border-color: transparent; }
.dyx-motion-buttons .is-danger:hover:not(:disabled) { color: var(--dsw-alias-state-error-primary, #c43939); }
.dyx-motion-empty { text-align: center; padding: 36px 0; }
.dyx-motion-empty svg { margin: 0 auto 12px; color: var(--blue); }
.dyx-motion-empty p { max-width: 420px; margin: 8px auto 0; }
@container (max-width: 600px) {
  .dyx-motion { grid-template-columns: 96px minmax(0, 1fr); gap: 8px 12px; }
  .dyx-motion-art { grid-row: 1 / 3; height: 96px; }
  .dyx-motion-art video { height: 96px; }
  .dyx-motion-buttons { grid-column: 2; gap: 4px; flex-wrap: wrap; }
}
.dyx-usage { font-variant-numeric: tabular-nums; }
.dyx-usage-head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 20px 0 14px; }
.dyx-usage-head h2 { font-size: 16px; margin: 0 auto 0 0; font-weight: 620; }
.dyx-usage-filters { display: flex; gap: 8px; flex-wrap: wrap; }
.dyx-usage-filters .dyx-select { padding: 6px 9px; font-size: 13px; min-height: 32px; }
.dyx-usage-overview { border-radius: 14px; background: var(--tint); padding: 18px 22px; }
.dyx-usage-totals { display: grid; grid-template-columns: 1.2fr 1fr 1fr 1fr; gap: 14px; margin: 0; }
.dyx-usage-totals dt { color: var(--muted); font-size: 12px; }
.dyx-usage-totals dd { margin: 3px 0 0; font-size: clamp(18px, 2.6cqi, 24px); letter-spacing: -.025em; line-height: 1.3; font-weight: 630; }
.dyx-usage-totals > div:first-child dd { color: var(--blue); }
.dyx-usage-input { display: flex; flex-wrap: wrap; gap: 4px 20px; color: var(--muted); font-size: 12px; }
.dyx-usage-input b { color: var(--ink); font-weight: 550; margin-left: 5px; }
.dyx-usage-overview .dyx-usage-input { border-top: 1px solid var(--line); padding-top: 12px; margin-top: 14px; font-size: 13px; gap: 6px 28px; }
.dyx-usage .dyx-entry summary .dyx-usage-input { grid-column: 1 / -1; }
.dyx-usage-detail .dyx-usage-input { grid-column: 1 / -1; }
.dyx-usage .dyx-entry summary { display: grid; grid-template-columns: 1fr auto auto; gap: 6px 14px; }
.dyx-usage .dyx-track { grid-column: 1 / -1; }
.dyx-usage-number { text-align: right; font-weight: 620; font-size: 16px; }
.dyx-usage-meta { display: block; font-size: 12px; color: var(--muted); margin-top: 3px; font-weight: 400; }
.dyx-usage-detail { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 4px 10px; padding: 10px 14px; font-size: 13px; }
.dyx-usage-detail:nth-child(odd) { background: var(--tint); border-radius: 9px; }
@container (max-width: 620px) {
  .dyx-usage-overview { padding: 14px 16px; }
  .dyx-usage-totals { grid-template-columns: 1fr 1fr; }
  .dyx-usage-input, .dyx-usage-overview .dyx-usage-input { gap: 4px 12px; }
  .dyx-usage .dyx-entry summary { gap: 6px 9px; }
}
.dyx-card { padding: 22px 24px; border: 1px solid var(--line); background: var(--surface); border-radius: 16px; }
.dyx-banner-stack + .dyx-card, .dyx-model-box { margin-top: 16px; }
.dyx-section-title { margin: 0 0 14px; font-size: 16px; font-weight: 620; }
.dyx-caption { justify-content: space-between; flex-wrap: wrap; padding-top: 15px; font-size: 12px; }
.dyx-caption span { display: inline-flex; align-items: center; gap: 6px; }
.dyx-banner-stack { position: sticky; top: 8px; z-index: 2; }
.dyx-banner {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  margin-top: 12px; padding: 10px 14px; border: 1px solid var(--line); border-left: 3px solid var(--blue);
  border-radius: 10px; background: var(--surface); color: var(--ink);
  font-size: 13px; line-height: 1.55; box-shadow: 0 3px 10px #12315709;
}
.dyx-banner.is-error { border-left-color: var(--dsw-alias-state-error-primary); }
.dyx-banner.is-warn { border-left-color: var(--dsw-alias-state-warn-primary); }
.dyx-root-list { margin: 0; padding: 0; list-style: none; }
.dyx-root {
  display: grid; grid-template-columns: auto minmax(0, 1fr) minmax(138px, 19%) auto;
  align-items: center; gap: 18px; padding: 21px 4px; border-bottom: 1px solid var(--line);
}
.dyx-root-name { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; font-weight: 600; font-size: 15px; }
.dyx-root-path { margin-top: 4px; color: var(--muted); font-size: 12.5px; }
.dyx-root-meta { display: flex; flex-wrap: wrap; gap: 4px 10px; justify-content: space-between; font-size: 12px; font-variant-numeric: tabular-nums; color: var(--muted); }
.dyx-root-meta span:first-child { color: var(--ink); }
.dyx-track { width: 100%; height: 5px; border-radius: 4px; background: var(--tint); overflow: hidden; margin-top: 5px; }
.dyx-track span { display: block; height: 100%; border-radius: inherit; background: #608ffa; }
.dyx-warn { font-size: 12px; font-weight: 450; color: var(--dsw-alias-state-warn-primary); }
.dyx-form { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; padding: 16px 0; border-bottom: 1px solid var(--line); }
.dyx-input, .dyx-select {
  min-width: 0; height: 36px; padding: 0 10px; border: 1px solid var(--line);
  border-radius: 8px; background: var(--surface); color: var(--ink); font-family: inherit; font-size: 13px;
}
.dyx-input.is-path { flex: 2 1 250px; }
.dyx-input.is-label { flex: 1 1 130px; }
.dyx-input::placeholder { color: var(--muted); }
.dyx-model-box .dyx-model-row:last-child { margin-top: 14px; }
.dyx-actions [aria-expanded="true"] svg:last-child { transform: rotate(180deg); }
.dyx-model-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 10px; }
.dyx-model-box .dyx-actions-note { margin: 7px 0 0; overflow-wrap: anywhere; }
.dyx-model-box .dyx-model-result { color: var(--blue); }
.dyx-model-result.is-error { color: var(--dsw-alias-state-error-primary); }
.dyx-actions-note, .dyx-section-sub { margin: 12px 0 0; font-size: 13px; line-height: 1.65; color: var(--muted); }
.dyx-entry { border-bottom: 1px solid var(--line); }
.dyx-entry summary { display: flex; align-items: center; gap: 16px; cursor: pointer; padding: 18px 2px; list-style: none; }
.dyx-entry summary::-webkit-details-marker { display: none; }
.dyx-entry summary:hover .dyx-entry-title { color: var(--blue); }
.dyx-entry summary > svg { color: var(--muted); }
.dyx-entry[open] summary > svg { transform: rotate(180deg); }
.dyx-entry-intro { min-width: 0; flex: 1; }
.dyx-entry:not([open]) .dyx-summary { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dyx-entry .dyx-summary { margin-top: 4px; color: var(--muted); }
.dyx-entry-body { padding-bottom: 16px; }
.dyx-entry summary .dyx-fine { display: block; margin-top: 6px; }
.dyx-entry-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.dyx-entry-title { margin: 0; min-width: 0; font-size: 14px; line-height: 1.45; font-weight: 620; word-break: break-word; }
.dyx-origin { flex: 0 0 auto; display: inline-flex; align-items: center; height: 22px; padding: 0 7px; border-radius: 6px; background: var(--tint); color: var(--dsw-alias-label-secondary); font-size: 11.5px; white-space: nowrap; }
.dyx-summary { margin: 8px 0 0; font-size: 12.8px; line-height: 1.65; color: var(--dsw-alias-label-primary); word-break: break-word; }
.dyx-points { margin: 9px 0 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 6px; }
.dyx-points li { position: relative; padding-left: 12px; font-size: 12.4px; line-height: 1.6; color: var(--dsw-alias-label-secondary); word-break: break-word; }
.dyx-points li::before { content: ''; position: absolute; left: 1px; top: .63em; width: 4px; height: 4px; border-radius: 50%; background: var(--dsw-alias-brand-primary); opacity: .75; }
.dyx-steps { margin: 7px 0 0; padding-left: 19px; display: flex; flex-direction: column; gap: 5px; font-size: 12.4px; line-height: 1.6; color: var(--dsw-alias-label-primary); word-break: break-word; }
.dyx-pitfalls { margin: 8px 0 0; padding: 9px 11px; list-style: none; border-radius: 10px; background: var(--tint); display: flex; flex-direction: column; gap: 4px; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.dyx-label { margin-top: 11px; font-size: 12px; font-weight: 650; letter-spacing: .03em; color: var(--dsw-alias-label-secondary); }
.dyx-sources { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 7px; }
.dyx-source { max-width: 100%; overflow: hidden; padding: 3px 8px; border: 0; border-radius: 6px; background: var(--tint); color: var(--dsw-alias-label-secondary); font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 11.5px; line-height: 1.5; text-align: left; text-overflow: ellipsis; white-space: nowrap; cursor: pointer; }
.dyx-source:hover { color: var(--dsw-alias-label-primary); }
.dyx-entry-foot { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 11px; }
.dyx-foot-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.dyx-fine { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.dyx-empty { padding: 42px 0; text-align: center; font-size: 12.8px; line-height: 1.65; color: var(--dsw-alias-label-secondary); }
.dyx-toggle-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 11px 0; border-top: 1px solid var(--dsw-alias-border-l1); }
.dyx-toggle-row:first-of-type { border-top: 0; padding-top: 0; }
.dyx-toggle-copy { min-width: 0; }
.dyx-toggle-label { font-size: 13px; line-height: 1.45; font-weight: 550; }
.dyx-toggle-hint { margin-top: 3px; font-size: 12px; line-height: 1.55; color: var(--dsw-alias-label-secondary); }
.dyx-switch {
  flex: 0 0 auto;
  position: relative;
  width: 42px;
  height: 24px;
  margin-top: 1px;
  padding: 0;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: var(--tint);
  cursor: pointer;
  transition: background .16s ease;
}
.dyx-switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: var(--dsw-alias-label-secondary);
  transition: transform .16s ease, background .16s ease;
}
.dyx-switch[aria-checked="true"] { background: #3568e7; border-color: transparent; }
.dyx-switch[aria-checked="true"]::after { transform: translateX(18px); background: white; }
.dyx-setting-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 11px 0; border-top: 1px solid var(--dsw-alias-border-l1); font-size: 13px; }
.dyx-setting-row .dyx-setting-copy { min-width: 0; }
.dyx-setting-row .dyx-select { flex: 0 0 auto; max-width: 170px; }
.dyx-config-tabs { border-bottom: 1px solid var(--line); margin-bottom: 18px; flex-wrap: wrap; }
.dyx-config-title { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.dyx-config-title h2 { margin: 0; }
.dyx-config .dyx-model-row { gap: 6px; }
.dyx-config .dyx-setting-row { flex-wrap: wrap; }
.dyx-config .dyx-setting-copy { flex: 1 1 190px; overflow-wrap: anywhere; }
.dyx-config .dyx-setting-row select { max-width: min(100%, 320px); text-overflow: ellipsis; }
.dyx-config .dyx-model-result { color: var(--blue); font-size: 12px; }
.dyx-config .dyx-model-result.is-error { color: var(--dsw-alias-state-error-primary); }
.dyx-config .dyx-actions-note { margin: 6px 0 12px; }
.dyx-profile-wide { display: grid; gap: 6px; min-width: 0; font-size: 13px; }
.dyx-config textarea { width: 100%; min-height: 82px; padding: 10px; line-height: 1.6; resize: vertical; }
.dyx-profile-footer { display: flex; align-items: center; flex-wrap: wrap; gap: 10px 16px; margin-top: 12px; }
.dyx-profile-footer .dyx-toggle-hint { flex: 1 1 220px; margin: 0; }
.dyx-profile-footer .dyx-btn { min-width: 76px; margin-left: auto; }
.dyx-profile-footer .dyx-btn:disabled {
  background: var(--dsw-alias-bg-layer-2, var(--surface)); color: var(--muted);
  border-color: var(--line); box-shadow: none; opacity: 1;
}
.dyx-speech-edit { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; width: 320px; max-width: 100%; }
.dyx-model-box .dyx-role .dyx-speech-edit .dyx-select { flex: 1 1 120px; width: 0; min-width: 0; }
.dyx-speech-edit .dyx-input { flex: 1 1 120px; width: 0; }
.dyx-speech-edit .dyx-btn { min-height: 36px; }
.dyx-output-source { display: inline-flex; flex-wrap: wrap; padding: 3px; border-radius: 9px; gap: 3px; width: fit-content; background: var(--line); }
.dyx-output-source button { min-width: 76px; min-height: 29px; color: var(--muted); }
.dyx-output-source [aria-pressed="true"] { color: var(--blue); background: var(--surface); box-shadow: 0 1px 2px #0001; border-radius: 7px; }
.dyx-output-editor { margin: 4px 0 12px; font-size: 13px; }
.dyx-output-buttons, .dyx-output-address { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: flex-end; gap: 8px; }
.dyx-output-buttons .dyx-mini { margin-right: auto; order: -1; }
.dyx-output-form { display: grid; gap: 10px; background: var(--dsw-alias-bg-layer-2, var(--tint)); border-radius: 10px; padding: 14px; min-width: 0; grid-template-columns: minmax(0,1fr); }
.dyx-output-field { display: grid; gap: 5px; grid-template-columns: minmax(0,1fr); min-width: 0; font-size: 12px; overflow-wrap: anywhere; }
.dyx-output-field input, .dyx-output-field .dyx-select { width: 100%; min-width: 0; text-overflow: ellipsis; }
.dyx-output-address .dyx-output-field { flex: 1 1 190px; }
.dyx-output-address .dyx-btn { min-height: 36px; }
.dyx-output-voice { flex: 1; padding: 8px 12px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2, var(--tint)); }
.dyx-output-error { margin: 2px 0 8px; font-size: 12px; color: var(--dsw-alias-state-error-primary); }
.dyx-hints { display: flex; flex-wrap: wrap; gap: 6px; width: 100%; }
.dyx-hint { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 6px; background: var(--tint); color: var(--blue); font-size: 12px; max-width: 100%; overflow-wrap: anywhere; }
.dyx-hint small { font-size: 11px; }
.dyx-hint button { color: inherit; background: transparent; border: 0; cursor: pointer; padding: 0 2px; font-size: 15px; }
.dyx-model-box .dyx-role { flex-wrap: wrap; padding: 16px 0; }
.dyx-model-box .dyx-role .dyx-setting-copy { flex: 1 1 230px; }
.dyx-model-box .dyx-role .dyx-select { width: 320px; max-width: 100%; text-overflow: ellipsis; }
.dyx-model-box > .dyx-config-title + .dyx-actions-note { margin-bottom: 15px; }
.dyx-speech-setup { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin: 4px 0 8px; padding: 12px 14px; background: var(--tint); border-radius: 9px; font-size: 13px; }
.dyx-speech-setup strong { font-weight: 600; }
.dyx-speech-setup .dyx-btn { color: var(--blue); min-width: 65px; }
.dyx-voice-config { margin-top: 6px; padding: 20px 0 14px; border-block: 1px solid var(--line); }
.dyx-voice-title { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dyx-voice-title h3 { font-size: 16px; line-height: 24px; margin: 0; font-weight: 620; }
.dyx-audio-mode { display: inline-flex; align-items: center; gap: 5px; color: var(--muted); font-size: 12px; }
.dyx-audio-mode::before { content: ''; width: 6px; height: 6px; border-radius: 50%; background: #29a688; }
.dyx-audio-mode.is-remote::before { background: #dd9129; }
.dyx-align { padding: 12px 14px; border-radius: 9px; background: var(--tint); font-size: 13px; overflow-wrap: anywhere; }
.dyx-align .dyx-audio-mode.is-off::before { background: var(--muted); }
.dyx-align .dyx-toggle-row { padding: 8px 0 0; border: 0; }
.dyx-align-row { display: flex; gap: 6px 10px; align-items: center; flex-wrap: wrap; margin-top: 8px; }
.dyx-align-row:first-child { margin-top: 0; }
.dyx-align-row progress { flex: 1; min-width: 64px; width: 100px; accent-color: var(--blue); }
.dyx-align .dyx-input { margin-top: 8px; width: 100%; box-sizing: border-box; }
.dyx-align .dyx-output-error { margin: 8px 0 0; }
.dyx-voice-steps { list-style: none; padding: 0; margin: 18px 0 0; }
.dyx-voice-step { position: relative; padding-left: 34px; }
.dyx-voice-step:not(:last-child) { padding-bottom: 18px; }
.dyx-voice-step:not(:last-child)::after { content: ''; position: absolute; top: 27px; bottom: 5px; left: 10px; border-left: 1px solid var(--line); }
.dyx-voice-step h4 { display: flex; align-items: baseline; flex-wrap: wrap; gap: 3px 10px; margin: 0 0 5px; font-size: 14px; line-height: 22px; font-weight: 620; }
.dyx-step-number { position: absolute; top: 0; left: 0; width: 22px; height: 22px; border-radius: 50%; background: var(--tint); color: var(--blue); text-align: center; font-size: 12px; font-weight: 650; }
.dyx-step-example { font-size: 12px; color: var(--muted); font-weight: 400; }
.dyx-voice-step .dyx-setting-row { border-top: none; padding: 8px 0; }
.dyx-voice-step .dyx-apple-hints { margin: 5px 0 3px 12px; padding: 12px 14px; align-items: flex-start; border-radius: 8px; border-left: 2px solid color-mix(in srgb, var(--blue) 36%, transparent); background: color-mix(in srgb, var(--blue) 5%, var(--surface)); }
.dyx-apple-hints .dyx-setting-copy { font-size: 12px; font-weight: 550; }
.dyx-apple-hints .dyx-toggle-hint, .dyx-hint-optional { font-weight: 400; color: var(--muted); }
.dyx-hint-optional { margin-left: 7px; font-size: 11px; }
.dyx-apple-hints .dyx-speech-edit { width: 306px; }
.dyx-voice-config .dyx-hint { background: var(--surface); border: 1px solid var(--line); }
.dyx-voice-config .dyx-hint small { color: var(--muted); }
.dyx-voice-step .dyx-speech-edit .dyx-link { padding: 0 3px; min-height: 24px; font-size: 12px; }
.dyx-shortcut kbd { padding: 5px 10px; background: var(--tint); border: 1px solid var(--line); border-radius: 6px; font: inherit; }
.dyx-shortcut .dyx-audio-mode { flex-basis: 100%; }
.dyx-shortcut .dyx-audio-mode.is-off::before { background: var(--muted); }
@container (max-width: 730px) {
  .dyx-voice-step { padding-left: 28px; }
  .dyx-voice-step .dyx-setting-row { gap: 7px; }
  .dyx-voice-step .dyx-apple-hints { margin-left: 0; padding: 10px; }
  .dyx-voice-step .dyx-setting-row .dyx-setting-copy { flex-basis: 100%; }
  .dyx-voice-step .dyx-speech-edit, .dyx-model-box .dyx-voice-step .dyx-role .dyx-select { width: 100%; max-width: 100%; }
}
@container (max-width: 560px) {
  .dyx-config-tabs .dyx-tab { max-width: 33%; font-size: 12px; }
}
.dyx-log { padding: 6px 0; }
.dyx-log-row { padding: 13px 0; border-bottom: 1px solid var(--line); display: flex; align-items: flex-start; gap: 10px; font-size: 12.4px; line-height: 1.55; }
.dyx-log-time { flex: 0 0 auto; min-width: 38px; color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.dyx-log-text { min-width: 0; color: var(--dsw-alias-label-primary); word-break: break-word; }
.dyx-log-row.is-warn .dyx-log-text { color: var(--dsw-alias-state-warn-primary); }
.dyx-log-row.is-error .dyx-log-text { color: var(--dsw-alias-state-error-primary); }
.dyx-foot { margin-top: 20px; font-size: 12px; line-height: 1.55; color: var(--muted); }
.dyx-foot-paths, .dyx-foot dl { margin: 0; display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 10px 16px; }
.dyx-foot-paths { grid-template-columns: max-content minmax(0, 1fr) auto; align-items: center; row-gap: 4px; padding: 12px 0; border-block: 1px solid var(--line); }
.dyx-foot-path { font: 11.5px/1.55 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.dyx-foot .dyx-config-title { margin: 10px 0; color: var(--ink); }
.dyx-foot .dyx-config-title h2 { font-size: 14px; font-weight: 620; }
.dyx-foot-models { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; align-items: start; }
.dyx-foot dl { min-width: 0; }
.dyx-foot dl + dl { padding-left: 20px; border-left: 1px solid var(--line); }
.dyx-foot dd { margin: 0; min-width: 0; color: var(--ink); overflow-wrap: anywhere; }
.dyx-foot-note { color: var(--muted); }
@container (max-width: 820px) {
  .dyx-foot-models { grid-template-columns: 1fr; gap: 12px; }
  .dyx-foot dl { grid-template-columns: 7em minmax(0, 1fr); }
  .dyx-foot dl + dl { padding: 12px 0 0; border: none; border-top: 1px solid var(--line); }
}
@container (max-width: 480px) {
  .dyx-foot-paths { grid-template-columns: 1fr auto; gap: 0 8px; }
  .dyx-foot-path { grid-column: 1 / -1; margin-bottom: 8px; }
  .dyx-foot-paths button { grid-column: 2; grid-row: 1; }
  .dyx-foot-paths button:last-child { grid-row: 3; }
  .dyx-foot dl { grid-template-columns: 6em minmax(0, 1fr); column-gap: 10px; }
}
.dyx-skeleton { height: 132px; margin-bottom: 16px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px; background: var(--dsw-alias-bg-layer-1); animation: dyx-pulse 1.6s ease-in-out infinite; }
.dyx-loading-card { padding: 34px 20px; text-align: center; }
.dyx-loading-card .dyx-empty { margin-bottom: 14px; }
.dyx-pet-media {
  position: relative;
  display: block;
  flex: 0 0 auto;
  width: var(--dyx-media-size, 160px);
  height: calc(var(--dyx-media-size, 160px) * 1.1667);
  overflow: hidden;
  pointer-events: none;
  transform-origin: 50% 92%;
  animation: dyx-bob 3.8s ease-in-out infinite;
}
.dyx-pet-video {
  position: absolute;
  top: -18.571%;
  left: -85.417%;
  width: 266.667%;
  height: 128.571%;
  max-width: none;
  object-fit: fill;
  pointer-events: none;
  opacity: 0;
  transition: opacity .2s ease;
}
.dyx-pet-video.is-playing { opacity: 1; }
.dyx-pet-media img { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; pointer-events: none; }
.dyx-pet-layer {
  position: fixed;
  z-index: 80;
  width: 176px;
  padding: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  cursor: grab;
  pointer-events: none;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  font-family: inherit;
}
.dyx-pet-layer.is-dragging { cursor: grabbing; }
.dyx-pet-wrap { display: flex; flex-direction: column; align-items: flex-end; width: 100%; }
.dyx-pet-bubble {
  position: relative;
  max-width: 168px;
  margin: 0 6px 2px 0;
  padding: 7px 10px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 14px 14px 4px 14px;
  background: var(--dsw-alias-bg-overlay);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 1.45;
  text-align: left;
  box-shadow: 0 6px 18px rgba(0, 0, 0, .12);
  pointer-events: auto;
  cursor: grab;
  word-break: break-word;
}
.dyx-pet-stage { position: relative; display: flex; justify-content: center; width: 100%; padding-right: 2px; pointer-events: none; }
.dyx-pet-hit {
  position: absolute;
  top: 52%;
  left: 50%;
  width: calc(var(--dyx-media-size, 126px) * 0.94);
  height: calc(var(--dyx-media-size, 126px) * 1.1667 * 0.96);
  transform: translate(-50%, -50%);
  border-radius: 50%;
  pointer-events: auto;
  cursor: grab;
}
.dyx-pet-layer.is-dragging .dyx-pet-hit, .dyx-pet-layer.is-dragging .dyx-pet-bubble { cursor: grabbing; }
.dyx-pet-hint { margin: 4px 6px 0 0; font-size: 11px; line-height: 1.25; color: var(--dsw-alias-label-secondary); text-align: right; opacity: .92; pointer-events: none; }
@keyframes dyx-bob {
  0%, 100% { transform: translateY(0) rotate(-1deg); }
  50% { transform: translateY(-5px) rotate(1.4deg); }
}
@keyframes dyx-pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: .48; }
}
@container (max-width: 820px) {
  .dyx-inner { padding: 24px 22px 60px; }
  .dyx-overview { padding: 26px; }
  .dyx-hero-art { right: 6%; }
  .dyx-stat + .dyx-stat { margin-left: 27px; padding-left: 27px; }
  .dyx-actions .dyx-btn { padding-inline: 12px; }
}
@container (max-width: 680px) {
  .dyx-inner { padding: 18px 16px 48px; }
  .dyx-header { gap: 10px; margin-bottom: 16px; }
  .dyx-header h1 { font-size: 21px; }
  .dyx-overview { padding: 22px 18px 16px; }
  .dyx-overview::before { background: linear-gradient(100deg, var(--tint) 0% 36%, transparent 90%); }
  .dyx-hero-art { top: 55px; right: 5%; }
  .dyx-hero-art .dyx-pet-media { --dyx-media-size: 82px !important; }
  .dyx-stats { max-width: 76%; }
  .dyx-actions { gap: 7px; }
  .dyx-actions .dyx-btn { padding-inline: 8px; min-height: 36px; }
  .dyx-stat dd { font-size: 28px; }
  .dyx-toolbar { margin-top: 12px; }
  .dyx-root { gap: 12px; padding: 18px 0; }
  .dyx-card { padding: 16px; }
}
@container (max-width: 560px) {
  .dyx-schedule, .dyx-tab svg, .dyx-stat-label svg { display: none; }
  .dyx-stat + .dyx-stat { margin-left: 16px; padding-left: 16px; }
  .dyx-stats { margin-bottom: 22px; }
  .dyx-tab { font-size: 13px; gap: 4px; }
  .dyx-actions .dyx-btn { font-size: 12px; gap: 4px; flex: 1 1 auto; }
  .dyx-root { grid-template-columns: auto minmax(0, 1fr) auto; gap: 8px 12px; }
  .dyx-root-meta { grid-column: 2; justify-content: flex-start; }
  .dyx-root .dyx-mini { grid-row: 1; grid-column: 3; }
  .dyx-root .dyx-track { display: none; }
  .dyx-input.is-path { flex-basis: 100%; }
  .dyx-setting-row { flex-wrap: wrap; }
  .dyx-setting-copy { flex: 1 1 140px; }
}
@container (max-width: 440px) {
  .dyx-inner { padding-inline: 12px; }
  .dyx-toolbar .dyx-btn { margin: 5px 0 10px auto; }
  .dyx-tabs { width: 100%; justify-content: space-between; gap: 6px; }
  .dyx-tab { padding: 12px 0; }
  .dyx-toolbar { border: 0; }
  .dyx-tabs { border-bottom: 1px solid var(--line); }
  .dyx-root { padding-top: 9px; }
  .dyx-overview { padding: 18px 12px 14px; }
  .dyx-hero-art { right: 3%; top: 51px; }
  .dyx-hero-art .dyx-pet-media { --dyx-media-size: 74px !important; }
  .dyx-stat-label { font-size: 12px; }
  .dyx-stat + .dyx-stat { padding-left: 12px; margin-left: 12px; }
  .dyx-actions .dyx-btn svg { display: none; }
  .dyx-entry-head { flex-wrap: wrap; }
}
@container (max-width: 359px) {
  .dyx-hero-art { display: none; }
  .dyx-stats { max-width: 100%; }
  .dyx-overview::before { background: color-mix(in srgb, var(--tint) 90%, transparent); }
}
@media (prefers-reduced-motion: reduce) {
  .dyx-pet-media, .dyx-dot.is-busy, .dyx-skeleton { animation: none !important; }
  .dyx-btn, .dyx-switch, .dyx-switch::after { transition: none !important; }
}
`;

    function cx(...values) {
      return values.filter(Boolean).join(' ');
    }

    function getError(error) {
      return error instanceof Error ? error.message : String(error || '');
    }

    async function api(pathname, options) {
      let response;
      try {
        response = await fetch(API_BASE + pathname, {
          credentials: 'same-origin',
          cache: 'no-store',
          ...(options || {}),
        });
      } catch {
        throw new Error('网络好像断了，稍后再试。');
      }
      let data = null;
      try { data = await response.json(); } catch {}
      if (!response.ok || !data || data.ok === false) {
        throw new Error((data && data.error) || `请求失败（${response.status}）`);
      }
      return data;
    }

    async function getState() {
      const data = await api('/state');
      return data.state;
    }

    async function getPet() {
      return api('/pet');
    }

    async function runAction(action, payload, signal) {
      return api('/action', {
        method: 'POST', signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...(payload || {}) }),
      });
    }

    function formatTime(ts) {
      if (!ts) return '';
      const date = new Date(ts);
      if (Number.isNaN(date.getTime())) return '';
      const now = new Date();
      const sameDay = date.toDateString() === now.toDateString();
      try {
        return new Intl.DateTimeFormat(undefined, sameDay
          ? { hour: '2-digit', minute: '2-digit', hour12: false }
          : { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
      } catch {
        return sameDay ? `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}` : `${date.getMonth() + 1}/${date.getDate()}`;
      }
    }

    function baseName(value) {
      return String(value || '').split(/[\\/]/).filter(Boolean).pop() || String(value || '');
    }

    function originLabel(t, origin) {
      return t(origin === 'voice' ? 'memoryOriginVoice' : origin === 'ai' ? 'memoryOriginAi' : origin === 'manual' ? 'memoryOriginManual' : 'memoryOriginLocal');
    }

    const petAssetCache = {
      promise: null,
      urls: { idle: '', explore: '', sort: '', think: '', celebrate: '', oops: '', logo: '' },
    };
    const PET_ASSET_BY_STATE = {
      idle: 'idle',
      exploring: 'explore',
      sorting: 'sort',
      thinking: 'think',
      celebrating: 'celebrate',
      oops: 'oops',
    };

    async function fetchPetAsset(name) {
      const response = await fetch(`${API_BASE}/assets/${name}?v=${name === 'logo.png' ? 4 : 3}`, {
        credentials: 'same-origin',
        cache: 'force-cache',
      });
      if (!response.ok) throw new Error(`asset ${name} returned ${response.status}`);
      return URL.createObjectURL(await response.blob());
    }

    function loadPetAssets() {
      if (!petAssetCache.promise) {
        petAssetCache.promise = Promise.all([
          fetchPetAsset('idle.webm').catch(() => ''),
          fetchPetAsset('explore.webm').catch(() => ''),
          fetchPetAsset('sort.webm').catch(() => ''),
          fetchPetAsset('think.webm').catch(() => ''),
          fetchPetAsset('celebrate.webm').catch(() => ''),
          fetchPetAsset('oops.webm').catch(() => ''),
          fetchPetAsset('logo.png').catch(() => ''),
        ]).then(([idle, explore, sort, think, celebrate, oops, logo]) => {
          petAssetCache.urls = { idle, explore, sort, think, celebrate, oops, logo };
          return petAssetCache.urls;
        });
      }
      return petAssetCache.promise;
    }

    function usePetAssets() {
      const ready = Boolean(petAssetCache.urls.idle || petAssetCache.urls.logo);
      const [assets, setAssets] = useState(() => (ready ? petAssetCache.urls : null));
      useEffect(() => {
        let alive = true;
        loadPetAssets().then((urls) => {
          if (alive) setAssets(urls);
        }).catch(() => {});
        return () => {
          alive = false;
        };
      }, []);
      return assets;
    }

    function PetMedia(props) {
      const t = props.t;
      const kind = props.kind || 'idle';
      const size = props.size || 160;
      const assets = usePetAssets();
      const [playing, setPlaying] = useState(false);
      const reducedMotion = typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const assetKey = PET_ASSET_BY_STATE[kind] || 'idle';
      const videoUrl = assets && !reducedMotion ? (assets[assetKey] || assets.idle) : '';
      const logoUrl = (assets && assets.logo) || FALLBACK_LOGO;
      useEffect(() => {
        setPlaying(false);
      }, [videoUrl]);
      return h('div', {
        className: 'dyx-pet-media',
        style: { '--dyx-media-size': `${size}px` },
        role: 'img',
        'aria-label': t(videoUrl && playing ? 'petImageAltAnimated' : 'petImageAltStatic'),
      },
        !playing && logoUrl
          ? h('img', { src: logoUrl, alt: '', draggable: false })
          : null,
        videoUrl
          ? h('video', {
              key: videoUrl,
              className: `dyx-pet-video${playing ? ' is-playing' : ''}`,
              src: videoUrl,
              autoPlay: true,
              loop: true,
              muted: true,
              playsInline: true,
              preload: 'auto',
              'aria-hidden': true,
              onCanPlay: (event) => {
                const attempt = event.currentTarget.play ? event.currentTarget.play() : null;
                if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
              },
              onPlaying: () => setPlaying(true),
              onError: () => setPlaying(false),
              ref: (element) => {
                if (!element) return;
                element.muted = true;
                const attempt = element.play ? element.play() : null;
                if (attempt && typeof attempt.catch === 'function') attempt.catch(() => {});
              },
            })
          : null
      );
    }

    function SidebarIcon(props) {
      const size = props.size || 20;
      const assets = usePetAssets();
      return h('img', {
        src: (assets && assets.logo) || FALLBACK_LOGO,
        width: size,
        height: size,
        alt: '',
        draggable: false,
        'aria-hidden': true,
        style: { display: 'block', objectFit: 'contain' },
      });
    }

    function SourceList(props) {
      const t = props.t;
      const items = props.sources || [];
      if (!items.length) return null;
      return h('div', null,
        h('div', { className: 'dyx-sources' },
          items.map((source, index) => h('button', {
            type: 'button',
            className: 'dyx-source',
            key: `${source.path || source.label}-${index}`,
            title: source.path || source.label || '',
            'aria-label': `${t('copy')}: ${source.path || source.label || ''}`,
            onClick: () => props.onCopy?.(source.path || source.label || ''),
          }, baseName(source.label || source.path || '')))
        )
      );
    }

    function Toggle(props) {
      return h('div', { className: 'dyx-toggle-row' },
        h('div', { className: 'dyx-toggle-copy' },
          h('div', { className: 'dyx-toggle-label' }, props.label),
          props.hint ? h('div', { className: 'dyx-toggle-hint' }, props.hint) : null
        ),
        h('button', {
          type: 'button',
          className: 'dyx-switch',
          role: 'switch',
          'aria-checked': Boolean(props.checked),
          'aria-label': props.label,
          disabled: Boolean(props.disabled),
          onClick: () => props.onChange(!props.checked),
        })
      );
    }

    function MemoryEntry(props) {
      const { t, memory, busy, onForget, onCopy } = props;
      const points = Array.isArray(memory.points) ? memory.points : [];
      return h('details', { className: 'dyx-entry' },
        h('summary', null,
          h('div', { className: 'dyx-entry-intro' },
            h('div', { className: 'dyx-entry-head' },
              h('h3', { className: 'dyx-entry-title' }, memory.title),
              h('span', { className: 'dyx-origin' }, originLabel(t, memory.origin))
            ),
            memory.summary ? h('p', { className: 'dyx-summary' }, memory.summary) : null,
            h('span', { className: 'dyx-fine' }, formatTime(memory.updatedAt))
          ),
          icon('down')
        ),
        h('div', { className: 'dyx-entry-body' },
          points.length ? h('ul', { className: 'dyx-points' }, points.map((point, index) => h('li', { key: index }, point))) : null,
          memory.sources && memory.sources.length ? h('div', null,
            h('div', { className: 'dyx-label' }, t('memorySources')),
            h(SourceList, { t, sources: memory.sources, onCopy })
          ) : null,
          h('div', { className: 'dyx-entry-foot' },
            h('button', {
              type: 'button', className: 'dyx-mini is-danger', disabled: busy,
              'aria-label': `${t('memoryForget')}: ${memory.title}`,
              onClick: () => onForget(memory),
            }, t('memoryForget'))
          )
        )
      );
    }

    function SkillEntry(props) {
      const { t, skill, busy, pending, onInstall, onForget, onCopy } = props;
      const steps = Array.isArray(skill.steps) ? skill.steps : [];
      const pitfalls = Array.isArray(skill.pitfalls) ? skill.pitfalls : [];
      const installing = pending === `installSkill:${skill.id}` || pending === `updateSkill:${skill.id}`;
      const installed = Boolean(skill.installedName);
      const outdated = Boolean(skill.installedOutdated);
      const installLabel = installing
        ? t('skillInstalling')
        : installed && !outdated
          ? t('skillInstalled')
          : outdated
            ? t('skillUpdate')
            : t('skillInstall');
      return h('details', { className: 'dyx-entry' },
        h('summary', null,
          h('div', { className: 'dyx-entry-intro' },
            h('div', { className: 'dyx-entry-head' },
              h('h3', { className: 'dyx-entry-title' }, skill.name),
              h('div', { className: 'dyx-foot-actions' },
                installed && !outdated ? h('span', { className: 'dyx-origin' }, t('skillInstalled')) : null,
                outdated ? h('span', { className: 'dyx-origin' }, t('skillOutdated')) : null,
                h('span', { className: 'dyx-origin' }, originLabel(t, skill.origin))
              )
            ),
            skill.description ? h('p', { className: 'dyx-summary' }, skill.description) : null,
            h('span', { className: 'dyx-fine' }, formatTime(skill.updatedAt))
          ),
          icon('down')
        ),
        h('div', { className: 'dyx-entry-body' },
          skill.whenToUse ? h('div', null,
            h('div', { className: 'dyx-label' }, t('skillWhen')),
            h('p', { className: 'dyx-summary', style: { marginTop: '4px' } }, skill.whenToUse)
          ) : null,
          steps.length ? h('div', null,
            h('div', { className: 'dyx-label' }, t('skillSteps')),
            h('ol', { className: 'dyx-steps' }, steps.map((step, index) => h('li', { key: index }, step)))
          ) : null,
          pitfalls.length ? h('div', null,
            h('div', { className: 'dyx-label' }, t('skillPitfalls')),
            h('ul', { className: 'dyx-pitfalls' }, pitfalls.map((item, index) => h('li', { key: index }, `· ${item}`)))
          ) : null,
          skill.sources && skill.sources.length ? h('div', null,
            h('div', { className: 'dyx-label' }, t('memorySources')),
            h(SourceList, { t, sources: skill.sources, onCopy })
          ) : null,
          skill.installedName ? h('div', { className: 'dyx-fine', style: { marginTop: '9px' } }, `${t('skillInstalled')}: ${skill.installedName}`) : null,
          h('div', { className: 'dyx-entry-foot' },
            h('div', { className: 'dyx-foot-actions' },
              h('button', {
                type: 'button', className: 'dyx-btn is-small is-primary',
                disabled: busy || (installed && !outdated), 'aria-busy': installing,
                'aria-label': `${installLabel}: ${skill.name}`,
                onClick: () => onInstall(skill),
              }, installLabel),
              h('button', {
                type: 'button', className: 'dyx-mini is-danger', disabled: busy,
                'aria-label': `${t('skillForget')}: ${skill.name}`,
                onClick: () => onForget(skill),
              }, t('skillForget'))
            )
          )
        )
      );
    }

    const icons = {
      settings: 'M9.5 4 10 2h4l.5 2 2.2 1.3 2.1-.5 2 3.4-1.6 1.6v4.4l1.6 1.6-2 3.4-2.1-.5-2.2 1.3-.5 2h-4l-.5-2-2.2-1.3-2.1.5-2-3.4 1.6-1.6V9.8L3.2 8.2l2-3.4 2.1.5z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
      clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',
      compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M16.5 7.5l-2.8 6.2-6.2 2.8 2.8-6.2z',
      folder: 'M2 7V5a2 2 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7z M2 9h20',
      file: 'M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M13 2v7h7 M8 13h8m-8 4h6',
      book: 'M12 5q-5-3-10-1v15q5-2 10 1 5-3 10-1V4q-5-2-10 1v15',
      box: 'm12 2 9 5v10l-9 5-9-5V7z M3 7l9 5 9-5m-9 5v10 M7.5 4.5l9 5',
      layers: 'm12 2 10 5-10 5L2 7z M2 12l10 5 10-5 M2 17l10 5 10-5',
      spark: 'M10 4c1.4 7 2.4 8 9 9-6.6 1-7.6 2-9 9-1.4-7-2.4-8-9-9 6.6-1 7.6-2 9-9z M19 2v6m-3-3h6',
      activity: 'M2 12h5l3-9 4 18 3-9h5',
      usage: 'M4 3v17h17 M9 15v-4m5 4V4m5 11V8',
      shield: 'M12 2Q8 5 3.5 5v6Q4 18 12 22q8-4 8.5-11V5Q16 5 12 2z M8.5 11.5l2.5 2.6 5-5',
      plus: 'M12 5v14M5 12h14',
      trash: 'M3 6h18M9 6V3h6v3m4 0-1 14a2 2 0 0 1-2 1H8a2 2 0 0 1-2-1L5 6m5 4v7m4-7v7',
      play: 'M6 4v16l14-8z',
      pause: 'M8 5v14M16 5v14',
      film: 'M3 5h18v15H3z M3 10h18 M7 5l3 5m3-5 3 5',
      down: 'm6 9 6 6 6-6',
      back: 'm10 5-7 7 7 7M3 12h18',
      close: 'm6 6 12 12M6 18 18 6',
    };

    function icon(name, size = 16) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: icons[name] }));
    }

    function FolderIcon() {
      return h('svg', { width: 40, height: 36, viewBox: '0 0 40 36', 'aria-hidden': true },
        h('path', { fill: '#5486ef', d: 'M2 7Q2 3 6 3h9l5 4h14q4 0 4 4v17H2Z' }),
        h('rect', { x: 5, y: 9, width: 30, height: 16, rx: 2, fill: '#eaf5ff' }),
        h('path', { fill: '#8bc0ff', d: 'M1 15q0-3 3-3h32q3 0 3 3l-2 15q0 3-4 3H7q-4 0-4-3Z' }),
        h('path', { fill: '#739ffa', d: 'M2 22q18 5 36-2l-1 10q0 3-4 3H7q-4 0-4-3Z' })
      );
    }

    // The panorama stays pinned to the right edge as the host panel resizes.
    function Seascape() {
      return h('svg', { className: 'dyx-sea', viewBox: '0 0 620 200', 'aria-hidden': true },
        h('path', { fill: '#fff', opacity: .68, d: 'M170 76q9-17 29-15c4-28 44-30 53-7q19-4 26 11 22-2 29 11z M468 67q16-14 32-11c5-24 31-27 45-16 15-37 71-40 86-2v29Z' }),
        h('path', { fill: '#fff', opacity: .45, d: 'M273 89q13-12 30-10 16-20 36-3 20-3 25 13Z M518 98q15-16 34-12 15-23 44-12l24-8v32Z' }),
        h('path', { fill: '#95bdef', d: 'M156 137Q234 76 296 119T441 140Q503 93 550 116T620 90V156H156Z' }),
        h('path', { fill: '#78a6e1', d: 'M454 138Q490 125 532 126C564 126 594 96 620 105V144Z' }),
        h('path', { fill: '#94d4fc', d: 'M0 136q100-14 288 0t332-6v70H0Z' }),
        h('path', { fill: '#69b5f7', d: 'M0 153Q127 171 239 153T461 152T620 148V200H0Z' }),
        h('path', { fill: '#478fee', opacity: .7, d: 'M0 178Q109 161 249 181T504 172Q584 155 620 173V200H0Z' }),
        h('path', { fill: '#b5e5ff', d: 'M0 162Q198 146 342 182T620 181V200H0Z' }),
        h('path', { fill: 'white', opacity: .8, d: 'M0 177Q160 142 328 189Q165 152 0 194Z M476 200Q567 194 620 171V180Q566 198 476 200Z' }),
        h('path', { fill: 'none', stroke: '#6693ca', strokeWidth: 2, strokeLinecap: 'round', d: 'M314 48q9-1 13 6 2-10 13-12m-45-8q6 0 9 4 2-6 9-7m246 47q7 0 10 5 2-7 9-8' }),
        h('path', { fill: '#fff', d: 'M564 138h14v-25zM581 138h9l-9-17z' }),
        h('path', { fill: '#597fca', d: 'M563 140h29l-4 4h-21Z' }),
        h('path', { fill: 'none', stroke: 'white', strokeLinecap: 'round', strokeWidth: 2, opacity: .8,
          d: 'M540 149h14m8 0h18m-42 12h12m42-5h19M283 148h32m8 0h10m-27 17h16m46 8h31m122 4h14' }),
        h('path', { fill: '#fff', d: 'M533 38q1 9 8 10-7 1-8 10-1-9-8-10 7-1 8-10M356 91q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8M599 16l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z' })
      );
    }

    const OUTPUT_PLUGIN = '@deepseek-ai/dsh-read-aloud-bundle';
    const VOICE_PLUGIN = '@deepseek-ai/dsh-experimental-voice-input-bundle';
    const SENSE_ID = 'sensevoice-local';

    // Use DSH's own management and speech APIs. Only the official voice bundle
    // and its local recognizer are actionable here, never a caller-supplied spec.
    async function speechSetup(ctx, requested) {
      const remote = ctx.get?.('remote');
      const manager = remote?.pluginManager;
      let speech;
      try { speech = await remote?.speech?.catalog(); } catch { /* not mounted until enabled */ }
      const sense = speech?.ok && speech.value.providers.find(item =>
        item.id === SENSE_ID && item.location === 'host-local' && item.name === 'SenseVoiceSmall (INT8)');
      if (sense) {
        const { phase, completedBytes, totalBytes } = sense.preparation;
        if (['ready', 'standby', 'waking'].includes(phase)) return { status: 'ready' };
        if (['checking', 'loading', 'cancelling', 'downloading'].includes(phase)) {
          const progress = totalBytes > 0 && completedBytes >= 0 ? Math.min(100, Math.floor(100 * completedBytes / totalBytes)) : null;
          return { status: phase === 'downloading' ? 'downloading' : 'preparing', progress };
        }
        if (['unprepared', 'cancelled', 'failed'].includes(phase)) {
          const status = phase === 'failed' ? 'retry' : 'model';
          if (requested !== status) return { status };
          const result = await remote.speech.prepare(SENSE_ID);
          if (!result.ok) throw new Error('prepare');
          return { status: 'preparing' };
        }
        return { status: 'manage' };
      }
      return setupBundle(manager, VOICE_PLUGIN, ['speech-to-text', 'speech-to-text-sensevoice'], requested);
    }

    async function setupBundle(manager, bundle, components, requested) {
      if (!manager) return { status: 'manage' };
      const listing = await manager.listBundles({ names: [bundle] });
      const pkg = listing.ok && listing.value.find(item => item.name === bundle);
      if (!pkg?.official || pkg.readOnlyReason || pkg.error) return { status: 'manage' };
      let status, enable;
      if (pkg.availability === 'missing' && pkg.installTarget) {
        const { spec, version } = pkg.installTarget;
        status = 'install';
        enable = () => manager.installBundle(spec, {
          enabled: true, saveExact: true, expected: { name: bundle, version },
        });
      } else if (pkg.availability !== 'missing' && !pkg.enabled) {
        status = 'start';
        enable = () => manager.setBundleEnabled(bundle, true);
      } else {
        // A user can turn off a single component of an otherwise enabled bundle.
        const plugins = await manager.listPlugins();
        const row = pkg.rows?.find(item => components.includes(item.rowId)
          && item.entryId && plugins.ok && plugins.value.some(entry =>
            entry.entryId === item.entryId && !entry.enabled && !entry.readOnlyReason));
        if (!row) return { status: 'manage' };
        status = 'component';
        enable = () => manager.setPluginEnabled(row.entryId, true);
      }
      // Re-read immediately before a click takes effect. A stale Start action
      // must never turn into an installation or model download.
      if (requested !== status) return { status };
      const result = await enable();
      if (!result.ok) throw new Error('activation');
      if (result.value.application === 'restart-required') return { status: 'restart' };
      if (result.value.application !== 'applied') throw new Error('activation');
      return { status: 'starting' };
    }

    function SpeechSetup({ t, inspect, openPlugin, refresh, busy, output = false }) {
      const [setup, setSetup] = useState({ status: 'checking' });
      const [running, setRunning] = useState(false);
      const { status, progress } = setup;
      const pending = ['checking', 'preparing', 'downloading', 'starting', 'ready'].includes(status);
      useEffect(() => {
        if (running || status === 'restart' || status === 'error') return;
        let active = true, timer;
        const check = async () => {
          try {
            const next = await inspect();
            if (!active) return;
            setSetup(next);
            if (next.status === 'ready') await refresh();
            if (active && ['preparing', 'downloading', 'starting'].includes(next.status)) {
              timer = setTimeout(check, 1500);
            }
          } catch { if (active) setSetup({ status: 'manage' }); }
        };
        void check();
        return () => { active = false; clearTimeout(timer); };
      }, [inspect, refresh, running, status === 'restart', status === 'error']);

      const activate = async () => {
        if (running || busy || pending) return;
        if (status === 'manage' || status === 'restart') return openPlugin?.();
        setRunning(true);
        try {
          const next = await inspect(status === 'error' ? undefined : status);
          setSetup(next);
          await refresh();
        } catch { setSetup({ status: 'error' }); }
        finally { setRunning(false); }
      };
      const action = { install: 'speechInstall', model: 'speechInstall', start: 'speechStart',
        component: 'speechStart', retry: 'speechRetry', error: 'speechRetry',
        restart: 'speechManage', manage: 'speechManage' }[status];
      const hint = output && ['install', 'start', 'component'].includes(status) ? 'outputSetup'
        : output && status === 'manage' ? 'outputManage' : 'setup_' + status;
      return h('div', { className: 'dyx-speech-setup' },
        h('div', { className: 'dyx-setting-copy', role: 'status' },
          h('strong', null, t(output ? 'outputPlugin' : 'speechPlugin')),
          h('div', { className: 'dyx-toggle-hint' },
            t(running ? 'setup_running' : hint), status === 'downloading' && progress != null ? ' ' + progress + '%' : null)),
        !pending && action && (action !== 'speechManage' || openPlugin)
          ? h('button', { type: 'button', className: 'dyx-btn is-small', disabled: busy || running, onClick: activate },
              t(running ? 'speechWorking' : action)) : null,
        status === 'error' && openPlugin ? h('button', { type: 'button', className: 'dyx-mini', onClick: openPlugin }, t('speechManage')) : null
      );
    }

    function AlignmentSetup({ t, busy }) {
      const [info, setInfo] = useState(null);
      const [error, setError] = useState('');
      const [directory, setDirectory] = useState(null);
      const [waiting, setWaiting] = useState(false);
      const request = useRef(null);
      const timer = useRef(null);
      const update = useCallback(async (operation = 'status', path) => {
        clearTimeout(timer.current);
        request.current?.abort();
        const controller = request.current = new AbortController();
        if (operation !== 'status') setWaiting(true);
        try {
          const { alignment } = await runAction('alignmentSetup', { operation, directory: path }, controller.signal);
          if (controller.signal.aborted) return;
          setInfo(alignment);
          setError('');
          if (operation === 'select') setDirectory(null);
          if (alignment.state !== 'unsupported') {
            timer.current = setTimeout(() => update(), alignment.progress || alignment.state === 'loading' ? 600 : 4000);
          }
        } catch (err) {
          if (!controller.signal.aborted) setError(err.message);
        } finally {
          if (!controller.signal.aborted) setWaiting(false);
        }
      }, []);
      useEffect(() => {
        void update();
        return () => { clearTimeout(timer.current); request.current?.abort(); };
      }, [update]);
      const hint = text => h('div', { className: 'dyx-toggle-hint' }, text);
      const button = (label, onClick, primary = false, disabled = busy || waiting) =>
        h('button', { type: 'button', className: primary ? 'dyx-btn is-small is-primary' : 'dyx-btn is-small',
          onClick, disabled }, t(label));
      if (error) return h('div', { className: 'dyx-align-row' }, error, button('retry', () => update()));
      if (!info) return hint(t('setup_checking'));
      const { state, progress, enabled, dir, managed, totalBytes, runtimeReady, verified } = info;
      if (state === 'unsupported') return hint(t('align_unsupported'));
      const download = state === 'missing' || info.error === 'invalid';
      const runtime = !runtimeReady || info.error === 'runtime';
      const editing = directory !== null;
      const percent = progress && Math.floor(progress.bytes * 100 / totalBytes);
      return h('div', { className: 'dyx-align' },
        h('div', { className: 'dyx-align-row', role: 'status' },
          h('strong', null, 'Qwen3-ForcedAligner-0.6B-8bit'),
          h('span', { className: cx('dyx-audio-mode', !enabled && 'is-off', state === 'fault' && 'is-remote') }, t('align_' + state)),
          verified && !progress && !info.error ? h('span', { className: 'dyx-audio-mode' }, t('alignPassed')) : null),
        state !== 'missing' && runtimeReady ? h(Toggle, { label: t('alignToggle'), hint: t('alignHint'),
          checked: enabled, disabled: busy || waiting || !!progress || editing,
          onChange: on => update(on ? 'enable' : 'disable') }) : hint(t('alignToggle')),
        !editing ? hint(download ? managed : dir) : null,
        info.error && !progress ? h('div', { className: 'dyx-output-error', role: 'alert' }, t('alignError_' + info.error)) : null,
        progress ? h('div', { className: 'dyx-align-row', role: 'status' },
          t('align_' + progress.phase),
          progress.phase === 'download' ? percent + '%' : null,
          h('progress', { max: totalBytes, value: progress.phase === 'download' ? progress.bytes : undefined,
            'aria-label': t('align_' + progress.phase) }),
          progress.phase !== 'saving' ? button('cancel', () => update('cancel'), false, waiting) : null)
        : h(React.Fragment, null,
          !editing && download ? hint(t('alignSize', { size: (totalBytes / 1e9).toFixed(2) })) : null,
          runtime ? hint(t('alignEnv')) : null,
          editing ? h('input', { className: 'dyx-input', 'aria-label': t('alignPath'), value: directory,
            placeholder: info.defaultDir, spellCheck: false, disabled: waiting, onChange: e => setDirectory(e.target.value) }) : null,
          editing ? h('div', { className: 'dyx-align-row' },
            button('alignApply', () => update('select', directory), true, busy || waiting || !directory.trim()),
            button('cancel', () => setDirectory(null)))
          : h('div', { className: 'dyx-align-row' },
            download || runtime ? button(download ? 'alignInstall' : 'alignRuntime', () => update('install'), true)
              : button('alignCheck', () => update('verify')),
            button(state === 'missing' ? 'alignChoose' : 'alignChange', () => setDirectory(state === 'missing' ? '' : dir)))
        ));
    }

    // Normalize locally so only a bounded mono WAV, without file metadata, leaves the form.
    async function referenceAudio(file, message) {
      if (!file || file.size > 16 * 1024 * 1024) throw new Error(message);
      const ctx = new OfflineAudioContext(1, 1, 24000);
      const decoded = await ctx.decodeAudioData(await file.arrayBuffer()).catch(() => null);
      if (!decoded || decoded.duration < 1 || decoded.duration > 30) throw new Error(message);
      const mixer = new OfflineAudioContext(1, decoded.length, 24000);
      const source = mixer.createBufferSource();
      source.buffer = decoded;
      source.connect(mixer.destination);
      source.start();
      const samples = (await mixer.startRendering()).getChannelData(0);
      const bytes = new Uint8Array(44 + 2 * samples.length);
      const view = new DataView(bytes.buffer);
      const tag = (offset, value) => bytes.set(new TextEncoder().encode(value), offset);
      tag(0, 'RIFF'); tag(8, 'WAVEfmt '); tag(36, 'data');
      for (const [offset, value] of [[4, bytes.length - 8], [16, 16], [24, 24000], [28, 48000], [40, bytes.length - 44]]) {
        view.setUint32(offset, value, true);
      }
      for (const [offset, value] of [[20, 1], [22, 1], [32, 2], [34, 16]]) view.setUint16(offset, value, true);
      for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
      let binary = '';
      for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(binary);
    }

    function OutputEditor({ current, t, busy, refresh }) {
      const [mode, setMode] = useState('');
      const [remote, setRemote] = useState(false);
      const [providers, setProviders] = useState([]);
      const [provider, setProvider] = useState('');
      const [apiKey, setApiKey] = useState('');
      const [voiceIds, setVoiceIds] = useState('');
      const [address, setAddress] = useState('');
      const [model, setModel] = useState('');
      const [catalog, setCatalog] = useState(null);
      const names = catalog?.models || [];
      const automatic = catalog?.voices?.[names.indexOf(model)]?.length || catalog?.uploads?.[names.indexOf(model)];
      const [name, setName] = useState('');
      const [transcript, setTranscript] = useState('');
      const [file, setFile] = useState(null);
      const [running, setRunning] = useState(false);
      const [error, setError] = useState('');
      const locked = busy || running;
      const reset = (cloud, id = '') => {
        setRemote(cloud); setProvider(id); setApiKey(''); setVoiceIds('');
        setAddress(providers.find(item => item.id === id)?.address || '');
        setCatalog(null); setModel(''); setError('');
      };
      const open = value => {
        reset(false); setMode(value); setFile(null); setName(''); setTranscript('');
        if (value === 'add') {
          runAction('outputProviders').then(result => setProviders(result.providers || [])).catch(() => setProviders([]));
        }
      };
      const run = async action => {
        if (locked) return;
        if (action === 'remove' && !window.confirm(t('outputRemoveConfirm', { name: current.name }))) return;
        const endpoint = address.trim();
        if (action === 'add' && remote && !window.confirm(t('outputConfirm', { name: endpoint }))) return;
        if (action === 'upload' && current.remote && !window.confirm(t('outputProviderUpload', { address: current.address }))) return;
        const details = { address: endpoint, ...(remote && { source: 'provider', provider, apiKey: apiKey.trim() }) };
        setRunning(true);
        setError('');
        try {
          if (action === 'list') {
            const result = await runAction('listOutputs', details);
            setCatalog(result);
            setVoiceIds('');
            setModel('');
            return;
          }
          if (action === 'upload') {
            const audio = await referenceAudio(file, t('outputAudioError'));
            await api('/voice-upload', { method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id: current.id, name: name.trim(), transcript: transcript.trim(), audio, confirmedAddress: current.address }) });
          } else if (action === 'remove') {
            await runAction('removeOutput', { id: current.id });
          } else {
            await runAction('addOutput', { ...details, model: model.trim(),
              ...(remote && { voiceIds: voiceIds.trim(), confirmedAddress: endpoint,
                checkUpload: catalog?.uploads?.[names.indexOf(model)] === true }) });
          }
          await refresh();
          open('');
        } catch (e) { setError(getError(e)); }
        finally { setRunning(false); }
      };
      const button = (key, fn, disabled, primary = false) => h('button', { type: 'button',
        className: cx('dyx-btn is-small', primary && 'is-primary'), disabled: locked || disabled,
        onClick: fn }, t(primary && running ? 'speechWorking' : key));
      const field = (label, element) => h('label', { className: 'dyx-output-field' }, t(label), element);
      const input = (value, set, placeholder, maxLength) => h('input', { className: 'dyx-input', value, placeholder,
        maxLength, disabled: locked, autoComplete: 'off', onChange: e => set(e.target.value) });
      const upload = mode === 'upload';
      return h('div', { className: 'dyx-output-editor' },
        !mode ? h('div', { className: 'dyx-output-buttons' },
          button('outputAdd', () => open('add')),
          current?.upload ? button('outputUpload', () => open('upload')) : null,
          current?.address ? h('button', { type: 'button', className: 'dyx-mini is-danger', disabled: locked,
            onClick: () => run('remove') }, t('outputRemove')) : null)
        : h('div', { className: 'dyx-output-form' },
          h('strong', null, t(upload ? 'outputUpload' : 'outputAdd')),
          upload ? h(React.Fragment, null,
            h('div', { className: 'dyx-toggle-hint' }, t('outputUploadHelp', { address: current.address })),
            field('outputName', input(name, setName, t('outputNameExample'), 40)),
            field('outputAudio', h('input', { type: 'file', accept: 'audio/*', disabled: locked,
              onChange: e => setFile(e.target.files?.[0]) })),
            field('outputTranscript', input(transcript, setTranscript, t('outputTranscriptHelp'), 500)))
          : h(React.Fragment, null,
            h('div', { className: 'dyx-output-source', role: 'group', 'aria-label': t('outputOrigin') },
              [false, true].map(cloud => h('button', { type: 'button', key: String(cloud), className: 'dyx-mini',
                'aria-pressed': remote === cloud, disabled: locked, onClick: () => { if (remote !== cloud) reset(cloud); } },
                t(cloud ? 'outputProvider' : 'outputLocalService')))),
            remote ? field('outputProviderPick', h('select', { 'aria-label': t('outputProviderPick'), className: 'dyx-select', value: provider, disabled: locked,
              onChange: e => reset(true, e.target.value) },
              h('option', { value: '' }, t('outputProviderCustom')),
              providers.map(item => h('option', { key: item.id, value: item.id }, 'DSH · ' + item.name)))) : null,
            h('div', { className: 'dyx-toggle-hint' }, t(!remote ? 'outputAddressHelp' : provider ? 'outputProviderBound' : 'outputProviderHint')),
            remote && !provider ? field('outputKey', h('input', { type: 'password', className: 'dyx-input',
              autoComplete: 'new-password', disabled: locked, value: apiKey, maxLength: 4096, placeholder: t('outputKeyHint'),
              onChange: e => { setApiKey(e.target.value); setCatalog(null); } })) : null,
            h('div', { className: 'dyx-output-address' },
              field('outputAddress', h('input', { className: 'dyx-input', value: address, disabled: locked, readOnly: !!provider,
                placeholder: remote ? 'https://api.example.com/v1' : 'http://127.0.0.1:8083/v1', maxLength: 512,
                onChange: e => { setAddress(e.target.value); setCatalog(null); setModel(''); setVoiceIds(''); } })),
              button('outputFetch', () => run('list'), !address.trim())),
            field('outputModelName', names.length
              ? h('select', { 'aria-label': t('outputModelName'), className: 'dyx-select', value: model, disabled: locked, onChange: e => {
                  setVoiceIds('');
                  if (e.target.value === '#manual') { setCatalog(null); setModel(''); }
                  else setModel(e.target.value);
                } }, h('option', { value: '' }, t('outputPick')),
                remote ? h('option', { value: '#manual' }, t('outputManual')) : null,
                names.map(value => h('option', { key: value, value }, value)))
              : input(model, setModel, t(remote ? 'outputProviderModel' : 'outputTypeModel'), 160)),
            remote ? field('outputVoiceIds', input(voiceIds, setVoiceIds, t(automatic ? 'outputAutoVoice' : 'outputVoiceExample'), 2048)) : null),
          h('div', { className: 'dyx-output-buttons' },
            button('outputCancel', () => open('')),
            button(upload ? 'outputUploadSave' : 'outputAddSave', () => run(mode),
              upload ? !name.trim() || !transcript.trim() || !file : !address.trim() || !model.trim() || (remote && !automatic && !voiceIds.trim()), true))),
        error ? h('div', { className: 'dyx-output-error', role: 'alert' }, error) : null
      );
    }

    function OutputPreview({ t, id, disabled, onError }) {
      const [playing, setPlaying] = useState(false);
      const request = useRef(null);
      useEffect(() => () => request.current?.abort(), []);
      const preview = async () => {
        if (request.current) return request.current.abort();
        const controller = new AbortController();
        request.current = controller;
        setPlaying(true);
        onError('');
        try {
          await runAction('previewOutput', { expectedOutput: id }, controller.signal);
        } catch (error) {
          if (!controller.signal.aborted) onError(getError(error));
        } finally {
          request.current = null;
          setPlaying(false);
        }
      };
      return h('button', { type: 'button', className: 'dyx-btn is-small', disabled: disabled && !playing,
        onClick: preview }, t(playing ? 'outputPlaying' : 'outputPreview'));
    }

    function ShortcutEditor({ t, settings, desktop, busy, execute }) {
      const current = settings.voiceShortcut ?? 'Fn';
      const [draft, setDraft] = useState(null);
      const editing = draft !== null;
      const status = current === 'off' ? 'off' : !desktop?.running ? 'desktop'
        : settings.voiceModel === 'off' ? 'model' : desktop.shortcut?.key === current ? desktop.shortcut.status : 'wait';
      const label = value => value.replace('Command+', '⌘ ').replace('Control+', '⌃ ')
        .replace('Alt+', '⌥ ').replace('Shift+', '⇧ ');
      const save = async value => {
        if (await execute('updateSettings', { settings: { voiceShortcut: value } }, () => t('toastSaved'))) setDraft(null);
      };
      const record = e => {
        if (e.key === 'Tab') return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') return setDraft(null);
        if (e.repeat || ['Meta', 'Control', 'Alt', 'Shift'].includes(e.key)) return;
        const key = e.code.replace(/^(Key|Digit)/, '');
        const fnKey = /^F([1-9]|1[0-9])$/.test(key);
        const modified = e.metaKey || e.ctrlKey || e.altKey;
        if ((!fnKey && !/^(?:[A-Z0-9]|Space)$/.test(key)) || (!modified && (!fnKey || e.shiftKey))) return setDraft('');
        setDraft([e.metaKey && 'Command', e.ctrlKey && 'Control', e.altKey && 'Alt',
          e.shiftKey && 'Shift', key].filter(Boolean).join('+'));
      };
      const button = (name, onClick, primary = false, disabled = false) => h('button', {
        type: 'button', className: primary ? 'dyx-btn is-small' : 'dyx-link', disabled: busy || disabled, onClick,
      }, t(name));
      return h('div', { className: 'dyx-setting-row dyx-role dyx-shortcut' },
        h('span', { className: 'dyx-setting-copy' }, t('voiceShortcut'),
          h('span', { className: 'dyx-toggle-hint', style: { display: 'block' } }, t(editing ? 'shortcutKeys' : 'shortcutHelp'))),
        editing ? h('div', { className: 'dyx-speech-edit' },
          h('input', { className: 'dyx-input', autoFocus: true, readOnly: true, disabled: busy,
            'aria-label': t('shortcutRecord'), placeholder: t('shortcutRecord'), value: label(draft), onKeyDown: record }),
          button('saveWakeWord', () => save(draft), true, !draft || draft === current),
          button('cancel', () => setDraft(null)))
        : h('div', { className: 'dyx-speech-edit' },
          current === 'off' ? null : h('kbd', null, current === 'Fn' ? t('shortcutFn') : label(current)),
          button('shortcutChange', () => setDraft(''), true),
          current === 'Fn' ? null : button('shortcutReset', () => save('Fn')),
          current === 'off' ? null : button('shortcutDisable', () => save('off')),
          h('span', { role: 'status', className: cx('dyx-audio-mode', status === 'ready' ? ''
            : ['conflict', 'unavailable'].includes(status) ? 'is-remote' : 'is-off') }, t('shortcut_' + status))));
    }

    function SpeechEditor({ field, t, settings, busy, execute }) {
      const [draft, setDraft] = useState(null);
      const wake = field === 'wakeWord';
      const word = settings.wakeWord || 'DeepSeek';
      const implicit = field === 'wakeAppleHints' ? word : '';
      const hints = (Array.isArray(settings[field]) ? settings[field] : [])
        .filter(hint => hint.toLowerCase() !== implicit.toLowerCase());
      const value = draft ?? (wake ? word : '');
      const additions = value.split(/[,，、;；\n]+/u).map(term => term.trim()).filter(Boolean);
      const save = async (next, clear = true) => {
        if (await execute('updateSettings', { settings: { [field]: next } }, () => t('toastSaved')) && clear) setDraft(null);
      };
      const submit = e => {
        e.preventDefault();
        if (!busy && value.trim()) void save(wake ? value.trim() : [...hints, ...additions.filter(
          term => term.toLowerCase() !== implicit.toLowerCase())]);
      };
      return h('div', { className: cx('dyx-setting-row dyx-role', !wake && 'dyx-apple-hints') },
        h('span', { className: 'dyx-setting-copy' }, t(wake ? field : 'appleVocabulary'),
          wake ? null : h('span', { className: 'dyx-hint-optional' }, t('hintOptional')),
          h('span', { className: 'dyx-toggle-hint', style: { display: 'block' } }, t(wake ? 'wakeWordHelp' : 'hintNote'))),
        h('form', { className: 'dyx-speech-edit', onSubmit: submit },
          h('input', { className: 'dyx-input', 'aria-label': t(field), autoComplete: 'off', disabled: busy,
            placeholder: t(wake ? 'wakeWordInput' : 'hintExample'), value, maxLength: wake ? 24 : 3200,
            onChange: e => setDraft(e.target.value),
            onKeyDown: e => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault(); } }),
          h('button', { type: 'submit', className: 'dyx-btn is-small',
            disabled: busy || (wake ? !value.trim() || value.trim() === word : !additions.length),
          }, t(wake ? 'saveWakeWord' : 'hintAdd')),
          wake && word !== 'DeepSeek' ? h('button', { className: 'dyx-link', type: 'button', disabled: busy,
            onClick: () => save('DeepSeek') }, t('wakeWordReset')) : null,
          implicit || hints.length ? h('div', { className: 'dyx-hints' },
            implicit ? h('span', { className: 'dyx-hint' }, implicit, h('small', null, t('hintDefault'))) : null,
            hints.map(hint => h('span', { key: hint, className: 'dyx-hint' }, hint,
              h('button', { type: 'button', 'aria-label': t('hintDelete', { hint }), disabled: busy,
                onClick: () => save(hints.filter(item => item !== hint), false) }, '×')))) : null
        )
      );
    }

    function TokenUsage({ usage, t }) {
      const [period, setPeriod] = useState('all');
      const [purpose, setPurpose] = useState('all');
      const purposes = { all: 'usageAny', voice: 'voiceModel', distill: 'actionsAi', story: 'desktopModel', chatter: 'chatterModel' };
      const periods = { today: 'usageToday', week: 'usageWeek', month: 'usageMonth', all: 'usageAll' };
      const filter = (label, entries, value, change) => h('select', {
        className: 'dyx-select', 'aria-label': t(label), value, onChange: e => change(e.target.value),
      }, Object.entries(entries).map(([key, title]) => h('option', { key, value: key }, t(title))));
      const rows = purpose === 'all' ? usage[period] : usage[period]
        .filter(row => row.byPurpose[purpose])
        .map(row => ({ ...row, ...row.byPurpose[purpose], byPurpose: { [purpose]: row.byPurpose[purpose] } }))
        .sort((a, b) => b.total - a.total);
      const sums = { input: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0, calls: 0, missing: 0 };
      for (const row of rows) for (const key of Object.keys(sums)) sums[key] += row[key] ?? 0;
      const fmt = n => n.toLocaleString();
      const known = row => row.calls > row.missing;
      const tokens = (row, key) => known(row) ? fmt(row[key]) : '—';
      const inputBreakdown = row => {
        if (!known(row)) return null;
        const { input, uncached = 0, cacheRead = 0, cacheWrite = 0 } = row;
        const legacy = input - uncached - cacheRead - cacheWrite;
        const parts = legacy && legacy === input ? [] : [
          ['usageUncached', uncached], ['usageCacheRead', cacheRead], ['usageCacheWrite', cacheWrite],
        ];
        if (legacy > 0) parts.push(['usageUnsplit', legacy]);
        return h('span', { className: 'dyx-usage-input' }, parts.map(([key, n]) =>
          h('span', { key }, t(key), h('b', null, fmt(n)))));
      };
      const meta = row => [
        t('usageCount', { n: fmt(row.calls) }),
        known(row) ? t('usageInput') + ' ' + fmt(row.input) : null,
        known(row) ? t('usageOutput') + ' ' + fmt(row.output) : null,
        row.missing ? t('usageUnknown') + ' ' + fmt(row.missing) : null,
      ].filter(Boolean).join(' · ');
      return h('section', { className: 'dyx-usage', 'aria-label': t('usageTitle') },
        h('div', { className: 'dyx-usage-head' },
          h('h2', null, t('usageByModel')),
          h('div', { className: 'dyx-usage-filters' },
            filter('usagePurpose', purposes, purpose, setPurpose),
            filter('usagePeriod', periods, period, setPeriod))),
        h('div', { className: 'dyx-usage-overview' },
          h('dl', { className: 'dyx-usage-totals' },
            [['total', 'usageTotal'], ['input', 'usageInput'], ['output', 'usageOutput'], ['calls', 'usageCalls']]
              .map(([key, label]) => h('div', { key }, h('dt', null, t(label)),
                h('dd', null, key === 'calls' || !rows.length ? fmt(sums[key]) : tokens(sums, key))))),
          inputBreakdown(sums)),
        sums.missing ? h('p', { className: 'dyx-actions-note' }, t('usageMissing', { n: fmt(sums.missing) })) : null,
        !rows.length ? h('div', { className: 'dyx-empty' }, t('usageEmpty')) : rows.map(row => {
          const share = sums.total ? row.total * 100 / sums.total : 0;
          const percentage = share > 0 && share < 0.1 ? '<0.1%' : Number(share.toFixed(1)) + '%';
          return h('details', { key: JSON.stringify([row.provider, row.model]), className: 'dyx-entry' },
            h('summary', null,
              h('span', { className: 'dyx-entry-intro' },
                h('span', { className: 'dyx-entry-title' }, row.model),
                h('span', { className: 'dyx-usage-meta' }, row.provider, ' · ', t('usageCount', { n: fmt(row.calls) }))),
              h('span', { className: 'dyx-usage-number' }, tokens(row, 'total'),
                h('span', { className: 'dyx-usage-meta' }, known(row) ? percentage : t('usageUnknown'))),
              icon('down', 15),
              inputBreakdown(row),
              h('span', { className: 'dyx-track', 'aria-hidden': true }, h('span', { style: { width: share + '%' } }))),
            h('div', { className: 'dyx-entry-body' },
              Object.entries(row.byPurpose).sort((a, b) => b[1].total - a[1].total).map(([key, value]) =>
                h('div', { className: 'dyx-usage-detail', key },
                  h('span', null, t(purposes[key]), h('span', { className: 'dyx-usage-meta' }, meta(value))),
                  h('strong', null, tokens(value, 'total')), inputBreakdown(value)))));
        }),
        h('p', { className: 'dyx-actions-note' }, t('usageNote'))
      );
    }

    const localRecognizers = [['apple', 'engineApple', 'appleSetup'], ['sensevoice', 'engineSense', 'senseSetup'],
      ['whisper', 'engineWhisper', 'whisperSetup']];

    function SettingsFooter({ state, t, copyPath, edit }) {
      const { settings = {}, recognizers, outputModels = [] } = state;
      const output = outputModels.find(item => settings.speechOutput?.startsWith(item.id + ':'));
      const voice = output?.voices.find(item => item.id === settings.speechOutput);
      const unset = t('footUnset');
      const unavailable = t('recognizerUnavailable');
      const row = (key, value, note) => h(React.Fragment, { key },
        h('dt', null, t(key)), h('dd', null, value, note && h('span', { className: 'dyx-foot-note' }, ' · ', note)));
      const textModel = (field, label) => {
        const key = settings[field];
        if (key === 'off') return row(label, t(field === 'desktopModel' ? 'desktopRandom' : 'voiceDisabled'));
        if (key === 'follow') return row(label, t('follow'));
        const info = field === 'distillModel' ? state.model : key === 'default' ? state.defaultModel : null;
        if (info?.available) return row(label, info.provider + '/' + info.model, key === 'default' && t('footDefault'));
        if (info?.error) return row(label, info.error);
        if (key === 'default') return row(label, t('modelDefault'));
        return row(label, key?.startsWith('dsh:') ? key.slice(4) : unavailable);
      };
      const recognition = field => {
        const key = settings[field];
        const local = localRecognizers.find(([id]) => id === key);
        if (local) return row(field, t(local[1]), recognizers?.[key] === false && unavailable);
        const remote = recognizers?.remote?.find(item => item.key === key);
        return row(field, remote ? t('remoteSpeech', { name: remote.name }) : key ? t('missingSpeech', { id: key.slice(6) }) : unset,
          remote && !remote.ready && t(remote.needsLogin ? 'needLogin' : 'recognizerUnavailable'));
      };
      const location = output && t(output.remote ? 'footRemote' : 'footLocal');
      const host = output?.address && (output.remote || outputModels.some(m => m !== output && m.name === output.name))
        ? new URL(output.address).host : '';
      const source = output && [location, host, !output.ready && unavailable].filter(Boolean).join(' · ');
      const missingOutput = settings.speechOutput ? unavailable : unset;
      const missingVoice = output?.upload && !output.voices.length ? t('footNoVoice') : missingOutput;
      return h('footer', { className: 'dyx-foot' },
        h('div', { className: 'dyx-foot-paths' },
          [['footMemory', state.dataDir + '/MEMORY.md'], ['footSkills', state.skillsDir]].map(([key, path]) =>
            h(React.Fragment, { key }, h('span', null, t(key)), h('code', { className: 'dyx-foot-path' }, path),
              h('button', { type: 'button', className: 'dyx-mini', 'aria-label': t('copy') + ': ' + path,
                onClick: () => copyPath(path) }, t('copy'))))),
        h('div', { className: 'dyx-config-title' },
          h('h2', null, t('footTitle')),
          edit && h('button', { type: 'button', className: 'dyx-link', onClick: edit }, t('footEdit'))),
        h('div', { className: 'dyx-foot-models' },
          h('dl', null, textModel('distillModel', 'modelLabel'),
            edit && textModel('desktopModel', 'desktopModel'),
            edit && textModel('chatterModel', 'chatterModel'),
            edit && textModel('voiceModel', 'voiceAnswer')),
          edit && h('dl', null,
            recognition('wakeRecognizer'), recognition('followupRecognizer'),
            row('outputModel', output?.name || missingOutput, source),
            row('outputVoice', voice?.label || missingVoice)))
      );
    }

    function MotionRow({ t, item, playing, confirming, busy, play, confirm, remove }) {
      const video = useRef(null);
      const [url, setUrl] = useState('');
      const [failed, setFailed] = useState(false);
      useEffect(() => {
        const controller = new AbortController();
        let objectURL;
        (async () => {
          const response = await fetch(API_BASE + '/motions/' + encodeURIComponent(item.id), {
            credentials: 'same-origin', cache: 'no-store', signal: controller.signal,
          });
          if (!response.ok) throw Error('preview unavailable');
          const blob = await response.blob();
          if (controller.signal.aborted) return;
          objectURL = URL.createObjectURL(blob);
          setUrl(objectURL);
        })().catch(() => { if (!controller.signal.aborted) setFailed(true); });
        return () => {
          controller.abort();
          if (objectURL) URL.revokeObjectURL(objectURL);
        };
      }, [item.id]);
      useEffect(() => {
        const node = video.current;
        if (!node) return;
        if (!playing) { node.pause(); return; }
        let active = true;
        node.play().catch(() => { if (active) setFailed(true); });
        return () => { active = false; node.pause(); };
      }, [playing, url]);

      const label = t(playing ? 'motionPause' : 'motionPreview');
      return h('li', { className: cx('dyx-motion', playing && !failed && 'is-playing') },
        h('div', { className: 'dyx-motion-art' }, failed ? t('motionFailed') : url
          ? h('video', { ref: video, src: url, muted: true, playsInline: true, preload: 'auto',
              'aria-label': item.name, onEnded: () => play(null), onError: () => setFailed(true) })
          : '…'),
        h('div', null,
          h('strong', null, confirming ? t('motionConfirm', { name: item.name }) : item.name),
          h('small', null, confirming ? t('motionWarning') : t('motionLearned', { time: formatTime(item.learnedAt) }))),
        confirming ? h('div', { key: 'confirm', className: 'dyx-motion-buttons',
          onKeyDown: event => { if (event.key === 'Escape' && !busy) confirm(null); } },
          h('button', { type: 'button', className: 'dyx-btn is-small dyx-remove', disabled: busy,
            onClick: () => remove(item) }, t('motionRemove')),
          h('button', { type: 'button', className: 'dyx-mini', autoFocus: true, disabled: busy,
            onClick: () => confirm(null) }, t('cancel')))
        : h('div', { className: 'dyx-motion-buttons' },
          h('button', { type: 'button', className: 'dyx-btn is-small', disabled: !url || failed,
            'aria-label': label + ' ' + item.name, onClick: () => play(playing ? null : item.id) },
            icon(playing ? 'pause' : 'play', 15), label),
          h('button', { type: 'button', className: 'dyx-mini is-danger', disabled: busy,
            'aria-label': t('motionDelete') + ' ' + item.name,
            onClick: () => { play(null); confirm(item.id); } }, icon('trash'), t('motionDelete')))
      );
    }

    function MotionLibrary({ t, items, unavailable, busy, remove }) {
      const [playing, play] = useState(null);
      const [confirming, confirm] = useState(null);
      const [limit, setLimit] = useState(6);
      if (unavailable) return h('div', { className: 'dyx-empty', role: 'alert' }, t('motionsUnavailable'));
      if (!items.length) return h('div', { className: 'dyx-motion-empty' }, icon('film', 32),
        h('strong', null, t('motionsEmpty')), h('p', { className: 'dyx-section-sub' }, t('motionsHow')));
      return h('section', { 'aria-label': t('motionsTitle') },
        h('p', { className: 'dyx-section-sub' }, t('motionsIntro')),
        h('ul', { className: 'dyx-motion-list' }, items.slice(0, limit).map(item =>
          h(MotionRow, { key: item.id, t, item, busy, remove, play, confirm,
            playing: item.id === playing, confirming: item.id === confirming }))),
        limit < items.length ? h('button', { type: 'button', className: 'dyx-link',
          onClick: () => setLimit(n => n + 6) }, t('motionMore')) : null);
    }

    function FishPage(props) {
      const t = props.t;
      const [state, setState] = useState(null);
      const [loadError, setLoadError] = useState('');
      const [actionError, setActionError] = useState('');
      const [previewError, setPreviewError] = useState('');
      useEffect(() => setPreviewError(''), [state?.settings?.speechOutput]);
      const [notice, setNotice] = useState('');
      const [warning, setWarning] = useState('');
      const [pending, setPending] = useState('');
      const [catalog, setCatalog] = useState([]);
      const [catalogStatus, setCatalogStatus] = useState({});
      const [catalogVersion, setCatalogVersion] = useState(0);
      const stateRevision = useRef(0);
      const [pathInput, setPathInput] = useState('');
      const [labelInput, setLabelInput] = useState('');
      const [tab, setTab] = useState('roots');
      const [adding, setAdding] = useState(false);
      const [showModel, setShowModel] = useState(false);
      const [settingsTab, setSettingsTab] = useState('settingsTitle');
      const [persona, setPersona] = useState(null);
      const [showSettings, setShowSettings] = useState(false);
      const [reloadKey, setReloadKey] = useState(0);
      const [showAllMemories, setShowAllMemories] = useState(false);
      const [showAllSkills, setShowAllSkills] = useState(false);

      const showCatalog = showSettings ? settingsTab === 'profiles' : showModel;
      const unified = state?.settings?.voiceModel !== undefined;
      useEffect(() => {
        if (!showCatalog || !unified) return;
        let alive = true;
        let revision = 0;
        const load = async () => {
          const id = ++revision;
          setCatalogStatus({ loading: true });
          try {
            const result = await runAction('modelCatalog');
            if (!alive || id !== revision) return;
            setCatalog(result.choices);
            setCatalogStatus({ failed: result.failed, loaded: true });
          } catch (error) {
            if (alive && id === revision) setCatalogStatus({ error: getError(error) || t('unknownError') });
          }
        };
        void load();
        const unsubscribe = props.watchModels?.(load);
        window.addEventListener('focus', load);
        return () => {
          alive = false;
          unsubscribe?.();
          window.removeEventListener('focus', load);
        };
      }, [showCatalog, unified, catalogVersion]);

      const refreshState = useCallback(async () => {
        const revision = ++stateRevision.current;
        const next = await getState();
        if (revision !== stateRevision.current) return next;
        setState(next);
        setLoadError('');
        return next;
      }, []);

      useEffect(() => {
        let alive = true;
        const load = async () => {
          const revision = stateRevision.current;
          try {
            const next = await getState();
            if (!alive || revision !== stateRevision.current) return;
            setState(next);
            setLoadError('');
          } catch (error) {
            if (alive && revision === stateRevision.current) setLoadError(getError(error) || '未知错误');
          }
        };
        void load();
        const timer = setInterval(() => { void load(); }, 5000);
        return () => {
          alive = false;
          clearInterval(timer);
        };
      }, [reloadKey]);

      useEffect(() => {
        if (!notice) return undefined;
        const timer = setTimeout(() => setNotice(''), 6500);
        return () => clearTimeout(timer);
      }, [notice]);

      const busy = Boolean(pending) || Boolean(state && state.activity && state.activity.running);

      const execute = async (actionName, payload, success, pendingKey = actionName) => {
        if (busy) return null;
        setPending(pendingKey);
        setActionError('');
        setNotice('');
        setWarning('');
        try {
          const result = await runAction(actionName, payload);
          const message = typeof success === 'function' ? success(result) : '';
          if (message) setNotice(message);
          try {
            await refreshState();
          } catch (refreshError) {
            setLoadError(getError(refreshError) || '未知错误');
          }
          return result;
        } catch (error) {
          setActionError(getError(error) || t('unknownError'));
          return null;
        } finally {
          setPending('');
        }
      };

      const addRoot = () => {
        const pathValue = pathInput.trim();
        if (!pathValue) return;
        void execute('addRoot', { path: pathValue, label: labelInput.trim() || undefined }, () => {
          setPathInput('');
          setLabelInput('');
          setAdding(false);
          return t('toastAdded');
        });
      };

      const removeRoot = (root) => {
        if (!window.confirm(t('rootsRemoveConfirm', { label: root.label }))) return;
        void execute('removeRoot', { rootId: root.id }, () => t('toastRemoved'));
      };

      const explore = () => {
        void execute('explore', {}, result => result.summary || t('actionsExploring'));
      };

      const distill = (ai) => {
        void execute('distill', { ai, expectedModel: state.settings.distillModel }, result => {
          if (result.aiError) setWarning(t('toastAiWarn', { error: result.aiError }));
          return t('toastDistilled', { summary: result.summary || '' });
        }, ai ? 'distillAi' : 'distillLocal');
      };

      const updateSettings = (patch) => {
        void execute('updateSettings', { settings: patch }, () => t('toastSaved'));
      };

      const forgetMemory = (memory) => {
        if (!window.confirm(t('memoryForgetConfirm', { title: memory.title }))) return;
        void execute('forget', { kind: 'memory', id: memory.id }, () => t('toastForgotten'));
      };

      const forgetSkill = (skill) => {
        if (!window.confirm(t('skillForgetConfirm', { name: skill.name }))) return;
        void execute('forget', { kind: 'skill', id: skill.id }, () => t('toastForgotten'));
      };

      const installSkill = (skill) => {
        const outdated = Boolean(skill.installedName && skill.installedOutdated);
        const dir = (state && state.skillsDir) || '~/.dsh/skills';
        const message = outdated
          ? t('skillUpdateConfirm', { name: skill.name, dir })
          : t('skillInstallConfirm', { name: skill.name, dir });
        if (!window.confirm(message)) return;
        const pendingKey = `${outdated ? 'updateSkill' : 'installSkill'}:${skill.id}`;
        void execute('installSkill', { id: skill.id }, result => {
          return outdated
            ? t('skillUpdated')
            : t('toastInstalled', { name: result.installedName || result.skill?.installedName || skill.name });
        }, pendingKey);
      };

      const copyPath = async (value) => {
        try {
          await navigator.clipboard.writeText(value);
          setNotice(t('copied'));
        } catch {
          setActionError(t('copyFailed'));
        }
      };

      if (!state) {
        return h('div', { className: 'dyx-page' },
          h('style', null, CSS),
          h('div', { className: 'dyx-inner' },
            loadError
              ? h('div', { className: 'dyx-card dyx-loading-card' },
                  h('div', { className: 'dyx-banner is-error', role: 'alert' }, t('loadError', { error: loadError })),
                  h('button', { type: 'button', className: 'dyx-btn is-primary', onClick: () => setReloadKey(v => v + 1) }, t('retry'))
                )
              : h('div', null,
                  h('div', { className: 'dyx-card dyx-loading-card' }, h('div', { className: 'dyx-empty' }, t('loading'))),
                  h('div', { className: 'dyx-skeleton' }),
                  h('div', { className: 'dyx-skeleton' })
                )
          )
        );
      }

      const roots = state.roots || [];
      const memories = state.memories || [];
      const skills = state.skills || [];
      const logs = state.logs || [];
      const settings = state.settings || {};
      const activity = state.activity || { running: false, type: null };
      const busyType = activity.running ? activity.type : pending;
      const activePhase = activity.running ? activity.phase : null;
      const phase = activePhase || {
        explore: 'exploring', distill: 'sorting', distillLocal: 'sorting', distillAi: 'thinking',
      }[busyType];
      const headerState = phase || state.pet?.state || 'idle';
      const task = {
        exploring: 'actionsExploring', sorting: 'actionsLocalBusy', thinking: 'actionsAiBusy',
      }[phase];
      const hasExplored = Boolean(state.counts && state.counts.files > 0);
      const selectedKey = settings.distillModel;
      const missing = key => key?.startsWith('dsh:') && !catalog.some(entry => entry.key === key);
      const modelReady = Boolean(unified && state.model?.available && (!missing(selectedKey) || !catalogStatus.loaded));
      const modelHint = !unified ? t('modelReload')
        : !modelReady ? state.model?.error || t('footModelUnavailable')
        : t('modelDsh', { model: state.model.provider + '/' + state.model.model });
      const desktop = state.desktop || null;
      const desktopWanted = settings.petDisplay === 'desktop' || settings.petDisplay === 'both';
      const visibleMemories = showAllMemories ? memories : memories.slice(0, 6);
      const visibleSkills = showAllSkills ? skills : skills.slice(0, 4);
      const intervals = Array.from(new Set([5, 15, 30, 60, 120, Number(settings.intervalMin) || 15])).sort((a, b) => a - b);
      const fileOptions = Array.from(new Set([3, 6, 10, 15, Number(settings.maxFilesPerExplore) || 6])).sort((a, b) => a - b);
      const tabs = [
        ['roots', 'folder', 'rootsTitle'],
        ['memory', 'book', 'memoryTitle'],
        ['skills', 'box', 'skillTitle'],
        ...(Array.isArray(state.motions) ? [['motions', 'film', 'motionsTitle']] : []),
        ...(state.tokenUsage ? [['usage', 'usage', 'usageTitle']] : []),
        ['activity', 'activity', 'activityTitle'],
      ];
      const stats = [
        ['file', 'filesRead', state.counts?.files ?? 0],
        ['book', 'memoryTitle', state.counts?.memories ?? memories.length],
        ['box', 'skillTitle', state.counts?.skills ?? skills.length],
      ];
      const formOpen = adding || !roots.length;

      const renderOverview = () => h('section', { className: 'dyx-overview', 'aria-label': t('overview') },
        h(Seascape),
        h('div', { className: 'dyx-hero-art' }, h(PetMedia, { t, kind: headerState, size: 148 })),
        h('dl', { className: 'dyx-stats' }, stats.map(([name, label, count]) =>
          h('div', { className: 'dyx-stat', key: label },
            h('dt', { className: 'dyx-stat-label' }, icon(name), t(label)),
            h('dd', null, count.toLocaleString())
          ))
        ),
        h('div', { className: 'dyx-actions' },
          h('button', {
            type: 'button', className: 'dyx-btn is-primary', disabled: busy || !roots.length,
            'aria-busy': phase === 'exploring', onClick: explore,
          }, icon('compass', 17), t('actionsExplore')),
          h('button', {
            type: 'button', className: 'dyx-btn', disabled: busy || !hasExplored,
            'aria-busy': phase === 'sorting', onClick: () => distill(false),
            title: t(hasExplored ? 'actionsNote' : 'actionsWanderFirst'),
          }, icon('layers', 17), t('actionsLocal')),
          h('button', {
            type: 'button', className: 'dyx-btn', 'aria-expanded': showModel,
            onClick: () => setShowModel(v => !v),
          }, icon('spark', 17), t('actionsAi'), icon('down', 13))
        )
      );

      const options = entries => entries.map(([value, name, disabled]) => h('option', { key: value, value, disabled }, name));
      const selectRow = (key, label, entries, hint) => h('label', { className: 'dyx-setting-row' },
        h('span', { className: 'dyx-setting-copy' }, t(label),
          hint ? h('span', { className: 'dyx-toggle-hint', style: { display: 'block' } }, t(hint)) : null),
        h('select', { className: 'dyx-select', disabled: busy, value: settings[key], 'aria-label': t(label),
          onChange: e => updateSettings({ [key]: entries.find(([value]) => String(value) === e.target.value)[0] }),
        }, options(entries))
      );

      const recognizerRow = (field, hint) => {
        const ready = state.recognizers;
        if (!ready) return null;
        const value = settings[field];
        const remote = ready.remote || [];
        const cloud = value?.startsWith('cloud:');
        const warning = field === 'wakeRecognizer' ? 'remoteWakeHint' : 'remoteFollowHint';
        const selected = localRecognizers.find(([key]) => key === value);
        const missing = cloud && !remote.some(item => item.key === value);
        const change = event => {
          const key = event.target.value;
          const destination = remote.find(item => item.key === key);
          if (!destination) return updateSettings({ [field]: key });
          if (!destination.ready || !window.confirm(t('confirmSpeech', {
            name: destination.name, stage: t(field), detail: t(warning),
          }))) return;
          void execute('updateSettings', { settings: { [field]: key }, confirmedSpeech: { [field]: key } }, () => t('toastSaved'));
        };
        return h('label', { className: 'dyx-setting-row dyx-role' },
          h('span', { className: 'dyx-setting-copy' }, t(field),
            h('span', { className: 'dyx-toggle-hint', style: { display: 'block' } },
              t(cloud ? warning : selected && !ready[value] ? selected[2] : hint))),
          h('select', { className: 'dyx-select', 'aria-label': t(field), value, disabled: busy, onChange: change },
            missing ? h('option', { value, disabled: true }, t('missingSpeech', { id: value.slice(6) })) : null,
            h('optgroup', { label: t('recognitionLocal') },
              options(localRecognizers.map(([key, label]) => [key, t(label) + (ready[key] ? '' : ' · ' + t('recognizerUnavailable')), !ready[key]]))),
            h('optgroup', { label: t('recognitionRemote') },
              remote.length ? options(remote.map(item => [item.key, t('remoteSpeech', { name: item.name }) +
                (item.ready ? '' : ' · ' + t(item.needsLogin ? 'needLogin' : 'recognizerUnavailable')), !item.ready]))
                : h('option', { disabled: true, value: '' }, t('noRemote')))
          )
        );
      };

      const groups = new Map();
      for (const item of catalog) {
        if (!groups.has(item.provider)) groups.set(item.provider, []);
        groups.get(item.provider).push(item);
      }
      const modelRow = (field, label, hint, extra = []) => {
        const value = settings[field];
        const choices = [...extra, ['default', t('modelDefault')]];
        const absent = !choices.some(([id]) => id === value) && !catalog.some(item => item.key === value);
        const id = value?.replace(/^dsh:/, '') || '—';
        return h('label', { className: 'dyx-setting-row dyx-role' },
          h('span', { className: 'dyx-setting-copy' }, t(label),
            hint ? h('span', { className: 'dyx-toggle-hint', style: { display: 'block' } }, t(hint)) : null),
          h('select', { className: 'dyx-select', 'aria-label': t(label), title: id, value, disabled: busy,
            onChange: e => updateSettings({ [field]: e.target.value }) },
            absent ? h('option', { value, disabled: true }, catalogStatus.loaded ? t('modelMissing', { model: id }) : id) : null,
            options(choices),
            Array.from(groups, ([provider, items]) => h('optgroup', { key: provider, label: items[0].providerName },
              items.map(item => {
                const suffix = ' · ' + item.providerName;
                return h('option', { key: item.key, value: item.key, title: item.model },
                  item.name.endsWith(suffix) ? item.name : item.name + suffix);
              })))
          )
        );
      };
      const catalogMessage = catalogStatus.error || (catalogStatus.failed ? t('modelPartial')
        : catalogStatus.loaded && !catalog.length ? t('modelEmpty') : '');
      const renderOutput = step => {
        const models = state.outputModels;
        if (!models) return null;
        const id = settings.speechOutput;
        const current = models.find(item => id?.startsWith(item.id + ':'));
        const change = (model, speechOutput) => {
          if (!model?.ready || speechOutput === id) return;
          setPreviewError('');
          if (model.remote && model !== current) {
            if (!window.confirm(t('outputConfirm', { name: model.address || model.name }))) return;
            return execute('updateSettings', { settings: { speechOutput }, confirmedSpeech: { speechOutput } }, () => t('toastSaved'));
          }
          updateSettings({ speechOutput });
        };
        const selectModel = event => {
          const model = models.find(item => item.id === event.target.value);
          if (model) change(model, model.preferred || model.voices[0]?.id || model.id + ':');
        };
        const group = (label, items) => items.length ? h('optgroup', { label: t(label) }, options(items.map(model => [
          model.id, model.name + (model.address && models.some(other => other !== model && other.name === model.name) ? ' · ' + new URL(model.address).host : '') + (model.ready ? '' : ' · ' + t(model.needsLogin ? 'needLogin' : 'recognizerUnavailable')), !model.ready,
        ]))) : null;
        const hint = !id ? t('outputEmpty') : !current?.ready ? t('outputUnavailable')
          : current.remote ? t('outputRemote', { name: current.address || current.name }) : !current.voices.length ? t('outputNeedsVoice')
          : current.address || t('outputDsh');
        const copy = (label, description) => h('div', { className: 'dyx-setting-copy' }, t(label),
          h('div', { className: 'dyx-toggle-hint' }, description));
        return step(4, 'outputStep', null,
          h('div', { className: 'dyx-setting-row dyx-role' },
            copy('outputModel', hint),
            h('select', { className: 'dyx-select', 'aria-label': t('outputModel'), value: current?.id || '', title: current?.name, disabled: busy || !models.length, onChange: selectModel },
              !current ? h('option', { value: '', disabled: true }, id ? t('missingSpeech', { id }) : t('outputPick')) : null,
              group('outputLocal', models.filter(model => !model.remote)),
              group('outputCloud', models.filter(model => model.remote)))),
          current?.voices.length ? h('div', { className: 'dyx-setting-row dyx-role' },
            copy('outputVoice', t('outputHint')),
            h('div', { className: 'dyx-speech-edit' },
              current.voices.length === 1
                ? h('span', { className: 'dyx-output-voice' }, current.voices[0].label)
                : h('select', { className: 'dyx-select', 'aria-label': t('outputVoice'), value: id,
                    disabled: busy || !current.ready, onChange: event => change(current, event.target.value) },
                    options(current.voices.map(voice => [voice.id, voice.label]))),
              h(OutputPreview, { key: id, id, t, disabled: busy || !current.ready, onError: setPreviewError }))) : null,
          h(OutputEditor, { key: current?.id || 'new', current, t, busy, refresh: refreshState }),
          previewError ? h('div', { className: 'dyx-output-error', role: 'alert' }, previewError) : null,
          models.some(model => model.needsLogin) ? h('div', { className: 'dyx-speech-setup' },
            h('span', { className: 'dyx-setting-copy' }, t('outputPlugin') + ' · ' + t('needLogin')),
            props.openOutputPlugin ? h('button', { type: 'button', className: 'dyx-btn is-small',
              onClick: props.openOutputPlugin }, t('speechManage')) : null) : null,
          !models.some(model => model.id.startsWith('dsh:')) && props.outputSetup
            ? h(SpeechSetup, { t, output: true, inspect: props.outputSetup, openPlugin: props.openOutputPlugin, refresh: refreshState, busy }) : null
        );
      };

      const renderVoiceConfig = () => {
        const answer = modelRow('voiceModel', 'voiceAnswer', 'voiceHint', [['off', t('voiceDisabled')]]);
        const memory = h(Toggle, {
          label: t('voiceMemory'), hint: t('voiceMemoryHint'), checked: settings.voiceMemory !== false,
          disabled: busy, onChange: value => updateSettings({ voiceMemory: value }),
        });
        if (!state.recognizers) return h(React.Fragment, null, answer, memory);
        const wakeRemote = settings.wakeRecognizer?.startsWith('cloud:');
        const followRemote = settings.followupRecognizer?.startsWith('cloud:');
        const mode = wakeRemote ? (followRemote ? 'cloudBoth' : 'cloudWake') : followRemote ? 'cloudFollow' : 'localAudio';
        const setupAtWake = settings.wakeRecognizer === 'sensevoice' || (wakeRemote && !state.recognizers.remote?.length);
        const setup = !state.recognizers.sensevoice && props.speechSetup
          ? h(SpeechSetup, { t, inspect: props.speechSetup, openPlugin: props.openVoicePlugin, refresh: refreshState, busy }) : null;
        const editor = field => h(SpeechEditor, { field, settings, busy, execute, t });
        const step = (number, title, example, ...children) => h('li', { className: 'dyx-voice-step' },
          h('h4', null, h('span', { className: 'dyx-step-number', 'aria-hidden': true }, number), t(title),
            example ? h('span', { className: 'dyx-step-example' }, example) : null), ...children);
        return h('section', { className: 'dyx-voice-config', 'aria-label': t('voiceModel') },
          h('div', { className: 'dyx-config-title' },
            h('div', { className: 'dyx-voice-title' },
              h('h3', null, t('voiceModel')),
              h('span', { className: cx('dyx-audio-mode', mode !== 'localAudio' && 'is-remote') }, t(mode))),
            state.recognizers.apple && state.recognizers.sensevoice &&
              (settings.wakeRecognizer !== 'apple' || settings.followupRecognizer !== 'sensevoice')
              ? h('button', { className: 'dyx-mini', disabled: busy, title: t('speechPair'),
                  onClick: () => updateSettings({ wakeRecognizer: 'apple', followupRecognizer: 'sensevoice' }),
                }, t('recommendedSpeech')) : null),
          settings.voiceModel === 'off' ? h('p', { className: 'dyx-actions-note' }, t('speechOffHint')) : null,
          h('ol', { className: 'dyx-voice-steps' },
            step(1, 'wakeStep', t('wakeExample', { word: settings.wakeWord || 'DeepSeek' }),
              h(ShortcutEditor, { t, settings, desktop, busy, execute }),
              editor('wakeWord'), recognizerRow('wakeRecognizer', 'wakeHint'),
              settings.wakeRecognizer === 'apple' ? editor('wakeAppleHints') : null, setupAtWake ? setup : null),
            step(2, 'followStep', t('followExample'),
              recognizerRow('followupRecognizer', 'followupHint'),
              settings.followupRecognizer === 'apple' ? editor('followupAppleHints') : null, setupAtWake ? null : setup),
            step(3, 'replyStep', null, answer, memory),
            renderOutput(step),
            step(5, 'alignmentStep', t('alignOptional'), h(AlignmentSetup, { t, busy })))
        );
      };

      const renderModel = (config = false) => !unified
        ? h('div', { className: 'dyx-card dyx-model-box' }, t('modelReload'))
        : h('section', { className: 'dyx-card dyx-model-box' },
        h('div', { className: 'dyx-config-title' },
          h('h2', { className: 'dyx-section-title' }, t(config ? 'roles' : 'actionsAi')),
          h('div', { className: 'dyx-model-row' },
            h('button', { className: 'dyx-mini', disabled: catalogStatus.loading,
              onClick: () => setCatalogVersion(v => v + 1) }, t(catalogStatus.loading ? 'modelFetching' : 'modelRefresh')),
            props.openModels ? h('button', { className: 'dyx-btn is-small', onClick: props.openModels },
              icon('settings'), t('modelManage')) : null
          )
        ),
        h('p', { className: 'dyx-actions-note' }, t('modelSource')),
        catalogMessage ? h('p', { className: 'dyx-model-result is-error', role: 'alert' }, catalogMessage) : null,
        modelRow('distillModel', 'modelLabel', config ? 'distillHint' : null),
        config ? h(React.Fragment, null,
          modelRow('desktopModel', 'desktopModel', 'desktopModelHint', [['off', t('desktopRandom')]]),
          modelRow('chatterModel', 'chatterModel', 'chatterHint', [['follow', t('follow')]]),
          renderVoiceConfig(),
          h('p', { className: 'dyx-actions-note' }, t('modelCost'))
        ) : h(React.Fragment, null,
          h('p', { id: 'dyx-model-hint', className: 'dyx-actions-note' }, modelHint),
          h('div', { className: 'dyx-model-row' },
          h('button', {
            type: 'button', className: 'dyx-btn is-primary', disabled: busy || !hasExplored || !modelReady,
            'aria-busy': pending === 'distillAi', 'aria-describedby': 'dyx-model-hint', onClick: () => distill(true),
          }, icon('spark'), pending === 'distillAi' ? t('actionsAiBusy') : t('runAI')),
          h('span', { className: 'dyx-fine' }, t(hasExplored ? 'actionsNote' : 'actionsWanderFirst'))
        ))
      );

      const renderRoots = () => h('section', { 'aria-label': t('rootsTitle') },
        !roots.length ? h('p', { className: 'dyx-section-sub' }, t('rootsEmpty')) : null,
        formOpen ? h('form', {
          className: 'dyx-form',
          onSubmit: event => { event.preventDefault(); addRoot(); },
        },
          h('input', {
            className: 'dyx-input is-path', autoFocus: adding, type: 'text', value: pathInput,
            placeholder: t('rootsPathPlaceholder'), 'aria-label': t('rootsPathPlaceholder'),
            onChange: event => setPathInput(event.target.value), disabled: busy,
            spellCheck: false, autoCapitalize: 'off', autoCorrect: 'off',
          }),
          h('input', {
            className: 'dyx-input is-label', type: 'text', value: labelInput,
            placeholder: t('rootsLabelPlaceholder'), 'aria-label': t('rootsLabelPlaceholder'),
            onChange: event => setLabelInput(event.target.value), disabled: busy,
          }),
          h('button', {
            type: 'submit', className: 'dyx-btn is-primary',
            disabled: busy || !pathInput.trim(), 'aria-busy': busyType === 'addRoot',
          }, busyType === 'addRoot' ? t('rootsAdding') : t('rootsAdd'))
        ) : null,
        roots.length ? h('ul', { className: 'dyx-root-list' }, roots.map(root =>
          h('li', { className: 'dyx-root', key: root.id },
            h(FolderIcon),
            h('div', null,
              h('div', { className: 'dyx-root-name' }, root.label,
                root.missing ? h('span', { className: 'dyx-warn' }, t('rootsMissing')) : null),
              h('div', { className: 'dyx-root-path' }, root.path),
              root.truncated ? h('div', { className: 'dyx-warn' }, t('rootsMore')) : null,
              root.scanError ? h('div', { className: 'dyx-warn' }, root.scanError) : null
            ),
            h('div', { className: 'dyx-root-meta' },
              h('span', null, t('rootsExplored', { n: root.explored })),
              h('span', null, t('rootsKnown', { n: root.candidates })),
              root.candidates > 0 && root.explored <= root.candidates
                ? h('div', { className: 'dyx-track', 'aria-hidden': true },
                    h('span', { style: { width: (100 * root.explored / root.candidates) + '%' } }))
                : null
            ),
            h('button', {
              type: 'button', className: 'dyx-mini is-danger', disabled: busy,
              'aria-label': t('rootsRemove') + ' ' + root.label, title: t('rootsRemove'),
              onClick: () => removeRoot(root),
            }, icon('trash', 17))
          )
        )) : null,
        h('div', { className: 'dyx-caption' },
          h('span', null, icon('shield', 15), t('rootsSub')),
          state.lastExploreAt ? h('span', null, t('lastExplore', { time: formatTime(state.lastExploreAt) })) : null
        )
      );

      const renderLibrary = (isMemory) => {
        const items = isMemory ? memories : skills;
        const visible = isMemory ? visibleMemories : visibleSkills;
        const expanded = isMemory ? showAllMemories : showAllSkills;
        const toggle = isMemory ? setShowAllMemories : setShowAllSkills;
        const total = isMemory ? state.counts?.memories : state.counts?.skills;
        return h('section', { 'aria-label': t(isMemory ? 'memoryTitle' : 'skillTitle') },
          !items.length ? h('div', { className: 'dyx-empty' }, t(isMemory ? 'memoryEmpty' : 'skillEmpty')) : null,
          total > items.length ? h('p', { className: 'dyx-section-sub' }, t('recentLimit', { n: items.length })) : null,
          visible.map(item => isMemory
            ? h(MemoryEntry, { key: item.id, t, memory: item, busy, onForget: forgetMemory, onCopy: copyPath })
            : h(SkillEntry, { key: item.id, t, skill: item, busy, pending,
                onInstall: installSkill, onForget: forgetSkill, onCopy: copyPath })),
          items.length > (isMemory ? 6 : 4)
            ? h('button', { type: 'button', className: 'dyx-link', onClick: () => toggle(v => !v) },
                expanded ? t('collapse') : t(isMemory ? 'memoryMore' : 'skillMore', { n: items.length }))
            : null
        );
      };

      const renderLog = () => logs.length
        ? h('div', { className: 'dyx-log' }, logs.map((log, index) =>
            h('div', { className: cx('dyx-log-row', log.kind === 'warn' && 'is-warn', log.kind === 'error' && 'is-error'),
              key: log.ts + '-' + index },
              h('span', { className: 'dyx-log-time' }, formatTime(log.ts)),
              h('span', { className: 'dyx-log-text' }, log.text)
            )))
        : h('div', { className: 'dyx-empty' }, t('activityEmpty'));

      const renderBehavior = () => h('section', { className: 'dyx-card' },
        h('h2', { className: 'dyx-section-title' }, t('behaviour')),
        !desktopWanted ? h('p', { className: 'dyx-actions-note' }, t('enableDesktop')) : null,
        selectRow('desktopActivity', 'desktopActivity', [
          ['lively', t('activityLively')], ['relaxed', t('activityRelaxed')], ['quiet', t('activityQuiet')],
        ], 'desktopActivityHint'),
        selectRow('speech', 'speech', [['silent', t('silent')], ['normal', t('normal')], ['chatty', t('chatty')]], 'speechHint'),
        settings.desktopModel === 'off'
          ? h('button', { className: 'dyx-link', onClick: () => setSettingsTab('profiles') }, t('enableModel'))
          : h(React.Fragment, null,
              selectRow('storyInterval', 'storyInterval', [
                ['auto', t('autoPace')], ...[1, 3, 5].map(n => [n, t('settingsMinutes', { n })]),
              ], 'paceHint'),
              h('label', { className: 'dyx-profile-wide' }, t('personality'),
                h('textarea', { className: 'dyx-input', 'aria-label': t('personality'), placeholder: t('personaPlaceholder'),
                  value: persona ?? settings.personality, maxLength: 300, disabled: busy, onChange: e => setPersona(e.target.value) })),
              h('div', { className: 'dyx-profile-footer' },
                h('span', { className: 'dyx-toggle-hint' }, t('personaHint')),
                h('button', { type: 'button', className: 'dyx-btn is-primary', disabled: busy || persona === null || persona === settings.personality,
                  onClick: async () => {
                    if (await execute('updateSettings', { settings: { personality: persona } }, () => t('toastSaved'))) setPersona(null);
                  } }, t('saveProfile')))
            )
      );

      const renderSettings = () => h('div', { className: 'dyx-config' },
        unified ? h('nav', { className: 'dyx-tabs dyx-config-tabs', 'aria-label': t('settings') },
          ['settingsTitle', 'profiles', 'behaviour'].map(name => h('button', {
            className: 'dyx-tab', key: name, 'aria-pressed': settingsTab === name, onClick: () => setSettingsTab(name),
          }, t(name)))
        ) : null,
        unified && settingsTab === 'profiles'
          ? renderModel(true)
          : unified && settingsTab === 'behaviour' ? renderBehavior() : h(React.Fragment, null,
        h('section', { className: 'dyx-card' },
          h('h2', { className: 'dyx-section-title' }, t('settingsTitle')),
          activity.running && !pending ? h('p', { className: 'dyx-actions-note', style: { marginTop: '0', marginBottom: '10px' } }, t('busyHint')) : null,
          h(Toggle, {
            label: t('settingsAutoExplore'), checked: Boolean(settings.autoExplore),
            disabled: busy, onChange: value => updateSettings({ autoExplore: value }),
          }),
          h(Toggle, {
            label: t('settingsAutoDistill'), checked: Boolean(settings.autoDistill),
            disabled: busy, onChange: value => updateSettings({ autoDistill: value }),
          }),
          h('div', { className: 'dyx-setting-row' },
            h('span', null, t('settingsInterval')),
            h('select', {
              className: 'dyx-select', 'aria-label': t('settingsInterval'),
              value: Number(settings.intervalMin) || 15, disabled: busy,
              onChange: event => updateSettings({ intervalMin: Number(event.target.value) }),
            }, intervals.map(value => h('option', { key: value, value }, t('settingsMinutes', { n: value }))))
          ),
          h('div', { className: 'dyx-setting-row' },
            h('div', { className: 'dyx-setting-copy' },
              h('div', null, t('settingsMaxFiles')),
              h('div', { className: 'dyx-toggle-hint' }, t('settingsMaxFilesHint'))
            ),
            h('select', {
              className: 'dyx-select', 'aria-label': t('settingsMaxFiles'),
              value: Number(settings.maxFilesPerExplore) || 6, disabled: busy,
              onChange: event => updateSettings({ maxFilesPerExplore: Number(event.target.value) }),
            }, fileOptions.map(value => h('option', { key: value, value }, String(value))))
          ),
          h('div', { className: 'dyx-setting-row' },
            h('div', { className: 'dyx-setting-copy' },
              h('div', null, t('settingsPetDisplay')),
              h('div', { className: 'dyx-toggle-hint' }, t('settingsPetDisplayHint'))
            ),
            h('select', {
              className: 'dyx-select', 'aria-label': t('settingsPetDisplay'),
              value: settings.petDisplay || 'in-app', disabled: busy,
              onChange: event => updateSettings({ petDisplay: event.target.value }),
            }, [
              ['in-app', 'petDisplayInApp'],
              ['desktop', 'petDisplayDesktop'],
              ['both', 'petDisplayBoth'],
              ['off', 'petDisplayOff'],
            ].map(([value, key]) => h('option', { key: value, value }, t(key))))
          ),
          desktopWanted
            ? h('p', {
                className: 'dyx-actions-note',
                style: { marginTop: '2px', marginBottom: '8px' },
                role: 'status',
              }, desktop && desktop.running
                ? t('desktopRunning')
                : desktop && desktop.error
                  ? t('desktopError', { error: desktop.error })
                  : t('desktopStarting'))
            : null,
          desktopWanted && desktop?.running ? h('p', { className: 'dyx-actions-note' }, t('desktopVoice', { word: settings.wakeWord || 'DeepSeek' })) : null,
          !unified ? h('p', { className: 'dyx-actions-note' }, t('desktopReload')) : null
        ),
        h(SettingsFooter, { state, t, copyPath, edit: unified ? event => {
          event.currentTarget.closest('.dyx-page').scrollTop = 0;
          setSettingsTab('profiles');
        } : null }))
      );

      return h('div', { className: 'dyx-page' },
        h('style', null, CSS),
        h('div', { className: 'dyx-inner' },
          h('header', { className: 'dyx-header' },
            h('h1', null, t(showSettings ? 'settings' : 'panel')),
            h('span', { className: 'dyx-status', role: 'status' },
              h('span', { className: cx('dyx-dot', task && 'is-busy', loadError && 'is-offline') }),
              t(loadError ? 'offline' : task || 'actionsIdle')
            ),
            showSettings && state.pluginVersion
              ? h('span', { className: 'dyx-version' }, t('previewVersion', { version: state.pluginVersion })) : null,
            !showSettings ? h('span', { className: 'dyx-schedule' },
              icon('clock', 15), settings.autoExplore
                ? t('schedule', { n: settings.intervalMin || 15 }) : t('manual')) : null,
            h('button', { className: 'dyx-btn is-small', type: 'button', onClick: () => setShowSettings(v => !v) },
              icon(showSettings ? 'back' : 'settings'), t(showSettings ? 'back' : 'settings'))
          ),
          !showSettings ? renderOverview() : null,
          (loadError || actionError || warning || notice)
            ? h('div', { className: 'dyx-banner-stack' },
                loadError ? h('div', { className: 'dyx-banner is-error', role: 'alert' }, t('loadError', { error: loadError })) : null,
                actionError ? h('div', { className: 'dyx-banner is-error', role: 'alert' }, actionError) : null,
                warning ? h('div', { className: 'dyx-banner is-warn', role: 'alert' }, warning) : null,
                notice ? h('div', { className: 'dyx-banner', role: 'status', 'aria-live': 'polite' }, notice) : null
              )
            : null,
          showSettings ? renderSettings() : h(React.Fragment, null,
            showModel ? renderModel() : null,
            h('div', { className: 'dyx-toolbar' },
              h('nav', { className: 'dyx-tabs', 'aria-label': t('panel') },
                tabs.map(([id, name, label]) => h('button', {
                  type: 'button', key: id, className: 'dyx-tab', 'aria-pressed': tab === id,
                  onClick: () => setTab(id),
                }, icon(name, 17), t(label), ['roots', 'motions'].includes(id)
                  ? h('span', { className: 'dyx-count' }, id === 'roots' ? roots.length : state.motions.length) : null))
              ),
              tab === 'roots' && roots.length > 0
                ? h('button', { type: 'button', className: 'dyx-btn is-small', 'aria-expanded': adding,
                    disabled: busy, onClick: () => setAdding(v => !v) },
                    icon(adding ? 'close' : 'plus'), t(adding ? 'cancel' : 'rootsAdd'))
                : null
            ),
            tab === 'usage' && state.tokenUsage ? h(TokenUsage, { usage: state.tokenUsage, t })
              : tab === 'motions' ? h(MotionLibrary, { t, items: state.motions || [], busy,
                  unavailable: state.motionLibraryUnavailable || !state.motions,
                  remove: item => execute('removeMotion', { id: item.id }, () => t('motionRemoved', { name: item.name })) })
              : tab === 'roots' ? renderRoots() : tab === 'activity' ? renderLog() : renderLibrary(tab === 'memory')
          )
        )
      );
    }

    function clampPosition(x, y) {
      const width = 176;
      const height = 258;
      const maxX = Math.max(8, window.innerWidth - width - 8);
      const maxY = Math.max(48, window.innerHeight - height - 8);
      return { x: Math.max(8, Math.min(maxX, x)), y: Math.max(48, Math.min(maxY, y)) };
    }

    function initialPosition() {
      try {
        const raw = localStorage.getItem(POS_KEY) ?? localStorage.getItem('dafeiyu-explorer.pet.position');
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Number.isFinite(parsed.x) && Number.isFinite(parsed.y)) {
            if (!localStorage.getItem(POS_KEY)) localStorage.setItem(POS_KEY, raw);
            return clampPosition(parsed.x, parsed.y);
          }
        }
      } catch {}
      return clampPosition(window.innerWidth - 184, window.innerHeight - 274);
    }

    function PetOverlay(props) {
      const t = props.t;
      const ctx = props.ctx;
      const [pet, setPet] = useState(null);
      const [offline, setOffline] = useState(false);
      const [phrase, setPhrase] = useState(0);
      const initialRef = useRef(null);
      if (initialRef.current === null) initialRef.current = initialPosition();
      const [position, setPosition] = useState(initialRef.current);
      const positionRef = useRef(initialRef.current);
      const dragRef = useRef(null);
      const movedRef = useRef(false);
      const [dragging, setDragging] = useState(false);

      const applyPosition = (next) => {
        positionRef.current = next;
        setPosition(next);
      };

      useEffect(() => {
        let alive = true;
        const load = async () => {
          try {
            const data = await getPet();
            if (!alive) return;
            setPet(data);
            setOffline(false);
          } catch {
            if (alive) setOffline(true);
          }
        };
        void load();
        const timer = setInterval(() => { void load(); }, 2000);
        return () => {
          alive = false;
          clearInterval(timer);
        };
      }, []);

      useEffect(() => {
        const timer = setInterval(() => setPhrase(value => (value + 1) % 5), 11000);
        return () => clearInterval(timer);
      }, []);

      useEffect(() => {
        const onResize = () => {
          const next = clampPosition(positionRef.current.x, positionRef.current.y);
          applyPosition(next);
        };
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
      }, []);

      if (!pet) return null;
      if (!pet.showPet) return null;

      const activity = pet.activity || { running: false, type: null };
      const fishState = (pet.pet && pet.pet.state) || pet.state
        || (activity.running ? (activity.type === 'distill' ? 'sorting' : 'exploring') : 'idle');
      let bubble = '';
      if (offline) bubble = t('petOffline');
      else if (fishState === 'exploring') bubble = t('petExploring');
      else if (fishState === 'sorting') bubble = t('petSorting');
      else if (fishState === 'thinking') bubble = t('petThinking');
      else if (fishState === 'celebrating') bubble = t('petCelebrating');
      else if (fishState === 'oops') bubble = t('petOops');
      else bubble = t(`petIdle${phrase + 1}`);

      const openPanel = () => {
        if (ctx && ctx.layout && typeof ctx.layout.selectPanel === 'function') ctx.layout.selectPanel(PANEL_ID);
      };

      const onPointerDown = event => {
        if (event.button !== undefined && event.button !== 0) return;
        event.currentTarget.setPointerCapture?.(event.pointerId);
        dragRef.current = {
          startX: event.clientX,
          startY: event.clientY,
          originX: positionRef.current.x,
          originY: positionRef.current.y,
        };
        movedRef.current = false;
        setDragging(true);
      };

      const onPointerMove = event => {
        const drag = dragRef.current;
        if (!drag) return;
        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        if (!movedRef.current && Math.hypot(dx, dy) > 4) movedRef.current = true;
        if (movedRef.current) applyPosition(clampPosition(drag.originX + dx, drag.originY + dy));
      };

      const onPointerEnd = event => {
        const drag = dragRef.current;
        if (!drag) return;
        const wasDrag = movedRef.current;
        dragRef.current = null;
        setDragging(false);
        try { event.currentTarget.releasePointerCapture?.(event.pointerId); } catch {}
        if (wasDrag) {
          try { localStorage.setItem(POS_KEY, JSON.stringify(positionRef.current)); } catch {}
        } else {
          openPanel();
        }
      };

      const onPointerCancel = event => {
        const drag = dragRef.current;
        if (!drag) return;
        dragRef.current = null;
        movedRef.current = false;
        setDragging(false);
        try { event.currentTarget.releasePointerCapture?.(event.pointerId); } catch {}
        try { localStorage.setItem(POS_KEY, JSON.stringify(positionRef.current)); } catch {}
      };

      return h('div', {
        className: cx('dyx-pet-layer', dragging && 'is-dragging'),
        style: { left: `${position.x}px`, top: `${position.y}px` },
        role: 'button',
        tabIndex: 0,
        'aria-label': t('petAria'),
        title: t('petAria'),
        onPointerDown,
        onPointerMove,
        onPointerUp: onPointerEnd,
        onPointerCancel,
        onKeyDown: event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openPanel();
          }
        },
      },
        h('style', null, CSS),
        h('div', { className: 'dyx-pet-wrap' },
          h('div', { className: 'dyx-pet-bubble' }, bubble),
          h('div', { className: 'dyx-pet-stage', style: { '--dyx-media-size': '126px' } },
            h(PetMedia, { t, kind: fishState, size: 126 }),
            h('span', { className: 'dyx-pet-hit', 'aria-hidden': true })
          ),
          h('div', { className: 'dyx-pet-hint' }, t('petOpen'))
        )
      );
    }

    return {
      inject: ['slots', 'locale', 'layout'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'knowwhale: locale');
        const t = ctx.locale.bind(NS);

        function PetSlot(props) {
          return h(PetOverlay, { ...props, ctx });
        }

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'knowwhale.pet',
          locale: NS,
          inject: () => ({ t }),
        }, PetSlot));

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
          inject: () => ({
            t,
            outputSetup: action => setupBundle(ctx.get?.('remote')?.pluginManager, OUTPUT_PLUGIN,
              ['text-to-speech', 'text-to-speech-deepseek'], action),
            openOutputPlugin: ctx.get?.('pluginNavigation') ? () => ctx.get('pluginNavigation')?.openBundle(OUTPUT_PLUGIN) : null,
            speechSetup: action => speechSetup(ctx, action),
            openVoicePlugin: ctx.get?.('pluginNavigation') ? () => ctx.get('pluginNavigation')?.openBundle(VOICE_PLUGIN) : null,
            openModels: ctx.get?.('settingsNavigation') ? () => ctx.get('settingsNavigation')?.open({ section: 'models' }) : null,
            watchModels: refresh => {
              const remote = ctx.get?.('remote');
              if (!remote?.$on) return;
              const off = ['llm/adapters-updated', 'llm/models-updated', 'settings/document-updated',
                'credentials/record-updated', 'credentials/reference-updated'].map(event => remote.$on(event, refresh));
              return () => off.forEach(unsubscribe => unsubscribe());
            },
          }),
        }, FishPage));

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 45,
          label: () => t('panel'),
          locale: NS,
        }, SidebarIcon));
      },
    };
  },
});

// live-reload marker: 2026-12-28
