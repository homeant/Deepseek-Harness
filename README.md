# DeepSeek Harness

这里收录了适用于 DeepSeek Harness（DSH）的插件。每个插件都有独立的目录、安装说明和测试，可以按需安装。

## 插件

| 插件 | 目录 | 功能 |
| --- | --- | --- |
| [知鲸（KnowWhale）](./knowwhale/README.md) | `knowwhale/` | 只读探索授权目录，将资料整理为记忆和技能草稿。支持 AI 蒸馏、Token 用量统计、桌面浮宠和 macOS 语音对话。 |

## 安装

```sh
git clone https://github.com/homeant/Deepseek-Harness.git
cd Deepseek-Harness
```

在 DeepSeek Harness 中打开 **插件 → 添加插件**，选择所需插件的子目录。例如，安装知鲸时选择 `Deepseek-Harness/knowwhale/`。安装后请保留该目录，DSH 会从本地路径加载插件。

各插件的运行要求、数据存储位置和许可证见对应目录。知鲸的角色素材来自 [dsh-pet](https://github.com/PC2005-cloud/dsh-pet)，禁止商用，公开二创须署名。详见[素材声明](./knowwhale/NOTICE.md)。
