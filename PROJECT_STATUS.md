# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.8.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-20

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（22 文件 303 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/：app chunk + three-vendor chunk + CSS）
pnpm test:e2e                # 自动 build + preview + Playwright（11 文件 54 用例，约 8 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md` ~ `docs/TODO-4.8.md`、`docs/AUDIT-4.0.md`（含 4.1–4.8 增补）、`docs/screenshots/visual-*.jpg`。
- **用户偏好**：子代理 / 模型只使用 **DeepSeek-Flash**（当前默认会话模型），不要调用其他模型；可开启 Agent Team 模式，spawn 子代理时不指定 `model` 即继承主会话 DeepSeek-Flash（用 `general-purpose`）；**遇到选择默认选推荐方案（yes），不要反复询问**。

## 二、版本演进摘要

| 版本 | 主题 | 核心内容 |
| --- | --- | --- |
| 1.x – 3.1 | 环岛 → 开放世界 → 动态城市 → 视觉升级 | 鹈鹕自行车、GTA 开放世界（海港/沙滩/室内/任务/经济/通缉）、动态车流/公交/居民作息/事件、PBR + ACES + IBL + 天气 + 四档画质 |
| 4.0 | 长期成长系统 | 等级 / 技能树 + 特殊技能、收集品、10 种自行车、6 类带 AI 对手竞速、成就、v4 版本化存档与导出导入；Vitest + Playwright + 压力 / 依赖工具 |
| 4.1 | 城市职业与智慧城市 | 出租车 / 快递职业、感应式自适应红绿灯、事故拖车、雷达点击导航点、自适应音乐与区域环境声 |
| 4.2 | 街头特技、城市章节与海滨嘉年华 | 空中特技与 3 处飞坡、6 章城市章节与头衔、海滨嘉年华（摩天轮 / 旋转木马 / 小吃摊）、自动备份、暂停快捷入口 |
| 4.3 | Bug 狩猎与性能优化 | 主线数据断链、保释软锁、导入恢复重开、载具归还、警车清理、保释任务失败、售货机 / 小鱼统计、HTML 转义、雷达量程、横屏布局、`#app` 防滚动偏移；点光池化、行人空间网格（2.94 → 0.95 ms）、吊舱实例化与静态合并 |
| 4.4 | 多存档槽位、嘉年华烟花、警察战术与架构拆分 | 3 存档槽位 + 每槽 3 份轮换备份、夜间烟花秀、警察钉刺带与爆胎操控、玩家应急车辆信号优先、`WaypointSystem` 拆分 |
| 4.5 | 自行车改装、幸运抽奖、乘骑城市联动与传奇挑战 | 自行车改装（3 线 × 3 级）、幸运抽奖摊位、乘坐时城市继续运转与夜间烟花成就、通关后日谈「传奇挑战」（头衔「港城传奇」） |
| 4.6 | GTA 风格 100 HP、GTA HUD 布局与移除旧道路积分 | 100 HP 健康模型（护盾 40 点吸收池 / Second Wind / 低血量告警 / 消耗品回血）、GTA HUD（左下小地图 + 生命 / 护甲条，右上金钱 / 通缉 / 天气，右下武器 / 速度表）、WASTED / BUSTED 卡片、删除 `ScoreSystem.js` 与最高分读写 |
| 4.7 | 近战武器、海滩特技挑战与嘉年华幸运套圈 | 近战武器 4 件（徒手 / 棒球棍 / 撬棍 / 电击棍）+ 修车厂工具柜 + Q / 芯片切换 + 武器化近战；沙滩 60 秒特技连招挑战（挑战牌 + HUD 追踪）；嘉年华第 4 摊位「幸运套圈」时机条；成就 84 项 |
| 4.8 | 弹弓远程武器、手持模型、三地特技挑战与存档槽位改名 | **弹弓** ¥360 远程武器 + `Projectiles.js` 投射物（扫掠命中 / 抛物弧 / 8 个池化石子）；**手持武器模型**（`HeldWeapons.js` 棒球棍 / 弹弓 / 撬棍 / 电击棍挂在右手，挥击带动，骑车隐藏）；**三处特技挑战**（沙滩 60 s / 码头 45 s / 球场 40 s，独立奖牌线与每站最佳 `stuntChallengeBests`，三块坡道牌，三地成就）；**存档槽位重命名**（3 槽位内联输入 / 清洗 / Enter / 本地持久化，导出文件名带槽位名）；成就 84 → **92 项**；**Vite Three.js 独立 `three-vendor` 代码分割** |

