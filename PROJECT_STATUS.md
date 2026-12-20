# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.6.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-20

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（18 文件 175 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/）
pnpm test:e2e                # 自动 build + preview + Playwright（9 文件 46 用例，约 7 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md` ~ `docs/TODO-4.6.md`、`docs/AUDIT-4.0.md`（含 4.1–4.6 增补）、`docs/screenshots/visual-*.jpg`。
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
| 4.5 | 自行车改装、幸运抽奖、乘骑城市联动与传奇挑战 | **自行车改装**（每种车型 3 线 × 3 级：轻量车架 / 抓地轮胎 / 特技避震前叉，单车行 UI + 实时属性 + 旧档兼容）、**幸运抽奖摊位**（¥5 加权 6 档奖池 + 头奖成就）、**乘坐摩天轮 / 旋转木马时城市继续运转**（车流 / 生成 / 事件 / 巡逻照常，乘坐时不被逮捕）与夜间烟花观赏成就、**通关后日谈「传奇挑战」**（头衔「港城传奇」+ 章节面板挑战卡片）；成就 76 项 |
| 4.6 | GTA 风格 100 HP、GTA HUD 布局与移除旧道路积分 | **100 HP 健康模型**（3 颗爱心 → 100 HP，生命值技能每级 +20 上限 160；统一伤害表；40 点护盾吸收池；Second Wind 1 HP + 3.2 s 无敌；低血量告警；消耗品回血；无自动回血）、**GTA HUD**（左下小地图 + 生命 / 护甲条、右上金钱 / 通缉 / 天气、左上等级 / 导航 / 增益、右下武器 / 速度表、WASTED / BUSTED 结算卡片与暂停改版）、**移除旧「道路拿积分」体系**（删除 `ScoreSystem.js` 与最高分读写；鱼保留为无分值图鉴收集物；路口 / 特技 / 击倒改 EXP）；`Game.js` 3546 → 3467 行 |

## 三、已完成任务（截至 4.6）

- [x] 4.0 / 4.1 / 4.2 / 4.3 / 4.4 / 4.5 全部内容（见 `docs/TODO-4.0.md` ~ `TODO-4.5.md`）。
- [x] 4.6 全部内容（详见 `docs/TODO-4.6.md`、`docs/AUDIT-4.0.md` 4.6 增补）：
  - 100 HP 健康模型：`constants.js`（`PLAYER_MAX_HP=100 / VITALITY_HP_PER_LEVEL=20 / SHIELD_MAX=40 / SHIELD_DURATION=10 / INVULNERABLE_TIME=1.8 / DAMAGE={carHit:18, carHeavy:28, carVehicle:12, explosion:45, thug:12, police:15, hazard:20}`，移除 `MAX_LIVES`）；新增纯函数 `src/game/Health.js`（`maxHpFor / createHealthState / applyDamage / healHp / grantShield / tickHealth / secondWindRevive / armorRatio`）；`Progression.js` 产出 `mods().maxHp`（活力技能每级 +20 HP，上限 160）；`Game._damagePlayer(amount, {cause, floater, toastSub})` 为唯一玩家伤害入口（护盾先吸收 40 池 → 溢出扣 HP → 1.8 s 无敌帧 → 死亡时 `_trySecondWind()` 或 `_beginDying()`；低血量 ≤25% 提示）；车撞 / 重车 / 爆炸 / 混混 / 警车 / 施工路障全部改走该入口；护盾道具与幸运小吃 `grantShield`；售货机 / 棉花糖 / 小吃 +25 HP、大餐回满、沙发 +30 HP、保释 / 重开回满；`_runStats = { fish, discoveries }` 替代 `this.score`。
  - 移除旧道路积分：删除 `src/game/ScoreSystem.js`；`storage.js` 移除 `BEST_KEY / loadBestScore / saveBestScore`；`SaveSystem.exportObject` 不再含 `best`、导入忽略 `best`；`Game.js` 无 `this.score`，鱼（+4 / +14 / +40 EXP + 图鉴）、路口（+6 EXP，全城 +¥150 / +60 EXP）、特技（仅 `res.xp` 与连击）、飞跃（+8 EXP）、击倒（+12 EXP）均不再加分；`DynamicEventManager._reward` 忽略 score；`Stunts.js` 移除 `addStunt`；`GameMenus.js` 成长页显示 `生命上限 maxHp HP`、活力解锁立即 +20 HP 并刷新 HUD；`Interiors / DifficultySystem / Stunts` 文案同步。
  - GTA HUD 与界面：`index.html / HUD.js / GameOver.js / PauseMenu.js / Menu.js / Modals.js / main.css` —— `#hud-vitals`（`#radar-wrap` + `#vital-bars`：`#vital-hp` / `#hp-text` / `#hp-fill` + `#vital-armor` / `#armor-text` / `#armor-fill`）、右上 `#hud-status`（`#coin-chip` / `#wanted` / `#env-chip`）、左上 `#level-chip` / `#wp-chip` / `#powerup-stack`、右下 `#speedo` + `#weapon-chip`（互斥）、顶部 `#phase-pill`；HUD API `setMaxHp / setHp(hp,maxHp,animate) / setArmor(ratio,active) / show({mode,hp,maxHp}) / update(state with hp/maxHp/armor/shieldActive)`，低血量 `.low`、护甲 `.active/.shielded/.empty`；移除 `#hud-score/#hud-best/#hud-lives/#hud-laps/#lap-ring-fill/#hud-time/#hud-speed/#coin-row/#menu-best/#pause-score/#pause-laps/#go-score/#go-best/#go-record/#go-fish/#go-laps/#record-burst/#btn-reset-record`；GameOver 显示 `#go-ribbon`（WASTED / BUSTED / 淘汰）+ `time / level / coins / kills`；PauseMenu 显示 `level / coins / time`；Menu `sync(settings) / show(settings)`。
