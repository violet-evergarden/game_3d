# 城市鹈鹕 · UI 设计规范（Nintendo Casual × Low Poly Design System）

> 视觉方向：**Nintendo Casual Game × Modern Indie Game × Low Poly Art**。
> 明亮、活泼、清爽、可爱、精致：天空蓝 + 奶油白纸感面板 + 鹈鹕橙主操作 + 自行车青绿辅助 + 柔和奖励黄。
> 不使用暗黑 RPG / 科幻 HUD / 复杂 MMORPG 面板 / 网页后台风，也不使用大面积黑色半透明遮罩；游戏场景始终是主角，UI 像贴纸与玩具一样轻快地浮在场景之上。所有样式通过 CSS 变量与组件类统一管理。

## 1. 样式文件组织

| 文件 | 职责 |
| --- | --- |
| `src/styles/main.css` | 旧版海滨卡通皮肤与全部响应式几何布局（保留作为布局基线，不改动） |
| `src/styles/tokens.css` | 明亮设计令牌：色彩、字体、圆角、间距、阴影、动效、z-index、安全区；并重映射旧 `--hud-*` 变量 |
| `src/styles/components.css` | 通用组件：Button / IconButton / Switch / Segmented / Modal 关闭按钮 / 输入框 / Keycap / Chip / Tooltip / 滚动条 + 共享关键帧 |
| `src/styles/menu.css` | 启动加载屏、主菜单、遮罩与弹窗外壳（暂停 / 设置 / 帮助 / 结算） |
| `src/styles/gamenus.css` | `GameMenus` 面板（成长档案 / 任务 / 车库 / 武器 / 街机 / 存档）——`v2-*`、`m-*`、`o-*`、`g-*`、`s-*`、`pf-*`、`arc-*`、`bail-*` 明亮皮肤 |
| `src/styles/hud.css` | HUD 皮肤：顶栏、鹈鹕头像 / 等级 / 鱼类 / 探索 / 导航 / 增益、阶段胶囊、状态簇、任务 / 比赛 / 职业 / 挑战追踪器、雷达框、生命 / 护甲、码表、武器芯片、动作 / 攻击按钮、触控 dock、套圈条、Toast / Floater / 提示、低血量暗角 |
| `src/styles/responsive.css` | 断点适配（≤1120 / ≤900 / 721–900 / 521–680 高 / ≤720 竖屏 / ≤370 / ≤520 高横屏 / ≤620 横屏）与 `prefers-reduced-motion` |

`src/main.js` 按 `main.css → tokens.css → components.css → menu.css → gamenus.css → hud.css → responsive.css` 顺序引入；新皮肤使用 `#app` 作用域提高优先级，不改动旧响应式几何规则。

## 2. 色彩系统（`tokens.css`）

| 令牌 | 值 | 用途 |
| --- | --- | --- |
| `--ui-sky` / `--ui-sky-deep` / `--ui-sky-soft` / `--ui-sky-tint` | `#4fc3f7` / `#1f95d4` / `#dff4ff` / `#eef9ff` | 主视觉：晴空、探索进度、护甲、信息高亮 |
| `--ui-ink` / `--ui-ink-2` / `--ui-ink-soft` / `--ui-ink-faint` | `#143a52` / `#335a72` / `#4a6f87` / `#7b9bb0` | 深灰蓝正文 / 次要 / 辅助 / 占位（替代纯黑，温和清晰） |
| `--ui-cream` / `--ui-paper` / `--ui-sand` | `#fff9ec` / `#fffdf7` / `#ffeccb` | 奶油白面板与暖沙纸感底色 |
| `--ui-panel` / `--ui-panel-strong` / `--ui-panel-soft` | `rgba(255,252,244,.94)` / `#fffdf7` / `rgba(255,252,244,.86)` | HUD 与弹窗的纸感表面 |
| `--ui-orange` / `--ui-orange-deep` / `--ui-orange-soft` | `#ff8a3d` / `#e86a1e` / `#ffe8d6` | 主操作（鹈鹕橙）：主按钮、焦点、关键数值 |
| `--ui-gold` / `--ui-gold-bright` / `--ui-gold-deep` / `--ui-gold-soft` | `#ffd447` / `#ffe88a` / `#f0a916` / `#fff5cc` | 奖励黄：金币、等级、成就、奖励动画 |
| `--ui-teal` / `--ui-teal-deep` / `--ui-teal-soft` | `#14b8a6` / `#0d9488` / `#d5f8f3` | 自行车青绿：加速、导航、鱼类收集 |
| `--ui-green` / `--ui-blue` / `--ui-purple` / `--ui-red` | `#2fae66` / `#46a8ff` / `#8c6fe6` / `#ef4b57` | 生命 / 护甲 / 特殊 / 危险与通缉 |
| `--ui-border` / `--ui-border-strong` | `rgba(20,58,82,.12)` / `.20` | 温和墨蓝描边；纸感面板另配 2–3px 纯白内描边 |
| `--ui-text` / `--ui-text-2` / `--ui-text-3` | `#143a52` / `#4a6f87` / `#83a1b4` | 主 / 次 / 辅助文字 |
| `--hud-hp` / `--hud-armor` / `--hud-cash` / `--hud-star` | `#2fae66` / `#46a8ff` / `#b26a00` / `#f0a916` | 生命、护甲、金币、通缉星（旧变量明亮重映射） |

