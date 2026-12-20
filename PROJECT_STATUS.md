# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.7.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-20

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（21 文件 252 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/）
pnpm test:e2e                # 自动 build + preview + Playwright（10 文件 50 用例，约 8 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md` ~ `docs/TODO-4.7.md`、`docs/AUDIT-4.0.md`（含 4.1–4.7 增补）、`docs/screenshots/visual-*.jpg`。
- **用户偏好**：子代理 / 模型只使用 **DeepSeek-Flash**（当前默认会话模型），不要调用其他模型；可开启 Agent Team 模式，spawn 子代理时不指定 `model` 即继承主会话 DeepSeek-Flash；**遇到选择默认选推荐方案（yes），不要反复询问**。

## 二、版本演进摘要

| 版本 | 主题 | 核心内容 |
| --- | --- | --- |
| 1.x – 3.1 | 环岛 → 开放世界 → 动态城市 → 视觉升级 | 鹈鹕自行车、GTA 开放世界（海港/沙滩/室内/任务/经济/通缉）、动态车流/公交/居民作息/事件、PBR + ACES + IBL + 天气 + 四档画质 |
| 4.0 | 长期成长系统 | 等级 / 技能树 + 特殊技能、收集品、10 种自行车、6 类带 AI 对手竞速、成就、v4 版本化存档与导出导入；Vitest + Playwright + 压力 / 依赖工具 |
| 4.1 | 城市职业与智慧城市 | 出租车 / 快递职业、感应式自适应红绿灯、事故拖车、雷达点击导航点、自适应音乐与区域环境声 |
| 4.2 | 街头特技、城市章节与海滨嘉年华 | 空中特技与 3 处飞坡、6 章城市章节与头衔、海滨嘉年华（摩天轮 / 旋转木马 / 小吃摊）、自动备份、暂停快捷入口 |
| 4.3 | Bug 狩猎与性能优化 | 主线数据断链、保释软锁、导入恢复重开、载具归还、警车清理、保释任务失败、售货机 / 小鱼统计、HTML 转义、雷达量程、横屏布局、`#app` 防滚动偏移；点光池化、行人空间网格（2.94 → 0.95 ms）、吊舱实例化与静态合并 |
| 4.4 | 多存档槽位、嘉年华烟花、警察战术与架构拆分 | 3 存档槽位 + 每槽 3 份轮换备份、夜间烟花秀、警察钉刺带与爆胎操控、玩家应急车辆信号优先、`WaypointSystem` 拆分；骑乘中开赛冻结、环境循环声泄漏、导入记录注入 / 崩溃、竖屏追踪面板重叠、`.off` 按钮与 toast 层级修复 |
| 4.5 | 自行车改装、幸运抽奖、乘骑城市联动与传奇挑战 | **自行车改装**（每种车型 3 线 × 3 级）、**幸运抽奖摊位**（¥5 加权 6 档奖池 + 头奖成就）、**乘坐摩天轮 / 旋转木马时城市继续运转** 与夜间烟花观赏成就、**通关后日谈「传奇挑战」**（头衔「港城传奇」+ 章节面板挑战卡片）；成就 76 项 |
| 4.6 | GTA 风格 100 HP、GTA HUD 布局与移除旧道路积分 | **100 HP 健康模型**（3 颗爱心 → 100 HP，生命值技能每级 +20 上限 160；统一伤害表；40 点护盾吸收池；Second Wind 1 HP + 3.2 s 无敌；低血量告警；消耗品回血；无自动回血）、**GTA HUD**（左下小地图 + 生命 / 护甲条、右上金钱 / 通缉 / 天气、左上等级 / 导航 / 增益、右下武器 / 速度表、WASTED / BUSTED 结算卡片）、**移除旧道路积分体系**（删除 `ScoreSystem.js` 与最高分读写；`Game._damagePlayer` 唯一伤害入口） |
| 4.7 | 近战武器、海滩特技挑战与嘉年华幸运套圈 | **近战武器系统**（徒手 / 棒球棍 ¥240 / 撬棍 ¥420 / 电击棍 ¥680，修车厂车库「工具柜」商店、Q / 点击芯片切换、伤害 / 冷却 / 范围 / 击退 / 麻痹、按武器音效与图标、武器 KO 成就）、**沙滩 60 秒特技连招挑战**（转体 1 / 后空翻 3 / 连招 +2，铜 10 / 银 20 / 金 32 分奖励，挑战牌 + HUD 追踪 + 雷达标记 + 自动借特技车）、**嘉年华「幸运套圈」**（第 4 摊位 ¥6 / 3 环 / 15 秒时机条，完美 / 漂亮 / 套中奖励 + 三环全中额外 +¥10）、**成就 84 项**、v4 存档追加 `weapons` 与 6 个统计字段、修复室内「回 1 心」文案与帮助数值 |

