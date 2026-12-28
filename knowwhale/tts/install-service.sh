#!/bin/sh
# Install a per-user macOS service. Models and the isolated venv stay outside the plugin.
set -eu
cd "$(dirname "$0")"
base="$HOME/.local/share/knowwhale-tts"
model="$HOME/Models/Qwen3-TTS-12Hz-1.7B-CustomVoice-4bit"
name=local.knowwhale.qwen3-tts.8083
domain="gui/$(id -u)"
plist="$HOME/Library/LaunchAgents/$name.plist"
test -x "$base/venv/bin/python"
test -s "$model/model.safetensors"
test -s "$model/speech_tokenizer/model.safetensors"
mkdir -p "$HOME/Library/LaunchAgents"
install -m 600 server.py "$base/server.py"
"$base/venv/bin/python" - "$name" "$base" "$model" "$plist" <<'PY'
import os, plistlib, sys
name, base, model, path = sys.argv[1:]
config = dict(Label=name, RunAtLoad=True, KeepAlive=True, ThrottleInterval=15,
              ProcessType="Interactive", WorkingDirectory=base,
              ProgramArguments=[base+"/venv/bin/python", "-u", base+"/server.py",
                                "--model-dir", model, "--idle-seconds", "180"],
              StandardOutPath="/dev/null", StandardErrorPath=base+"/service.log")
with open(path, "wb") as out:
    plistlib.dump(config, out)
os.chmod(path, 0o600)
PY
plutil -lint "$plist"
if launchctl print "$domain/$name" >/dev/null 2>&1; then
  launchctl bootout "$domain/$name"
fi
# bootout may return before launchd finishes unregistering the old job.
if ! launchctl bootstrap "$domain" "$plist"; then
  sleep 1
  launchctl bootstrap "$domain" "$plist"
fi
