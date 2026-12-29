# 生成知鲸 Live2D 运行时模型

日常运行无需执行以下步骤。修改模型时，在插件根目录执行。生成过程会覆盖 `assets/live2d/KnowWhale.*`，不会改动设定图。

- `atlas.cjs` 按知鲸正面设定图的坐标生成纹理图集，使用独立的眼白、虹膜、眼睑、眉毛和口腔材质。
- `model.py` 生成各部位的网格、UV 和参数关键形状，使用外部写入器输出 .moc3、.model3.json 和 .cdi3.json。保留这两个脚本作为可修改的模型源文件。
- `desktop/live2d.js` 适用于本模型的单纹理、普通混合、无蒙版网格。播放时使用 Cubism Core 计算顶点。发音形状在 `desktop/visemes.cjs` 中定义。
- `desktop/reactions.js` 定义日常动作名称、时长和姿态。左右袖子围绕肩部独立旋转，步幅控制交替抬脚，泪滴沿面部网格下落。调整动作节奏无需重新生成模型。语音会话使用同一份动作列表，模型选择的动作在对应短句开始发声时播放。
- `ParamAngleX` 有五个角度关键形状（−30°、−15°、0°、15°、30°）。脸部和五官共用曲面投影，前发转动时会露出独立的后发层。`ParamFrontHair` 单独控制呆毛和鱼鳍末端的跟随，长发、肩、手和脚保持原位。
- 鞠躬用 `ParamBodyAngleY` 驱动腰部前倾，`ParamAngleY` 单独控制低头。`ParamArmL` 和 `ParamArmR` 在 -1 到 -0.25 之间屈肘收手，起身后放开。

## 用豆包生成 Live2D 摇头参数

本例使用豆包文字对话。把[合并两轮调整的提示词](doubao/shake-prompt.txt)发给豆包，保存它返回的纯数字数组。[原始回复数据](doubao/shake.json)可直接用于离线复现。每行依次为秒、左右转头、抬头、侧倾、双眼开度、视线 X 和 Y、双眉高度、前发偏移。编译器校验列数、时间、范围和首尾姿势，将接近闭合的眨眼压至零，平滑发梢偏移，收掉末尾极小的反向抖动，再生成带等距时间控制点的三次贝塞尔曲线。

```sh
node tools/live2d/motion.mjs tools/live2d/doubao/shake.json assets/live2d/motions/shake.motion3.json
node --test test/parameter-motion.test.mjs test/speech-sync.test.mjs
```

重载插件后右键选择「日常动作 → 摇头」。模型清单的 `Motions.Shake` 指向同一文件。桌宠读取其中十条头部参数曲线，语音继续控制口型。播放器只支持本工具输出的受限三次曲线。更换参考动作时先写到另一个 `.motion3.json` 文件，检查后再替换。回归测试记录了这次选定的主峰和眨眼时刻。

## 重新构建网格

使用 Node.js、uv 和 Git 构建。运行库的安装方式见 [插件说明](../../README.md#live2d-桌宠)。

```sh
build=$(mktemp -d)
git clone https://github.com/realwandering/live2d-autorig-claude.git "$build/writer"
git -C "$build/writer" checkout 9c21423559cd4dafebf4c4304f1b2dacdd9f7d31
npm install --prefix "$build" --ignore-scripts @napi-rs/canvas@1.2.1
uv venv --python 3.12 "$build/venv"
uv pip install --python "$build/venv/bin/python" numpy pillow
NODE_PATH="$build/node_modules" node tools/live2d/atlas.cjs
PYTHONPATH="$build/writer" "$build/venv/bin/python" tools/live2d/model.py
node --test test/speech-sync.test.mjs
```

角色素材改编自 [dsh-pet](https://github.com/PC2005-cloud/dsh-pet)，使用限制见 [NOTICE](../../NOTICE.md)。
