# Pelican City Ride 4.9 — 通缉搜捕圈、武器强化、3D 抛圈与 HUD 状态拆分 · 开发计划

> 状态：**已完成并验证（4.9.0）**。按 `PROJECT_STATUS.md`「4.9 候选」挑选 4 项高价值迭代：
> ① GTA 风格通缉搜捕圈（最后目击区域 + 逃脱判定 + 雷达圆环 + 五星逃脱成就）② 武器强化系统（4 件可购买武器各 3 级，修车厂工具柜 UI + 存档 + 2 项新成就）
> ③ 嘉年华套圈 3D 抛圈飞行（从手边飞向套圈柱的弧线 / 命中 / 脱靶动画）④ 抽离纯 `HudState.js` 构建器（给 4104 行的 `Game.js` 减负并让 HUD 状态可单测）。
> 全部子代理使用 DeepSeek-Flash（不指定 model），不引入任何外部素材。

## 1. 通缉搜捕圈（`WantedSearch.js` + `Radar.js` + `Game._updateWanted`）`[x]`
- **纯逻辑 `src/game/WantedSearch.js`**：`WANTED_SEARCH`（基础半径 16 + 每星 6 → 1★ 22 / 2★ 28 / 3★ 34 / 4★ 40 / 5★ 46，2★~5★ 封顶 48；目击范围 26 + 每星 2.5 m；脱身冷静 7 s / 伪装 4 s）、`searchRadiusForStars(stars)`、`sightRangeForStars(stars)`、`createWantedSearchState()`、`resetWantedSearchState(state)`、`updateWantedSearchState(state, { stars, px, pz, hidden, disguised, nearest, dt })`。
- **规则**：通缉期间记录警方「最后目击位置」——任一警车进入目击范围且玩家未躲藏 / 未伪装时刷新为玩家位置；否则冻结在原地；`radius` 随星级；`spotted / outside / active` 输出。玩家在搜捕圈外且满足既有 `nearest > 16`（伪装 12）与冷静计时（7 s / 4 s）后通缉才开始降温；躲进室内（4 s 后快速降温）与换车伪装逻辑保持兼容。
- **雷达 / 反馈**：`Radar.draw(state)` 接受 `state.wantedSearch = { x, z, radius }`，绘制脉冲虚线搜捕圈（半透明填充）并在圆心越界时于雷达边缘显示方向标记；离开搜捕圈时弹出一次提示「已离开搜捕圈 · 保持低调 7 秒即可脱身」；`Game` 在 `_resetWanted / startRun` 重置搜索状态。
- **成就**：`cmb_escape5star`「五星逃脱」——在 ★★★★★ 通缉下成功脱身（`_updateWanted` 在通缉解除时若本段通缉最高星级达到 5 则通知 `escaped5`）。

## 2. 武器强化系统 `[x]`
- **`Weapons.js` 纯逻辑**：`WEAPON_UPGRADE_MAX = 3`；`WEAPON_UPGRADE_COSTS = [140, 260, 420]`；`WEAPON_UPGRADES`（每件可购买武器每级效果与描述）：
  - 棒球棍：每级冷却 −0.04 s（0.50→0.38）、击退 +1.2（6.0→9.6）；
  - 弹弓：每级冷却 −0.05 s（0.55→0.40）、石子速度 +3（26→35）、射程 +2 m（20→26）、麻痹 +0.05 s（0.35→0.50）；
  - 撬棍：每级冷却 −0.05 s（0.62→0.47）、击退 +1.5（7.5→12.0）；
  - 电击棍：每级冷却 −0.03 s（0.40→0.31）、麻痹 +0.4 s（1.4→2.6）、击退 +0.4（2.2→3.4）。
  - `normalizeWeaponUpgrades(raw)`（稀疏对象，仅 4 件可购买武器且整数 1–3）、`weaponUpgradeLevel(upgrades, id)`、`weaponUpgradeCost(upgrades, id)`（满级返回 null）、`resolveWeaponStats(idOrDef, upgrades)`（返回新 def 副本 + `upgradeLevel`，不修改 `WEAPONS`，数值保留 2 位小数）。