## 三、已完成任务（截至 4.8）

- [x] 4.0 ~ 4.7 全部内容（见 `docs/TODO-4.0.md` ~ `TODO-4.7.md`）。
- [x] 4.8 全部内容（详见 `docs/TODO-4.8.md`、`docs/AUDIT-4.0.md` 4.8 增补）：
  - 弹弓与投射物：`Weapons.js` 新增 `slingshot`（¥360 / 伤害 2 / 0.55 s / 射程 20 m / 击退 2.5 / 麻痹 0.35 s / `ranged:true` / `projectileSpeed:26`），`WEAPON_ORDER = ['fists','bat','slingshot','crowbar','stunRod']`，`weaponStatsText` 远程用「射程」；`Projectiles.js`（`PROJECTILE / slingshotShot / stepShot / segmentHitsCircle / shotHits / trimShots`）；`Game` 池化 8 个石子球体 + `_fireSlingshot / _updateShots / _endShot / _clearShots`，命中混混 / 行人 / 停放车 / 车流，触发 `koSlingshot` / `weaponKos` / `punchHit`；`sfxSlingshot(hit)`；`slingshot` 图标；HUD 攻击文案「弹射」；车库工具柜标题「五金工具柜 · 武器」与 5 张卡。
  - 手持武器模型：`HeldWeapons.js`（`HeldWeaponRig` 挂 `pelican.hands.R`，4 件低模道具缓存 + `normalizeHeldWeaponId`）；`Pelican.setWeapon / _syncHeldWeaponVisibility`；`PelicanAnimation` 在 `triggerPunch()` 时带动道具；`Game._syncWeaponHud()` 调用 `pelican.setWeapon(def.id)`；仅步行显示，骑车 / 开车隐藏，下车恢复。
  - 三处特技挑战：`StuntChallenge.js`（`STUNT_CHALLENGES` beach / quay / court；`STUNT_CHALLENGE` = beach 别名；`challengeById`、`challengeTier(score, site)`、`StuntChallengeState(siteId)` / `start(siteId)` / `siteId` / `config`；HUD id `stuntChallenge:<site>`）；`StuntRamps.js` 三块挑战牌（+3 贴图面，总 Mesh 9）；`Game.startStuntChallenge(siteId) / _finishStuntChallenge / _updateInteraction` 遍历三站；`stats.stuntChallengeBests = { beach, quay, court }` + `stuntChallengeBest` 总最佳 + 「新纪录」；`stuntChallengeAll` 触发条件为三站最佳均 > 0。
  - 槽位改名：`SaveSystem.js`（`SLOT_NAMES_KEY = pelican_roundabout_slot_names_v1`、`SLOT_NAME_MAX = 12`、`sanitizeSlotName / slotFileSegment / defaultSlotName`、`slotName / slotNames / setSlotName`；`download()` 文件名 `pelican-city-ride-slot{slot}-{name}.json`）；`GameMenus` 存档面板 3 槽位内联输入框 + 「改名」按钮 + Enter 保存；名称不进 v4 档案 / 导出载荷。
  - 成就 / 存档：`Achievements.js` 84 → 92（`cmb_sling1 / cmb_sling10 / cmb_all_weapons / cmb_shield100 / st_challenge_3 / st_challenge_all / fun_draw10 / fun_ring_perfect`）；`saveData.js` `normalizeStuntChallengeBests / STUNT_CHALLENGE_SITES`、`stats.stuntChallengeBests` + `stats.shieldAbsorbed`；`Game._damagePlayer` 通知 `shieldAbsorb` 并累加 `shieldAbsorbed`；`_finishRingToss` 通知 `ringTossPerfect3`；`_finishStuntChallenge` 通知 `stuntChallengeAll`。
  - 构建与文案：`vite.config.js` `build.rolldownOptions.output.codeSplitting.groups` 拆分 `three-vendor`；`index.html` 帮助弹窗 / 规则更新武器、三处挑战、槽位改名；`README` 4.8；`package.json` 4.8.0；`index.html` meta 4.8。