- [x] 自动化测试：Vitest **18 文件 175 用例** + Playwright **9 文件 46 用例** + 依赖分析（84 模块 / 254 边 / 0 循环）+ 压力测试；4.6 新增 `tests/unit/health.test.js`（22）、`tests/e2e/city46.spec.js`（4），更新 `progression.test.js / stunts.test.js / game.spec.js / growth.spec.js / city42.spec.js / bugfix43.spec.js / city44.spec.js`。
- [x] 文档：`docs/TODO-4.6.md`（COMPLETED）、`docs/AUDIT-4.0.md` 4.6 增补、README 4.6（含 5 张 4.6 截图）、本文件、`package.json` 4.6.0、`index.html` meta、`docs/screenshots/visual-{hud-gta,hud-gta-shield,hud-lowhp,hud-mobile,wasted}.jpg`。

## 四、正在进行任务

- 无进行中的半成品代码。4.6 已验证：
  - `pnpm test`：18 文件 **175/175** 通过；`pnpm test:e2e`：9 文件 **46/46** 通过（约 6.6 分钟，含 `city46.spec.js` 4 用例）；`pnpm test:audit`：84 模块 / 254 边 / **0 循环依赖 / 0 缺失导入**。
  - `pnpm build` 通过（JS `index-HSZVmOkO.js` 1,479.51 kB / gzip 458.19 kB、CSS `index-MgQIvLkz.css` 115.17 kB / gzip 22.99 kB、HTML 32.19 kB）；子路径构建（`GITHUB_ACTIONS=true GITHUB_REPOSITORY=pelican-test/pelican-roundabout`）通过并加 `/pelican-roundabout/` 前缀。
  - 压力复测（最终构建，headless Chromium 1440×900，high 档，`ERRORS none`）：基线 39.6 FPS / 25.3 ms / p95 27.5 / 425 calls / 1.56 M 三角 / 行人 0.99 ms / `_updatePlaying` 0.78 ms（max 2.9）/ `sm.render` 21.86 ms；100 车 40.9 FPS；200 NPC 39.2 FPS；500 动态对象 42.1 FPS；5 警车追捕 37.6 FPS；480 粒子 33.9 FPS；组合极端 47.7 FPS / `_updatePlaying` 1.97 ms（max 4.2）。完整表格见 `docs/AUDIT-4.0.md` 4.6 增补。
  - 浏览器探针：桌面 HUD、低血量 + 护盾、WASTED 卡片、390×844 移动端无 console error / pageerror；实机核对重车 28 → 72 HP、无敌帧挡第二次、护盾 40 → 10 → 破盾溢出 15 → 57 HP、活力上限 120 售货机 +25 → 82、死亡 WASTED 卡片字段。
- 发布状态：4.6 随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 保障通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

### 4.7 候选（按价值排序）

