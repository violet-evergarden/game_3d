# Pelican City Ride 4.8 — 弹弓远程武器、手持武器模型、三地特技挑战与存档槽位管理 · 开发计划

> 状态：**已完成并验证（4.8.0）**。按 `PROJECT_STATUS.md`「4.8 候选」排序挑选 4 项高价值迭代：
> ① 近战武器手持模型与挥击动画（让 4.7 的武器真正拿在手里）② 远程武器「弹弓」与投射物系统（5 件武器，增加远距离战斗手段）
> ③ 三处特技挑战（沙滩 / 码头 / 球场）与每站最佳成绩 ④ 存档槽位重命名 + 新成就 + v4 存档扩展 + 构建代码分割。
> 全部子代理使用 DeepSeek-Flash（不指定 model），不引入任何外部素材。

## 1. 远程武器「弹弓」+ 手持武器模型 `[x]`
- **武器数据（`Weapons.js`）**：`slingshot` —— 弹弓，远程 · 弹射，¥360，伤害 2，冷却 0.55 s，射程 20 m，击退 2.5，轻微麻痹 0.35 s；`ranged: true`、`projectileSpeed: 26`；`WEAPON_ORDER = ['fists','bat','slingshot','crowbar','stunRod']`；`weaponStatsText` 对远程显示「射程」。
- **投射物纯逻辑（`src/game/Projectiles.js`）**：`PROJECTILE` 常量、`slingshotShot({ x, z, y, groundY, yaw, def })`、`stepShot(shot, dt)`（轻微抛物弧、dt 钳制 0.05 s、超射程停用并返回 `{ hitRange:true }`）、`segmentHitsCircle(x0, z0, x1, z1, cx, cz, r)`、`shotHits(shot, target, r = 1.0)`（swept 线段防穿透，支持 `x/z` 与 `wx/wz`）、`trimShots(list, max = 8)`；纯函数可单测。
- **游戏接线（`Game.js`）**：`tryAttack` 对 `ranged` 武器生成投射物（冷却 / 音效 `sfxSlingshot` / 石子网格池）；`_updateShots` 每帧推进并与混混 / 路人 / 停放车 / 车流碰撞，命中混混走 `Thugs.hitByPlayer`（计入 `punchHit`、`weaponKos`、`koSlingshot` 成就）；超射程 / 命中后回收；重开 / 回首页 / 进室内清空。
- **视觉**：`Pelican.setWeapon(id)` 在右手显示球棒 / 撬棍 / 电击棍 / 弹弓模型（徒手隐藏），`triggerPunch()` 挥击动画；新图标 `slingshot`；HUD 武器芯片与攻击按钮「弹射」；车库工具柜自动多出第 5 张武器卡。

## 2. 三处特技挑战与每站最佳成绩 `[x]`
- **`StuntChallenge.js` 扩展**：`STUNT_CHALLENGES` 定义 3 站（保留 `STUNT_CHALLENGE` = 沙滩旧导出兼容）：
  - 沙滩 `beach`：60 s，金 32 / 银 20 / 铜 10，奖励 ¥300 / ¥120 / ¥40，颜色 `#fb923c`；
  - 码头 `quay`：45 s，金 26 / 银 16 / 铜 8，奖励 ¥240 / ¥100 / ¥35，颜色 `#38bdf8`；
  - 球场 `court`：40 s，金 24 / 银 14 / 铜 7，奖励 ¥220 / ¥90 / ¥30，颜色 `#a78bfa`。
  - `StuntChallengeState` 支持 `start(siteId = 'beach')`，`hudInfo()` 输出带站点 id / 名称 / 颜色，`evaluate()` 带 `siteId`。
