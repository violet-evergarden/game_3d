<div align="center">

# 城市鹈鹕 · Pelican City Ride

**一款在浏览器里直接游玩的低多边形 GTA 风格 3D 卡通开放世界**

步行、骑行、抢车、战斗、通缉与逃亡 —— 一座会自己运转的港口城市正在等你。

[![在线游玩](https://img.shields.io/badge/%E5%9C%A8%E7%BA%BF%E8%AF%95%E7%8E%A9-GitHub%20Pages-2ea44f?style=flat-square&logo=githubpages&logoColor=white)](https://violet-evergarden.github.io/game_3d/)
[![GitHub Stars](https://img.shields.io/github/stars/violet-evergarden/game_3d?style=flat-square&logo=github&label=Stars)](https://github.com/violet-evergarden/game_3d/stargazers)
[![GitHub Forks](https://img.shields.io/github/forks/violet-evergarden/game_3d?style=flat-square&logo=github&label=Forks)](https://github.com/violet-evergarden/game_3d/forks)
[![Last Commit](https://img.shields.io/github/last-commit/violet-evergarden/game_3d?style=flat-square&label=Last%20Commit)](https://github.com/violet-evergarden/game_3d/commits/main)

[![JavaScript](https://img.shields.io/badge/JavaScript-ES2020-F7DF1E?style=flat-square&logo=javascript&logoColor=black)](#技术栈)
[![Three.js](https://img.shields.io/badge/Three.js-r187-000000?style=flat-square&logo=threedotjs&logoColor=white)](#技术栈)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](#技术栈)
[![pnpm](https://img.shields.io/badge/pnpm-12-F69220?style=flat-square&logo=pnpm&logoColor=white)](#技术栈)
[![Vitest](https://img.shields.io/badge/Vitest-3-6E9F18?style=flat-square&logo=vitest&logoColor=white)](#测试与质量)
[![Playwright](https://img.shields.io/badge/Playwright-1.56-2EAD33?style=flat-square&logo=playwright&logoColor=white)](#测试与质量)

<a href="https://violet-evergarden.github.io/game_3d/">
  <img src="docs/screenshots/visual-menu.jpg" alt="城市鹈鹕 · Pelican City Ride 主菜单" width="860">
</a>

**当前版本 `4.17.0`** · [在线游玩](https://violet-evergarden.github.io/game_3d/) · [问题反馈](https://github.com/violet-evergarden/game_3d/issues)

</div>

---

## 游戏简介

**城市鹈鹕（Pelican City Ride）** 是一款纯前端的 3D 卡通开放世界小游戏，使用 Three.js 从零手写。所有模型、场景、贴图、粒子、界面、音乐与音效都在浏览器里程序化生成，不需要后端、数据库或任何外部素材，打开网页即可开始游玩。

游戏围绕一条简单而自由的循环展开：**步行出门 → 抢一辆车或骑上单车 → 在这座城市里探索**。你可以接任务、送快递、参加比赛、冲击特技挑战，也可以斗殴、抢车、被通缉后甩开警察，或者什么都不做，只是看车流、公交与居民按自己的节奏生活。

设计上追求 **低多边形卡通造型 + 电影感光照**，把一座「会呼吸」的港口城市装进浏览器；坚持零外部资源、可静态部署到 GitHub Pages，并用自动化测试、压力测试与性能探针持续打磨操作手感与画面表现。

---

## 游戏截图

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/visual-foliage.jpg" alt="中央公园：实例化树木与喷泉" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/visual-opt-sunset.jpg" alt="黄昏沙滩与分层海面" width="100%"></td>
  </tr>
  <tr>
    <td><sub>中央公园 · 实例化绿化与随风摆动</sub></td>
    <td><sub>黄昏沙滩 · 分层海面与落日反射</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/visual-opt-night.jpg" alt="夜晚城市街景" width="100%"></td>
    <td width="50%"><img src="docs/screenshots/visual-opt-storm.jpg" alt="雷暴夜雨中的街道" width="100%"></td>
  </tr>
  <tr>
    <td><sub>夜晚城市 · 亮窗、路灯与星空</sub></td>
    <td><sub>雷暴夜 · 雨幕、湿地反光与霓虹</sub></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><img src="docs/screenshots/visual-weekly-history.jpg" alt="章节面板：每周特技挑战与最近四周历史" width="74%"></td>
  </tr>
  <tr>
    <td colspan="2" align="center"><sub>章节面板 · 每周特技挑战与「最近四周挑战」历史</sub></td>
  </tr>
</table>

---

## 核心功能

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🚗 自由出行</h3>
      <p>步行、10 种自行车与 11 种常规车辆随时切换；抢车、上下车、加油修车、停车楼，以及 6 处可进入的室内场景。</p>
    </td>
    <td width="50%" valign="top">
      <h3>🏙️ 会运转的城市</h3>
      <p>7×7 街区、环城大道、东侧海港 / 沙滩 / 码头 / 工业区、高架桥与隧道；车流、红绿灯、19 站公交与居民作息自行运转，街头事件与天气昼夜交替。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🚓 通缉与警察</h3>
      <p>抢车、撞人或袭警会累积通缉星级；警察拥有视野锥与建筑遮挡、搜捕圈、分级目击者报警、路障、钉刺带与保释机制。</p>
    </td>
    <td width="50%" valign="top">
      <h3>🥊 街头战斗</h3>
      <p>拳脚加上 5 件可购买武器（棒球棍、弹弓、撬棍、回旋镖、电击棍），各有 3 级强化；弹弓投射物、回旋镖往返回旋与混混群战。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🏆 特技与挑战</h3>
      <p>转体 / 后空翻连招与沙滩、码头、球场三处特技挑战；每日挑战与每周挑战轮换目标，章节面板记录最佳成绩与最近四周历史（可点击展开日期、金牌线与奖励详情）。</p>
    </td>
    <td width="50%" valign="top">
      <h3>🎡 海滨嘉年华</h3>
      <p>摩天轮、旋转木马、幸运套圈、幸运抽奖摊位与夜间烟花秀；乘坐游乐设施时，整座城市仍在继续运转。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>📈 成长与收集</h3>
      <p>等级与技能树（二段跳、疾风冲刺、浴火重生等）、13 个任务、出租车 / 快递职业、6 类竞速、6 章城市章节、8 个宝箱与 10 件纪念品、103 项成就与成就点数 / 勋章等级展示。</p>
    </td>
    <td width="50%" valign="top">
      <h3>✨ 画面与性能</h3>
      <p>明亮 Nintendo 风格低多边形 UI 与奶油白 HUD；ACES Filmic + PBR + 动态天空 IBL，四档画质；启动预热、无卡顿动态分辨率、防晕步行镜头与镜头舒适度设置（晃动强度 / 稳定视野）。全部贴图与音频在浏览器内实时程序化生成。</p>
    </td>
  </tr>
</table>

---

## 操作指南

### 桌面端（键盘）

| 操作 | 按键 | 说明 |
| --- | --- | --- |
| 前进 / 加速 | `W` / `↑` | 步行、骑行与驾驶前进 |
| 后退 / 刹车 | `S` / `↓` | 步行后退；骑行刹车；开车刹车 / 倒车 |
| 左右转向 | `A` `D` / `←` `→` | 地面移动与驾驶转向；骑行腾空时 `A/D` 转体、按住 `S` 后空翻 |
| 跳跃 / 鸣笛 | `Space` | 步行与骑行跳跃（可二段跳 / 奔跑翻越）；驾驶时鸣笛 |
| 冲刺 / 氮气 | `Shift` / `E` | 步行冲刺、骑行加速或汽车氮气加速（有冷却） |
| 互动 | `F` | 抢车 / 上下车、进入室内、开宝箱、挑战牌、长椅 / 售货机 / 摊主、加油修车 |
| 攻击 / 投掷 | `J` | 出拳、挥动武器、弹弓射击、掷回旋镖、嘉年华投圈 |
| 切换武器 | `Q` | 在已拥有的武器之间循环切换 |
| 切换视角 | `C` / `V` | 追尾视角与全城俯视视角切换 |
| 任务 / 成长档案 | `M` / `K` | 打开任务面板 / 成长 · 图鉴 · 成就 · 比赛 · 存档 |
| 暂停 / 确认 | `Esc` / `P` · `Enter` | 打开暂停菜单；确认菜单与结算按钮 |

### 手机端（触屏）

| 操作 | 触控方式 |
| --- | --- |
| 移动 / 转向 | 左下 `←` `→` 按钮，或在画面上左右滑动快速转向 |
| 加速 / 减速 | 右下 `加速` / `减速` 按钮 |
| 跳跃 / 冲刺 | `跳跃` / `冲刺` 按钮 |
| 互动 | 右侧动作按钮（抢车 / 下车 / 互动 / 打开等，随场景变化） |
| 攻击 / 投掷 | 红色攻击按钮（出拳 / 弹射 / 掷镖 / 投圈等，随当前武器变化） |

> 暂不支持自定义键位；画面会按窗口大小自动适配，手机竖屏 / 横屏均可游玩。

---

## 技术栈

| 类别 | 技术 |
| --- | --- |
| 渲染引擎 | [Three.js](https://threejs.org/) r187 · WebGL2（ACES Filmic、PBR、PMREM 环境光、自定义后处理） |
| 语言 | JavaScript（ES Modules，无 TypeScript、无框架） |
| 构建与包管理 | [Vite](https://vite.dev/) 8 · [pnpm](https://pnpm.io/) 12 |
| 测试 | [Vitest](https://vitest.dev/) 3（单元） · [Playwright](https://playwright.dev/) 1.56（端到端） · 自研压力与依赖分析脚本 |
| 音频与素材 | Web Audio API 实时合成音乐 / 音效 · Canvas 2D 运行时生成全部贴图与模型 |
| 部署 | GitHub Actions → GitHub Pages（纯静态托管） |

运行时唯一依赖是 `three`；没有后端、数据库、付费 API 或外部图片 / 音频资源。

---

## 本地开发与运行

### 环境要求

- **Node.js** ≥ 20.19.0（CI 使用 Node 22）
- **pnpm** 12.28.0（`packageManager` 已锁定版本）
- 支持 WebGL2 的现代浏览器（Chrome / Edge / Safari / Firefox）

### 常用命令

```bash
# 安装依赖
pnpm install

# 启动开发服务器（http://localhost:5173）
pnpm dev

# 生产构建到 dist/
pnpm build

# 本地预览构建产物（http://localhost:4173）
pnpm preview
```

### 测试与质量

```bash
pnpm test          # Vitest 单元测试（41 个文件 / 531 个用例）
pnpm test:audit    # 模块依赖图与循环依赖检查
pnpm test:e2e      # 构建 + Playwright 端到端测试（19 个文件 / 81 个用例）
pnpm test:stress   # 真实浏览器压力测试（需先 pnpm build，并让 pnpm preview 运行在 4173）
pnpm test:all      # 单元测试 + 依赖检查 + 构建 + 端到端测试
```

- **依赖分析**：102 个模块 / 318 条内部依赖 / 0 循环 / 0 缺失导入。
- **构建产物**：应用 chunk 约 943 kB（gzip 314 kB）+ Three.js 独立 vendor 分包约 687 kB（gzip 193 kB）+ 样式约 249 kB（gzip 45 kB）。
- **压力基线**（headless Chromium 1440×900 · high）：约 42 FPS / 413 draw calls / p95 28.7 ms / `ERRORS none`；数值随机器浮动，完整表格见 [`docs/AUDIT-4.0.md`](docs/AUDIT-4.0.md)。

### 部署到 GitHub Pages

- 推送到 `main` 分支会触发 [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)：Node 22 + pnpm 12 安装依赖 → `pnpm build` → 上传 `dist/` → `actions/deploy-pages` 发布。
- [`vite.config.js`](vite.config.js) 在 GitHub Actions 中会根据 `GITHUB_REPOSITORY` 自动推导 `base`（项目页为 `/<repo>/`，用户站为 `/`），Fork 后无需修改路径。
- 首次部署需要在仓库 **Settings → Pages** 将 Source 设为 **GitHub Actions**（或配置 `PAGES_TOKEN` Secret 让工作流自动启用 Pages）。

---

## 项目结构

```text
game_3d/
├── src/
│   ├── main.js                   # 入口：初始化画布与 Game
│   ├── game/                     # 游戏逻辑与状态机（Game.js 总控 + CarControlSystem / CollectiblesSystem / WantedSystem / StuntChallengeSystem / RingTossSystem 等）
│   ├── scene/                    # 场景与渲染（SceneManager / PostFX / Lighting / SkySystem / Environment / OuterWorld / Foliage 等）
│   ├── entities/                 # 车辆、自行车、行人相关实体、鱼群、混混、道具与车辆原型
│   ├── characters/               # 鹈鹕模型、动画与手持武器
│   ├── controls/                 # 键盘与触屏控制
│   ├── ui/                       # HUD、雷达、菜单、弹窗与图标
│   ├── audio/                    # Web Audio 合成音乐与音效
│   ├── utils/                    # 数学、存储与 Three.js 工具
│   └── styles/                   # 界面样式
├── tests/
│   ├── unit/                     # Vitest 单元测试（41 个文件）
│   ├── e2e/                      # Playwright 端到端测试（19 个文件 + helpers）
│   └── tools/                    # 依赖图分析（dep-graph.mjs）与压力测试（stress.mjs）
├── docs/
│   ├── TODO-4.0.md ~ TODO-4.17.md # 各版本迭代记录与验证结果
│   ├── AUDIT-4.0.md              # 代码审计、性能压力测试与验证增补
│   └── screenshots/              # README 展示截图（6 张）
├── public/                       # favicon 与静态资源
├── .github/workflows/deploy.yml  # GitHub Pages 自动部署
├── index.html                    # 页面骨架、HUD 与弹窗标记
├── vite.config.js / vitest.config.js / playwright.config.js
└── package.json
```

---

## 路线图

> 当前版本 **4.17.0**。完整迭代记录见 [`docs/TODO-4.0.md`](docs/TODO-4.0.md) ~ [`docs/TODO-4.17.md`](docs/TODO-4.17.md)，项目状态与下轮计划见 [`PROJECT_STATUS.md`](PROJECT_STATUS.md)。

### 已完成

- [x] **开放城市** — 7×7 街区、环城大道、东侧海港 / 沙滩 / 码头 / 工业区、高架桥、隧道、6 处室内场景
- [x] **三形态玩法** — 步行、10 种自行车、11 种常规车辆，抢车 / 上下车与 6 类带 AI 对手的竞速比赛
- [x] **动态城市生态** — 车流 AI、红绿灯、19 站公交、居民作息与商店营业时间、街头事件、昼夜与天气
- [x] **通缉与警察** — 视野锥、建筑遮挡、搜捕圈、三级目击者报警、路障、钉刺带、保释与伪装
- [x] **武器与战斗** — 6 件武器、3 级强化、弹弓投射物、回旋镖往返投掷、混混战斗、护盾与 Second Wind
- [x] **成长与挑战** — 等级与技能树、13 个任务、出租车 / 快递职业、6 章城市章节、三站特技挑战、每日 / 每周挑战、海滨嘉年华、103 项成就、v4 存档（3 槽位 + 轮换备份 + 导出 / 导入）
- [x] **画面与性能** — PBR / ACES / 动态天空 IBL、四档画质、后处理合并、绿化实例化、启动预热、无卡顿动态分辨率、防晕步行镜头与镜头舒适度设置（4.16 / 4.17）
- [x] **明亮卡通 UI** — Nintendo × Low Poly 设计系统（奶油白 HUD、鹈鹕头像、鱼类计数与 53 处城市探索进度、贴纸标题主菜单、明亮暂停 / 设置 / 成长档案 / 任务面板，`gamenus.css`）
- [x] **长期目标与体验** — 每周挑战历史可点击详情、成就点数与 6 级勋章、`CollectiblesSystem` 拾取拆分（4.17）

### 进行中

- [ ] 当前无进行中的半成品功能；4.17 已通过全部单元测试、端到端测试与压力测试。

### 计划中（4.18+ 候选）

- [ ] 镜头舒适度续作：鼠标 / 触屏滑动自由视角、镜头灵敏度与锁定视角预设
- [ ] 继续拆分 `Game.js`（InteractionSystem / WeatherQualitySystem 等）
- [ ] 城市绿化与静态建筑进一步合批，启动预热改为分帧 / `compileAsync`
- [ ] 警察深化五期：5★ 特警 / 直升机、步行搜查警员、目击者动画
- [ ] 武器与战斗扩展：武器觉醒、近战连击、更多投掷物
- [ ] 每周 / 长期目标扩展（每周限定规则、历史周排行、每日挑战 HUD 提示）与嘉年华二期

---

## 贡献与许可

### 参与贡献

- **问题反馈**：欢迎通过 [Issues](https://github.com/violet-evergarden/game_3d/issues) 提交 Bug 或新想法，请附上复现步骤、浏览器版本与必要的截图（请勿上传含个人信息的存档）。
- **提交代码**：建议先开 Issue 讨论方案，再 Fork 并新建分支；保持改动聚焦，不删除现有功能来规避问题。
- **Pull Request**：请说明改动目的、验证方式与影响的模块；提交前运行 `pnpm test`、`pnpm test:audit` 与 `pnpm test:e2e`。

### 许可

- 本仓库目前**未附带独立的 `LICENSE` 文件**，代码版权归作者所有；如需商用或二次分发，请先通过 Issue 与作者确认授权。
- 运行时依赖 [Three.js](https://threejs.org/) 采用 MIT License；其余代码、模型、贴图、UI、音乐与音效均为项目原创并在浏览器内程序化生成。
