# Pelican City Ride 4.6 — GTA 风格 100 HP 与 HUD 改版 · 开发进度（COMPLETED）

> 状态：**已完成并验证（4.6.0）**。本文件保留用户需求、设计决策与实现清单；实际实现：鱼保留为无分值图鉴收集物、护盾吸收 40 点伤害、不做自动回血、`ScoreSystem` 整体删除。
> 用户原话：「去除旧的道路拿积分的设定 增加人物血量到一百 和 GTA 的设定一样 血量 布局也参考 GTA 这个设定写进开发计划里」
> 状态图例：`[x]` 已完成并验证

## 0. 方向与设计原则
- 从「街机收集得分」转向 **GTA 风格生存 / 犯罪开放世界**：角色以 **100 点生命值** 衡量状态，HUD 布局参考 GTA（小地图 + 生命 / 护甲条、金钱、通缉星级、武器 / 载具信息），不再有道路收集加分与最高分排行榜。
- 保留低多边形卡通美术与既有世界内容（任务、职业、竞速、章节、收集图鉴、成就、多槽位存档等）；仅移除「积分」这一旧核心循环，并重做生命值与 HUD 呈现。

## 1. 移除旧「道路拿积分」设定 `[x]`
- [x] **停用道路鱼群积分**：道路上不再刷「+10 / +30 / +100 分」鱼；鱼改为纯**图鉴 / 收集物**（拾取只记录 `stats.fish / goldenFish / specialFish` 与图鉴进度、少量经验，不再进入任何分数）。若决定彻底移除鱼群，需同步删除图鉴「鱼类」页、`col_fish* / col_gold5 / col_special1` 成就与 `Collectibles.FISH_BOOK` 并重写相关测试（推荐先保留为无分值收集物，改动更小且不删玩家已有图鉴）。
- [x] **路口发现不再加分**：`_discoverCrossroads` 取消 `+20` 分与「全城路口 200 分」奖励；保留发现记录（`p.visited` / `stats.visits`）、+6 EXP 与章节 2「发现 8 个路口」、成就 `exp_cross10 / exp_cross53` 的计数逻辑（仅不计分）。
- [x] **移除分数系统**：
  - `ScoreSystem` 从主循环退役（不再累加 fish / discover / stunt 分；`score.addStunt` 特技改为只给经验与连击提示）；`best` 最高分不再写入（`saveBestScore` 仅保留读取旧值或彻底停用）；`Game Over` / 结算界面不再显示分数与最高分，改为本局统计（存活时间、里程、击倒、任务 / 比赛等）。
  - HUD 移除「分数 / 最高分」大牌、发现路口计数环（`laps` / `lap-ring`）；`_frame` / `_updatePlaying` 不再计算 `score/laps/lapProgress` 给 HUD。
  - 检查并调整引用 `score` / `laps` 的测试与 UI（`game.spec`、`city42`、`city44`、`city45`、`bugfix43`、`growth.spec`、`mobile.spec`、`HUD` 缓存、`GameOver` 等）。
  - 特技 / 飞跃 / 任务 / 比赛的奖励改由 金币 + 经验 承担（检查 `flyover`、`trickScore` 记录与成就展示）。

## 2. 角色生命值改为 100 HP（GTA 式） `[x]`
- [x] **数据模型**：`player.lives`（3 心）替换为 `player.hp` / `maxHp`（基础 **100**）；`maxLives()` → `maxHp()`（保留旧名兼容别名可选）；`Progression` 生命值技能（Vitality）改为每级 **+20 最大 HP**（Lv.0 = 100，Lv.3 = 160）；`startRun` / 保释 / 重生 回满 HP。
- [x] **伤害数值化**（替换 `loseLife()` 式的一次一心）：
  - 车辆碰撞 / 被 AI 车撞 / 撞路障：按相对速度与车型扣 8–35 HP（带 1.2 s 无敌帧，现有 `invulnerable` 保留）；
  - 车辆爆炸波及：35–60 HP；混混 / 警察近战：10–15 HP；警车撞击 / 枪击（如有）：6–12 HP；
  - 护盾道具：抵挡下一次伤害（或吸收 40 点伤害，持续 10 s，二选一实现时定稿）；
  - 「浴火重生」Second Wind：受到致命伤害时保留 **1 HP** 并给予 3 s 无敌（每 60 s 一次，沿用现有冷却逻辑）；急救 / 医疗包 / 自动售货机汽水 / 棉花糖：+20~+25 HP（不超上限）；警局保释、Game Over 重开回满；
  - 可选（GTA V 式）：脱战 8 秒后缓慢自动恢复到 50 HP 上限（需在文档与测试中明确）。
