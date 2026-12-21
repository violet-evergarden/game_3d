# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.11.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-21

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（31 文件 418 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/：app chunk + three-vendor chunk + CSS）
pnpm test:e2e                # 自动 build + preview + Playwright（14 文件 66 用例，约 10 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md` ~ `docs/TODO-4.11.md`、`docs/AUDIT-4.0.md`（含 4.1–4.11 增补）、`docs/screenshots/visual-*.jpg`。
- **用户偏好**：子代理 / 模型只使用 **DeepSeek-Flash**（当前默认会话模型），不要调用其他模型；可开启 Agent Team 模式，spawn 子代理时不指定 `model` 即继承主会话 DeepSeek-Flash（用 `general-purpose`）；**遇到选择默认选推荐方案（yes），不要反复询问**。
- **Agent Team 记录**：4.10 的 3 名子代理正常完成；**4.11 spawn 的 4 名子代理全部在首次请求即触发 Token Plan 429 额度上限（未产出任何文件）**，按约定不重试、不换模型，由主会话直接完成全部实现、测试、截图、文档与部署。若下一轮子代理仍 429，直接主会话实现即可。

## 二、版本演进摘要

| 版本 | 主题 | 核心内容 |
| --- | --- | --- |
| 1.x – 3.1 | 环岛 → 开放世界 → 动态城市 → 视觉升级 | 鹈鹕自行车、GTA 开放世界（海港/沙滩/室内/任务/经济/通缉）、动态车流/公交/居民作息/事件、PBR + ACES + IBL + 天气 + 四档画质 |
| 4.0 | 长期成长系统 | 等级 / 技能树 + 特殊技能、收集品、10 种自行车、6 类带 AI 对手竞速、成就、v4 版本化存档与导出导入；Vitest + Playwright + 压力 / 依赖工具 |
| 4.1 | 城市职业与智慧城市 | 出租车 / 快递职业、感应式自适应红绿灯、事故拖车、雷达点击导航点、自适应音乐与区域环境声 |
| 4.2 | 街头特技、城市章节与海滨嘉年华 | 空中特技与 3 处飞坡、6 章城市章节与头衔、海滨嘉年华（摩天轮 / 旋转木马 / 小吃摊）、自动备份、暂停快捷入口 |
| 4.3 | Bug 狩猎与性能优化 | 主线数据断链、保释软锁、导入恢复重开、载具归还、警车清理、保释任务失败、售货机 / 小鱼统计、HTML 转义、雷达量程、横屏布局、`#app` 防滚动偏移；点光池化、行人空间网格、吊舱实例化与静态合并 |
| 4.4 | 多存档槽位、嘉年华烟花、警察战术与架构拆分 | 3 存档槽位 + 每槽 3 份轮换备份、夜间烟花秀、警察钉刺带与爆胎操控、玩家应急车辆信号优先、`WaypointSystem` 拆分 |
| 4.5 | 自行车改装、幸运抽奖、乘骑城市联动与传奇挑战 | 自行车改装（3 线 × 3 级）、幸运抽奖摊位、乘坐时城市继续运转与夜间烟花成就、通关后日谈「传奇挑战」（头衔「港城传奇」） |
| 4.6 | GTA 风格 100 HP、GTA HUD 布局与移除旧道路积分 | 100 HP 健康模型（护盾 40 点吸收池 / Second Wind / 低血量告警 / 消耗品回血）、GTA HUD、WASTED / BUSTED 卡片、删除 `ScoreSystem.js` 与最高分读写 |
| 4.7 | 近战武器、海滩特技挑战与嘉年华幸运套圈 | 近战武器 4 件 + 修车厂工具柜 + Q / 芯片切换；沙滩 60 秒特技连招挑战；嘉年华第 4 摊位「幸运套圈」时机条；成就 84 项 |
| 4.8 | 弹弓远程武器、手持模型、三地特技挑战与存档槽位改名 | 弹弓 + `Projectiles.js` 投射物；`HeldWeapons.js` 手持模型与挥击；沙滩 / 码头 / 球场三处特技挑战与每站最佳；存档槽位重命名 + 导出文件名；成就 92 项；`three-vendor` 代码分割 |
| 4.9 | 通缉搜捕圈、武器强化、3D 抛圈与 HudState 抽离 | 通缉搜捕圈（`WantedSearch.js` + 雷达圆环 + 五星逃脱）；武器强化（4 件 × 3 级，存档 `weaponUpgrades`）；套圈 3D 抛圈飞行；`HudState.js` 纯构建器；成就 95 项 |
| 4.10 | 回旋镖武器、警察视线搜捕、每日特技挑战与 RideSystem 拆分 | 回旋镖（第 6 件武器 + `Boomerang.js` + 3 级强化）；警察视线遮挡与搜捕（`PoliceVision.js`、`spotted / nearestPlayer`、未目击搜索最后目击点）；每日特技挑战与三站最佳榜（`DailyChallenge.js` + `#pf-stunt-board`）；`RideSystem.js` 抽离；成就 99 项 |
| 4.11 | 警察视野锥与圈内搜索、回旋镖手持模型、每日连续打卡与 WantedSystem 拆分 | **视野锥**（`FOV_COS 0.34` ≈ ±70° + `inVisionCone`，9 m 内恒可见）；**圈内绕行搜索**（`searchWanderPoint`，每 2.8 s 绕 `lastSeen` 旋转搜索点，半径 `clamp(圈半径×0.35, 6, 14)`）与 `_spawn` 远距中心改 `lastSeen` 修复回收抖动；**回旋镖手持模型**（`HeldWeapon_boomerang` 5 Mesh + 横扫投掷姿态）；**每日连续打卡**（`dailyChallenge { date, streak, best }`、`dailyStreak`、`st_streak3 / st_streak7`、章节面板 `.pf-stunt-streak`、雷达 `daily` 标记）；**`WantedSystem.js`** 抽离；成就 **101 项** |