状态色固定语义：生命 = 翠绿（低血量转红并加强暗角），护甲 = 天蓝，金币 / 奖励 = 柔和金黄，主操作 / 攻击 = 鹈鹕橙 / 珊瑚红，加速 = 青绿，探索 = 天空蓝。

## 3. 字体与排版

- 标题：`--ui-display`（Arial Rounded MT Bold / Avenir Next Rounded / Nunito / PingFang SC …），圆润厚重，字距 `0.03–0.08em`。
- 正文：`--ui-body`（PingFang SC / Hiragino Sans GB / Microsoft YaHei / system-ui …）。
- 数值：`--ui-num`（DIN Alternate / Bahnschrift / Arial Rounded MT Bold …），`font-variant-numeric: tabular-nums`，用于等级 / 金币 / 探索 / 码表 / 时间。
- 不引入外部字体文件，全部使用系统字体栈。

## 4. 组件规范

| 组件 | 类 | 规范 |
| --- | --- | --- |
| Button | `.btn` + `.btn-primary` / `.btn-cream` / `.btn-xl` / `.btn-lg` | 圆角 18–24px、2–3px 白描边；主按钮橙色渐变 + 深橙底边（可按压 3D 玩具感）；次按钮奶油白纸感 + 柔墨阴影；悬停上浮 2px 微亮，按下下沉 2–3px；保留扫光 |
| IconButton | `.icon-btn` / `.round-btn` | 奶油白圆角胶囊 / 圆形按钮 + 白描边 + 底部投影；悬停天蓝描边提亮、上浮；按下下沉；`data-tip` 悬停 0.35s 延迟出现白色气泡 Tooltip |
| ProgressBar | `.vital-track` / `.xp-bar` / `.mt-bar` / `.phase-meter` / `.explore-bar` | 浅天蓝轨道 + 圆角渐变填充；宽度过渡 0.3–0.4s；生命受击 / 回复保留 `hit / heal` 动画 |
| StatusPanel | `.mission-tracker` / `.race-tracker` / `.job-tracker` / `.challenge-tracker` / `.event-banner` / `.vital-bars` | 奶油白纸感卡片 + 白色描边 + 柔墨阴影 + 左侧 5px 状态色条（`--mt-color / --rt-color / --ev-color`） |
| Modal | `.overlay` + `.modal-card` / `.v2-card` | 天空蓝 → 奶油白浅色薄纱遮罩（不使用黑色遮罩）；奶油白卡片 + 3px 白边 + 顶部彩虹条 + 大圆角 30px；进入时弹簧上移 + 缩放 |
| Pause / GameOver | `.pause-card` / `.gameover-card` | 暂停：金色丝带胶囊 + 鹈鹕吉祥物 + 奶油统计块；结算：贴纸描边大字（WASTED 珊瑚 / BUSTED 天蓝 / 兜底金黄） |
| Settings / Help | `.settings-card` / `.help-card` | 分组标签天蓝；每行白底圆角块 + 彩色图标方块；开关青绿渐变轨道；镜头舒适度分组（镜头晃动 标准/轻柔/关闭 分段控件 + 稳定视野开关）；帮助卡片双列白底说明 |
| 档案增强 | `.pf-weekly-hist-row` + `.pf-weekly-hist-detail` / `.pf-medal-strip` | 每周历史行可点击/键盘展开日期范围、站点、金牌线、奖励与领取状态；成就页顶部展示成就点数、当前勋章、下一等级提示与 6 级勋章阶梯（新手→传奇，0/10/30/60/90/103） |
| Tabs | `.pf-tabs` / `.pf-tab` | 浅天蓝分段容器；激活项白→橙柔渐变 + 橙字；悬停白底提亮 |
| HUD 身份区 | `.hud-avatar` / `.level-chip` / `.fish-chip` / `.explore-chip` | 左上：圆形鹈鹕徽章 + 金色 Lv 胶囊 + 青绿小鱼计数；右上：探索卡（`已探索/53` + 进度条 + 4 枚环城入口圆点），新发现时卡片弹跳，全部完成切换金色完成态 |
| LoadingIndicator | `#boot-screen` / `.boot-bar` / `.boot-aurora` | 晴空蓝渐变 + 暖阳光晕 + 白色云朵光斑 + 鹈鹕徽章上下漂浮；10px 白边圆角进度条 + 橙金流光；版本号与副标题 |
| Tooltip | `[data-tip]` | 悬停 / 聚焦延迟 0.35s 出现，离开立即淡出，奶油白气泡 + 墨蓝字 + 白描边 |

