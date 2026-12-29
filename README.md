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

## 将知鲸发布到 npm

[Publish KnowWhale to npm](.github/workflows/publish-knowwhale.yml) 只打包 `knowwhale/`。在 GitHub Actions 手动点击 **Run workflow** 可以运行语法检查、Node 和 Python 测试、打包检查及 npm 发布演练。可下载 `knowwhale-npm` 构件检查内容。手动运行和普通分支推送都不会发布。

### 配置发布身份

- 工作流使用 GitHub 的 `npm` 环境。建议在仓库的 **Settings → Environments** 中限制只有 `knowwhale-v*` 标签可以部署，并为发布标签设置保护规则。
- 首次发布时，如果 npm 上还没有这个包，可以把有权创建该包的短期 [npm 细粒度令牌](https://docs.npmjs.com/using-private-packages-in-a-ci-cd-workflow/) 保存为 `npm` 环境的 Secret `NPM_TOKEN`。仅授予发布所需的写权限，自动发布需要允许跳过交互式 2FA。
- 包创建后，建议在 npm 包设置中添加 [GitHub Actions 可信发布者](https://docs.npmjs.com/trusted-publishers/)。所有者填 `homeant`，仓库填 `Deepseek-Harness`，工作流文件名填 `publish-knowwhale.yml`，环境填 `npm`，允许 `npm publish`。配置完成后移除 `NPM_TOKEN` 并撤销令牌，后续使用 OIDC。

### 发布一个版本

确认 `knowwhale/package.json` 的版本尚未发布，并先将包含工作流及版本变更的提交推送到 GitHub。在仓库根目录执行以下命令会触发正式发布。

```sh
version=$(node -p "require('./knowwhale/package.json').version")
git tag "knowwhale-v$version"
git push origin "refs/tags/knowwhale-v$version"
```

工作流要求标签与包版本完全一致。正式版如 `knowwhale-v0.0.1` 发布到 `latest`，预发布版如 `knowwhale-v0.0.2-beta.1` 发布到 `next`。发布任务直接使用通过检查的压缩包并附带来源证明。请保留包内的 [素材声明](knowwhale/NOTICE.md)。