## 三、已完成任务（截至 4.11）

- [x] 4.0 ~ 4.10 全部内容（见 `docs/TODO-4.0.md` ~ `TODO-4.10.md`）。
- [x] 4.11 全部内容（详见 `docs/TODO-4.11.md`、`docs/AUDIT-4.0.md` 4.11 增补）：
  - 警察视野锥与搜索：`PoliceVision.js` `POLICE_VISION` 增加 `FOV_COS: 0.34`，新增 `inVisionCone(copX, copZ, copYaw, targetX, targetZ)`（朝向 `(sin yaw, cos yaw)`，零距离 true，非有限 yaw true，非法坐标 false）；`canSeePlayer` 新增可选 `copYaw`（≤9 m 恒可见；>9 m 先判锥再判 26 + 2.5×星级 与 LOS；copYaw 缺省 / 非有限不限制）；新增 `searchWanderPoint(lastSeen, { index, elapsed, radius, count })`（角度 `elapsed*0.55 + index*2π/count`，半径 4–24 m，非法 → `{0,0}`）。`PoliceSystem.js` 目击传 `copYaw: c.yaw`；追捕车新增 `searchOffset / searchT`（`searching` 时每 2.8 s 重算，`radius = clamp(wantedSearch.radius × 0.35, 6, 14)`、`count = 4`），chooser 以 `car.searchOffset || this._target` 为目标；`_target` 仍为 `lastSeen`（重新目击为玩家），`nearest / nearestPlayer` 语义不变；`_spawn` 在 `searching && dist(player, lastSeen) > 80` 时以 `lastSeen` 为中心生成追捕车（消除 `dist > 150` 立即回收抖动）；`_retire / _setChaser / reset` 清理 / 初始化新字段。
  - 回旋镖手持模型：`HeldWeapons.js` `HELD_WEAPON_IDS` 加入 `boomerang`；材质 `boomWood / boomGrip / boomStripe`；`buildBoomerang` 两片共享木臂（`roundedBox(0.117, 0.075, 0.46, 0.03, 1)`）+ 两片末端浅色条纹（`roundedBox(0.126, 0.088, 0.05, 0.022, 1)`）+ 深红棕握把（`roundedBox(0.095, 0.095, 0.16, 0.03, 1)`）= 5 Mesh（`HeldWeapon_boomerang`）；`updatePose` 增加横向投掷姿态（wind：rotation y +0.85 / z +0.45 / x −0.35，position z −0.05；strike：y −1.15 / z −0.55 / x +0.5，position z +0.07 / y +0.05）；`normalizeHeldWeaponId('boomerang')` 保留。
  - 每日连续打卡与雷达标记：`DailyChallenge.js` 新增 `dailyStreak(profile, dayKey)` → `{ streak, best, claimedToday }`；`claimDaily` 连续昨天 `streak = min(9999, prevStreak + 1)` 否则 1、`best = max(streak, prevBest)`，成功结果追加 `streak / best`，失败追加 `streak: 0, best: 0`；`dailyStatus` 不变；`saveData.js` `dailyChallenge` 默认 `{ date: '', streak: 0, best: 0 }`、`normalizeDailyChallenge` 输出 `{ date, streak, best }`（有效日期时 streak 1..9999、best 0..9999 且 ≥ streak；旧档 `{ date }` → 1/1；无效日期全部归零）；`GameMenus._profileStuntBoardHtml` 每日卡片下新增 `.pf-stunt-streak[data-streak][data-best]` 文案「🔥 连续 N 天 · 最长 M 天」，`.pf-chapter` 仍 7；`Game._finishStuntChallenge` 在 `claim.ok` 后通知 `dailyStreak`（值 = `claim.streak`），结算 toast 追加「· 连续 N 天」；`Achievements.js` 新增 `st_streak3`「连战连捷」（dailyStreak 3 / metric max / +120 金币 +80 EXP）、`st_streak7`「一周不辍」（dailyStreak 7 / metric max / +300 金币 +220 EXP +1 技能点），成就 99 → **101**（战斗 21 / 特技 13 / 休闲 10 / 剧情 3）；`Game._frame` 每两次雷达刷新传入 `daily: { x: spot.x, z: spot.z, color, done, siteId }`，`Radar.draw` 绘制外圈脉冲环 + 菱形核心（已完成 α 0.5 + 内点，与进行中 `challenge` 同站点 <2 m 时让位）。
  - `WantedSystem.js`：新增 `src/game/WantedSystem.js`（160 行，`addHeat / reset / update` 逐行等价迁移原 `Game._addHeat / _resetWanted / _updateWanted`，状态字段仍留在 Game，薄封装模式）；`Game.js` 在 `_lastHeatToastT = -9` 之后构造 `this.wanted = new WantedSystem(this)`，三个旧方法变为委托，清理 `resetWantedSearchState / updateWantedSearchState / canEscapeWanted` 导入；`Game.js` 4168 行。
  - 文案 / 帮助：`index.html` meta 4.11 与帮助弹窗（视野锥 ±70° 与绕圈搜索、回旋镖手持与投掷动作、每日连续打卡 / 成就 / 雷达标记）；`package.json` 4.11.0。
