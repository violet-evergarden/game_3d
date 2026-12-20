# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.5.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-20

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（17 文件 152 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/）
pnpm test:e2e                # 自动 build + preview + Playwright（8 文件 42 用例，约 7 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md` ~ `docs/TODO-4.6.md`、`docs/AUDIT-4.0.md`（含 4.1–4.5 增补）、`docs/screenshots/visual-*.jpg`。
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

## 三、已完成任务（截至 4.5）

- [x] 4.0 / 4.1 / 4.2 / 4.3 / 4.4 全部内容（见 `docs/TODO-4.0.md` ~ `TODO-4.4.md`）。
- [x] 4.5 全部内容（详见 `docs/TODO-4.5.md`、`docs/AUDIT-4.0.md` 4.5 增补）：
  - 自行车改装：`BikeTypes.js`（`BIKE_UPGRADES` frame/tires/fork × 3 级、`resolveBikeStats(type, mods, upgrades)`、`normalizeBikeUpgrades / bikeUpgradeLevels`）；`saveData.js`（`bikes.upgrades` 稀疏归一化 + `stats.carnivalDraws`）；`Economy.js`（`bikeUpgradeLevel / bikeUpgradeCost / upgradeBike`）；`Game._bikeStats()` 接入改装等级；单车行 UI（`改装 N/9`、3 行进度 + 费用按钮 + 满级 / 余额禁用、实时属性、成功通知 `bikeUpgrade`）；成就 `col_bike_up1 / col_bike_up9`。
  - 幸运抽奖：`Carnival.js`（第三摊位 (292.4, 236.6) 紫金风格 + 转盘礼盒，提示点 (292.4, 234.2) r 2.3 ¥5，`LUCKY_PRIZES / LUCKY_WEIGHT_TOTAL / rollLuckyPrize / _luckyDraw`，`carnivalDraw / carnivalGrand` 事件、`stats.carnivalDraws`）；`outerZones.js` 占地 rect 291.1–293.7 × 235.5–237.7；成就 `fun_draw / fun_grand`。
  - 乘坐城市联动：`Game._updateRide` 继续更新 `traffic / spawn / policeDispatch / police / events`；`Pedestrians` 警察追捕与 `Game._onPoliceHitPlayer` 跳过 `player.ride`；`Fireworks._burst` 在乘坐摩天轮时通知 `ferrisFireworks` → 成就 `fun_ferris_fw`「夜空中最亮的星」。
  - 传奇挑战：`Chapters.js`（`CHALLENGE_CHAPTER` id `ch_legend_plus`：Lv.15 / 胜 6 场 / 25 次特技 / 5 次嘉年华乘坐，头衔「港城传奇」，+¥800 / +500 EXP / +2 技能点；`chapterStatus.challenge / challengeDone / allCleared`；`check / flush` 完成挑战并通知 `challengeDone`）；`GameMenus._profileChaptersHtml` 挑战卡片 `#pf-challenge-card` 与总进度文案；成就 `story_challenge`。
- [x] 自动化测试：Vitest **17 文件 152 用例** + Playwright **8 文件 42 用例** + 依赖分析（84 模块 / 254 边 / 0 循环）+ 压力测试；4.5 新增 `tests/unit/bikeUpgrades.test.js`（17）、`tests/unit/challenge.test.js`、`tests/e2e/city45.spec.js`（3 用例）。
- [x] 文档：`docs/TODO-4.5.md`、`docs/AUDIT-4.0.md` 4.5 增补、README 4.5（含 3 张 4.5 截图）、本文件、`package.json` 4.5.0、`index.html` meta、`docs/screenshots/visual-{bike-upgrades,lucky-draw,challenge}.jpg`。

## 四、正在进行任务

- 无进行中的半成品代码。4.5 已验证：
  - `pnpm test`：17 文件 **152/152** 通过；`pnpm test:e2e`：8 文件 **42/42** 通过；`pnpm test:audit`：84 模块 / 254 边 / **0 循环依赖 / 0 缺失导入**。
  - 压力复测（最终构建，机器热 / 负载波动）：基线 31.7 FPS / 行人 1.29 ms / `_updatePlaying` 1.07 ms；100 车 30.2 FPS；200 NPC 32.4 FPS；组合极端 44.3 FPS；`ERRORS none`。
  - `pnpm build` 通过（JS 1,483.71 kB / gzip 458.61 kB、CSS 91.36 kB / gzip 18.69 kB）；子路径构建通过。
