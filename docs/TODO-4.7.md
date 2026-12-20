# Pelican City Ride 4.7 — 街头武器、特技挑战与嘉年华套圈 · 开发计划

> 状态：**已完成并验证（4.7.0）**。4.6 上线后按 `PROJECT_STATUS.md`「4.7 候选」排序挑选 4 项高价值迭代：
> ① 近战武器系统（让 4.6 的 GTA 武器芯片真正可用）② 特技连招挑战（让 4.2 的坡道与特技有可重复目标）
> ③ 嘉年华「幸运套圈」时机小游戏 ④ 元数据 / 界面 / 成就与存档扩展（76 → 84 项成就），并顺带修复 4.6 遗留文案。
> 美术保持低多边形程序化生成，不引入任何外部素材。

## 1. 近战武器系统 `[x]`
- **纯逻辑 `src/game/Weapons.js`**：4 件武器 —— 徒手（免费，伤害 1 / 冷却 0.34 s / 距离 2.3 m，三拳 KO）、棒球棍（¥240，伤害 2 / 0.50 s / 2.9 m / 击退 6.0）、撬棍（¥420，伤害 3 / 0.62 s / 2.8 m / 击退 7.5，一击 KO）、电击棍（¥680，伤害 2 / 0.40 s / 2.6 m / 麻痹 1.4 s）。`normalizeWeapons / ownedWeaponIds / cycleWeapon / weaponDef / weaponStatsText`。
- **商店**：修车厂车库室内新增「工具柜 · 近战武器」光圈（`openWeapons`，`Interiors.js` + `GameMenus.openWeapons`），显示图标 / 描述 / 数值（伤害 · 冷却 · 距离）/ 价格按钮（买不起禁用）/ 装备按钮；购买自动装备并写入 v4 存档 `weapons: { owned, active }`（追加字段、旧档自动补默认值）。
- **战斗**：`Game.tryAttack` 按当前武器结算冷却、攻击距离、伤害、击退、电击麻痹；混混 / 路人 / 车辆 / 动态事件目标照旧可打；击倒成就事件 `koBat / koCrowbar / koRod`，购买事件 `weaponBuy`。音效 `AudioManager.sfxPunch(hit, weapon)` 按武器区分音色；新增 `bat / crowbar` 图标。
- **HUD / 操作**：右下武器芯片显示当前武器图标、名称、副标题与 `J · Q` 提示；点击武器芯片或按 `Q` 在已拥有武器间循环（仅步行时）；手机攻击按钮文案随武器变化（出拳 / 挥棍 / 劈击 / 电击）。

## 2. 特技连招挑战 `[x]`
- **纯逻辑 `src/game/StuntChallenge.js`**：60 秒限时；每次落地按转体 1 分 / 后空翻 3 分 / 连招（≥2 动作）+2 分计分；铜牌 ≥10（¥40 + 20 EXP）、银牌 ≥20（¥120 + 60 EXP）、金牌 ≥32（¥300 + 150 EXP）。
- **入口**：沙滩飞坡旁 (294.8, 180.4) 新增「特技挑战牌」（`StuntRamps.js` 程序化木牌 + 提示），F 报名：步行时自动借一辆当前座驾类型特技车并面向飞坡；驾车状态提示先下车；挑战期间 HUD 新增第 4 个追踪面板（分数 / 转体 / 后空翻 / 落地 / 倒计时）；雷达显示挑战标记。
- **结算**：到时自动按奖牌发金币 / 经验，统计 `stuntChallenges / stuntChallengeBest`，成就 `st_challenge`（完成 1 次）、`st_challenge_gold`（金牌）；离开 / 死亡 / 重开 / 进室内 / 上车取消挑战并收回借车。

## 3. 嘉年华「幸运套圈」`[x]`
- **纯逻辑 `src/game/RingToss.js`**：¥6 / 局，3 个圈，15 秒；指针在 0–1 之间摆动，按 `J` / 点击「投圈」按钮按距中心精度判定：完美（≤0.06）¥12 + 10 EXP、漂亮（≤0.16）¥6 + 6 EXP、套中（≤0.30）¥2 + 3 EXP、脱靶 0；3 环全部套中额外 +¥10 + 10 EXP。
- **场景**：`Carnival.js` 第 4 摊位 `rings`（青 + 橙，x=295.6, z=236.6；占地写入 `outerZones.js` x 294.3–296.9, z 235.5–237.7），提示「幸运套圈」¥6 (295.6, 234.2, r 2.3)；柜台上有套圈柱与彩圈道具；`use()` 派发 `game.startRingToss(prompt)`。
- **局内**：`Game` 维护 `RingTossRound`；HUD 底部中央新增套圈时机条（指针 / 精度区间 / 剩余圈数 / 倒计时 / 上次结果），攻击按钮切换为「投圈」；离开摊位 > 6.5 m、上车、进室内、死亡、重开自动结束；统计 `ringTossGames / ringTossRings / ringTossPerfects`，成就 `fun_rings`（参加 1 次）、`fun_rings3`（单局套中 3 环）。