- [x] 自动化测试：Vitest **31 文件 418 用例** + Playwright **14 文件 66 用例** + 依赖分析（96 模块 / 285 边 / 0 循环）+ 压力测试；4.11 新增 `tests/unit/{heldWeapons,wantedSystem}.test.js` 与 `tests/e2e/city411.spec.js`（4），更新 `policeVision / dailyChallenge / saveData / achievements / stunts` 单测。
- [x] 文档：`docs/TODO-4.11.md`（COMPLETED）、`docs/AUDIT-4.0.md` 4.11 增补、README 4.11（含 3 张 4.11 截图）、本文件、`package.json` 4.11.0、`index.html` meta、`docs/screenshots/visual-{boomerang-held,daily-streak,police-search}.jpg`。

## 四、正在进行任务

- 无进行中的半成品代码。4.11 已验证：
  - `pnpm test`：31 文件 **418/418** 通过；`pnpm test:audit`：96 模块 / 285 边 / **0 循环依赖 / 0 缺失导入**；`pnpm exec playwright test`：14 文件 **66/66** 通过（全量）。
  - `pnpm build` 通过：app JS `index-BsXDPX8c.js` 882.73 kB / gzip 293.42 kB、`three-vendor-BUQ2vwif.js` 686.92 kB / gzip 193.04 kB、CSS `index-BL9gR8tc.css` 118.67 kB / gzip 23.64 kB、HTML 36.57 kB / gzip 10.98 kB；子路径构建（`GITHUB_ACTIONS=true GITHUB_REPOSITORY=violet-evergarden/game_3d`）通过，HTML 36.60 kB / gzip 10.99 kB，资源前缀 `/game_3d/assets/`，无 1500 kB 体积警告。
  - 压力复测（最终构建，headless Chromium 1440×900，high 档，`ERRORS none`）：基线 34.9 FPS / 28.7 ms / p95 34.2 / 426 calls / 1.57 M 三角 / 行人 0.96 ms / `_updatePlaying` 0.89 ms（max 3.6）/ `sm.render` 24.99 ms；100 车 32.0 FPS；200 NPC 32.8 FPS；500 动态对象 Instanced 31.1 FPS（439 calls）；4 警车追捕 31.0 FPS；480 粒子 29.8 FPS；组合极端 41.9 FPS / `_updatePlaying` 1.41 ms；动态灯光 x6 30.5 / x12 29.2 FPS；完整表格见 `docs/AUDIT-4.0.md` 4.11 增补。
  - 浏览器探针 / `city411.spec.js` 4 用例：回旋镖手持 5 Mesh / 投掷姿态 / 隐藏恢复；警察视野锥（前方 12 m spotted / 正后方 12 m 不被发现）+ 搜索绕圈 `searchOffset` 9.8 m 且归零旋转 + 160 m 远距以 `lastSeen` 为中心生成且不抖动；每日连续 2 → 3 / 断档重置 1 / 保留 best 7 + 成就 + 榜单 + 雷达 done false→true；`WantedSystem` 委托 + 直接调用；全部无 console error / pageerror。