- 发布状态：4.5 已随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 保障通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

### 4.6 开发计划（用户 4.5 上线后新增需求，**尚未实现**）

> 详细设计、数值与验证计划见 **`docs/TODO-4.6.md`**。用户原话：「去除旧的道路拿积分的设定 增加人物血量到一百 和 gta 的设定一样 血量 布局也参考 gta 这个设定写进开发计划里」。

1. **移除旧「道路拿积分」设定（P0）**
   - 道路上不再刷带分值的鱼：鱼改为纯图鉴 / 收集物（只记 `stats.fish / goldenFish / specialFish` 与少量 EXP，不再加分）；或按实现时确认彻底移除鱼类图鉴（默认保留为无分值收集物）。
   - 路口发现取消 +20 分与全城 200 分奖励，仅保留发现记录、+6 EXP、章节 2「发现 8 个路口」与 `exp_cross10/53` 成就计数。
   - `ScoreSystem` 分数体系退役：HUD 移除「分数 / 最高分」大牌与发现路口计数环；Game Over 不再显示分数 / 最高分改显示存活统计；特技 / 飞跃等改为只给金币 / 经验与连击提示；更新所有引用 `score / laps / best` 的 UI 与测试。
2. **角色生命值改为 100 HP（GTA 式，P0）**
   - `player.lives`（3 心）→ `player.hp / maxHp`（基础 **100**）；生命值技能每级 **+20 最大 HP**（上限 160）；开局 / 保释 / 重开回满。
   - 伤害数值化：车辆碰撞 / 被撞 / 路障按速度扣 8–35 HP，爆炸波及 35–60，混混 / 警察近战 10–15；保留短暂无敌帧。护盾改为吸收 40 伤害（推荐）或抵挡一次；Second Wind 致命伤害保留 1 HP + 3 s 无敌（60 s 冷却）；汽水 / 棉花糖 +20~25 HP；死亡（HP ≤ 0）进入 Game Over。
   - 默认不做自动回血（GTA 3/4 式）；存档仍为 v4（HP 不入档）。
3. **HUD 布局参考 GTA（P0）**
   - 左下：圆形小地图 + **绿色生命条 + 蓝色护甲 / 护盾条**（替掉左上角 3 颗爱心）；右上：金钱、通缉星级、时间 / 天气；右下：武器 / 载具信息（步行「徒手 / 出拳」，骑车 / 驾车显示车型 + 速度表 + 油量 / 耐久）；左上：任务 / 比赛 / 职业追踪与等级经验（紧凑）；移除顶部中央分数牌与路口环。
   - 半透明黑底、白 / 绿 / 蓝 / 金 GTA 式信息层级；移动端 390×844 / 320×568 / 横屏三档验证不遮挡触控按钮。
4. **验证**：新增 HP / 伤害 / 回血 / 护盾 / Second Wind 单测与 `tests/e2e/city46.spec.js`；同步更新 8 个既有 e2e 中涉及 hearts / lives / score 的断言；`pnpm test` / `test:e2e` / `test:audit` / `stress.mjs` / 构建 / 部署全部通过；更新 README、本文件、`AUDIT-4.0.md` 增补与截图。

**4.5 简化项（非阻塞）**
- 自行车改装仅数值成长（不改模型）、无重置 / 退款；幸运抽奖为即开型加权随机（无转盘动画 / 小游戏交互，头奖 1%，期望回报约 ¥5.87 略高于票价）；乘坐期间不参与碰撞 / 拾取 / 通缉衰减；挑战周目为单层后日谈（无递增难度 / 独立存档）。

**4.4 简化项**
- 钉刺带仅对玩家车生效；爆胎仅操控 / 冒烟不换轮胎模型；烟花为 Points 粒子无倒影；多槽位仅本地 3 槽、切换会重启当前一局。

**4.3 审查遗留低收益项**
- `SpawnSystem.update` 每帧临时 Map / 对象与全容量实例清零（估 <0.2 ms）；`Pedestrians._placeItem` 实例写入合并 / LOD 降频。

