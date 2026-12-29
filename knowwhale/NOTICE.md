# Third-party notice

## dsh-pet character assets

The mascot images and animations used by this plugin come from **dsh-pet 0.4.14** by PC2005-cloud:

- Project: <https://github.com/PC2005-cloud/dsh-pet>
- Source package: <https://registry.npmjs.org/dsh-pet/-/dsh-pet-0.4.14.tgz>

Asset sources and adaptations

| File in this plugin | Original dsh-pet file |
| --- | --- |
| `icon.png` and the embedded fallback | `assets/logo.png` (adapted for a transparent background) |
| `assets/pet/idle.webm` | `assets/webm/待机呼吸休闲.webm` |
| `assets/pet/explore.webm` | `assets/webm/东张西望.webm` |
| `assets/pet/sort.webm` | `assets/webm/工作状态-清点归档.webm` |
| `assets/pet/think.webm` | `assets/webm/工作状态-思考冒泡.webm` |
| `assets/pet/celebrate.webm` | `assets/webm/工作状态-雀跃庆祝.webm` |
| `assets/pet/oops.webm` | `assets/webm/打瞌睡被惊醒.webm` |
| `assets/pet/main-character.png` | `assets/main-character.png` |
| `assets/live2d/KnowWhale.*` | Adapted front view of `assets/main-character.png` with a custom rig, eyes and mouth |

dsh-pet's own README states: **code is MIT; assets may not be used commercially; derivative works published through public channels must credit dsh-pet at the link above.** The MIT license in this repository applies to the plugin's code only, not to these dsh-pet assets. If you redistribute or publish this bundle, keep this notice and follow the upstream asset terms.

The plugin's code (index, client UI, exploration and distillation logic, tests, and locale strings) is original to this project.

## Desktop speech and rendering

The optional Live2D Cubism Core runtime is copyright Live2D Inc. It is a separate local dependency, excluded from Git and npm. See the [Live2D proprietary software agreement](https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html). The model was exported using the [live2d-autorig-claude](https://github.com/realwandering/live2d-autorig-claude) binary writer. The writer is a build tool and is not bundled.

The plugin includes [pinyin-pro 3.29.5](https://github.com/zh-lx/pinyin-pro) by zh-lx under the [MIT license](desktop/vendor/pinyin-pro.LICENSE). The optional [MLX Qwen3 ForcedAligner weights](https://huggingface.co/mlx-community/Qwen3-ForcedAligner-0.6B-8bit) are installed separately.

## City and district names

[lib/areas/cities.json](lib/areas/cities.json) groups province, city and district names from [@vant/area-data 2.2.0](https://www.npmjs.com/package/@vant/area-data/v/2.2.0) for offline matching. The package code and administrative codes are omitted. See the [MIT license and attribution](lib/areas/LICENSE).