- [x] 自动化测试：Vitest **22 文件 303 用例** + Playwright **11 文件 54 用例** + 依赖分析（89 模块 / 268 边 / 0 循环）+ 压力测试；4.8 新增 `tests/unit/projectiles.test.js`（28）与 `tests/e2e/city48.spec.js`（4），更新 `weapons / stuntChallenge / saveData / saveSlots / achievements / stunts` 单测与 `city47 / bugfix43` e2e。
- [x] 文档：`docs/TODO-4.8.md`（COMPLETED）、`docs/AUDIT-4.0.md` 4.8 增补、README 4.8（含 5 张 4.8 截图）、本文件、`package.json` 4.8.0、`index.html` meta、`docs/screenshots/visual-{slingshot,weapon-held,weapon-locker-48,stunt-quay,save-rename}.jpg`。

## 四、正在进行任务

- 无进行中的半成品代码。4.8 已验证：
  - `pnpm test`：22 文件 **303/303** 通过；`pnpm test:e2e`：11 文件 **54/54** 通过；`pnpm test:audit`：89 模块 / 268 边 / **0 循环依赖 / 0 缺失导入**。
  - `pnpm build` 通过：app JS `index-CX0IYIZx.js` 845.91 kB / gzip 282.54 kB、`three-vendor-BUQ2vwif.js` 686.92 kB / gzip 193.04 kB、CSS `index-BL9gR8tc.css` 118.67 kB / gzip 23.64 kB、HTML 35.07 kB / gzip 10.15 kB；子路径构建（`GITHUB_ACTIONS=true GITHUB_REPOSITORY=pelican-test/pelican-roundabout`）通过，无 1500 kB 体积警告。
  - 压力复测（最终构建，headless Chromium 1440×900，high 档，`ERRORS none`）：基线 39.6 FPS / 25.3 ms / p95 28.5 / 429 calls / 1.58 M 三角 / 行人 0.88 ms / `_updatePlaying` 0.75 ms（max 3.8）/ `sm.render` 22.04 ms；100 车 40.1 FPS；200 NPC 39.6 FPS；500 动态对象 Instanced 38.9 FPS（435 calls）；5 警车追捕 37.9 FPS；480 粒子 28.6 FPS；组合极端 45.4 FPS / `_updatePlaying` 2.59 ms；动态灯光 x6 36.8 / x12 35.0 FPS 与基线 33.5 FPS 持平；draw calls +3 为三块挑战牌贴图面，完整表格见 `docs/AUDIT-4.0.md` 4.8 增补。
  - 浏览器探针 / `city48.spec.js` 4 用例：5 卡工具柜与弹弓购买 / 装备、4 件手持道具显隐 + 骑车隐藏 / 下车恢复、石子 30 ms 在飞 / 330 ms 命中 6 m 外混混并回收 / 第二发 KO、弹弓成就、三站提示与追踪器 / 站点最佳 / 三地成就 / 低分不覆盖、槽位改名 UI / 清洗 / Enter / localStorage / 导出文件名 / 刷新持久化、护盾 100 / 完美三连 / 抽奖 10 次 / 全武器成就，全部无 console error / pageerror。
- 发布状态：4.8 随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 保障通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

### 4.9 候选（按价值排序）