- [x] **死亡流程**：`hp <= 0` → `_beginDying()` → Game Over；`_onPoliceHitPlayer` / 任务失败等按 HP 扣减判断；`hud.setLives` → `hud.setHp(hp, maxHp)`；`p.lives` 字段清理并更新所有引用（`Game`、`JobsManager`、`RaceManager`、`Missions`、`Collectibles`、`InteractionManager`、`HUD` 等）。
- [x] **成就 / 章节 / 存档兼容**：无需改动 v4 存档字段（HP 不入档，每局回满）；检查并更新 UI 文案「爱心」→「生命值 / HP」。

## 3. HUD 布局参考 GTA `[x]`
- [x] **左下角**：圆形小地图（保留现有 Radar，含图钉 / 任务 / 警察 / 钉刺带标记）+ 其下方或右侧 **生命条（绿色）+ 护甲 / 护盾条（蓝色）**，分段或细长条，受伤时闪烁；代替现有左上角爱心行。
- [x] **右上角**：金钱 `¥`（缓动跳动）、**通缉星级**（★ 1–5，警灯闪烁）、时间 / 天气小图标；载具状态（油量 / 耐久）在驾车时显示。
- [x] **右下角**：当前武器 / 载具信息 —— 步行显示「徒手 / 出拳」与特技提示，骑车显示车型 + 速度表（圆环），驾车显示车辆名 + 速度表 + 油量 / 耐久条（保留并重排现有 speedo）。
- [x] **左上角**：任务 / 比赛 / 职业追踪面板与等级 / 经验条（紧凑样式）；移除原顶部中央的分数 / 最高分 / 发现路口环。
- [x] **移动端**：生命 / 护甲条避开触控按钮与小地图重叠（390×844、320×568、横屏三档验证）；触控布局保持现有五个按钮 + 动作 / 攻击按钮。
- [x] **视觉**：GTA 风格半透明黑底、白 / 绿 / 蓝 / 金色信息层级与无衬线数字；保留现有卡通描边与中文；更新 `index.html` HUD 结构、`main.css`、`HUD.js` 缓存逻辑、截图与 README。

## 4. 验证计划
- [x] 单元测试：新增 HP 伤害 / 回血 / 技能上限 / Second Wind / 护盾 / 死亡阈值测试；调整依赖 `lives` / `score` 的既有单测。
- [x] 端到端：更新受影响的 8 个 e2e 文件（约 42 用例中涉及 hearts / lives / score / 最高分断言的部分），新增 `tests/e2e/city46.spec.js`：GTA HUD 结构（生命条宽度、护甲条、金钱、通缉星、小地图位置）、受击扣血与回血、撞车致死 / Second Wind、无道路积分（捡鱼 / 过路口分数不增长、HUD 无分数牌）、售货机 / 棉花糖回 HP、移动端布局不重叠。
- [x] `pnpm test` / `pnpm test:e2e` / `pnpm test:audit` / `stress.mjs` / `pnpm build`（含子路径）全部通过；更新 README、`PROJECT_STATUS.md`、`docs/AUDIT-4.0.md` 增补与新截图；推送 `origin/main` 并确认 GitHub Pages 部署。

## 5. 已确认的实现决策
- 鱼群：保留为**无分值图鉴收集物**（只记 `stats.fish/goldenFish/specialFish`、`records.fish`、图鉴与 4/14/40 EXP，不再加分/显示分数飘字）。
- 护盾：**40 点吸收池**（先吸收伤害，耗尽破碎；10 秒后过期）。
- 自动回血：**不做**（GTA 3/4 式；靠汽水 +25 HP / 棉花糖 +25 HP / 室内小吃 +25 HP / 大餐回满 / 沙发 +30 HP / 保释回满）。
- `ScoreSystem`：**整体删除**（`src/game/ScoreSystem.js` 移除；`storage.js` 移除最高分读写；HUD / 暂停 / 结算 / 菜单 / 设置全部移除分数与最高分）。
- 特技 / 飞跃 / 击倒 / 全城探索：改为经验与金币奖励（`records.trickScore` 保留作为技巧累计记录，不在 HUD 显示分数）。
- 数值：车撞（轻 / 重）18 / 28、爆炸 45、混混 12、警车 15、施工路障 20；Second Wind 致命伤害保留 1 HP + 3.2 s 无敌（60 s 冷却）；生命值技能每级 +20 最大 HP（100→160）。

## 6. 验证结果（4.6）
- 单元测试：新增 `tests/unit/health.test.js`（22 用例）+ 更新 `progression.test.js` → **18 文件 175 用例全部通过**。
- 端到端：新增 `tests/e2e/city46.spec.js`（4 用例）+ 更新 game/growth/city42/city44/bugfix43 → **9 文件 46 用例全部通过**。
- 依赖图：84 模块 / 254 边 / 0 循环依赖；`pnpm build` 与子路径构建通过；压力测试 `ERRORS none`。
- 截图：`docs/screenshots/visual-hud-gta.jpg`、`visual-hud-gta-shield.jpg`、`visual-hud-lowhp.jpg`、`visual-hud-mobile.jpg`、`visual-wasted.jpg`。
