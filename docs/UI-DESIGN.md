# 城市鹈鹕 · UI 设计规范（Cinematic UI Design System）

> 视觉方向：**Modern Fantasy Game UI + Cinematic HUD + Minimalist Interface**。
> 游戏场景是视觉主体，UI 以深色半透明玻璃面板、细线边框、低饱和海军蓝底与落日金 / 海玻璃青强调色呈现；所有样式通过 CSS 变量与组件类统一管理。

## 1. 样式文件组织

| 文件 | 职责 |
| --- | --- |
| `src/styles/main.css` | 旧版海滨卡通皮肤与全部响应式几何布局（保留作为布局基线） |
| `src/styles/tokens.css` | 设计令牌：色彩、字体、圆角、间距、阴影、动效、z-index、安全区；并重映射旧 `--hud-*` 变量 |
| `src/styles/components.css` | 通用组件：Button / IconButton / Switch / Segmented / Tabs / Modal 关闭按钮 / 输入框 / Keycap / Chip / Tooltip / 滚动条 + 共享关键帧 |
| `src/styles/menu.css` | 启动加载屏、主菜单、遮罩与弹窗外壳（暂停 / 设置 / 帮助 / 结算）、`GameMenus` 容器与 `pf-*` 档案面板皮肤 |
| `src/styles/hud.css` | HUD 皮肤：顶栏、等级 / 导航 / 增益、阶段胶囊、状态簇、任务 / 比赛 / 职业 / 挑战追踪器、雷达框、生命 / 护甲、码表、武器芯片、动作 / 攻击按钮、触控 dock、套圈条、Toast / Floater / 提示、低血量暗角 |
| `src/styles/responsive.css` | 断点适配（≤1120 / ≤900 / 721–900 / 521–680 高 / ≤720 竖屏 / ≤370 / ≤520 高横屏 / ≤620 横屏）与 `prefers-reduced-motion` |

`src/main.js` 按 `main.css → tokens.css → components.css → menu.css → hud.css → responsive.css` 顺序引入；新皮肤使用 `#app` 作用域提高优先级，不改动旧响应式几何规则。

## 2. 色彩系统（`tokens.css`）

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--ui-void` / `--ui-abyss` / `--ui-navy` | `#050912` / `#0a1120` / `#101b33` | 启动屏、遮罩、面板底色 |
| `--ui-panel` / `--ui-panel-strong` | `rgba(9,15,29,.74)` / `rgba(7,12,24,.9)` | HUD 与弹窗半透明表面 |
| `--ui-glass` / `--ui-glass-hover` | `rgba(255,255,255,.055)` / `.12` | 玻璃按钮、列表项、开关轨道 |
| `--ui-border` / `--ui-border-strong` | `rgba(255,255,255,.10)` / `.20` | 细线边框 |
| `--ui-gold` / `--ui-gold-bright` / `--ui-gold-deep` | `#f6c76a` / `#ffe5ab` / `#d6963a` | 主强调色（落日金，对应鹈鹕喙与城市灯光）与主按钮渐变 |
| `--ui-gold-grad` | `linear-gradient(135deg,#ffe7b0,#f6c46a 48%,#e2973f)` | 主要 CTA / 激活 Tab / 可负担按钮 |
| `--ui-teal` / `--ui-cyan` | `#5fe3da` / `#7bd4ff` | 次强调色（海港青 / 护甲蓝） |
| `--ui-success` / `--ui-warn` / `--ui-danger` | `#5be0a0` / `#ffb454` / `#ff5d6c` | 成功 / 警告 / 危险状态 |
| `--ui-text` / `--ui-text-2` / `--ui-text-3` | `#f5f1e6` / `.72` / `.48` | 主 / 次 / 辅助文字（深浅主题下均保证对比度） |
| `--hud-hp` / `--hud-armor` / `--hud-cash` / `--hud-star` | `#4be3a2` / `#58b8ff` / `#ffe08a` / `#f6c76a` | 生命、护甲、金币、通缉星 |

状态色固定语义：生命 = 翠绿（≤25% 转红脉冲），护甲 = 天蓝，金币 / 主动作 = 落日金，攻击 = 珊瑚红，加速 = 海玻璃青，提示 / 信息 = 天蓝。

## 3. 字体与排版

- 标题：`--ui-display`（Avenir Next / Futura / Arial Rounded MT Bold / PingFang SC …），字距 `0.04–0.08em`。
- 正文：`--ui-body`（PingFang SC / Microsoft YaHei / system-ui …）。
- 数值：`--ui-num`（DIN Alternate / Bahnschrift / Avenir Next Condensed），`font-variant-numeric: tabular-nums`，用于生命 / 金币 / 码表 / 时间。
- 不引入外部字体文件，全部使用系统字体栈。