## 三、已完成任务（截至 4.7）

- [x] 4.0 / 4.1 / 4.2 / 4.3 / 4.4 / 4.5 / 4.6 全部内容（见 `docs/TODO-4.0.md` ~ `TODO-4.6.md`）。
- [x] 4.7 全部内容（详见 `docs/TODO-4.7.md`、`docs/AUDIT-4.0.md` 4.7 增补）：
  - 近战武器：新增纯模块 `src/game/Weapons.js`（`WEAPONS / WEAPON_ORDER / weaponDef / normalizeWeapons / ownedWeaponIds / cycleWeapon / weaponStatsText`）；`Economy` 新增 `ownsWeapon / buyWeapon / setWeapon`；`GameMenus.openWeapons`（工具柜菜单，车库菜单入口按钮）+ `Interiors` 修车厂新光圈 `openWeapons` (0,-5.2)；`Game.tryAttack` 按武器冷却 / 伤害 / 范围 / 击退 / 麻痹结算（`Thugs.hitByPlayer(thug, fx, fz, dmg, { knock, stun })`），击倒触发 `koBat / koCrowbar / koRod`、购买触发 `weaponBuy`，`stats.weaponKos`；`Game.cycleWeapon / buyWeapon / equipWeapon`、`Q` 键（KeyboardControls `cycleWeapon`）、点击 `#weapon-chip` 切换、`HUD.setWeapon` 更新芯片 / 攻击按钮（出拳 / 挥棍 / 劈击 / 电击）与 `J·Q` 键提示；`AudioManager.sfxPunch(hit, weapon)` 四套音色；`icons.js` 新增 `bat / crowbar`。
  - 特技挑战：新增纯模块 `src/game/StuntChallenge.js`（`STUNT_CHALLENGE / trickChallengePoints / challengeTier / StuntChallengeState`）；`StuntRamps.js` 沙滩飞坡旁新增程序化木牌「特技挑战 · 60 秒」（木件并入既有材质桶，draw call +1）；`Game.startStuntChallenge / _finishStuntChallenge / _cancelStuntChallenge / _removeChallengeLoaner`，步行报名自动借当前座驾类型特技车（`bikes.addTemp` + `_mountBike`），`_onLand` 将 `Stunts.onLand` 的 spins/flips 计入挑战，`_updatePlaying` 倒计时结算；HUD `#challenge-tracker`（复用 race tracker 位置与样式）、雷达橙色挑战菱形；触发场景取消（死亡 / 菜单 / 重开 / 进室内 / 上车 / 乘坐 / 开赛 / 接单）并收回借车；统计 `stuntChallenges / stuntChallengeBest`，成就 `st_challenge / st_challenge_gold`。
  - 幸运套圈：新增纯模块 `src/game/RingToss.js`（`RING_TOSS / ringPos01 / classifyRing / evaluateRing / settleRound / RingTossRound`）；`Carnival.js` 第 4 摊位 `rings`（青 + 橙，x 295.6 / z 236.6，套圈柱 / 彩圈道具）+ prompt「幸运套圈」¥6 (295.6, 234.2, r 2.3) + `use()` 派发 `game.startRingToss`；`outerZones.js` 占地 rect x 294.3–296.9 / z 235.5–237.7；`Fireworks.js` 第 5 发射点移至 (296.0, 233.4) 避让摊位；`Game.startRingToss / _updateRingToss / _throwRing / _finishRingToss / _cancelRingToss`（逐环发奖，3 环全中补发 bonusCoins/bonusXp，离摊 > 6.5 m / 上车 / 进室内 / 死亡 / 重开取消）；HUD `#ring-hud` 时机条 + `HUD.hideRingToss` + `setAttackOverride('投圈','trophy')`；统计 `ringTossGames / ringTossRings / ringTossPerfects`，成就 `fun_rings / fun_rings3`。
  - 元数据：`Achievements.js` 76 → 84（战斗 +4 / 特技 +2 / 休闲 +2）；`saveData.js` `weapons: { owned, active }` + `STAT_NUMERIC` 6 字段 + `normalizeProfile` 纳入 `normalizeWeapons`；`Interiors.js` 修复 4.6 文案（鱼干便当 +25 HP / 沙发 +30 HP / 小憩 +30 HP）与 6 间室内注释；帮助弹窗（`index.html`）修正伤害数值并补充武器 / 挑战 / 套圈说明。
