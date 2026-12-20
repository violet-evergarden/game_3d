# Pelican City Ride 4.5 — 自行车改装、幸运抽奖、乘骑城市联动与传奇挑战 · 开发进度

> 目标：把成长线延伸进自行车（改装）、给海滨嘉年华增加可反复消费的玩法并让乘坐体验不再冻结城市，同时为通关玩家提供「传奇挑战」后日谈；由主会话统筹 + 3 名 DeepSeek-Flash 子代理并行实现互不重叠模块（bike-upgrades-dev / carnival-draw-dev / chapters-challenge-dev）。
> 状态图例：`[x]` 已完成并验证 · `[~]` 以简化方案落地

## 1. 自行车改装系统（`BikeTypes.js` + `Economy.js` + `saveData.js` + `GameMenus.js` + `Game.js`）
- [x] **三条改装线 × 3 级（每种车型独立升级）**（`BIKE_UPGRADES` / `BIKE_UPGRADE_ORDER` / `BIKE_UPGRADE_MAX = 3`）：
  - `frame`「轻量车架」：`base / max / boost × (1 + 0.05 × lv)`，费用 `[120, 240, 420]`
  - `tires`「抓地轮胎」：`turn × (1 + 0.06 × lv)`，费用 `[100, 200, 360]`
  - `fork`「特技避震前叉」：`jump × (1 + 0.06 × lv)`、`air × (1 + 0.05 × lv)`，费用 `[110, 220, 380]`
  - `resolveBikeStats(typeId, mods, upgrades)` 新增可选第三参数（省略 / 0 级与旧行为完全一致）；倍率与技能加成相乘叠加；`normalizeBikeUpgrades` / `bikeUpgradeLevels` 辅助函数。
- [x] **存档与持久化**：`profile.bikes.upgrades = { [typeId]: { frame?, tires?, fork? } }`（稀疏、只存非零等级）；`normalizeProfile` 只保留合法 `BIKE_TYPES` 键、等级取整 clamp 0..3、丢弃未知 / 全零 / 非法项，旧档自动补 `{}`；同时新增 `stats.carnivalDraws` 字段。
- [x] **经济与属性接入**：`Economy.bikeUpgradeLevel / bikeUpgradeCost / upgradeBike`（需拥有该车、扣费、升级并保存，中文失败原因）；`Game._bikeStats()` 传入当前座驾改装等级，极速 / 操控 / 跳跃 / 横移速度与 HUD 最高时速全部生效。
- [x] **单车行 UI**：已拥有单车卡片显示 `改装 N/9`、三条改装行的 3 颗进度点与费用按钮（`data-g="bike-up"`，买不起加 `off` 真正禁用、满级显示「已满级」）；点击成功扣费、播放音效、提示「改装完成：… Lv.x」并刷新面板，同时触发 `bikeUpgrade` 成就事件。
- [x] **成就**：新增 `col_bike_up1` 改装学徒（1 次）、`col_bike_up9` 改装大师（9 次，+技能点）。

## 2. 海滨嘉年华幸运抽奖（`Carnival.js` + `outerZones.js` + `Achievements.js`）
- [x] **第三摊位「幸运抽奖」**：`(292.4, 236.6)` 紫金配色摊位（转盘与礼盒道具），提示点 `(292.4, 234.2)` r 2.3、¥5/次；碰撞占地加入 `getOuterFootprints()`（x 291.1–293.7，z 235.5–237.7）。
- [x] **加权奖池**：`LUCKY_PRIZES`（6 档，权重合计 100：再来一瓶汽水 ¥1/2XP 30%、小奖 ¥3 28%、中奖 ¥6 22%、大奖 ¥12 12%、幸运大奖 ¥25 7%、嘉年华头奖 ¥66/30XP 1%）；纯函数 `rollLuckyPrize(rand)` 可单测。`_luckyDraw(prompt, rand)`：扣费 → 抽奖 → 金币 / 经验入账 → `stats.carnivalDraws++` → 通知 `carnivalDraw`（头奖另通知 `carnivalGrand`）→ 按档位分级音效 / 彩带 / 光环 / 飘字 / 提示。
- [x] **成就**：`fun_draw` 幸运之手（抽奖 1 次）、`fun_grand` 头奖传说（抽中嘉年华头奖）。