**4.6 之后候选（按价值排序，待 4.6 完成后再选）**
1. **继续架构拆分 `Game.js`（约 3546 行）**：抽离 `RideSystem`（嘉年华乘坐更新 / 进入退出 / HUD 覆盖）或 `CarControlSystem`（车辆操控 + 碰撞 + 爆胎），附单测，保持 42 项 e2e 全绿。
2. **特技挑战与坡道地形**：把 3 处特技坡道高度写入地形（步行 / 车可上坡，汽车腾空）、新增「特技连招挑战」模式（限时连招得分）与专属成就；自行车改装外观联动（车架颜色 / 轮组）。
3. **警察 / 犯罪深化**：钉刺带对 AI 车生效、包围战术与路障协同、夜巡 / 悬赏事件、警用直升机聚光灯；通缉逃脱奖励随挑战周目提升。
4. **嘉年华二期**：转盘 / 套圈小游戏（而非即开随机）、节日限定烟花、摩天轮夜景拍照模式；乘坐时允许参与拾取 / 与事件互动。
5. **体验细节**：首次进入车辆几何分帧 GPU 预上传、手机触控特技提示、低配设备画质建议、多槽位重命名 / 单槽位导出、挑战周目多轮难度。
6. **性能收尾**：行人 `_placeItem` 实例合并 / LOD、`SpawnSystem` 对象池、`HUD.update` state 复用、`Game._updatePlaying` 大状态对象拆分。