## 5. 动效

- 时长：快 `0.14s`、常规 `0.22s`、慢 `0.34s`；缓动 `cubic-bezier(.2,.75,.25,1)` 与弹簧 `cubic-bezier(.22,1.35,.36,1)`。
- 菜单入场：Kicker → 标题 → 英文副标 → 标语 → CTA → 操作提示 依次上移淡入（间隔 0.06–0.08s），标题使用轻微弹簧回弹。
- 弹窗：浅色遮罩淡入 + 卡片弹簧上移 / 缩放；关闭淡出。
- 按钮：hover 上浮 / 提亮 / 扫光；active 下沉轻压；反馈直接、有弹性但不夸张。
- HUD 反馈：发现新路口 / 环城入口时 `.explore-chip` 弹跳（`uiBump`），进度条与 4 枚入口圆点同步点亮；收集鱼类时 `.fish-chip` 弹跳；全部 53 处探索完成时探索卡切换金色 `complete` 状态并柔和脉冲（同时游戏内触发原有奖励 Toast、金币 / EXP 与粒子爆发）。
- HUD 显隐：武器芯片 / 码表 / 套圈条 / 追踪器过渡 ≤ 0.14s（保证与玩法同步及时）；Toast 进入 0.3s、退出 0.24s；世界浮字使用白色贴纸描边。
- `prefers-reduced-motion`：关闭装饰动画与弹跳，所有过渡缩短为 0.01s，状态立即到位。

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
- 所有 fixed 边角元素使用 `env(safe-area-inset-*)`；手机竖屏主菜单为底部居中构图（底部奶油色渐变保证标题可读），横屏为左侧构图并隐藏次要 chips / 页脚。
- 手机竖屏：HUD 左上鹈鹕头像 / 等级 / 鱼类紧凑排列，探索卡隐藏文字标签仅保留图标 + `n/53` + 4 枚入口圆点；≤370px 进一步缩小头像、经验条、鱼类与探索卡并允许 `.hud-status` 换行；触控 dock 按钮保留 legacy 大尺寸并加 `touch-action: manipulation`、无点击高亮、按下下沉反馈。
- 触控目标 ≥ 36px（dock 按钮 48–78px）；`aria-label`、`role="switch"` / `aria-checked`、`role="dialog"` / `aria-modal` 保留；焦点可见天蓝描边。
- 内容溢出：`html, body` 保持 `overflow: hidden`，弹窗内部滚动；窄屏下帮助网格与设置控件自动单列 / 等分排列。
- 性能：HUD 表面不使用 `backdrop-filter`；动画仅使用 `transform / opacity`；菜单与弹窗才使用适度背景模糊。