1. **继续架构拆分 `Game.js`（3467 行）**：抽离 `RideSystem`（嘉年华乘坐更新 / 进入退出 / HUD 覆盖）或 `CarControlSystem`（车辆操控 + 碰撞 + 爆胎）或 `HudStateBuilder`（`_updatePlaying` 里的 HUD state 复用），附单测，保持 46 项 e2e 全绿。
2. **战斗与警察深化**：近战武器 / 棍棒（对应右下武器芯片轮换）、GTA 式通缉视野锥 / 逃脱搜索圈、钉刺带对 AI 车生效、包围战术与路障协同；受伤后短暂减速 / 屏幕血迹边缘效果（可关）。
3. **特技挑战与坡道地形**：把 3 处特技坡道高度写入地形（步行 / 车可上坡，汽车腾空）、新增「特技连招挑战」模式（限时连击经验倍率）与专属成就；自行车改装外观联动（车架颜色 / 轮组）。
4. **嘉年华二期**：转盘 / 套圈小游戏（替代即开随机）、节日限定烟花、摩天轮夜景拍照模式；乘坐时允许参与拾取 / 与事件互动。
5. **体验细节**：首次进入车辆几何分帧 GPU 预上传、手机触控特技提示、低配设备画质建议、多槽位重命名 / 单槽位导出、挑战周目多轮难度、HP 上限 / 护盾的存档或成就扩展（如「无伤通关」）。
6. **性能收尾**：行人 `_placeItem` 实例合并 / LOD、`SpawnSystem` 对象池、`HUD.update` state 复用、`Game._updatePlaying` 大状态对象拆分。

**4.6 简化项（非阻塞）**
- 无自动回血（GTA 3/4 式，靠消耗品 / 保释回满）；HP 不入档（每局重置为满）；除 Second Wind 外无其他濒死保护；武器芯片仅显示「徒手 J」，未实现多武器切换。
- 鱼群保留为无分值收集物；`records.trickScore` 仍作为技巧累计记录留存但不在 HUD 显示分数；旧存档 `best` 字段自动忽略不迁移。

**4.5 简化项**
- 自行车改装仅数值成长（不改模型）、无重置 / 退款；幸运抽奖为即开型加权随机（无转盘动画 / 小游戏交互，头奖 1%）；乘坐期间不参与碰撞 / 拾取 / 通缉衰减；挑战周目为单层后日谈。

**4.4 简化项**
- 钉刺带仅对玩家车生效；爆胎仅操控 / 冒烟不换轮胎模型；烟花为 Points 粒子无倒影；多槽位仅本地 3 槽、切换会重启当前一局。

**4.3 审查遗留低收益项**
- `SpawnSystem.update` 每帧临时 Map / 对象与全容量实例清零（估 <0.2 ms）；`Pedestrians._placeItem` 实例写入合并 / LOD 降频。