- **场景**：`StuntRamps.js` 为 3 处坡道各放一块挑战牌（文本带站点名与时长；木件并入坡道材质桶，3 个贴图面 → rampMeshes 6 + 3 = 9）。
- **游戏与存档**：`Game` 在 `STUNT_CHALLENGES` 全部站点提供 F 提示与雷达标记、按站点借车 / 计时 / 发奖；`stats.stuntChallengeBests = { beach, quay, court }`（`saveData` 白名单归一化，旧档补 0），保留 `stuntChallengeBest` 作为总最佳；结算时更新站点最佳并提示「新纪录」；完成全部 3 站触发 `stuntChallengeAll`。成就新增 `st_challenge_3`（完成 3 次）、`st_challenge_all`（三地挑战王）。

## 3. 存档槽位重命名与体验 `[x]`
- **`SaveSystem.js`**：`slotName(slot)` / `setSlotName(slot, name)` / `slotNames()`，名称存 `pelican_roundabout_slot_names_v1`（JSON 槽位→名称，trim、≤12 字符、去掉控制字符 / 尖括号、空值恢复默认「槽位 N」）；`slotInfo(n)` 与存档面板显示自定义名称；切换 / 重置槽位保留名称；导出下载文件名带当前槽位名。
- **`GameMenus.js`**：存档标签页每个槽位卡片显示名称并可直接重命名（内联输入 + 保存 / 回车），不破坏既有 `data-pf-act` 与 e2e 断言；武器店新增弹弓配色卡；成就页自动显示 92 项。

## 4. 新成就 / 存档字段 / 构建优化 `[x]`
- 成就 84 → **92 项**：`cmb_sling1`（弹弓击倒 1）、`cmb_sling10`（弹弓击倒 10）、`cmb_all_weapons`（`weaponBuy` 4：拥有全部可购买武器）、`cmb_shield100`（`shieldAbsorb` 累计吸收 100）、`st_challenge_3`（完成 3 次特技挑战）、`st_challenge_all`（三地挑战王）、`fun_draw10`（累计抽奖 10 次）、`fun_ring_perfect`（单局 3 个完美套圈 `ringTossPerfect3`）。
- v4 存档追加 `stats.stuntChallengeBests` 与 `stats.shieldAbsorbed`；`normalizeProfile` 白名单整理。
- `Game` 通知：`koSlingshot`、`shieldAbsorb`（`_damagePlayer` 护盾实际吸收量）、`ringTossPerfect3`（3 环全为完美）、`stuntChallengeAll`（三站最佳均 > 0）。
- **构建代码分割**：`vite.config.js` 将 Three.js 拆为独立 vendor chunk（手动 chunk），解决 1500 kB 体积提示并提高缓存命中；子路径构建与 GitHub Pages 正常。

## 5. 验证计划 `[x]`
- 单元测试：新增 `projectiles.test.js`，更新 `weapons.test.js`、`stuntChallenge.test.js`、`saveData.test.js`、`saveSlots.test.js`、`stunts.test.js` 等；预计 23 文件 / 285+ 用例。
- 端到端：新增 `tests/e2e/city48.spec.js`（弹弓发射 / 命中 KO / 成就、三处特技挑战与站点最佳 / 三地成就、槽位重命名与持久化、护盾吸收 / 套圈完美 / 抽奖 10 次成就、手持武器模型探针），更新 `bugfix43.spec.js` rampMeshes 9；全量 e2e 全部通过。
- `pnpm test` / `pnpm build`（子路径 + 正式）/ `pnpm test:audit` / `pnpm test:e2e` / `tests/tools/stress.mjs` 全部通过；更新 `docs/AUDIT-4.0.md` 4.8 增补、README 4.8、`PROJECT_STATUS.md` 4.8，新增 4.8 截图，提交推送并确认 GitHub Pages 部署成功。


## 6. 实现记录（4.8.0）