- **存档 / 经济**：`profile.weaponUpgrades`（稀疏对象，归一化进 `normalizeProfile`，旧档补 `{}`）；`Economy.weaponUpgradeLevel / weaponUpgradeCost / upgradeWeapon(id)`（校验拥有 / 未满级 / 金币，扣费、升级、保存，返回 `{ ok, level, cost, maxed, def }`）。
- **界面 / 战斗**：修车厂「五金工具柜 · 武器」每张可购买武器卡显示「强化 N/3」进度点与强化按钮（显示价格 / 已满级 / 买不起 `.off`），物品数值随强化实时更新；`Game._currentWeapon()` 使用 `resolveWeaponStats(weaponDef(active), economy.data.weaponUpgrades)`（近战冷却 / 击退 / 麻痹与弹弓射程 / 速度 / 冷却 / 麻痹全部生效），HUD 武器芯片副标题追加 `· 强化 Lv.N`；`Game.upgradeWeapon(id)` 调用经济系统、通知 `weaponUpgrade` 成就并刷新 HUD。
- **成就**：`cmb_wpn_up1`「武器强化」（完成 1 次武器强化）、`cmb_wpn_up9`「神兵利器」（累计 9 次武器强化，+1 技能点）。

## 3. 嘉年华套圈 3D 抛圈飞行 `[x]`
- `Carnival.js` 新增池化 3D 圆环（最多 3 个 Torus 网格，复用几何 / 材质，平时隐藏）与 `throwRingFx({ fromX, fromZ, fromY, result, index })`：圆环从鹈鹕手边沿抛物线飞向套圈摊位（约 0.45 s），`landed` 时落在一根套圈柱上并弹跳 / 发光，`miss` 时飞过摊位落到地面；`update(dt, time, night)` 推进动画并回收；纯函数 `ringFlightPose(t, from, to, arcHeight)` 可单测。
- `Game._throwRing` 在判定结果后调用 `this.carnival?.throwRingFx?.({ fromX: p.x, fromZ: p.z, fromY: (p.groundY || 0) + 1.1, result: res, index: 3 - rt.ringsLeft })`；`Carnival.reset` / 重开时清空飞行圆环。

## 4. HudState 抽离 `[x]`
- 新建纯模块 `src/game/HudState.js`：`buildHudState(game, ctx)` 完整复刻 `Game._updatePlaying` 末尾传给 `HUD.update` 的 state 字段（含 4.8 的 `challenge / ringToss`），集中计算 boost 冷却比例、powerups、speedo 字段、等级经验等；`Game.js` 改为一行 `this.hud.update(buildHudState(this, { ... }))`，删除原 ~75 行内联对象；新增 `tests/unit/hudState.test.js` 用假 game 对象逐字段断言（含边界：徒步 / 骑车 / 开车、护盾激活 / 无护盾、挑战 / 套圈 active、缺失子系统安全返回 null / 默认值）。

## 5. 新成就 / 文案 / 验证 `[x]`
- 成就 92 → **95 项**：`cmb_wpn_up1`、`cmb_wpn_up9`、`cmb_escape5star`（战斗 16 → 19，总数 95）。
- 帮助弹窗 / README / FAQ 同步武器强化、通缉搜捕圈、五星逃脱与 3D 抛圈；`package.json` 4.9.0、`index.html` meta 4.9。
- 单元测试：新增 `wantedSearch.test.js`、`weaponUpgrades.test.js`、`ringFlight.test.js`、`hudState.test.js`；更新 `weapons / saveData / economy / achievements / stunts / carnival` 等。
- 端到端：新增 `tests/e2e/city49.spec.js`（武器强化 UI / 效果 / 成就；通缉搜捕圈状态 / 雷达 / 脱身判定 / 五星逃脱；3D 抛圈与 `ringFlightPose`；HudState 回归），全量 e2e 通过；构建（含 three-vendor 拆分与子路径）与压力测试通过；更新 `docs/AUDIT-4.0.md` 4.9 增补、README 4.9、`PROJECT_STATUS.md` 4.9，新增 4.9 截图，提交推送并确认 GitHub Pages 部署成功。


## 6. 实现记录（4.9.0）