## 4. 成就 / 存档 / 文案 / 架构 `[x]`
- 成就 76 → **84 项**：武器 4（军火库 / 棍法初成 / 撬棍大师 / 电光火石）、特技挑战 2、套圈 2。
- 存档 v4 继续追加字段：`weapons: { owned, active }` + 新统计字段；`normalizeProfile` 白名单净化；旧档自动补默认值；导出导入不破坏。
- `Interiors.js` 4.6 遗留文案修复：「回 1 心」→「+25 HP / +30 HP / 回满生命值」。
- 帮助弹窗、操作说明、README 同步 `Q` 切换武器、新挑战、套圈与 `K` 面板说明。
- 架构：本轮新增的武器 / 特技挑战 / 套圈全部拆为无 THREE / DOM 依赖的纯模块（`Weapons.js / StuntChallenge.js / RingToss.js`），可直接 Vitest 测试；`Game._updateRide` 未单独抽取（记入 4.8 候选）。

## 5. 验证计划 `[x]`
- 单元测试：新增 `weapons.test.js` / `stuntChallenge.test.js` / `ringToss.test.js`，更新 `carnival.test.js / saveData.test.js / economy.test.js / achievements.test.js / stunts.test.js`。
- 端到端：新增 `tests/e2e/city47.spec.js`（武器购买 / 装备 / Q 切换 / 伤害与 KO、特技挑战开始 / 结算 / HUD / 成就、套圈开始 / 投掷 / 奖励 / 成就 / 离场取消、旧存档兼容与布局回归）。
- `pnpm test` / `pnpm build`（子路径 + 正式）/ `pnpm test:audit` / `pnpm test:e2e` / `tests/tools/stress.mjs` 全部通过；更新 `docs/AUDIT-4.0.md` 4.7 增补、README 4.7、`PROJECT_STATUS.md` 4.7，新增 4.7 截图，提交推送并确认 GitHub Pages 部署成功。


## 6. 实现记录（4.7.0）

- **子代理分工（全部 DeepSeek-Flash）**：`weapons-dev`（`Weapons.js` + 单测 + `icons.js` + `AudioManager.sfxPunch`）、`stunt-dev`（`StuntChallenge.js` + 单测 + `StuntRamps.js` 挑战牌）、`rings-dev`（`RingToss.js` + 单测 + `Carnival.js` 摊位 + `outerZones.js` 占地 + `carnival.test.js`，并协调 `carnival-fx-dev` 将 `FIREWORKS_SPOTS[4]` 从 (295.6, 236.4) 移至 (296.0, 233.4) 避让摊位）、`menus-save-dev`（`Achievements.js` + `saveData.js` + `Economy.js` + `GameMenus.openWeapons` + `Interiors.js` + 相关单测）。主会话负责 `Game.js / HUD.js / index.html / main.css / Radar.js / Thugs.js / KeyboardControls.js / RaceManager.js / JobsManager.js / tests/e2e/city47.spec.js / 文档 / 验收`。
- **与计划的差异**：套圈离场取消半径由计划的 5.5 m 实装为 6.5 m（覆盖摊位前方活动区）；电击棍麻痹通过 `Thugs` stagger 计时实现（`stateT = 1.4`）；特技挑战借车按玩家当前座驾类型提供；`HUD.hideRingToss / hideChallenge` 用于乘坐嘉年华等不走 `HUD.update` 的取消路径；开赛 / 接单时也会取消挑战与套圈，避免追踪面板同槽重叠；修复 4.6 遗留的室内「回 1 心」与帮助弹窗伤害数值（18 / 28 / 45 / 12 / 15 / 20）。

## 7. 验证结果（4.7.0）

- **Vitest**：21 文件 **252 / 252** 通过（新增 `weapons.test.js` 24、`stuntChallenge.test.js` 15、`ringToss.test.js` 31；更新 `carnival.test.js` 23、`saveData.test.js` 13、`economy.test.js` 12、`stunts.test.js` 6）。
- **Playwright**：10 文件 **50 / 50** 通过（新增 `city47.spec.js` 4 用例：武器商店 / 装备 / Q 与芯片切换 / 伤害麻痹 KO 与成就、特技挑战开始 / 36 分金牌 / 奖励 / 借车收回 / 取消、套圈收费 / 三连完美 / 三环全中 / 离场取消 / 余额不足、四档视口布局零重叠）。
- **依赖图**：`node tests/tools/dep-graph.mjs` → **87 模块 / 263 边 / 0 循环 / 0 缺失导入**（新增 `Weapons.js / StuntChallenge.js / RingToss.js`；`Game.js` 3906 行）。
- **构建**：`pnpm build` 与子路径构建（`GITHUB_ACTIONS=true GITHUB_REPOSITORY=pelican-test/pelican-roundabout`）通过；JS `index-M35xV0s_.js` **1,513.69 kB / gzip 463.03 kB**、CSS `index-BL9gR8tc.css` **118.68 kB / gzip 23.65 kB**、HTML **34.84 kB / gzip 9.88 kB**（JS 首次超过 Vite 1500 kB 体积提示阈值，非错误）。
- **压力测试**（`tests/tools/stress.mjs`，最终构建，headless Chromium 1440×900，high 档，`ERRORS none`）：基线 31.5 FPS / 31.8 ms / 426 calls / 1.57 M 三角 / 行人 1.56 ms / `_updatePlaying` 1.17 ms；100 车 27.2 FPS；200 NPC 28.8 FPS；500 动态对象 Instanced 27.9 FPS；4 警车追捕 27.1 FPS；480 粒子 26.7 FPS；组合极端 39.4 FPS；本次主机热节流导致绝对帧率低于 4.6，draw calls +1 为挑战牌贴图面，完整表格与说明见 `docs/AUDIT-4.0.md` 4.7 增补。
- **截图**：`docs/screenshots/visual-{weapon-locker,weapon-combat,stunt-challenge,ring-toss}.jpg`。