- [x] 自动化测试：Vitest **21 文件 252 用例** + Playwright **10 文件 50 用例** + 依赖分析（87 模块 / 263 边 / 0 循环）+ 压力测试；4.7 新增 `tests/unit/weapons.test.js`（24）、`tests/unit/stuntChallenge.test.js`（15）、`tests/unit/ringToss.test.js`（31）与 `tests/e2e/city47.spec.js`（4），更新 `carnival.test.js / saveData.test.js / economy.test.js / stunts.test.js`。
- [x] 文档：`docs/TODO-4.7.md`（COMPLETED）、`docs/AUDIT-4.0.md` 4.7 增补、README 4.7（含 4 张 4.7 截图）、本文件、`package.json` 4.7.0、`index.html` meta、`docs/screenshots/visual-{weapon-locker,weapon-combat,stunt-challenge,ring-toss}.jpg`。

## 四、正在进行任务

- 无进行中的半成品代码。4.7 已验证：
  - `pnpm test`：21 文件 **252/252** 通过；`pnpm test:e2e`：10 文件 **50/50** 通过；`pnpm test:audit`：87 模块 / 263 边 / **0 循环依赖 / 0 缺失导入**。
  - `pnpm build` 通过（JS `index-M35xV0s_.js` 1,513.69 kB / gzip 463.03 kB、CSS `index-BL9gR8tc.css` 118.68 kB / gzip 23.65 kB、HTML 34.84 kB / gzip 9.88 kB；JS 首次超过 Vite 1500 kB 提示阈值，非错误）；子路径构建通过。
  - 压力复测（最终构建，headless Chromium 1440×900，high 档，`ERRORS none`）：基线 31.5 FPS / 31.8 ms / p95 49.4 / 426 calls / 1.57 M 三角 / 行人 1.56 ms / `_updatePlaying` 1.17 ms（max 4.2）/ `sm.render` 26.67 ms；100 车 27.2 FPS；200 NPC 28.8 FPS；500 动态对象 Instanced 27.9 FPS；4 警车追捕 27.1 FPS；480 粒子 26.7 FPS；组合极端 39.4 FPS / `_updatePlaying` 1.76 ms；本次主机负载 / 热节流使绝对帧率低于 4.6，draw calls +1 为挑战牌贴图面，完整表格见 `docs/AUDIT-4.0.md` 4.7 增补。
  - 浏览器探针 / `city47.spec.js` 4 用例：车库工具柜购买与装备、Q / 芯片切换、棒球棍两击 / 撬棍一击 / 电击棍麻痹 1.4 s、特技挑战借车 / 6 次连招 36 分金牌结算 660 金币 / 借车收回、套圈 3 连完美 + 三环全中奖励 / 离场取消 / 余额不足拒绝、四档视口（1280×800 / 390×844 / 320×568 / 568×320）套圈时机条与挑战追踪器无重叠，全部无 console error / pageerror。
- 发布状态：4.7 随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 保障通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

### 4.8 候选（按价值排序）