## 3. 乘坐嘉年华时城市继续运转 + 夜间烟花观赏
- [x] **城市联动**：`Game._updateRide` 在乘坐摩天轮 / 旋转木马期间继续更新车流（`traffic.update`）、环境生成（`spawn.update`：AI 车 / 鱼 / 道具 / 光晕）、动态事件（`events.update`）、警察调度与巡逻（`policeDispatch.update` / `police.update`），不再冻结整座城市；`cityLife / npcSchedule / pedestrians` 原本就在 `_frame` 中持续更新。
- [x] **乘坐安全**：行人警察追捕条件增加 `!player.ride`、`_onPoliceHitPlayer` 在 `player.ride` 时直接返回——乘坐期间不会被徒步警察逮捕 / 打断。
- [x] **夜空中最亮的星**：夜晚乘坐摩天轮时烟花爆发即通知 `ferrisFireworks` → 解锁 `fun_ferris_fw` 成就（+¥80 / +60 EXP）。

## 4. 章节后日谈「传奇挑战」（`Chapters.js` + `GameMenus.js` + `Achievements.js`）
- [x] **`CHALLENGE_CHAPTER`**（id `ch_legend_plus`，头衔「港城传奇」，奖励 +¥800 / +500 EXP / +2 技能点）：主线 6 章全部完成后解锁；目标：Lv.15、累计赢得 6 场正式比赛、累计 25 次空中特技、乘坐嘉年华设施 5 次（全部复用现有 `goalValue` 指标）。
- [x] **状态与完成逻辑**：`chapterStatus` 保持原有 6 章字段不变，新增 `challenge: { def, completed, available, progress, current } / challengeDone / allCleared`；完成记录写入既有 `profile.chapters.completed.ch_legend_plus`（不改存档结构），`ChaptersManager.check/flush` 在主章完成后自动评估挑战并结算奖励、头衔、提示、粒子与 `chapter` / `challengeDone` 成就事件；可幂等重复调用。
- [x] **章节面板**：英雄区支持「全部章节完成 · 挑战周目进行中 / 🏆 全部章节与传奇挑战完成！」；主章节列表下方新增挑战卡片 `#pf-challenge-card`（★ 标记、挑战周目标签、4 目标勾选与进度、头衔与奖励、锁定 / 挑战中 / 已完成状态）；标签徽标仍显示 6 章主进度。
- [x] **成就**：`story_challenge` 港城传奇（完成挑战周目，+¥300 / +250 EXP / +1 技能点）；成就总数 **76 项 · 11 分类**（新增 6 项：改装 2、休闲 3、章节 1）。

## 5. 验证
- [x] 单元测试：新增 `tests/unit/bikeUpgrades.test.js`（17）、`tests/unit/challenge.test.js`，扩容 `carnival.test.js`（烟花 + 抽奖奖池 / 确定性抽取 / 提示点与摊位）、`saveData.test.js` 等；`pnpm test` 共 **17 文件 152 用例全部通过**。
- [x] 端到端：新增 `tests/e2e/city45.spec.js`（3 用例：单车行 UI 购买改装 → 属性提升 / 扣费 / 成就 / 持久化 / 满级 / 余额不足禁用；幸运抽奖头奖（确定性 RNG）→ 金币 / `carnivalDraws` / 双成就、零金币拒绝；乘坐摩天轮时车流继续移动且不被逮捕 → 夜晚烟花解锁「夜空中最亮的星」；六章通关后挑战进行中 → 完成挑战 → 头衔 / 奖励 / 成就 / 章节面板状态）；`pnpm test:e2e` 共 **8 文件 42 用例全部通过**。
- [x] 依赖分析：`node tests/tools/dep-graph.mjs` —— **84 模块 / 254 边 / 0 循环依赖 / 0 缺失导入**。
- [x] 压力复测（`tests/tools/stress.mjs`）：`ERRORS none`（见 `docs/AUDIT-4.0.md` 4.5 增补）。
- [x] `pnpm build` 与子路径构建通过；新增截图 `docs/screenshots/visual-{bike-upgrades,lucky-draw,challenge}.jpg`。

## 暂未实现 / 简化说明
- [~] 自行车改装为纯数值成长（不改外观模型）；每种车型独立升级、共 27 级，不提供重置 / 退款。
- [~] 幸运抽奖为即开型加权随机（没有转盘动画或真实小游戏交互），头奖概率 1%；期望回报略高于票价（约 ¥5.87），作为嘉年华趣味消费点。
- [~] 乘坐嘉年华期间更新车流 / 生成 / 事件 / 警察，但玩家不参与碰撞 / 拾取 / 通缉衰减；追捕类任务不会推进。
- [~] 挑战周目为单层后日谈（无多轮递增难度 / 独立存档位），完成后仅换头衔与奖励。
- [~] 架构拆分仍停留在 4.4 的 `WaypointSystem`；`Game.js` 约 3546 行（本轮新增城市联动与接线），下一轮可继续拆 `RideSystem`。
