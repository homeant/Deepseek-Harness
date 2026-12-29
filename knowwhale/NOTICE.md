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

dsh-pet's own README states: **code is MIT; assets may not be used commercially; derivative works published through public channels must credit dsh-pet at the link above.** The MIT license in this repository applies to the plugin's code only, not to these dsh-pet assets. If you redistribute or publish this bundle, keep this notice and follow the upstream asset terms.

The plugin's code (index, client UI, exploration and distillation logic, tests, and locale strings) is original to this project.

## City and district names

[lib/areas/cities.json](lib/areas/cities.json) groups province, city and district names from [@vant/area-data 2.2.0](https://www.npmjs.com/package/@vant/area-data/v/2.2.0) for offline matching. The package code and administrative codes are omitted. See the [MIT license and attribution](lib/areas/LICENSE).