1. **继续架构拆分 `Game.js`（3906 行）**：4.7 新增 3 个纯模块（`Weapons / StuntChallenge / RingToss`）后，Game 仍承担大量编排；下一步可抽 `RideSystem`（嘉年华乘坐更新 / 进入退出）或 `HudStateBuilder`（`_updatePlaying` 末尾 ~70 行 HUD state 对象，顺带对象复用）或 `CarControlSystem`（车辆操控 + 碰撞 + 爆胎），附单测，保持 50 项 e2e 全绿。
2. **战斗与武器深化**：近战武器手持模型与挥击轨迹（Pelican 绑定点）、远程 / 投掷物（弹弓 / 回旋镖）、武器升级 / 耐久、通缉视野锥与逃脱搜索圈、钉刺带对 AI 车生效、受伤屏幕边缘效果（可关）。
3. **特技内容扩展**：码头 / 球场第二、三处特技挑战牌与不同目标分、每日 / 最佳纪录榜、坡道地形高度写入（汽车也能上坡腾空）、连招挑战模式、自行车改装外观联动（车架颜色 / 轮组）。
4. **嘉年华二期**：抽奖转盘动画与小游戏化、套圈物理抛圈动画与移动靶、节日限定烟花 / 摩天轮夜景拍照模式；乘坐时允许拾取 / 与事件互动。
5. **体验细节**：首次进入车辆几何分帧 GPU 预上传、手机触控特技提示、低配设备画质建议、多槽位重命名 / 单槽位导出、挑战周目多轮难度、健康 / 武器相关新成就（无伤、护盾吸收 100 等）。
6. **性能收尾**：行人 `_placeItem` 实例合并 / LOD、`SpawnSystem` 对象池、`HUD.update` state 复用、`Game._updatePlaying` 大状态对象拆分；构建 JS 已超过 1.5 MB（gzip ~467 kB），可评估 three 按需导入或代码分割（Vite `codeSplitting`）。

**4.7 简化项（非阻塞）**
- 近战武器只有数值 / 音效 / 粒子 / 图标差异，没有手持模型与挥击轨迹；武器仅 3 件可购买（无远程 / 投掷）；电击棍麻痹只延长混混 stagger 时间（无专属动画）。
- 特技挑战仅沙滩 1 处挑战牌、无独立排行榜 / 每日目标；借车按当前座驾类型提供，不强制特技车型。
- 幸运套圈为 UI 时机条判定（无 3D 抛圈飞行 / 套中物理动画）；15 秒未用完的圈按超时结算已投出部分，不退款。
- HP / 护盾 / 武器均每局满状态开始，武器只持久化拥有 / 装备；`Game._updateRide` 未单独拆分。

**4.6 简化项**
- 无自动回血（GTA 3/4 式）；HP 不入档；除 Second Wind 外无其他濒死保护；武器芯片在 4.6 仅显示「徒手 J」（4.7 已扩展为多武器）。

**4.5 简化项**
- 自行车改装仅数值成长（不改模型）、无重置 / 退款；幸运抽奖为即开型加权随机；乘坐期间不参与碰撞 / 拾取 / 通缉衰减；挑战周目为单层后日谈。

**4.4 简化项**
- 钉刺带仅对玩家车生效；爆胎仅操控 / 冒烟不换轮胎模型；烟花为 Points 粒子无倒影；多槽位仅本地 3 槽、切换会重启当前一局。

**4.3 审查遗留低收益项**
- `SpawnSystem.update` 每帧临时 Map / 对象与全容量实例清零（估 <0.2 ms）；`Pedestrians._placeItem` 实例写入合并 / LOD 降频。