## 六、已知 Bug / 注意事项

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：几何一次性 GPU 上传；分帧预上传未实现。渲染提交仍是 headless 首要瓶颈（`sm.render` ~18–27 ms/帧），headless FPS 仅作相对比较。
- 启动预热 38 个车流原型增加约 0.3 s；场景常驻 4 盏点光（室内 2 + 事件 2，空闲强度 0）。
- 乘坐嘉年华时 `_updateRide` 仍跳过碰撞 / 拾取 / 通缉衰减，但 `traffic / spawn / events / police` 持续更新；警察徒步追捕与逮捕在 `player.ride` 时跳过。
- 4.6 健康模型：`Game.maxHp()` = `max(100, progression.mods().maxHp)`；`_damagePlayer` 在 `invulnerable > 0` 或 `hp <= 0` 时直接返回 `null`（测试中可直接设 `g.player.invulnerable = 0` 再打）；护盾吸收全部伤害时不扣 HP 但会短暂晕眩，破盾时 `shieldT = 0` 并提示；Second Wind 只回 1 HP + 3.2 s 无敌，不附赠护盾，冷却 60 s；无自动回血；低血量阈值 ≤25%。
- 4.6 HUD：`#hud-vitals` 是同时包住 `#radar-wrap` 与 `#vital-bars` 的容器，布局测试请量 `#vital-bars`；`#weapon-chip`（步行）与 `#speedo`（骑车 / 驾车）互斥显示；`hud.setHp(hp, maxHp, animate)` 第三参数控制跳动动画，静默更新（回血 / 重开）传 `false`；活力技能解锁时 `GameMenus` 主动 `+20 HP` 并调用 `hud.setMaxHp/setHp`。
- 4.6 结算：`GameOver.show({ time, reason, level, coins, kills })`；保释弹窗在 `lastHitCause === 'police'` 且金币足够时始终提供（不再依赖爱心数）；`_runStats = { fish, discoveries }` 每局重置。
- 4.6 存档：仍为 v4（`saveVersion: 4`，无 schema 变更）；`best` 不再写入导出 / 忽略导入；旧 localStorage 键 `pelican_roundabout_best_v1` 留在用户浏览器中但不再读取；4.4 新增槽位键 / 轮换备份键 / `stats.carnivalDraws`；4.5 新增 `bikes.upgrades` 稀疏字段。
- 切换存档槽位 / 重置槽位 / 导入 / 恢复备份会重启当前一局（`startRun(true)`）；旧版 v2 迁移仅槽位 1；备份只在启动、手动备份、导入 / 重置前轮换（自动保存不实时轮换）。
- 单车改装每车型最多 9 级；`upgradeBike` 需拥有该车；`resolveBikeStats` 第三参数省略时与旧行为一致。
- 幸运抽奖依赖 `Math.random`（可注入 `_luckyDraw(prompt, rand)` 做确定性测试）；`stats.carnivalDraws` 已加入 `STAT_NUMERIC` 归一化。
- 章节挑战卡片使 `.pf-chapter` 数量为 7（6 主章 + 挑战）；`city42.spec.js` 断言已同步为 7。
- `#toast-layer` 挂在 `#app` 根（z-index 80）；`.off` 按钮在 `_show` 后统一 `disabled`。
- 单例 UI 全局监听器不随 `Game.destroy()` 移除（页面级单实例）；`WaypointSystem.destroy()` 已随 `Game.destroy()` 调用。
- 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 在机器高负载下偶发（复跑通过）；烟花 e2e 需等待夜间与爆发周期；自适应信号测试需 `__sigIso` 隔离；`growth.spec.js` 非法导入断言为内联 `#pf-save-msg`；`city45.spec.js` 抽奖用 `Math.random = () => 0.999` 确定头奖；`city46.spec.js` 中升级经验会归零，断言升级用 `level > preLevel || xp > preXp`；`city44.spec.js` 竖屏布局断言已放宽为「不重叠 + 不越界」。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`。
2. **存档**：v4 单版本 + 追加字段 + 归一化；槽位 1 沿用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键；每槽 3 份轮换备份（去重、新 → 旧回退）；`normalizeProfile` 是唯一导入净化入口（白名单字段、数值校验、旧 `stats.visited` → `stats.visits` 折叠、`bikes.upgrades` 稀疏清洗）；4.6 起不再持久化 / 导出最高分。
3. **真源统一**：旅行里程 `records.walkDist / bikeDist / driveDist / airTime`；探索 `stats.visits`（数字键路口 / 字符串键地标）；自行车属性 `resolveBikeStats(type, mods, upgrades)` 是唯一合成入口；章节完成记录统一存 `profile.chapters.completed`；玩家最大生命 `Game.maxHp()` = `Progression.mods().maxHp`（100 + 活力等级 × 20）；玩家伤害统一走 `Game._damagePlayer`，纯数值规则在 `Health.js`。
4. **健康模型（4.6）**：100 HP 基线、无自动回血、护盾为 40 点吸收池（先于 HP 扣除、10 s 过期）、1.8 s 无敌帧、Second Wind 保留 1 HP + 3.2 s 无敌（60 s 冷却）；HP / 护盾不入档，重开 / 保释回满。旧积分体系整体退役（`ScoreSystem.js` 删除），奖励改为经验 / 金币 / 图鉴。
5. **模块边界**：纯数据 / 纯逻辑（`BikeTypes` / `Chapters` / `Stunts` / `Health` / `saveData` / `SpikeStrips` 纯函数 / `Fireworks` 调度）可 Vitest 直测；场景系统（`Carnival` / `Fireworks` / `WaypointSystem`）通过 `Game` 编排；`SpikeStrips` 由 `PoliceSystem` 持有并随 `reset` 清理，`DriveCar.tireFlatT` 存爆胎状态；`WaypointSystem` 已独立。
6. **灯光数量恒定**：场景常驻 4 盏 PointLight（室内 2 + 事件 2，空闲强度 0），避免着色器重编译。
7. **性能预算**：行人 8 m 车辆分桶 + 4 m NPC 空间网格；烟花环形粒子池 ≤500（2 additive Points）；嘉年华吊舱 InstancedMesh + 静态 `mergeStaticMeshes`；`Carnival._luckyDraw` / `upgradeBike` 即点即算无热路径分配。
8. **GTA HUD 布局（4.6）**：左下地图 + 生命 / 护甲条、右上金钱 / 通缉 / 天气、左上等级 / 导航 / 增益、右下武器 / 速度表互斥；HUD 通过 `setMaxHp / setHp / setArmor / show` 由 `Game` 主动推送，避免 DOM 每帧重排；四档响应式（桌面 / 平板 / 竖屏 390×844 与 320×568 / 横屏 568×320）。
9. **Agent Team 流程**：互不重叠文件所有权的子代理并行实现（禁止 build/e2e，仅允许 `pnpm test`），主会话负责跨模块接线（`Game.js` / `GameMenus.js` / 文档 / 部署）、审查、补 e2e；子代理报告逐条核实后再采信。
10. **测试策略**：纯逻辑 Vitest；真实按键 / 状态流 / UI / 布局 Playwright（`city46.spec.js` 守护 4.6）；压力与依赖分析独立脚本写入 `tests/tools/*.json`。

## 八、模块速查（4.6 更新 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/Health.js` | **4.6 新增**：纯函数健康模型（`applyDamage / healHp / grantShield / tickHealth / secondWindRevive / armorRatio / maxHpFor / createHealthState`） |
| `src/game/constants.js` | 4.6：`PLAYER_MAX_HP=100 / VITALITY_HP_PER_LEVEL=20 / SHIELD_MAX=40 / SHIELD_DURATION=10 / INVULNERABLE_TIME=1.8 / DAMAGE` 表；移除 `MAX_LIVES` 与 `CITY_COMPLETE_BONUS` |
| `src/game/Progression.js` | 活力技能每级 +20 最大 HP，`mods().maxHp` 取代 `maxLives` |
| `src/game/Game.js` | 总控编排（3467 行）：`_damagePlayer` 统一玩家伤害、`_trySecondWind`、`maxHp()`、100 HP 初始 / 重开 / 保释回满、`_runStats`、无 `this.score`、HUD 状态推送（hp/maxHp/armor/shieldActive）、既有特技 / 乘坐 / 章节 / 职业 / 改装逻辑 |
| `src/ui/HUD.js` | 4.6 GTA 风格 HUD（左下生命 / 护甲条、右上金钱 / 通缉 / 天气、右下武器 / 速度表互斥）；`setMaxHp / setHp / setArmor / show / update`；低血量 `.low` |
| `src/ui/GameOver.js` / `PauseMenu.js` / `Menu.js` / `Modals.js` | 4.6：WASTED / BUSTED 卡片（time / level / coins / kills）、暂停等级 / 金币 / 用时、菜单同步设置、移除最高分重置 |
| `index.html` / `src/styles/main.css` | 4.6：#hud-vitals / #vital-bars / #hud-status / #level-chip / #wp-chip / #powerup-stack / #speedo / #weapon-chip / #go-ribbon，GTA 皮肤与四档响应式布局 |
| `src/utils/storage.js` / `src/game/SaveSystem.js` | 4.6：移除 `BEST_KEY / loadBestScore / saveBestScore`；导出不含 `best`、导入忽略 `best`；其余槽位 / 备份逻辑不变 |
| `src/game/Stunts.js` / `DynamicEventManager.js` | 4.6：移除 `score` 调用，奖励改为 EXP / 金币；事件点光池化保留 |
| `src/game/GameMenus.js` / `InteractionManager.js` / `Carnival.js` / `Interiors.js` | 4.6：成长页 `生命上限`、活力解锁 +20 HP、售货机 / 棉花糖 / 小吃 +25 HP、大餐回满、文案改 HP；保留 4.5 改装 / 抽奖 / 挑战 UI |
| `src/game/BikeTypes.js` / `Chapters.js` / `Economy.js` / `saveData.js` | 4.5：自行车改装、传奇挑战、金币 / 车库、v4 归一化（`bikes.upgrades`、`carnivalDraws`） |
| `src/scene/Carnival.js` / `Fireworks.js` | 4.5/4.4：嘉年华（摩天轮 / 旋转木马 / 3 摊位含 `lucky`）、夜间烟花与 `ferrisFireworks` |
| `src/game/WaypointSystem.js` / `SpikeStrips.js` | 导航点系统；钉刺带 + `emergencySignalPriority` |
| `src/game/Achievements.js` | 76 项成就 · 11 分类 |
| `src/game/outerZones.js` | 外围区域 / 碰撞占地（幸运抽奖摊位 rect、嘉年华占地、遮阳伞） |
| `tests/unit/health.test.js` / `tests/e2e/city46.spec.js` | **4.6 新增**：22 项健康模型单测 + 4 项端到端（GTA HUD / 100 HP 全流程 / 无道路积分 / 四档布局） |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 175 单元 + 46 端到端 + 依赖分析（84 模块 / 254 边 / 0 循环）+ 压力测试 |