## 六、已知 Bug / 注意事项

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：几何一次性 GPU 上传；分帧预上传未实现。渲染提交仍是 headless 首要瓶颈（`sm.render` ~18–27 ms/帧），headless FPS 仅作相对比较。
- 启动预热 38 个车流原型增加约 0.3 s；场景常驻 4 盏点光（室内 2 + 事件 2，空闲强度 0）。
- 乘坐嘉年华时 `_updateRide` 仍跳过碰撞 / 拾取 / 通缉衰减，但 `traffic / spawn / events / police` 持续更新；警察徒步追捕与逮捕在 `player.ride` 时跳过。
- 存档仍为 v4（`saveVersion: 4`，字段向后兼容）：4.4 新增槽位键 / 轮换备份键 / `stats.carnivalDraws`；4.5 新增 `bikes.upgrades` 稀疏字段；旧档自动补默认值，导入记录白名单数值化（`missions / raceRecords / achievements`）。
- 切换存档槽位 / 重置槽位 / 导入 / 恢复备份会重启当前一局（`startRun(true)`）；旧版 v2 迁移仅槽位 1；备份只在启动、手动备份、导入 / 重置前轮换（自动保存不实时轮换）。
- 单车改装每车型最多 9 级；`upgradeBike` 需拥有该车；`resolveBikeStats` 第三参数省略时与旧行为一致（旧测试 / 旧调用兼容）。
- 幸运抽奖依赖 `Math.random`（可注入 `_luckyDraw(prompt, rand)` 做确定性测试）；`stats.carnivalDraws` 已加入 `STAT_NUMERIC` 归一化。
- 章节挑战卡片使 `.pf-chapter` 数量变为 7（6 主章 + 挑战）；`city42.spec.js` 断言已同步为 7；`chapterStatus.total/doneCount` 仍只统计 6 章主进度（挑战单独在 `challenge`）。
- `#toast-layer` 挂在 `#app` 根（z-index 80）；`.off` 按钮在 `_show` 后统一 `disabled`。
- 单例 UI 全局监听器不随 `Game.destroy()` 移除（页面级单实例）；`WaypointSystem.destroy()` 已随 `Game.destroy()` 调用。
- 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 在机器高负载下偶发（复跑通过）；烟花 e2e 需等待夜间与爆发周期；自适应信号测试需 `__sigIso` 隔离；`growth.spec.js` 非法导入断言为内联 `#pf-save-msg`；`city45.spec.js` 抽奖用 `Math.random = () => 0.999` 确定头奖。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`。
2. **存档**：v4 单版本 + 追加字段 + 归一化；槽位 1 沿用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键；每槽 3 份轮换备份（去重、新 → 旧回退）；`normalizeProfile` 是唯一导入净化入口（白名单字段、数值校验、旧 `stats.visited` → `stats.visits` 折叠、`bikes.upgrades` 稀疏清洗）。
3. **真源统一**：旅行里程 `records.walkDist / bikeDist / driveDist / airTime`；探索 `stats.visits`（数字键路口 / 字符串键地标）；自行车属性 `resolveBikeStats(type, mods, upgrades)` 是唯一合成入口（技能 mods × 改装等级）；章节完成记录统一存 `profile.chapters.completed`（挑战写入 `ch_legend_plus`，不改 schema）。
4. **模块边界**：纯数据 / 纯逻辑（`BikeTypes` / `Chapters` / `Stunts` / `saveData` / `SpikeStrips` 纯函数 / `Fireworks` 调度）可 Vitest 直测；场景系统（`Carnival` / `Fireworks` / `WaypointSystem`）通过 `Game` 编排；`SpikeStrips` 由 `PoliceSystem` 持有并随 `reset` 清理，`DriveCar.tireFlatT` 存爆胎状态；`WaypointSystem` 已独立。
5. **灯光数量恒定**：场景常驻 4 盏 PointLight（室内 2 + 事件 2，空闲强度 0），避免着色器重编译。
6. **性能预算**：行人 8 m 车辆分桶 + 4 m NPC 空间网格；烟花环形粒子池 ≤500（2 additive Points）；嘉年华吊舱 InstancedMesh + 静态 `mergeStaticMeshes`；`Carnival._luckyDraw` / `upgradeBike` 即点即算无热路径分配。
7. **Agent Team 流程**：互不重叠文件所有权的子代理并行实现（禁止 build/e2e，仅允许 `pnpm test`），主会话负责跨模块接线（`Game.js` / `GameMenus.js` / `Achievements.js` / `outerZones.js`）、审查、补 e2e、文档与部署；子代理报告逐条核实后再采信。
8. **测试策略**：纯逻辑 Vitest；真实按键 / 状态流 / UI / 布局 Playwright（`city45.spec.js` 守护 4.5）；压力与依赖分析独立脚本写入 `tests/tools/*.json`。

## 八、模块速查（4.5 更新 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/BikeTypes.js` | 10 种自行车 + `BIKE_UPGRADES`（frame / tires / fork × 3 级）、`resolveBikeStats(type, mods, upgrades)`、`normalizeBikeUpgrades / bikeUpgradeLevels` |
| `src/game/Economy.js` / `saveData.js` / `SaveSystem.js` | 金币 / 车库 / 单车改装购买（`bikeUpgradeLevel / bikeUpgradeCost / upgradeBike`）、v4 存档归一化（`bikes.upgrades`、`carnivalDraws`）、槽位与备份轮换、导入导出 |
| `src/game/Chapters.js` | 6 章主线 + `CHALLENGE_CHAPTER`（传奇挑战）；`chapterStatus.challenge / challengeDone / allCleared`；奖励 / 头衔 / `challengeDone` 事件 |
| `src/scene/Carnival.js` | 嘉年华（摩天轮 `/ InstancedMesh` 吊舱、旋转木马、3 摊位含 `lucky` 抽奖、`LUCKY_PRIZES / rollLuckyPrize / _luckyDraw`、乘坐 / 小吃 / 抽奖） |
| `src/scene/Fireworks.js` | 夜间烟花对象池 + `ferrisFireworks` 成就通知 |
| `src/game/WaypointSystem.js` / `SpikeStrips.js` | 导航点系统；钉刺带 + `emergencySignalPriority` |
| `src/game/Game.js` | 总控编排（约 3546 行）：`startRun(force)`、特技 / 乘坐（`_updateRide` 城市联动）/ 章节 / 职业、`_bikeStats` 改装、爆胎操控惩罚、警察乘坐守卫 |
| `src/ui/GameMenus.js` | 7 标签档案面板：单车行改装 UI、章节挑战卡片 `#pf-challenge-card`、存档槽位 / 备份 UI、`esc()`、内联保存提示、`.off` 禁用 |
| `src/ui/HUD.js` / `Radar.js` / `PauseMenu.js` | toast 层移至 `#app`（z 80）、`setActionOverride / setPunchVisible`、钉刺带与骑行量程雷达标记、暂停快捷入口 |
| `src/game/Achievements.js` | 76 项成就 · 11 分类（4.5 新增 `col_bike_up1/9`、`fun_draw/grand/ferris_fw`、`story_challenge`） |
| `src/game/outerZones.js` | 外围区域 / 碰撞占地（4.5 增加幸运抽奖摊位 rect、4.4 增加嘉年华占地、4.2 移动遮阳伞） |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 152 单元 + 42 端到端 + 依赖分析（84 模块 / 254 边 / 0 循环）+ 压力测试 |