- 发布状态：4.11 随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 保障通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

### 4.12 候选（按价值排序）

1. **继续架构拆分 `Game.js`（4168 行）**：`HudState / RideSystem / WantedSystem` 已抽离；下一步抽 `StuntChallengeSystem`（`startStuntChallenge / _cancel / _finish / 借车` 约 190 行）或 `CarControlSystem`（车辆操控 + 碰撞 + 爆胎）或 `RingTossSystem`，附单测并保持 66 项 e2e 全绿。
2. **警察深化三期**：搜捕阶段警车到达 `lastSeen` 后下车搜查 / 路障与搜捕圈联动、目击者报警机制、5★ 特警 / 直升机聚光灯、钉刺带对 AI 车生效、玩家躲藏时警车在圈内分散布点（当前只是绕圆）。
3. **战斗与武器扩展**：回旋镖投掷时松手隐藏道具（飞行期间不显示手持）、武器第 4 级「觉醒」特效、更多投掷物（香蕉皮 / 烟雾弹 / 燃烧瓶）、近战连击 / 格挡、受伤屏幕边缘效果（可关）、弹弓连发 / 弹药变体。
4. **每日 / 长期目标扩展**：每周挑战轮换（每周一个高倍率站点 / 限定目标）、每日挑战 HUD 提示（主界面显示今日站点与剩余时间）、连续天数额外里程碑奖励、三站最佳榜历史记录 / 分享、竞速 / 职业每日任务。
5. **嘉年华二期**：幸运抽奖转盘动画与小游戏化、套圈移动靶 / 难度档位、节日限定烟花 / 摩天轮夜景拍照模式、乘坐时允许拾取 / 与事件互动。
6. **体验与性能**：低配设备画质建议、首次进入车辆几何分帧 GPU 预上传、槽位颜色 / 图标、行人 `_placeItem` 实例合并 / LOD、`SpawnSystem` 对象池、HUD 状态对象复用、LOS / 视野锥按帧分片。

**4.11 简化项（非阻塞）**
- 视野锥为 360° 平面锥（无高度 / 遮挡内部视野）；≤9 m 无视朝向与遮挡；巡逻车与追捕车共用同一目击逻辑；搜索绕圈以 `lastSeen` 为圆心、半径 `clamp(圈半径×0.35, 6, 14)` 且车辆仍沿道路寻路；`_spawn` 仅在玩家距 `lastSeen` > 80 m 时改为围绕 `lastSeen` 生成。
- 回旋镖手持模型为 5 个低模 Mesh（无指尖抓握 / 骨骼），投掷姿态复用 `triggerPunch()` 时间曲线，投掷飞行期间道具仍显示在手上。
- 每日连续打卡以本地日期决定今天 / 昨天（站点轮换仍按日期字符串 UTC 日号 mod 3）；连续天数无额外金币奖励（仅 2 项成就），无补签 / 冻结；`st_streak7` 为历史最长连续（metric max），不要求当前仍在连续；旧成就 `st_daily7` 名称为「七日连胜」但描述 / 统计为累计 7 次（4.10 历史命名）。
- `WantedSystem` 只迁移三个方法行为；相关状态字段（`_disguiseT / _hiddenT / _wantedEngaged / _policePressureT / _wantedMaxStars / _searchOutsideTold / _lastHeatToastT / _wantedVehicleKey`）仍在 Game 上，`_enterCar` 的伪装触发仍在 Game。
- 雷达每日站点标记不显示屏幕外方向指示（超出量程即隐藏），与挑战中标记重叠时让位。