1. **继续架构拆分 `Game.js`（4104 行）**：4.8 已把投射物与手持道具拆为纯 / 角色模块，但武器、挑战、套圈的生命周期仍集中在 Game；下一步优先抽 `RideSystem`（嘉年华乘坐更新 / 进入退出）、`HudStateBuilder`（`_updatePlaying` 末尾 ~70 行 HUD state 对象，顺带对象复用）或 `CarControlSystem`（车辆操控 + 碰撞 + 爆胎），附单测并保持 54 项 e2e 全绿。
2. **战斗深化二期**：通缉视野锥与逃脱搜索圈、受伤屏幕边缘效果（可关）、武器耐久 / 升级（如弹弓连发 / 石子升级）、投掷物（回旋镖）、钉刺带对 AI 车生效、警察包围战术 / 路障协同。
3. **特技 / 竞速扩展**：特技挑战排行榜（本地最佳表）、连招挑战 / 每日目标、坡道地形高度写入（汽车也能上坡腾空）、自行车改装外观联动（车架颜色 / 轮组）、更多公园 / 海港竞速路线。
4. **嘉年华二期**：幸运抽奖转盘动画与小游戏化、套圈 3D 抛圈飞行与移动靶、节日限定烟花 / 摩天轮夜景拍照模式、乘坐时允许拾取 / 与事件互动。
5. **体验细节**：首次进入车辆几何分帧 GPU 预上传、手机触控特技提示、低配设备画质建议、槽位名称支持图标 / 颜色、健康 / 武器新成就（无伤、连续 KO 等）。
6. **性能收尾**：行人 `_placeItem` 实例合并 / LOD、`SpawnSystem` 对象池、`HUD.update` state 复用、`Game._updatePlaying` 大状态对象拆分；评估把 `three-vendor` 与应用 chunk 并行预加载（modulepreload 已自动注入）与按钮音效按需初始化。

**4.8 简化项（非阻塞）**
- 弹弓投射物只与目标做 2D 扫掠判定（不做建筑遮挡 / 高度差）；石子视觉为单一灰色球体（无轨迹线）；命中车辆只给敲击反馈与通缉，不扣车辆耐久。
- 三处特技挑战共用同一计分公式（仅时长 / 阈值 / 奖励 / 颜色不同），无独立排行榜；比赛进行中仍禁止报名；奖励可重复获得（无每日上限）。
- 手持武器仅步行显示，无第一人称 / 瞄准姿态；弹弓使用与近战相同的 `triggerPunch()` 挥击动画。
- 槽位名称仅存本机 localStorage（不随导出 / 导入迁移）；槽位 3 个上限未改。
- 构建拆分后总字节数略增（gzip +0.3%），换来缓存分离与无体积警告；未做路由级懒加载（单页游戏无路由）。

**4.7 简化项**
- 近战武器只有数值 / 音效 / 粒子 / 图标差异（4.8 已补手持模型）；武器仅 4 件可购买；电击棍麻痹只延长混混 stagger 时间；套圈为 UI 时机条判定无 3D 抛圈；HP / 护盾 / 武器均每局满状态开始，武器只持久化拥有 / 装备。