## 六、已知 Bug / 注意事项

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：几何一次性 GPU 上传；分帧预上传未实现。渲染提交仍是 headless 首要瓶颈（`sm.render` ~18–27 ms/帧），headless FPS 仅作相对比较。
- 启动预热 38 个车流原型增加约 0.3 s；场景常驻 4 盏点光（室内 2 + 事件 2，空闲强度 0）。
- 乘坐嘉年华时 `_updateRide` 仍跳过碰撞 / 拾取 / 通缉衰减，但 `traffic / spawn / events / police` 持续更新；警察徒步追捕与逮捕在 `player.ride` 时跳过。
- 4.7 武器：`player.attackCooldown` 由当前武器 `cooldown` 决定；`tryAttack` 先判断 `ringToss.active`（投圈）再走近战；`Thugs.hitByPlayer(thug, fx, fz, dmg, { knock, stun })` 默认值保持旧行为；`Electro` 麻痹只写 `stateT`（stagger 计时）；武器菜单数据存 `economy.data.weapons`，由 `normalizeWeapons` 净化（始终含 fists、按 `WEAPON_ORDER` 排序、active 必须已拥有）；`cmb_armory` 用 `weaponBuy` 事件累计 3 次购买。
- 4.7 特技挑战：`STUNT_CHALLENGE.spot` (294.8, 180.4, r 2.5) 仅步行时可交互；报名时若在车里提示先下车，若比赛进行中拒绝；步行报名自动 `bikes.addTemp` + `_mountBike` 并传送到 `start` (291.5, 182.8, yaw π)；结束时 `_removeChallengeLoaner` 若仍骑着借车会先 `_dismountBike` 再 `removeTemp`；`_cancelStuntChallenge` 在死亡 / 进菜单 / 重开 / 进室内 / 上车 / 乘坐 / 开赛 / 接单时调用；挑战 HUD 复用 `.race-tracker` 位置（与 race / job 同槽，已通过互斥取消避免重叠）；`bestCombo` 只统计 ≥2 动作的连招。
- 4.7 套圈：`ringPos01(phase) = 0.5 + 0.5*sin(phase)`（中心 0.5 在 phase = 0 / π…）；`RingTossRound.throwRing()` 不检查 `attackCooldown`（Game 用 `p.attackCooldown = 0.32` 节流）；逐环发奖在 `_throwRing`，3 环全部套中时的 `bonusCoins / bonusXp` 只在 `_finishRingToss` 补发（不要用 `summary.coins` 重复发奖）；离摊 > 6.5 m 取消不结算已完成圈数奖励（已逐环入账的保留，不退款）；`#ring-hud` 桌面底部中央、竖屏顶部、横屏右上。
- 4.7 存档：仍为 v4（`saveVersion: 4`，仅追加字段）；新增 `weapons` 与 `stats.weaponKos / stuntChallenges / stuntChallengeBest / ringTossGames / ringTossRings / ringTossPerfects`；旧档无 `weapons` 自动补 `{ owned: ['fists'], active: 'fists' }`；导入脏 `weapons` 由 `normalizeWeapons` 净化；早期 4.7 前的 v4 存档（来自 git 前版本）同样兼容。
- 4.7 场景：`CARNIVAL.stalls` 4 个（rings x=295.6），`CARNIVAL.prompts` 6 个；`FIREWORKS_SPOTS[4]` 因摊位占位移至 (296.0, 233.4)；`Carnival.js` rings 摊位使用 `TorusGeometry` 彩环经 `GeometryBatch` 合并；`StuntRamps.js` 挑战牌木件并入既有材质桶（+1 贴图面）。
- 既有 4.6 注意事项不变：`#hud-vitals` 是雷达 + 血条容器，布局量 `#vital-bars`；`#weapon-chip` 与 `#speedo` 互斥；`GameOver.show({ time, reason, level, coins, kills })`；`_runStats = { fish, discoveries }`；`_damagePlayer` 在无敌帧 / 已死亡时返回 null；v4 槽位 / 备份 / v2 迁移逻辑不变。
- 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 在机器高负载下偶发；`city45.spec.js` 抽奖反馈断言已兼容「toast 层最多 3 条、沙滩发现 / 成就 toast 刷新时可能挤掉抽奖 toast」的情况（同时接受世界飘字「嘉年华头奖」）；`city46.spec.js` 真按键腾空转体测试在极低概率下因环道车流 / 帧率波动未完成一圈（独立与 4 连跑复测通过）；烟花 e2e 需等待夜间与爆发周期；`city45.spec.js` 抽奖用 `Math.random = () => 0.999`；`city46.spec.js` 中升级断言用 `level > preLevel || xp > preXp`；`city47.spec.js` 套圈测试把 `ringToss.update` 替换为不推进的桩来冻结指针在中心，并注意 `exp_beach`（传送到沙滩后增长 tick 解锁 +¥40）与挑战金牌解锁 `mis_level5`（+¥80）带来的期望金币差额；室内光圈测试需把 `p.z` 按房间原点偏移（车库入口 local z=+3.2，工具柜 local (0,-5.2)）并清 `p.actionCooldown`。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`。
2. **存档**：v4 单版本 + 追加字段 + 归一化；槽位 1 沿用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键；每槽 3 份轮换备份；`normalizeProfile` 是唯一导入净化入口（白名单字段、数值校验、旧 `stats.visited` → `stats.visits` 折叠、`bikes.upgrades` 稀疏清洗、4.7 `weapons` 经 `normalizeWeapons`）；4.6 起不再持久化 / 导出最高分。
3. **真源统一**：旅行里程 `records.walkDist / bikeDist / driveDist / airTime`；探索 `stats.visits`；自行车属性 `resolveBikeStats(type, mods, upgrades)`；章节完成记录 `profile.chapters.completed`；玩家最大生命 `Game.maxHp()`；玩家伤害统一 `Game._damagePlayer`（纯数值在 `Health.js`）；当前武器 `weaponDef(economy.data.weapons.active)`（纯数据在 `Weapons.js`）。
4. **4.7 纯逻辑拆分**：`Weapons.js / StuntChallenge.js / RingToss.js` 均为无 THREE / DOM 依赖的纯模块，Vitest 直测；`Game` 负责收费 / 奖励 / 提示 / 特效 / HUD 推送；`Carnival.use` 通过 `game.startRingToss` 解耦场景与流程；`StuntChallengeState` 与 `RingTossRound` 采用可变实例状态机 + `hudInfo()` 输出与 HUD race tracker 同构的数据。
5. **HUD 推送**：4.6 起 `Game` 每帧组装 state 交给 `HUD.update`（缓存比对，只写变化 DOM）；4.7 新增 `state.challenge` / `state.ringToss`；武器切换通过 `HUD.setWeapon(def, { canCycle })` 主动推送，套圈通过 `HUD.setAttackOverride('投圈','trophy')` 临时替换攻击按钮并在结束时 `_syncWeaponHud()` 复位；`HUD.hideRingToss / hideChallenge` 用于不走 HUD.update 的 `_updateRide` 取消路径。
6. **健康模型（4.6）**：100 HP 基线、无自动回血、护盾为 40 点吸收池、1.8 s 无敌帧、Second Wind 1 HP + 3.2 s 无敌（60 s 冷却）；HP / 护盾不入档，重开 / 保释回满。
7. **模块边界**：纯数据 / 纯逻辑（`BikeTypes / Chapters / Stunts / Health / Weapons / StuntChallenge / RingToss / saveData / SpikeStrips 纯函数 / Fireworks 调度`）可 Vitest 直测；场景系统（`Carnival / Fireworks / WaypointSystem`）通过 `Game` 编排；`SpikeStrips` 由 `PoliceSystem` 持有并随 `reset` 清理。
8. **灯光数量恒定**：场景常驻 4 盏 PointLight（室内 2 + 事件 2，空闲强度 0），避免着色器重编译。
9. **性能预算**：行人 8 m 车辆分桶 + 4 m NPC 空间网格；烟花环形粒子池 ≤500；嘉年华吊舱 InstancedMesh + 静态 `mergeStaticMeshes`；4.7 套圈 / 挑战逻辑每帧 O(1)，无热路径分配。
10. **Agent Team 流程**：互不重叠文件所有权的子代理并行实现（禁止 build/e2e，仅允许 `pnpm test` / 定向 vitest），主会话负责跨模块接线（`Game.js / HUD.js / index.html / main.css / Radar.js / Thugs.js / tests/e2e`）、审查、补 e2e、文档与部署；子代理报告逐条核实后再采信；4.7 拨出 5 名 DeepSeek-Flash 子代理（weapons-dev / stunt-dev / rings-dev + 其协调的 carnival-fx-dev / menus-save-dev），全部结果已由主会话复核。
11. **测试策略**：纯逻辑 Vitest；真实按键 / 状态流 / UI / 布局 Playwright（`city47.spec.js` 守护 4.7）；压力与依赖分析独立脚本写入 `tests/tools/*.json`。

## 八、模块速查（4.7 更新 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/Weapons.js` | **4.7 新增**：4 件近战武器定义 + `weaponDef / normalizeWeapons / ownedWeaponIds / cycleWeapon / weaponStatsText` |
| `src/game/StuntChallenge.js` | **4.7 新增**：`STUNT_CHALLENGE` / `trickChallengePoints / challengeTier / StuntChallengeState`（60 s 计时、计分、奖牌、HUD 数据） |
| `src/game/RingToss.js` | **4.7 新增**：`RING_TOSS / ringPos01 / classifyRing / evaluateRing / settleRound / RingTossRound`（指针摆动、精度、3 环结算、HUD 数据） |
| `src/game/Game.js` | 总控编排（3906 行）：4.7 `_weaponProfile / _currentWeapon / _syncWeaponHud / cycleWeapon / buyWeapon / equipWeapon`、`startStuntChallenge / _finishStuntChallenge / _cancelStuntChallenge / _removeChallengeLoaner`、`startRingToss / _updateRingToss / _throwRing / _finishRingToss / _cancelRingToss`、武器化 `tryAttack`、`_onLand` 连招计分、`_updateInteraction` 挑战牌、`_updatePlaying` 计时与 HUD state |
| `src/game/Economy.js` | 4.7 `ownsWeapon / buyWeapon / setWeapon`；既有车辆 / 自行车改装 / 服装 / 任务 / 槽位与备份 |
| `src/game/saveData.js` | v4 归一化：4.7 `weapons: { owned, active }` + 6 个统计字段 |
| `src/game/Achievements.js` | **84 项成就** · 11 分类（4.7 新增 `cmb_armory / cmb_bat / cmb_crowbar / cmb_rod`、`st_challenge / st_challenge_gold`、`fun_rings / fun_rings3`） |
| `src/ui/HUD.js` | 4.7：`setWeapon / setAttackOverride / _applyAttackLabel / hideRingToss / hideChallenge`、`#challenge-tracker`、`#ring-hud`、武器芯片点击切武器 |
| `src/ui/GameMenus.js` | 4.7 `openWeapons()` 工具柜菜单 + 车库菜单入口按钮；既有 7 标签档案 / 单车改装 / 章节挑战卡片 / 存档槽位 |
| `src/ui/Radar.js` | 4.7 挑战菱形标记（`state.challenge`） |
| `src/scene/Carnival.js` | 4.7 第 4 摊位 `rings` + prompt「幸运套圈」¥6 + 套圈柱 / 彩环道具 + `use()` 派发；既有摩天轮 / 旋转木马 / 抽奖 / 小吃 |
| `src/scene/StuntRamps.js` | 4.7 沙滩飞坡旁程序化「特技挑战 · 60 秒」木牌（`makeRoundedSignTexture`） |
| `src/scene/Interiors.js` | 4.7 修车厂工具柜光圈 `openWeapons` (0,-5.2)；文案「+25 HP / +30 HP」修复 |
| `src/scene/Fireworks.js` | 4.7 发射点 5 移至 (296.0, 233.4) 避开套圈摊位 |
| `src/entities/Thugs.js` | 4.7 `hitByPlayer(..., { knock, stun })` 支持击退强度与麻痹时长 |
| `src/controls/KeyboardControls.js` | 4.7 `KeyQ → cycleWeapon` |
| `src/audio/AudioManager.js` | 4.7 `sfxPunch(hit, weapon)` 四套近战音色（徒手 / 棒球棍 / 撬棍 / 电击棍） |
| `src/ui/icons.js` | 4.7 新增 `bat / crowbar` 图标 |
| `src/styles/main.css` | 4.7 武器芯片可点击 / 挑战追踪器 / 套圈时机条及四档响应式 |
| `src/game/RaceManager.js` / `JobsManager.js` | 4.7 开赛 / 接单时取消进行中的挑战与套圈 |
| `tests/unit/weapons.test.js` / `stuntChallenge.test.js` / `ringToss.test.js` | **4.7 新增**：24 + 15 + 31 项纯逻辑单测 |
| `tests/e2e/city47.spec.js` | **4.7 新增**：4 项端到端（武器全流程 / 特技挑战 / 套圈 / 四档布局） |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 252 单元 + 50 端到端 + 依赖分析（87 模块 / 263 边 / 0 循环）+ 压力测试 |