- **子代理分工（全部 DeepSeek-Flash）**：`weapons-visual-dev`（`HeldWeapons.js` + `Pelican.js` / `PelicanAnimation.js` 手持模型与挥击）、`ranged-weapons-dev`（`Weapons.js` 弹弓 + `Projectiles.js` + `icons.js` + `AudioManager.sfxSlingshot` + 单测）、`stunt-sites-dev`（`StuntChallenge.js` 三站配置 + `StuntRamps.js` 三块挑战牌 + 单测）、`meta-48-dev`（8 项新成就 + `saveData` 字段 + `SaveSystem` 槽位名称 + `GameMenus` 改名 UI / 弹弓配色 + 单测）。主会话负责 `Game.js / HUD.js / index.html / README / vite.config.js / tests/e2e/city48.spec.js / bugfix43 & city47 同步 / 探针 / 截图 / 文档 / 部署`。
- **站点坐标**：沙滩 (294.8, 180.4) → 起点 (291.5, 182.8, π)；码头 (293.8, -34.8) → 起点 (291, -36.2, 0)；球场 (-93.4, 15.8) → 起点 (-93.4, 13.5, π/2)；均通过 `isCityWalkable` / `outerStructureBlocked` 单测。
- **构建代码分割**：`vite.config.js` → `build.rolldownOptions.output.codeSplitting.groups: [{ name: 'three-vendor', test: /node_modules[\\/]three[\\/]/ }]`；Three.js 独立包 686.92 kB / gzip 193.04 kB，应用包 845.91 kB / gzip 282.54 kB（原 1,513.69 kB / gzip 463.03 kB 单包），无 1500 kB 警告。
- **与计划的差异**：`STUNT_CHALLENGE.id` 由 4.7 的 `beach_stunt` 改为 `beach`（旧 id 传入 `challengeById / start` 自动回退沙滩）；`Projectiles.js` 实际导出 `stepShot / shotHits / trimShots`（见第 1 节，已同步）；`stunts.test.js` 成就分类数同步为 combat 16 / stunt 9 / fun 10 / 总 92；`city47.spec.js` 三连完美额外解锁 `fun_ring_perfect`（+¥160）与武器柜 5 卡断言已同步；`bugfix43.spec.js` 坡道网格 7 → 9（三块挑战牌贴图面）；`GameMenus` 武器柜标题改为「五金工具柜 · 武器」并显示 5 张卡；套圈/武器/挑战的 4.8 新成就均已在 `Game` 中实际 notify（`koSlingshot / shieldAbsorb / ringTossPerfect3 / stuntChallengeAll`）。

## 7. 验证结果（4.8.0）

- **Vitest**：22 文件 **303 / 303** 通过（新增 `projectiles.test.js` 28；`weapons.test.js` 29、`stuntChallenge.test.js` 24、`saveData.test.js` 14、`saveSlots.test.js` 17、`achievements.test.js` 8、`stunts.test.js` 6 等）。
- **Playwright**：11 文件 **54 / 54** 通过（新增 `city48.spec.js` 4 用例；更新 `city47.spec.js`、`bugfix43.spec.js`）。
- **依赖图**：`node tests/tools/dep-graph.mjs` → **89 模块 / 268 边 / 0 循环 / 0 缺失导入**（新增 `Projectiles.js`、`HeldWeapons.js`）。
- **构建**：`pnpm build` 与子路径构建通过；app JS `index-CX0IYIZx.js` **845.91 kB / gzip 282.54 kB**、`three-vendor-BUQ2vwif.js` **686.92 kB / gzip 193.04 kB**、CSS `index-BL9gR8tc.css` **118.67 kB / gzip 23.64 kB**、HTML **35.07 kB / gzip 10.15 kB**；无 Vite 体积警告。
- **压力测试**（`tests/tools/stress.mjs`，最终构建，headless Chromium 1440×900，high 档，`ERRORS none`）：基线 39.6 FPS / 25.3 ms / p95 28.5 / 429 calls / 1.58 M 三角 / 行人 0.88 ms / `_updatePlaying` 0.75 ms；100 车 40.1 FPS；200 NPC 39.6 FPS；500 动态对象 Instanced 38.9 FPS；5 警车追捕 37.9 FPS；480 粒子 28.6 FPS；组合极端 45.4 FPS；完整表格见 `docs/AUDIT-4.0.md` 4.8 增补。
- **截图**：`docs/screenshots/visual-{slingshot,weapon-held,weapon-locker-48,stunt-quay,save-rename}.jpg`。