**4.6 简化项**
- 无自动回血（GTA 3/4 式）；HP 不入档；除 Second Wind 外无其他濒死保护。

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
- 4.8 弹弓：`tryAttack()` 在 `wDef.ranged` 时提前进入 `_fireSlingshot` 并返回（不进入近战目标搜索）；`shots` 用池化 `_shotMeshes`（8 个球体，`userData.busy` 标记），`_endShot` 释放、`_clearShots` 在 `_enterMenu / startRun / _enterInterior / _enterCar` 调用；`_updateShots` 先按 `stepShot` 推进，再用 `shotHits`（swept 线段）检查混混 → 行人 `hitTest`（当前点 + 中点兜底）→ 停放车 `list`（`!taken`）→ 车流 `spawn.cars`；超射程 `stepShot` 设 `active=false` 并返回 `hitRange`。`slingshot` 的 `stun: 0.35` 会写入混混 stagger `stateT`。
- 4.8 手持道具：`pelican.setWeapon(id)` 接受 `fists / bat / slingshot / crowbar / stunRod`，未知回退 fists；`HeldWeaponRig.shown` 仅在 `onFoot && heldWeapon !== 'fists'` 时为 true（`_syncHeldWeaponVisibility` / `setOnFoot` 驱动）；`PelicanAnimation` 在 `triggerPunch()` 时读取 `ped.heldWeaponRig` 做摆动；`_syncWeaponHud` 每次都会调用 `pelican.setWeapon`（含开局 / 切武器 / 装备 / 读取存档后）。
- 4.8 三站挑战：`STUNT_CHALLENGE` 仍等于 `STUNT_CHALLENGES[0]`（beach，id 由 4.7 的 `beach_stunt` 改为 `beach`，旧 id 传给 `challengeById / start` 自动回退 beach）以兼容旧单测 / 旧调用；`startStuntChallenge(siteId = 'beach')` 由 `tryInteract` 传入 `_cityPrompt.target`；站点坐标：beach (294.8,180.4)/(291.5,182.8,π)、quay (293.8,-34.8)/(291,-36.2,0)、court (-93.4,15.8)/(-93.4,13.5,π/2)；`stats.stuntChallengeBests` 归一化白名单 `beach / quay / court`，保留旧 `stuntChallengeBest` 为三站总最大；HUD `#challenge-tracker` 的 `ct-name` / 颜色随 `hudInfo().id`（`stuntChallenge:<site>`）变化；完成三站需各自 `best > 0` 才触发 `stuntChallengeAll`；三块挑战牌使 `stuntRamps.group` Mesh 数为 9（bugfix43 已同步）。
- 4.8 存档槽位名称：`pelican_roundabout_slot_names_v1` 存 `{ slot: name }`，`sanitizeSlotName` 去控制字符与 `< > & " '` 及反引号并截断 12 码点；`setSlotName(n, '')` 删除自定义名恢复「槽位 N」；`slotName()` 对非法槽位回退 1；名称不进入 `exportObject()` / v4 档案；导出文件名 `pelican-city-ride-slot{slot}-{slotFileSegment(custom||'save')}.json`（`slotFileSegment` 去 `\\/:*?|`、空白转 `-`、去首尾 `. -`）；存档面板输入框 `input.pf-slot-name[data-slot]`、改名按钮 `[data-pf-act="rename-slot"][data-id]`，Enter 触发改名并 `stopPropagation` 防止全局热键。
- 4.8 成就：`cmb_all_weapons` 用 `weaponBuy` 累计 4 次（买齐 4 件可购买武器）；`cmb_shield100` 用 `shieldAbsorb` 累加实际吸收量（`_damagePlayer` 的 `res.absorbed`）；`fun_ring_perfect` 在 `_finishRingToss` 中 `res.perfects >= 3` 触发；`fun_draw10` 复用既有 `carnivalDraw` 事件；`st_challenge_3` 复用 `stuntChallenge` 事件；`st_challenge_all` 由 `Game` 在结算时检查三站 `bests > 0` 后触发。
- 4.8 构建：`vite.config.js` 使用 `build.rolldownOptions.output.codeSplitting.groups`（Vite 8 / Rolldown 原生配置，非已弃用的 `manualChunks`）；`dist/index.html` 使用绝对 `/assets/...` 与子路径前缀（GitHub Actions 注入 `GITHUB_REPOSITORY`）；chunk 文件名带 hash，缓存安全。
- 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 在机器高负载下偶发；`city45.spec.js` 抽奖反馈断言兼容 toast 被沙滩发现 / 成就 toast 挤出的情况（接受世界飘字「嘉年华头奖」）；`city46.spec.js` 真按键腾空转体测试在极低概率下因环道车流 / 帧率波动未完成一圈（独立与 4 连跑复测通过）；`city47.spec.js` 套圈冻结 `ringToss.update` 使指针停在中心，并已计入 `fun_ring_perfect` 的 +¥160、工具柜 5 卡断言；`city48.spec.js` 弹弓测试让玩家站在 6 m（超出混混 5.4 m 仇恨范围）确保目标不移动，弹弓进度只在 KO 时增加（第一发命中 stagger 时 `cmb_sling10` 进度仍为 0）；`bugfix43.spec.js` 坡道网格断言为 9；烟花 e2e 需等待夜间与爆发周期；自适应信号测试需 `__sigIso` 隔离；`growth.spec.js` 非法导入断言为内联 `#pf-save-msg`。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`。
2. **存档**：v4 单版本 + 追加字段 + 归一化；槽位 1 沿用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键；每槽 3 份轮换备份；`normalizeProfile` 是唯一导入净化入口（白名单字段、数值校验、旧 `stats.visited` → `stats.visits` 折叠、`bikes.upgrades` 稀疏清洗、`weapons` 经 `normalizeWeapons`、4.8 `stuntChallengeBests` 经 `normalizeStuntChallengeBests`）；4.6 起不再持久化 / 导出最高分；4.8 槽位名称作为本地 UI 元数据存于独立键，不进档案。
3. **真源统一**：旅行里程 `records.walkDist / bikeDist / driveDist / airTime`；探索 `stats.visits`；自行车属性 `resolveBikeStats(type, mods, upgrades)`；章节完成记录 `profile.chapters.completed`；玩家最大生命 `Game.maxHp()`；玩家伤害统一 `Game._damagePlayer`（纯数值 `Health.js`）；当前武器 `weaponDef(economy.data.weapons.active)`（纯数据 `Weapons.js`）；特技挑战配置 `challengeById(siteId)`（纯数据 `StuntChallenge.js`）；投射物运动 `Projectiles.js`。
4. **4.8 纯逻辑拆分**：`Projectiles.js / StuntChallenge.js / Weapons.js` 无 THREE / DOM 依赖可 Vitest 直测；`HeldWeapons.js` 只依赖 THREE 与 `utils`（`roundedBox / smoothstep`），懒加载缓存；`Game` 负责收费 / 奖励 / 提示 / 特效 / HUD 推送与池化网格；`Carnival.use` 通过 `game.startRingToss` 解耦场景与流程。
5. **HUD 推送**：`Game` 每帧组装 state 交给 `HUD.update`（缓存比对，只写变化 DOM）；4.7 新增 `state.challenge` / `state.ringToss`；4.8 武器切换通过 `HUD.setWeapon(def, { canCycle })` 主动推送（`ATTACK_LABELS` 增加 `slingshot: '弹射'`），`HUD.hideRingToss / hideChallenge` 用于不走 `HUD.update` 的 `_updateRide` 取消路径。
6. **健康模型（4.6）**：100 HP 基线、无自动回血、护盾为 40 点吸收池、1.8 s 无敌帧、Second Wind 1 HP + 3.2 s 无敌（60 s 冷却）；HP / 护盾不入档，重开 / 保释回满。
7. **模块边界**：纯数据 / 纯逻辑（`BikeTypes / Chapters / Stunts / Health / Weapons / StuntChallenge / RingToss / Projectiles / saveData / SpikeStrips 纯函数 / Fireworks 调度`）可 Vitest 直测；角色视觉（`Pelican / PelicanAnimation / HeldWeapons`）只依赖 THREE；场景系统（`Carnival / Fireworks / WaypointSystem`）通过 `Game` 编排；`SpikeStrips` 由 `PoliceSystem` 持有并随 `reset` 清理。
8. **灯光数量恒定**：场景常驻 4 盏 PointLight（室内 2 + 事件 2，空闲强度 0），避免着色器重编译。
9. **性能预算**：行人 8 m 车辆分桶 + 4 m NPC 空间网格；烟花环形粒子池 ≤500；嘉年华吊舱 InstancedMesh + 静态 `mergeStaticMeshes`；4.8 石子池 8 个共享几何 / 材质的球体、`_updateShots` 仅在 `shots.length > 0` 时执行，空列表零开销。
10. **构建拆分**：Vite 8 使用 `rolldownOptions.output.codeSplitting.groups` 把 `node_modules/three` 拆为 `three-vendor` 长缓存包（app 845.91 kB / gzip 282.54 kB + vendor 686.92 kB / gzip 193.04 kB）。
11. **Agent Team 流程**：互不重叠文件所有权的子代理并行实现（禁止 build/e2e，仅允许 `pnpm test` / 定向 vitest），主会话负责跨模块接线（`Game.js / HUD.js / index.html / vite.config.js / tests/e2e`）、审查、补 e2e、文档与部署；子代理报告逐条核实后再采信；4.8 使用 4 名 DeepSeek-Flash 子代理（weapons-visual-dev / ranged-weapons-dev / stunt-sites-dev / meta-48-dev），全部结果已由主会话复核。
12. **测试策略**：纯逻辑 Vitest；真实按键 / 状态流 / UI / 布局 / 下载 Playwright（`city48.spec.js` 守护 4.8）；压力与依赖分析独立脚本写入 `tests/tools/*.json`。

## 八、模块速查（4.8 更新 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/Projectiles.js` | **4.8 新增**：`PROJECTILE / slingshotShot / stepShot / segmentHitsCircle / shotHits / trimShots`（石子投射物纯逻辑） |
| `src/characters/HeldWeapons.js` | **4.8 新增**：`HeldWeaponRig / normalizeHeldWeaponId / HELD_WEAPON_IDS`（棒球棍 / 弹弓 / 撬棍 / 电击棍低模道具与右手挂载） |
| `src/game/Weapons.js` | 4.7/4.8：5 件武器定义（徒手 / 棒球棍 / 弹弓 / 撬棍 / 电击棍）+ `weaponDef / normalizeWeapons / ownedWeaponIds / cycleWeapon / weaponStatsText`（远程显示射程） |
| `src/game/StuntChallenge.js` | 4.7/4.8：`STUNT_CHALLENGES`（beach / quay / court）+ `STUNT_CHALLENGE` 别名 + `challengeById / trickChallengePoints / challengeTier / StuntChallengeState` |
| `src/game/Game.js` | 总控编排：4.8 `_fireSlingshot / _updateShots / _endShot / _clearShots`、`_syncWeaponHud` 调用 `pelican.setWeapon`、`startStuntChallenge(siteId) / _finishStuntChallenge` 多站点与最佳、`_damagePlayer` 护盾吸收通知、`_finishRingToss` 完美三连通知；既有武器 / 挑战 / 套圈 / 成长 / 存档编排 |
| `src/game/Achievements.js` | **92 项成就** · 11 分类（4.8 新增 `cmb_sling1 / cmb_sling10 / cmb_all_weapons / cmb_shield100`、`st_challenge_3 / st_challenge_all`、`fun_draw10 / fun_ring_perfect`） |
| `src/game/saveData.js` | v4 归一化：4.8 `stuntChallengeBests`（`normalizeStuntChallengeBests / STUNT_CHALLENGE_SITES`）、`shieldAbsorbed`；4.7 `weapons` + 6 统计字段 |
| `src/game/SaveSystem.js` | 4.8 `SLOT_NAMES_KEY / SLOT_NAME_MAX / sanitizeSlotName / slotFileSegment / defaultSlotName / slotName / slotNames / setSlotName`；`download()` 文件名带槽位名；既有导入导出 / 槽位 / 备份 |
| `src/ui/GameMenus.js` | 4.8 武器柜 5 卡（弹弓配色 / 标题「五金工具柜 · 武器」）、存档槽位内联改名输入 + 按钮 + Enter；既有 7 标签档案 / 单车改装 / 章节挑战 / 存档槽位与备份 |
| `src/ui/HUD.js` | `ATTACK_LABELS` 加入 `slingshot: '弹射'`；`setWeapon / setAttackOverride / hideRingToss / hideChallenge`；挑战追踪器 / 套圈时机条 |
| `src/characters/Pelican.js` / `PelicanAnimation.js` | 4.8 `setWeapon / _syncHeldWeaponVisibility / heldWeaponRig`；`triggerPunch()` 挥击带动手持道具 |
| `src/scene/StuntRamps.js` | 4.8 三处坡道各一块挑战牌（木件并入坡道材质桶，3 个贴图面 → 总 Mesh 9） |
| `src/scene/Carnival.js` / `Fireworks.js` / `Interiors.js` | 4.7/4.8 第 4 摊位 rings、烟花点避让、修车厂工具柜光圈与 HP 文案 |
| `src/entities/Thugs.js` | `hitByPlayer(..., { knock, stun })` 支持击退强度与麻痹时长 |
| `src/controls/KeyboardControls.js` | `KeyQ → cycleWeapon` |
| `src/audio/AudioManager.js` | 4.8 `sfxSlingshot(hit)` 皮筋 twang + 命中声；4.7 `sfxPunch(hit, weapon)` 四套近战音色 |
| `src/ui/icons.js` | 4.7/4.8 `bat / crowbar / slingshot` 图标 |
| `vite.config.js` | 4.8 `codeSplitting.groups` 拆分 `three-vendor` 包 |
| `src/styles/main.css` | 武器芯片 / 挑战追踪器 / 套圈时机条与四档响应式（槽位改名控件用内联样式 + 既有 `.pf-slot` 样式） |
| `tests/unit/projectiles.test.js` / `tests/e2e/city48.spec.js` | **4.8 新增**：28 项投射物单测 + 4 项端到端（弹弓 / 三地挑战 / 槽位改名 / 新成就） |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 303 单元 + 54 端到端 + 依赖分析（89 模块 / 268 边 / 0 循环）+ 压力测试 |