**4.10 简化项**
- 回旋镖命中为 2D 扫掠判定（不检测建筑遮挡）；回程只追踪玩家当前位置（目标无效退回出手点），无碰撞；最多同时 2 个在飞。
- 警察视线用于「是否目击 → 刷新 / 冻结最后目击点」（4.11 已加视野锥与搜索绕圈），不阻挡子弹 / 投掷物；每帧对每辆活动警车做一次 LOS 采样（1.5 m 步长）。
- 每日挑战无补签；每日卡片只显示在章节面板，不显示在主 HUD。
- `RideSystem.js` 只迁移 `_updateRide` 主体，乘坐的进入 / 退出仍由 `Carnival` 与 `Game` 交互入口处理。

**4.9 简化项**
- 搜捕圈不可见时仅给雷达边缘菱形方向标记；武器强化只强化数值；3D 抛圈仅视觉飞行（逻辑仍即时判定），3 个池化 Torus 无物理碰撞。

**4.8 简化项**
- 弹弓投射物只做 2D 扫掠判定；石子为单一灰色球体；命中车辆不扣耐久；三处特技挑战共用同一计分公式；槽位名称仅存本机 localStorage。

## 六、已知 Bug / 注意事项

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：几何一次性 GPU 上传；分帧预上传未实现。渲染提交仍是 headless 首要瓶颈（`sm.render` ~18–28 ms/帧），headless FPS 仅作相对比较。
- 启动预热 38 个车流原型增加约 0.3 s；场景常驻 4 盏点光（室内 2 + 事件 2，空闲强度 0）。
- 4.11 警察视野锥：`canSeePlayer` 仅在 `typeof copYaw === 'number' && Number.isFinite(copYaw)` 时检查视野锥（省略 / NaN / null 向后兼容不限制）；`inVisionCone` 对非有限 yaw 返回 true、非法坐标 false、零距离 true；`PoliceSystem.update` 目击循环必须传 `copYaw: c.yaw`；≤9 m（`CLOSE_ALWAYS`）无视锥与 LOS。测试想绕过视野锥做「背后目击」不可行，需面向玩家；`city410` 玩家放在 `cop.yaw` 正前方 12 m 仍通过，`city411` 额外验证正后方 12 m 不目击。
- 4.11 搜索绕圈：`searchOffset` 仅追捕车（`chooser && !spent`）在 `searching` 时生成，每 2.8 s 重算（半径 `clamp((wantedSearch?.radius || 18) * 0.35, 6, 14)`，2★ 半径 28 → 9.8 m；`index` 用倒序循环下标 i 均分 4 个角度）；chooser 仍以 `car.searchOffset || this._target` 为寻路目标，因此测试若直接设置 `car.chooser` 需保持该闭包；`_target` / `nearest` / `nearestPlayer` 不变，`city410` 的 `_target === lastSeen` 断言仍成立；`_spawn` 的 `farFromSeen` 阈值 80 m，`center` 用于 `pickPointNear` 与回调距离，非巡逻车仍要求生成点朝向 `_target`。
- 4.11 回旋镖手持：`HeldWeaponRig` 的 `HELD_WEAPON_IDS` 现在 6 项（顺序 fists / bat / crowbar / stunRod / slingshot / boomerang）；`normalizeHeldWeaponId('boomerang')` 返回 `'boomerang'`；`HeldWeapon_boomerang` 5 Mesh 共享 2 个圆角几何（木臂 / 条纹各一，握把独立）；`updatePose` 在 `punchP >= 0` 时对 boomerang 套用独立姿态分支（不再走 MELEE_SWING），`punchP = -1` 或隐藏 / fists 时 `_resetPose` 归位；`Pelican.setWeapon` 返回归一化 id。
- 4.11 每日连续打卡：`profile.dailyChallenge` 形状为 `{ date, streak, best }`（不再是 `{ date }`）；`normalizeDailyChallenge` 对无效日期全部归零，对有效日期缺省 streak=1 / best=1 且 `best >= streak`；`claimDaily` 成功返回 `{ ok, dayKey, siteId, bonusCoins, bonusXp, reason, streak, best }`，失败返回额外 `streak: 0, best: 0`；`dailyStatus` 返回形状未变（4.10 单测断言仍成立）；`dailyStreak` 断档或未来日期返回 `streak: 0` 但 `best` 保留；`Game._finishStuntChallenge` 在 claim 后通知 `dailyChallenge` 与 `dailyStreak`（值 = streak）；成就 `st_streak3 / st_streak7` 的 metric 为 `max`；`city47` 直接改 `g.economy.data.dailyChallenge.date = today` 仍可阻断今日领奖（date 匹配即 done，streak 字段不影响）。
- 4.11 雷达每日标记：`Game._frame` 每 2 帧组装 `daily` 字段（`dailyStatus` + `challengeById(dailyNow.siteId)`，坐标取 `cfg.spot`、颜色 `cfg.color`、`done`、`siteId`）；`Radar.draw` 仅在 `state.daily` 坐标有限且没有同站点（<2 m）进行中挑战标记时绘制；`city49` 雷达 spy 只检查 `wantedSearch`，不受影响。
- 4.11 WantedSystem：`Game.wanted = new WantedSystem(this)` 在构造器 `_lastHeatToastT = -9` 之后创建；`_addHeat / _resetWanted / _updateWanted` 为薄委托（测试若断言这些方法的源码需包含 `this.wanted.xxx`）；状态字段仍在 Game（`city49 / city410` 与 `PoliceSystem` 直接读写 `_disguiseT / _wantedEngaged / _policePressureT / _wantedMaxStars / _searchOutsideTold` 等不受影响）；`WantedSystem` 只导入 `canEscapeWanted / updateWantedSearchState / resetWantedSearchState`。
- 4.10 注意事项仍有效：回旋镖 `BOOMERANG` 14 常量、`_hitThugs / _hitPeds / _hitCars` Set、`tryAttack` 先判 `w.DEF.boomerang` 再判 `ranged`；`PoliceSystem.spotted = wanted && !hidden && !disguised && rawSpotted`；`PoliceSystem.nearestPlayer` 仅追捕车（`chooser && !spent`），`nearest` 为到 `_target`；`police._spawn(player, stars, patrol)` 签名不变；`stats.dailyChallenges` 与 `dailyChallenge` 在 `normalizeProfile` / `STAT_NUMERIC` 中。
- 4.9 注意事项仍有效：`wantedSearch` 参数 `{ x, z, radius } | null`；`profile.weaponUpgrades` 顶层稀疏对象；`weaponDef` + `resolveWeaponStats(id, economy.data.weaponUpgrades)` 为唯一武器入口；成就 `cmb_escape5star`（非 `cmb_escape5`）。
- 4.8 注意事项不变：`STUNT_CHALLENGE.id = 'beach'`；三站坐标 beach (294.8,180.4)/(291.5,182.8,π)、quay (293.8,-34.8)/(291,-36.2,0)、court (-93.4,15.8)/(-93.4,13.5,π/2)；`stuntRamps.group` Mesh 数 9；槽位名称键 `pelican_roundabout_slot_names_v1`；导出文件名 `pelican-city-ride-slot{slot}-{label}.json`；`three-vendor` 拆分。
- 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 在机器高负载下偶发；`city45.spec.js` 抽奖反馈断言接受世界飘字以容忍 toast 被挤出，night ferris 用例对计时敏感（4.10 首次全量曾偶发失败 1 次，独立 + 重复 3 次 + 全量复跑通过；4.11 全量结果见 §四）；`city46.spec.js` 真按键腾空转体与 GTA HUD 进入自行车瞬间极低概率偶发；`city47.spec.js` 套圈冻结 `ringToss.update` 停在中心，已计入 `fun_ring_perfect` +¥160 与 6 卡工具柜，沙滩 60 秒测试预置 `dailyChallenge.date`；`city48.spec.js` 弹弓站 6 m 外，5 件可购买武器全买齐才解锁 `cmb_all_weapons`；`city49.spec.js` 手动步进 `_updateWanted` 前先 `pauseRun()`，通缉用例同时设置 `police.spotted / nearestPlayer`；`city410.spec.js` 警察视线用例把玩家放在活动警车 `cop.yaw` 正前方 12 m 再瞬移到 (0, −90)；`city411.spec.js` 视野锥用例把玩家放警车正后方 12 m（`cop.yaw` 反向）且需保证 `cop` 沿路移动 > 0.18 s 后仍在 9 m 外；每日连续用例按本地日期动态计算 today / yesterday / 3 天前 key；`city48.spec.js` 弹弓首次命中只断言 hp 1 且 state 非 ko / dead（短 stagger 在高负载长帧下可能已恢复为 chase，4.11 首次全量 65/66 偶发后已放宽）；`bugfix43.spec.js` 坡道网格 9；烟花 e2e 需等待夜间；自适应信号测试需 `__sigIso`。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`。
2. **存档**：v4 单版本 + 追加字段 + 归一化；槽位 1 沿用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键；每槽 3 份轮换备份；`normalizeProfile` 是唯一导入净化入口（白名单字段、数值校验、旧 `stats.visited` → `stats.visits` 折叠、`bikes.upgrades` 稀疏清洗、`weapons` 经 `normalizeWeapons`、4.8 `stuntChallengeBests` 经 `normalizeStuntChallengeBests`、4.9 `weaponUpgrades` 经 `normalizeWeaponUpgrades`、4.10/4.11 `dailyChallenge { date, streak, best }` 经 `normalizeDailyChallenge`、`stats.dailyChallenges` 在 `STAT_NUMERIC`）；最高分已退役；槽位名称是本地 UI 元数据独立键。
3. **真源统一**：旅行里程 `records.*`；探索 `stats.visits`；自行车属性 `resolveBikeStats`；章节 `profile.chapters.completed`；玩家最大生命 `Game.maxHp()`；玩家伤害 `Game._damagePlayer`（`Health.js`）；武器数据 `weaponDef` + 强化 `resolveWeaponStats(id, economy.data.weaponUpgrades)`（`Game._currentWeapon()` 为唯一入口）；特技挑战配置 `challengeById(siteId)`；投射物 `Projectiles.js`；回旋镖 `Boomerang.js`；警察视线 / 视野锥 / 搜索点 `PoliceVision.js`；每日挑战与连续 `DailyChallenge.js`；通缉搜索 `WantedSearch.js`；通缉状态机 `WantedSystem.js`；HUD 状态 `HudState.js`；嘉年华乘坐更新 `RideSystem.js`。
4. **4.11 纯逻辑拆分**：`PoliceVision.js`（含 `inVisionCone / searchWanderPoint`）与 `DailyChallenge.js`（含 `dailyStreak`）无 THREE / DOM 依赖，Vitest 直测；`WantedSystem.js` 与 `RideSystem / WaypointSystem` 一样是「薄封装 Game」的系统类（依赖 Game 公共字段 / API，不复制状态）；`HeldWeapons.js` 只依赖 THREE，带单测（假手 Group）。
5. **通缉状态机**：`Game._updateWanted` 委托 `WantedSystem.update`；`PoliceSystem` 用 `PoliceVision.canSeePlayer(copYaw)` 产出 `spotted`，仅目击时刷新 `lastSeen`，未目击时目标改为 `lastSeen`、`searching` 并以旋转搜索点绕圈；普通 / 伪装 / 隐藏三条路径保持 4.0 以来手感。
6. **HUD 推送**：`Game` 每帧 `this.hud.update(buildHudState(this))`（4.9 起）；武器切换用 `HUD.setWeapon(def, { canCycle })` 主动推送；`HUD.hideRingToss / hideChallenge` 处理不走 `HUD.update` 的 `RideSystem.update` 取消路径。
7. **健康模型（4.6）**：100 HP 基线、无自动回血、护盾 40 点吸收池、1.8 s 无敌帧、Second Wind 1 HP + 3.2 s 无敌（60 s 冷却）；HP / 护盾不入档。
8. **模块边界**：纯数据 / 纯逻辑（`BikeTypes / Chapters / Stunts / Health / Weapons / Boomerang / StuntChallenge / RingToss / Projectiles / WantedSearch / PoliceVision / DailyChallenge / HudState / saveData / SpikeStrips 纯函数 / Fireworks 调度`）可 Vitest 直测；角色视觉（`Pelican / PelicanAnimation / HeldWeapons`）只依赖 THREE；场景系统（`Carnival / Fireworks / WaypointSystem`）通过 `Game` 编排。
9. **灯光 / 性能预算**：场景常驻 4 盏 PointLight；行人 8 m 分桶 + 4 m 空间网格；烟花环形粒子池 ≤500；石子池 8 球体；抛圈池 3 Torus；回旋镖池 2 个 V 形 Group；`_updateShots / _updateBoomerangs / _updateRingFx` 空列表零开销；LOS 采样只在通缉且存在活动警车时执行；视野锥为 O(1) 点积；搜索点每 2.8 s 重算；雷达 `daily` 每 2 帧组装一次。
10. **构建拆分**：Vite 8 `rolldownOptions.output.codeSplitting.groups` 将 Three.js 拆为 `three-vendor` 长缓存包（app 882.73 kB / gzip 293.42 kB + vendor 686.92 kB / gzip 193.04 kB）。
11. **Agent Team 流程**：互不重叠文件所有权 + 禁用 build/e2e + 主会话跨模块接线 / 审查 / 补测试 / 文档部署；4.10 的 3 名 DeepSeek-Flash 子代理成功并行交付；4.9 与 4.11 均遇 Token Plan 429 由主会话兜底（4.11 全部 4 名子代理在首次请求即 429，未产出文件），后续如再遇 429 直接主会话实现。
12. **测试策略**：纯逻辑 Vitest；真实交互 / UI / 布局 / 下载 Playwright（`city411.spec.js` 守护 4.11）；压力与依赖分析写入 `tests/tools/*.json`。

## 八、模块速查（4.11 更新 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/WantedSystem.js` | **4.11 新增**：`class WantedSystem { addHeat(amount,label); reset(); update(dt) }`（原 `Game._addHeat / _resetWanted / _updateWanted`；状态字段仍在 Game） |
| `src/game/PoliceVision.js` | 4.10/4.11：`POLICE_VISION { CLOSE_ALWAYS, LOS_STEP, LOS_RADIUS, FOV_COS } / hasLineOfSight / inVisionCone / canSeePlayer / searchWanderPoint` |
| `src/game/PoliceSystem.js` | 4.11 `spotted / nearestPlayer / searching` + `searchOffset / searchT` 绕圈搜索、`copYaw` 视野锥、`_spawn` 远距中心 `lastSeen`；4.10 仅目击刷新 `lastSeen`、警笛用 `nearestPlayer` |
| `src/game/DailyChallenge.js` | 4.10/4.11：`DAILY_CHALLENGE / localDayKey / dailySiteForDay / isDailySite / dailyStatus / dailyStreak / claimDaily`（streak / best） |
| `src/characters/HeldWeapons.js` | 4.8/4.11：5 件手持道具（bat / crowbar / stunRod / slingshot / boomerang）+ 挥击 / 投掷姿态、显隐绑定 |
| `src/game/Game.js` | 总控（4168 行）：4.11 构造 `wanted = new WantedSystem(this)` 并委托 `_addHeat / _resetWanted / _updateWanted`、每日连续 toast / `dailyStreak` 通知、雷达 `daily` 状态；4.10 回旋镖池 / 视线集成 / 每日奖励 / `rides.update`；4.9 搜捕圈 / 强化解析 / `buildHudState` |
| `src/game/Weapons.js` | 4.7–4.10：6 件武器（fists / bat / slingshot / crowbar / boomerang / stunRod）+ `WEAPON_UPGRADES`（5 件可强化）+ `resolveWeaponStats` |
| `src/game/saveData.js` | v4 归一化：4.11 `dailyChallenge { date, streak, best }`（`normalizeDailyChallenge`）；4.10 `stats.dailyChallenges`；4.9 `weaponUpgrades`；4.8 `stuntChallengeBests / shieldAbsorbed`；4.7 `weapons` |
| `src/game/Achievements.js` | **101 项成就** · 11 分类（4.11 新增 `st_streak3 / st_streak7`，metric max） |
| `src/ui/GameMenus.js` | 4.11 章节面板 `.pf-stunt-streak` 连续天数；4.10 `#pf-stunt-board` 每日卡片 + 三站最佳；6 卡武器柜 / 强化 / 槽位改名 |
| `src/ui/Radar.js` | 4.11 `daily` 每日站点脉冲标记；4.9 通缉搜捕圈；既有地图 / 标记 |
| `src/ui/HUD.js` | `ATTACK_LABELS`（含 `boomerang: '掷镖'`、`slingshot: '弹射'`）；`setWeapon / setAttackOverride / hideRingToss / hideChallenge` |
| `src/game/Boomerang.js` / `RideSystem.js` / `HudState.js` / `WantedSearch.js` | 纯逻辑 / 薄封装系统模块（4.9–4.10） |
| `src/audio/AudioManager.js` / `src/ui/icons.js` | `sfxBoomerang('throw'|'hit'|'catch')`、`boomerang` 图标；既有全部合成音效 / 图标 |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 418 单元（31 文件）+ 66 端到端（14 文件）+ 依赖分析（96 模块 / 285 边 / 0 循环）+ 压力测试 |
