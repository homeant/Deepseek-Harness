# 知鲸本机语音服务

适用于 Apple Silicon Mac。模型为 [Qwen3-TTS 1.7B CustomVoice MLX 4bit](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit/tree/f35faf19b0cc2160865af64ecf0f22f83d335135)，Apache-2.0。模型文件不随插件分发。

## 运行方式

- 登录 macOS 后，用户级 LaunchAgent 启动本机服务，只监听 `127.0.0.1:8083`。第一次合成才加载模型。最后一次合成结束 180 秒后，工作进程退出并释放内存，下一次请求自动唤醒。查询状态不会唤醒模型。
- 右键桌宠，在「播报音色」选择已安装的大肥鱼、Serena 或 Vivian。右键「试听当前音色」无需麦克风。桌宠只提交要读出的文字，不发送录音、历史记录或目录内容。服务不保存用户对话和动态回复音频。固定唤醒答语「我在，你说。」可预先生成，命中时无需唤醒模型。识别和对话模型另行配置。
- 客户端使用 ffplay 从管道播放单声道 24 kHz、16 位小端 PCM。播报失败时提示检查本机语音服务和 ffplay，并回到等待唤醒状态。试听失败会直接提示。
- 状态可用 `curl -s http://127.0.0.1:8083/health` 查看。`is_sleeping` 为 true 表示已休眠，`worker_pid` 为空。监听器仍然在线。
- `POST /v1/audio/speech` 接受 JSON，例如 `{"input":"我在，你说。","voice":"serena","response_format":"wav"}`。每次最多 160 字符，忙时返回 503。可选的 model 必须与所选音色的模型目录名一致。音色列表见 `GET /v1/models`。端口仅供本机使用，不要对外转发。

## 大肥鱼参考音色（可选）

将 [Qwen3-TTS 1.7B Base MLX 4bit](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-Base-4bit/tree/37e955a1deb861c088ae5f3a67043185f3d1a60c) 放到 `~/Models/Qwen3-TTS-12Hz-1.7B-Base-4bit`。在 `~/.local/share/knowwhale-tts/dafeiyu/` 下放置单人参考音频 `reference.wav`（单声道 24 kHz）和对应的 UTF-8 台词 `reference.txt`。参考文件只供本机使用，不随插件分发，接口不接受外部音频地址。重启语音服务与桌宠后，在「播报音色」中选择「大肥鱼 · 淘气小女孩」。接口使用 `"voice":"dafeiyu"`。切换模型时先卸载之前的工作进程，`/health` 的 `active_model` 表示当前加载的模型，休眠时为空。

固定唤醒答语可另存为参考目录下的 `wake.pcm`，格式为单声道 24 kHz 16 位小端 PCM。如果更换参考音频或台词，请重启服务，重新生成固定答语后再重启。服务会跳过早于参考文件的缓存。

## 重新部署

已安装的服务无需重复执行。换机时安装 uv 和带 ffplay 的 FFmpeg，放好完整模型目录（包括 speech_tokenizer），再从本目录运行以下命令。

```sh
base="$HOME/.local/share/knowwhale-tts"
uv venv --python 3.12 "$base/venv"
uv pip install --python "$base/venv/bin/python" -r requirements.lock
# 模型目录为 ~/Models/Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit
./install-service.sh
```

安装脚本只更新当前用户的 `local.knowwhale.qwen3-tts.8083` 服务。修改脚本中的 `--idle-seconds` 后重新安装可调整休眠时间。错误日志在 `~/.local/share/knowwhale-tts/service.log`。模型推理离线运行。停止服务可执行 `launchctl bootout "gui/$(id -u)/local.knowwhale.qwen3-tts.8083"`，再次登录会自动启动。

可选的固定答语保存在服务目录下的 `wake-serena.pcm` 和 `wake-vivian.pcm`。换机后若要重新生成，可在服务目录中运行以下命令，再重启此服务。

```sh
cd "$HOME/.local/share/knowwhale-tts"
for voice in serena vivian; do
  curl -fsS -H "Content-Type: application/json" --data "{\"input\":\"我在，你说。\",\"voice\":\"$voice\",\"response_format\":\"pcm\"}" http://127.0.0.1:8083/v1/audio/speech -o "wake-$voice.pcm" || exit 1
done
launchctl kickstart -k "gui/$(id -u)/local.knowwhale.qwen3-tts.8083"
```