## 4. 组件规范

| 组件 | 类 | 规范 |
| --- | --- | --- |
| Button | `.btn` + `.btn-primary` / `.btn-cream` / `.btn-xl` / `.btn-lg` | 圆角 12–14px；主按钮金色渐变 + 内高光 + 暖色光晕；次按钮深色玻璃 + 金边悬停；悬停上浮 2px、按下缩放 0.975；悬停扫光 |
| IconButton | `.icon-btn` / `.round-btn` | 半透明深色胶囊 / 圆形按钮；悬停金边提亮、按下缩放；`data-tip` 悬停 0.35s 延迟 Tooltip |
| ProgressBar | `.vital-track` / `.xp-bar` / `.mt-bar` / `.phase-meter` | 细圆角轨道 + 渐变填充；宽度过渡 0.3s；生命受击 / 回复保留 `hit / heal` 动画 |
| StatusPanel | `.mission-tracker` / `.race-tracker` / `.event-banner` / `.vital-bars` | 深色玻璃 + 1px 边框 + 左侧 3px 状态色条（`--mt-color / --rt-color / --ev-color`） |
| Modal | `.overlay` + `.modal-card` / `.v2-card` | 遮罩模糊 + 深色径向压暗；卡片圆角 22px、顶部金色发丝线、进入时淡入 + 上移 16px + 缩放 0.975 |
| Tabs | `.pf-tabs` / `.pf-tab` | 玻璃分段容器；激活项金色渐变 + 深色文字；悬停半透明提亮 |
| HUD | `#hud` | 顶 / 底局部暗色渐变遮罩保证可读性（不遮挡中央视野）；表面禁用 `backdrop-filter` 以保持合成性能 |
| LoadingIndicator | `#boot-screen` / `.boot-bar` / `.boot-aurora` | 深海蓝径向渐变 + 极光光晕 + 金色徽章；3px 进度线横向流光；版本号与副标题 |
| Tooltip | `[data-tip]` | 悬停 / 聚焦延迟 0.35s 出现，离开立即淡出，深色气泡 + 细边框 |

## 5. 动效

- 时长：快 `0.14s`、常规 `0.22s`、慢 `0.36s`；缓动 `cubic-bezier(.2,.75,.25,1)` 与 `cubic-bezier(.22,1,.36,1)`。
- 菜单入场：Kicker → 标题 → 英文副标 → 标语 → CTA → 操作提示 依次上移淡入（间隔 0.06–0.08s）。
- 弹窗：淡入 + 轻微上移 / 缩放；关闭淡出。
- 按钮：hover 提亮 / 上浮 / 扫光；active 轻压；不使用夸张弹跳。
- HUD 显隐：武器芯片 / 码表 / 套圈条 / 追踪器过渡 ≤ 0.14s（保证与玩法同步及时）；Toast 进入 0.3s、退出 0.24s。
- `prefers-reduced-motion`：关闭装饰动画，所有过渡缩短为 0.01s，状态立即到位。

## 6. 层级（z-index）

| 层 | z-index |
| --- | --- |
| 场景暗角 / 加速 / 受击 / 低血量暗角 | 2–4 |
| 主菜单 `.screen` | 10 |
| HUD `#hud` | 20 |
| 暂停遮罩 `.overlay` | 50 |
| 结算遮罩 `.gameover-overlay` | 55 |
| 设置 / 帮助 `.modal-overlay`、`#v2-overlay` | 70 |
| Toast `#toast-layer`（JS 移至 `#app` 下） | 90 |
| 启动 / WebGL 错误 `#boot-screen` | 200 / 210 |

## 7. 响应式与可访问性

- 断点与几何基线沿用旧样式（测试契约）：桌面 1920 / 1440 / 1366、平板 721–900、手机竖屏 ≤720 / ≤370、横屏高度 ≤520。
- 所有 fixed 边角元素使用 `env(safe-area-inset-*)`；手机竖屏主菜单为底部居中构图，横屏为左侧构图并隐藏次要 chips / 页脚。
- 触控目标 ≥ 36px（dock 按钮 48–78px）；`aria-label`、`role="switch"` / `aria-checked`、`role="dialog"` / `aria-modal` 保留；焦点可见金色描边。
- 内容溢出：`html, body` 保持 `overflow: hidden`，弹窗内部滚动；窄屏下帮助网格与设置控件自动单列 / 等分排列。