- **实现方式**：本轮原计划启动 3 名 DeepSeek-Flash 子代理（wanted-search-dev / weapon-upgrades-dev / carnival-ring-fx-dev），但子代理账号触发 Token Plan 429 额度上限，仅留下已读完文件后写出的 `src/game/WantedSearch.js` 与 `src/game/Weapons.js` 强化纯逻辑（均经主会话复核并补齐单测）；其余（Radar 搜捕圈绘制、Carnival 3D 抛圈池、Economy/saveData/Achievements/GameMenus 强化接线、Game.js 通缉搜捕与武器解析集成、`HudState.js` 抽离、e2e/截图/文档）由主会话直接完成。
- **与计划的差异 / 细节**：
  - 五星逃脱成就 id 由草案 `cmb_escape5` 改为 `cmb_escape5star`（避免与既有「逃脱大师」`cmb_escape5` 冲突），事件 `escaped5`。
  - 通缉搜捕圈：`WANTED_SEARCH` 半径 16 + 6×星（22/28/34/40/46），目击范围 26 + 2.5×星（28.5–38.5 m）；`updateWantedSearchState` 在未目击 / 躲藏 / 伪装时冻结圆心并累加 `searchT`；`canEscapeWanted` 普通状态要求 `calm > 7 && nearest > 16 && state.outside`，伪装要求 `calm > 4 && nearest > 12`，`hidden` 返回 false（躲藏路径由 Game 单独 0.2/s 降温）；雷达红蓝虚线双环 + 半透明填充 + 圆心出界时边缘菱形标记；`Game._updateWanted` 在首次进入圈外且未被目击时提示「已离开搜捕圈」，通缉解除时若本段最高星级 ≥5 通知 `escaped5`。
  - 武器强化：`WEAPON_UPGRADE_COSTS = [140, 260, 420]`；存档字段为顶层稀疏对象 `profile.weaponUpgrades`（不改动既有 `weapons: { owned, active }` 形状，旧档自动补 `{}`）；`Game._currentWeapon()` 统一返回 `resolveWeaponStats` 解析后的 def（`upgradeLevel` 字段），近战命中 / 冷却与弹弓 `slingshotShot` 数值全部生效；HUD 武器芯片副标题追加 `· 强化 Lv.N`；工具柜卡片显示「强化 N/3」、进度点、每级收益与强化按钮（满级显示已满级、买不起 `.off`），点击后刷新数值 / 存档并通知 `weaponUpgrade`。
  - 3D 抛圈：`RING_FLIGHT`（DURATION 0.45 / SETTLE_DURATION 0.45 / ARC_HEIGHT 1.6 / MAX_RINGS 3 / PEG_XS [295.05, 295.6, 296.15] / PEG_Y 1.45 / STALL_Z 236.08 / MISS_Z 234.9 / LAND_Y 0.22，均为嘉年华组本地坐标，组偏移 +0.12 y）；池化 3 个 Torus 网格加到 `Carnival.group`；`Game._throwRing` 传入 0 起圈序号 `3 - 1 - rt.ringsLeft`，落地 0.45 s 后隐藏回收；`startRun / _enterMenu / _enterInterior` 调用 `clearRingFx()`。
  - `HudState.js`：`buildHudState(game)` 从 Game `_updatePlaying` 抽离 ~75 行内联对象，渲染状态由 `this.hud.update(buildHudState(this))` 推送；Game.js 相应清理未使用导入（`xpProgress / SHIELD_DURATION`）。

## 7. 验证结果（4.9.0）

- **Vitest**：26 文件 **331 / 331** 通过（新增 `weaponUpgrades.test.js` 6、`wantedSearch.test.js` 7、`ringFlight.test.js` 4、`hudState.test.js` 6；更新 `weapons / saveData / economy / achievements / stunts`）。
- **Playwright**：12 文件 **58 / 58** 通过（新增 `tests/e2e/city49.spec.js` 4 用例；全量回归通过）。
- **依赖图**：`node tests/tools/dep-graph.mjs` → **91 模块 / 275 边 / 0 循环 / 0 缺失导入**（新增 `WantedSearch.js`、`HudState.js`；`Game.js` 保持 **4104 行**（抽离 ~75 行 HUD 状态 + 新增通缉 / 强化 / 抛圈接线））。
- **构建**：`pnpm build` 与子路径构建通过；app JS `index-BPYPbd7F.js` **859.12 kB / gzip 286.80 kB**、`three-vendor-BUQ2vwif.js` **686.92 kB / gzip 193.04 kB**、CSS `index-BL9gR8tc.css` **118.67 kB / gzip 23.64 kB**、HTML **35.67 kB / gzip 10.49 kB**。
- **压力测试**：基线 36.6 FPS / 27.4 ms / 425 calls / 1.57 M 三角 / 行人 0.82 ms / `_updatePlaying` 0.72 ms；100 车 35.5 FPS；200 NPC 34.8 FPS；500 动态对象 Instanced 35.9 FPS；5 警车追捕 34.7 FPS；480 粒子 33.4 FPS；组合极端 43.2 FPS；完整表格见 `docs/AUDIT-4.0.md` 4.9 增补（`ERRORS none`）
- **截图**：`docs/screenshots/visual-{weapon-upgrades,wanted-search,ring-flight}.jpg`。
