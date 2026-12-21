# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.10.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-21

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（29 文件 399 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/：app chunk + three-vendor chunk + CSS）
pnpm test:e2e                # 自动 build + preview + Playwright（13 文件 62 用例，约 9 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md` ~ `docs/TODO-4.10.md`、`docs/AUDIT-4.0.md`（含 4.1–4.10 增补）、`docs/screenshots/visual-*.jpg`。
- **用户偏好**：子代理 / 模型只使用 **DeepSeek-Flash**（当前默认会话模型），不要调用其他模型；可开启 Agent Team 模式，spawn 子代理时不指定 `model` 即继承主会话 DeepSeek-Flash（用 `general-purpose`）；**遇到选择默认选推荐方案（yes），不要反复询问**。
- **Agent Team 记录**：4.10 的 3 名子代理（weapons-410-dev / police-vision-dev / daily-challenge-dev）正常完成，无 429；4.9 曾遇 Token Plan 429 由主会话兜底。若再遇 429，直接主会话实现即可，不要重试或换模型。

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
| 4.10 | 回旋镖武器、警察视线搜捕、每日特技挑战与 RideSystem 拆分 | **回旋镖**（第 6 件武器 ¥520，去程直飞 + 自动回旋 + 沿途多目标命中 + 3 级强化，`Boomerang.js`）；**警察视线遮挡与搜捕**（`PoliceVision.js` 建筑阻挡目击、仅目击时刷新 `lastSeen`、未目击时搜索最后目击点、`spotted / nearestPlayer`）；**每日特技挑战与三站最佳榜**（`DailyChallenge.js` + `#pf-stunt-board` + 每日 +¥120 / +60 EXP）；**`RideSystem.js`** 抽离；成就 99 项 |

## 三、已完成任务（截至 4.10）

- [x] 4.0 ~ 4.9 全部内容（见 `docs/TODO-4.0.md` ~ `TODO-4.9.md`）。
- [x] 4.10 全部内容（详见 `docs/TODO-4.10.md`、`docs/AUDIT-4.0.md` 4.10 增补）：
  - 回旋镖：新增纯模块 `src/game/Boomerang.js`（`BOOMERANG`：DEFAULT_SPEED 17 / DEFAULT_RETURN_SPEED 19 / DEFAULT_RANGE 16 / DEFAULT_DAMAGE 2 / DEFAULT_KNOCK 3.5 / DEFAULT_STUN 0.6 / CATCH_RADIUS 1.1 / HIT_RADIUS_THUG 1.0 / HIT_RADIUS_PED 0.9 / HIT_RADIUS_CAR 1.2 / MAX_FLIGHT_TIME 4.5 / MAX_STEP_DT 0.05 / ARC_HEIGHT 0.55 / MAX_ACTIVE 2；`throwBoomerang / stepBoomerang / boomerangHits / trimBoomerangs`）；`Weapons.js` `boomerang`（¥520，0.90 s，16 m，击退 3.5，麻痹 0.6，`ranged / boomerang / projectileSpeed 17 / returnSpeed 19`）、`WEAPON_ORDER` 6 项、强化 `boomerang`（cooldown −0.08 / range +2 / projectileSpeed +2 / returnSpeed +2 / stun +0.1）、`WEAPON_UPGRADABLE_ORDER` 5 项；`Game.js` 2 个池化 V 形双叶网格（`_acquireBoomerangMesh / _releaseBoomerangMesh / _endBoomerang / _clearBoomerangs / _fireBoomerang / _updateBoomerangs`），一次投掷用 `_hitThugs / _hitPeds / _hitCars` Set 确保同一目标只命中一次且可连续命中多个；混混 `Thugs.hitByPlayer` + `punchHit / koBoomerang / ko` + `weaponKos` + 12 EXP + 0.6 通缉热；行人惊散 +1 通缉；车辆「咚！」+0.5 通缉（3 s 冷却）；`startRun / _enterMenu / _enterInterior / _enterCar` 清理；`icons.js` `boomerang`、`AudioManager.sfxBoomerang('throw'|'hit'|'catch')`、`HUD.ATTACK_LABELS.boomerang = '掷镖'`；工具柜 6 卡。
  - 警察视线与搜捕：新增纯模块 `src/game/PoliceVision.js`（`POLICE_VISION`：CLOSE_ALWAYS 9 / LOS_STEP 1.5 / LOS_RADIUS 0.28；`hasLineOfSight` 采样 `isCityWalkable(x, z, 0.28)`；`canSeePlayer` hidden / disguised false、≤9 m 必见、否则 ≤ 26 + 2.5×星级 且 LOS 通）；`WantedSearch.updateWantedSearchState` 新增可选 `canSee` 覆盖；`PoliceSystem` 新增 `spotted / nearestPlayer / _wasWanted`：仅目击时刷新 `lastSeen`，未目击 / 躲藏 / 伪装时 `_target = lastSeen`、`searching = wanted && (hidden || !spotted)`、搜索速度 ×0.58 + 路口随机抖动、新通缉段未目击时 `lastSeen = player`、`nearestPlayer` 为活动追捕车到玩家最小距离（`nearest` 保持到 `_target`）、警笛用 `nearestPlayer`；`Game._updateWanted` 传 `canSee: police.spotted` 与 `nearest: nearestPlayer`；`_addHeat` 新通缉段复位 `lastSeen / _wasWanted / spotted`；`_emotionNow` 用 `nearestPlayer`。
  - 每日挑战：新增纯模块 `src/game/DailyChallenge.js`（`DAILY_CHALLENGE` SITES `['beach','quay','court']` / BONUS_COINS 120 / BONUS_XP 60、`localDayKey`、`dailySiteForDay`（UTC 日号 mod 3）、`isDailySite`、`dailyStatus`、`claimDaily`）；`saveData.js` 默认 `dailyChallenge: { date: '' }`、`normalizeDailyChallenge` 严格 YYYY-MM-DD、`stats.dailyChallenges`；`Game._finishStuntChallenge` 当日站点首次完成额外 +¥120 +60 EXP、`stats.dailyChallenges += 1`、通知 `dailyChallenge`、toast 追加「每日挑战 +¥120 / +60 EXP」；`GameMenus._profileChaptersHtml` 在 7 张 `.pf-chapter` 后追加独立 `#pf-stunt-board`（`.pf-stunt-daily[data-daily-site/date/done]` + 三站最佳 + 累计次数）。
  - RideSystem：新增 `src/game/RideSystem.js`（`class RideSystem { get active(); update(dt) }`，69 行）承接原 `Game._updateRide`；`Game` 构造 `this.rides = new RideSystem(this)`，`_updatePlaying` 的 `p.ride` 分支调用 `this.rides.update(dt)`。
  - 成就 / 文案：成就 95 → **99 项**（`cmb_boom1`「回旋镖初体验」、`cmb_boom10`「回旋镖达人」、`st_daily1`「每日挑战」、`st_daily7`「七日连胜」；`cmb_all_weapons` 目标 5；分类 战斗 21 / 特技 11 / 休闲 10 / 剧情 3）；`GameMenus` 回旋镖配色；帮助弹窗 / README / FAQ 更新回旋镖、警察视线搜捕、每日挑战与三站榜、掷镖。
- [x] 自动化测试：Vitest **29 文件 399 用例** + Playwright **13 文件 62 用例** + 依赖分析（95 模块 / 283 边 / 0 循环）+ 压力测试；4.10 新增 `tests/unit/{boomerang,policeVision,dailyChallenge}.test.js` 与 `tests/e2e/city410.spec.js`（4），更新 `weapons / weaponUpgrades / wantedSearch / saveData / achievements / stunts` 单测与 `city47 / city48 / city49` e2e。
- [x] 文档：`docs/TODO-4.10.md`（COMPLETED）、`docs/AUDIT-4.0.md` 4.10 增补、README 4.10（含 3 张 4.10 截图）、本文件、`package.json` 4.10.0、`index.html` meta、`docs/screenshots/visual-{boomerang,daily-challenge,weapon-locker-410}.jpg`。

## 四、正在进行任务

- 无进行中的半成品代码。4.10 已验证：
  - `pnpm test`：29 文件 **399/399** 通过；`pnpm test:audit`：95 模块 / 283 边 / **0 循环依赖 / 0 缺失导入**；`pnpm exec playwright test`：13 文件 **62/62** 通过（全量复跑；首次全量 61/62，仅 `city45.spec.js` 夜间摩天轮烟花测试因计时波动失败 1 次，独立 / 重复 3 次与全量复跑均通过）。
  - `pnpm build` 通过：app JS `index-CZnUtcG9.js` 877.68 kB / gzip 291.97 kB、`three-vendor-BUQ2vwif.js` 686.92 kB / gzip 193.04 kB、CSS `index-BL9gR8tc.css` 118.67 kB / gzip 23.64 kB、HTML 36.21 kB / gzip 10.80 kB；子路径构建（`GITHUB_ACTIONS=true GITHUB_REPOSITORY=violet-evergarden/game_3d`）通过，资源前缀 `/game_3d/assets/`，无 1500 kB 体积警告。
  - 压力复测（最终构建，headless Chromium 1440×900，high 档，`ERRORS none`）：基线 31.1 FPS / 32.1 ms / p95 47.5 / 427 calls / 1.57 M 三角 / 行人 1.47 ms / `_updatePlaying` 1.13 ms（max 4.2）/ `sm.render` 27.61 ms；100 车 27.0 FPS；200 NPC 28.9 FPS；500 动态对象 Instanced 29.9 FPS（437 calls）；5 警车追捕 25.3 FPS；480 粒子 27.4 FPS；组合极端 39.1 FPS / `_updatePlaying` 1.74 ms；动态灯光 x6 28.6 / x12 28.5 FPS；完整表格见 `docs/AUDIT-4.0.md` 4.10 增补。
  - 浏览器探针 / `city410.spec.js` 4 用例：回旋镖商店 6 卡 / 强化 / 一掷双杀 / 接取回收 / 成就；警察视线实测 spotted → lost（`lastSeen` 冻结、`_target = lastSeen`、`searching = true`、`wantedSearch` 冻结、`nearestPlayer` 真实距离）；每日挑战领奖 / 同日重玩不发奖 / 章节面板榜单 `.pf-chapter` 仍 7；`RideSystem` 摩天轮乘坐与城市持续运转，全部无 console error / pageerror。
- 发布状态：4.10 随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 保障通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

### 4.11 候选（按价值排序）

1. **继续架构拆分 `Game.js`（4281 行）**：`HudState.js` / `RideSystem.js` 已抽离；下一步抽 `CarControlSystem`（车辆操控 + 碰撞 + 爆胎）或 `WantedSystem`（通缉 / 搜捕 / 脱身状态机，把 `_updateWanted / _addHeat / _resetWanted / _enterWanted` 收拢）或 `StuntChallengeSystem`（报名 / 计时 / 结算），附单测并保持 62 项 e2e 全绿。
2. **警察深化二期**：视野锥（警车朝向 < ±60° 才目击）、搜捕阶段警车在搜捕圈内绕行 / 下车搜查、目击者报警机制、5★ 特警 / 直升机聚光灯、钉刺带对 AI 车生效、通缉搜捕圈在 HUD 小雷达外的主雷达世界标记。
3. **战斗与武器扩展**：回旋镖手持模型与投掷动作、可拾取 / 回收前限制（如空手才可接）、更多投掷物（香蕉皮 / 烟雾弹 / 燃烧瓶）、武器第 4 级「觉醒」特效、近战连击 / 格挡、受伤屏幕边缘效果（可关）。
4. **每日 / 长期目标扩展**：每日挑战连续天数（streak）与周奖励、每日挑战专属 HUD 标记 / 地图图标、三站最佳榜的本地历史 / 分享、每周挑战轮换、竞速 / 职业每日任务。
5. **嘉年华二期**：幸运抽奖转盘动画与小游戏化、套圈移动靶 / 难度档位、节日限定烟花 / 摩天轮夜景拍照模式、乘坐时允许拾取 / 与事件互动。
6. **体验与性能**：低配设备画质建议（非 toast 干扰式）、首次进入车辆几何分帧 GPU 预上传、槽位颜色 / 图标、行人 `_placeItem` 实例合并 / LOD、`SpawnSystem` 对象池、HUD 状态对象复用、LOS 采样按帧分片 / 隔帧缓存。

**4.10 简化项（非阻塞）**
- 回旋镖无手持模型（`HeldWeapons.js` 仍只有 4 件，`normalizeHeldWeaponId('boomerang')` 回退 `'fists'`，步行持镖手部为空）；命中为 2D 扫掠判定（不检测建筑遮挡）；回程只追踪玩家当前位置（目标无效退回出手点），无碰撞；最多同时 2 个在飞。
- 警察视线只用于「是否目击 → 刷新 / 冻结最后目击点」，不阻挡子弹 / 投掷物，没有视野锥（360° LOS）；≤9 m 恒可见不采样 LOS；每帧对每辆活动警车做一次 LOS 采样（1.5 m 步长）；未目击时警车只在去往 `lastSeen` 的寻路上略微减速 + 随机抖动，并没有专门的搜索绕圈状态机。
- 每日挑战站点判定用本地日期，但站点轮换按日期字符串的 UTC 日号 mod 3；每日奖励只在完成结算时发放，无补签；`st_daily7` 统计累计完成次数而非连续天数；每日卡片只显示在章节面板，不显示在主 HUD / 雷达。
- `RideSystem.js` 只迁移 `_updateRide` 主体（69 行），乘坐的进入 / 退出仍由 `Carnival` 与 `Game` 交互入口处理；`Game.js` 仍 4281 行。

**4.9 简化项**
- 通缉搜捕圈的「目击」在 4.10 已升级为 LOS 遮挡 + 未目击搜索 `lastSeen`；搜捕圈不可见时仍只给雷达边缘菱形方向标记。
- 武器强化只强化数值（无外观变化 / 满级特效 / 重置退款）；5 件可购买武器共用同一价格曲线；强化等级不增加新动作或弹药系统。
- 3D 抛圈仅视觉飞行（逻辑仍即时判定）；圆环为 3 个池化 Torus，最多同时飞 3 个；无物理碰撞。

**4.8 简化项**
- 弹弓投射物只做 2D 扫掠判定；石子为单一灰色球体；命中车辆不扣耐久；三处特技挑战共用同一计分公式；槽位名称仅存本机 localStorage。

**4.7 简化项**
- 近战武器只有数值 / 音效 / 粒子 / 图标差异（4.8 已补手持模型）；套圈为 UI 时机条判定（4.9 已补 3D 飞圈表现）；HP / 护盾 / 武器每局满状态开始，武器只持久化拥有 / 装备 / 强化。

**4.6 简化项**
- 无自动回血（GTA 3/4 式）；HP 不入档；除 Second Wind 外无其他濒死保护。

## 六、已知 Bug / 注意事项

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：几何一次性 GPU 上传；分帧预上传未实现。渲染提交仍是 headless 首要瓶颈（`sm.render` ~18–28 ms/帧），headless FPS 仅作相对比较。
- 启动预热 38 个车流原型增加约 0.3 s；场景常驻 4 盏点光（室内 2 + 事件 2，空闲强度 0）。
- 乘坐嘉年华时 `RideSystem.update`（原 `_updateRide`）仍跳过碰撞 / 拾取 / 通缉衰减，但 `traffic / spawn / events / police` 持续更新；警察徒步追捕与逮捕在 `player.ride` 时跳过。
- 4.10 回旋镖：`Game.boomerangs` 存活的投掷对象，每个带 `_hitThugs / _hitPeds / _hitCars`（Set）；`_endBoomerang` 标记 `active=false` 并释放 `userData.busy` 的池化 Group；`tryAttack` 在 `wDef.ranged` 之前先判断 `wDef.boomerang`（弹弓仍走 `_fireSlingshot`）；强化后的回旋镖 `_currentWeapon()` 返回 `cooldown 0.82 / range 18 / projectileSpeed 19 / returnSpeed 21 / stun 0.7`（Lv.1）等解析值供 `throwBoomerang` 的 `def` 使用（`resolveWeaponStats` 仅当基础 def 含 `returnSpeed` 时追加）；回旋镖命中行人的 `hitTest` 半径 1.05 m、车辆 1.2 m；回程击退方向为回程速度方向（指向玩家方向）。
- 4.10 警察视线：`PoliceSystem.spotted = wanted && !hidden && !disguised && rawSpotted`，`rawSpotted` 只统计 `active && !spent` 且有 `chooser` 的警车（测试中若要直接造目击，可把活动警车放在玩家正前方并按 `cop.yaw` 放玩家 12 m，或像 `city49` 一样手动设 `police.spotted / nearestPlayer`）；`police.nearestPlayer` 仅统计「追捕中」警车到玩家距离，`police.nearest` 仍为到 `_target` 的距离；`Game._updateWanted` 传入 `canSee` 后 `wantedSearch` 的目击由 LOS 决定；`Game._addHeat` 在 `prevStars === 0` 时初始化 `police.lastSeen = player` 并清 `spotted / _wasWanted`；`_updateWanted` 首次进入未目击时 `lastSeen` 可能停留在新通缉段的初始玩家位置（不会跳到 0,0）。
- 4.10 每日挑战：`DailyChallenge.dailySiteForDay(dayKey)` 用 `Math.floor(Date.UTC(y, m-1, d) / 86400000) % 3` → beach / quay / court；测试中若对固定金币数做断言，需把 `g.economy.data.dailyChallenge.date` 预置为今天（`city47.spec.js` 沙滩 60 秒测试已这样做）；`#pf-stunt-board` 是 `.pf-chapter` 之外的独立区块，修改章节面板时不要让它破坏 `.pf-chapter` 数为 7 的断言；`dailyStatus(profile, dayKey)` 返回 `{ dayKey, siteId, done, bonusCoins, bonusXp }`，`claimDaily` 返回 `{ ok, bonusCoins, bonusXp }`；`stats.dailyChallenges` 已加入 `defaultStats` 与 `STAT_NUMERIC`。
- 4.10 RideSystem：`Game.rides = new RideSystem(this)`；`_updatePlaying` 中 `p.ride` 分支调用 `this.rides.update(dt)` 然后 `return`；`RideSystem.active` 为 `Boolean(player.ride)`；`city45.spec.js` 的「lucky draw stall…」用例依赖乘坐期间 `traffic.time` / 车辆位移在 1.3 s 内推进，全量套件在主机高负载下曾偶发失败 1 次（独立 / 重复 3 次均通过），若再次失败优先检查机器负载或适当延长等待，不要削弱断言。
- 4.9 注意事项仍有效：`wantedSearch` 参数 `{ x, z, radius } | null`；`profile.weaponUpgrades` 顶层稀疏对象；`HeldWeapons` 只认 `['fists','bat','crowbar','stunRod','slingshot']`；`weaponDef` + `resolveWeaponStats(id, economy.data.weaponUpgrades)` 为唯一武器入口；成就 `cmb_escape5star`（非 `cmb_escape5`）。
- 4.8 注意事项不变：`STUNT_CHALLENGE.id = 'beach'`（旧 `beach_stunt` 自动回退）；三站坐标 beach (294.8,180.4)/(291.5,182.8,π)、quay (293.8,-34.8)/(291,-36.2,0)、court (-93.4,15.8)/(-93.4,13.5,π/2)；`stuntRamps.group` Mesh 数 9；槽位名称键 `pelican_roundabout_slot_names_v1`；导出文件名 `pelican-city-ride-slot{slot}-{label}.json`；`three-vendor` 拆分；Vite 8 `rolldownOptions.output.codeSplitting.groups`。
- 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 在机器高负载下偶发；`city45.spec.js` 抽奖反馈断言接受世界飘字以容忍 toast 被挤出，night ferris 用例对计时敏感（见上）；`city46.spec.js` 真按键腾空转体与 GTA HUD 进入自行车瞬间极低概率偶发（历史记录，独立 / 重复均通过）；`city47.spec.js` 套圈冻结 `ringToss.update` 停在中心，已计入 `fun_ring_perfect` +¥160 与 6 卡工具柜，沙滩 60 秒测试预置 `dailyChallenge.date`；`city48.spec.js` 弹弓站 6 m 外，5 件可购买武器全买齐才解锁 `cmb_all_weapons`；`city49.spec.js` 手动步进 `_updateWanted` 前先 `pauseRun()`，通缉用例同时设置 `police.spotted / nearestPlayer`；`city410.spec.js` 警察视线用例把玩家放在活动警车 `cop.yaw` 正前方 12 m 再瞬移到 (0, −90)；`bugfix43.spec.js` 坡道网格 9；烟花 e2e 需等待夜间；自适应信号测试需 `__sigIso`。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`。
2. **存档**：v4 单版本 + 追加字段 + 归一化；槽位 1 沿用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键；每槽 3 份轮换备份；`normalizeProfile` 是唯一导入净化入口（白名单字段、数值校验、旧 `stats.visited` → `stats.visits` 折叠、`bikes.upgrades` 稀疏清洗、`weapons` 经 `normalizeWeapons`、4.8 `stuntChallengeBests` 经 `normalizeStuntChallengeBests`、4.9 `weaponUpgrades` 经 `normalizeWeaponUpgrades`、4.10 `dailyChallenge` 经 `normalizeDailyChallenge`、`stats.dailyChallenges` 在 `STAT_NUMERIC`）；最高分已退役；槽位名称是本地 UI 元数据独立键。
3. **真源统一**：旅行里程 `records.*`；探索 `stats.visits`；自行车属性 `resolveBikeStats`；章节 `profile.chapters.completed`；玩家最大生命 `Game.maxHp()`；玩家伤害 `Game._damagePlayer`（`Health.js`）；武器数据 `weaponDef` + 强化 `resolveWeaponStats(id, economy.data.weaponUpgrades)`（`Game._currentWeapon()` 为唯一入口）；特技挑战配置 `challengeById(siteId)`；投射物 `Projectiles.js`；回旋镖 `Boomerang.js`；警察视线 `PoliceVision.js`；每日挑战 `DailyChallenge.js`；通缉搜索 `WantedSearch.js`；HUD 状态 `HudState.js`；嘉年华乘坐更新 `RideSystem.js`。
4. **4.10 纯逻辑拆分**：`Boomerang.js / PoliceVision.js / DailyChallenge.js` 无 THREE / DOM 依赖（`PoliceVision.js` 依赖 `isCityWalkable` 纯函数），Vitest 直测；`RideSystem.js` 与 `WaypointSystem.js` 一样是「薄封装 Game」的系统类（依赖 Game 公共 API，不复制状态）；`Game` 负责流程编排与池化网格。
5. **通缉状态机**：`Game._updateWanted` 管冷却计时与 `wantedSearch` 推进，状态转移委托 `canEscapeWanted`；`PoliceSystem` 用 `PoliceVision.canSeePlayer` 产出 `spotted`，仅目击时刷新 `lastSeen`，未目击时目标改为 `lastSeen` 并标记 `searching`；普通 / 伪装 / 隐藏三条路径保持 4.0 以来手感。
6. **HUD 推送**：`Game` 每帧 `this.hud.update(buildHudState(this))`（4.9 起）；武器切换用 `HUD.setWeapon(def, { canCycle })` 主动推送；`HUD.hideRingToss / hideChallenge` 处理不走 `HUD.update` 的 `RideSystem.update` 取消路径。
7. **健康模型（4.6）**：100 HP 基线、无自动回血、护盾 40 点吸收池、1.8 s 无敌帧、Second Wind 1 HP + 3.2 s 无敌（60 s 冷却）；HP / 护盾不入档。
8. **模块边界**：纯数据 / 纯逻辑（`BikeTypes / Chapters / Stunts / Health / Weapons / Boomerang / StuntChallenge / RingToss / Projectiles / WantedSearch / PoliceVision / DailyChallenge / HudState / saveData / SpikeStrips 纯函数 / Fireworks 调度`）可 Vitest 直测；角色视觉（`Pelican / PelicanAnimation / HeldWeapons`）只依赖 THREE；场景系统（`Carnival / Fireworks / WaypointSystem`）通过 `Game` 编排。
9. **灯光 / 性能预算**：场景常驻 4 盏 PointLight；行人 8 m 分桶 + 4 m 空间网格；烟花环形粒子池 ≤500；石子池 8 球体；抛圈池 3 Torus；回旋镖池 2 个 V 形 Group；`_updateShots / _updateBoomerangs / _updateRingFx` 空列表零开销；LOS 采样只在通缉且存在活动警车时执行。
10. **构建拆分**：Vite 8 `rolldownOptions.output.codeSplitting.groups` 将 Three.js 拆为 `three-vendor` 长缓存包（app 877.68 kB / gzip 291.97 kB + vendor 686.92 kB / gzip 193.04 kB）。
11. **Agent Team 流程**：互不重叠文件所有权 + 禁用 build/e2e + 主会话跨模块接线 / 审查 / 补测试 / 文档部署；4.10 的 3 名 DeepSeek-Flash 子代理成功并行交付；4.9 曾遇 429 由主会话兜底，后续如再遇 429 直接主会话实现。
12. **测试策略**：纯逻辑 Vitest；真实交互 / UI / 布局 / 下载 Playwright（`city410.spec.js` 守护 4.10）；压力与依赖分析写入 `tests/tools/*.json`。

## 八、模块速查（4.10 更新 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/Boomerang.js` | **4.10 新增**：`BOOMERANG / throwBoomerang / stepBoomerang / boomerangHits / trimBoomerangs`（去程直飞 + 弧线、回旋追踪、接取 / 超时、扫掠命中） |
| `src/game/PoliceVision.js` | **4.10 新增**：`POLICE_VISION / hasLineOfSight / canSeePlayer`（城市步行碰撞采样 LOS + 星级目击范围 + 近距必见） |
| `src/game/DailyChallenge.js` | **4.10 新增**：`DAILY_CHALLENGE / localDayKey / dailySiteForDay / isDailySite / dailyStatus / claimDaily` |
| `src/game/RideSystem.js` | **4.10 新增**：`class RideSystem { get active(); update(dt) }`（原 `Game._updateRide`） |
| `src/game/Weapons.js` | 4.7–4.10：6 件武器（fists / bat / slingshot / crowbar / boomerang / stunRod）+ `WEAPON_UPGRADES`（5 件可强化）+ `normalizeWeaponUpgrades / weaponUpgradeLevel / weaponUpgradeCost / resolveWeaponStats` |
| `src/game/Game.js` | 总控（4281 行）：4.10 `boomerangs` 池 / `_fireBoomerang / _updateBoomerangs / _clearBoomerangs`、`_updateWanted` 视线与 `nearestPlayer` 集成、`_addHeat` 初始化 `lastSeen`、`_finishStuntChallenge` 每日奖励、`this.rides.update(dt)`；4.9 `_updateWanted` 搜捕圈、`_currentWeapon` 强化解析、`upgradeWeapon`、`buildHudState` |
| `src/game/PoliceSystem.js` | 4.10 `spotted / nearestPlayer / _wasWanted / searching`：仅目击刷新 `lastSeen`、未目击追 `lastSeen` 并减速抖动搜索、警笛用 `nearestPlayer` |
| `src/game/WantedSearch.js` | 4.9 搜捕圈纯逻辑 + 4.10 可选 `canSee` 覆盖（`WANTED_SEARCH / searchRadiusForStars / sightRangeForStars / createWantedSearchState / resetWantedSearchState / updateWantedSearchState / canEscapeWanted`） |
| `src/game/saveData.js` | v4 归一化：4.10 `dailyChallenge: { date }`（`normalizeDailyChallenge`）与 `stats.dailyChallenges`；4.9 `weaponUpgrades`；4.8 `stuntChallengeBests / shieldAbsorbed`；4.7 `weapons` + 统计 |
| `src/game/Achievements.js` | **99 项成就** · 11 分类（4.10 新增 `cmb_boom1 / cmb_boom10 / st_daily1 / st_daily7`；`cmb_all_weapons` 目标 5） |
| `src/ui/GameMenus.js` | 4.10 6 卡武器柜（含回旋镖配色）+ 章节面板 `#pf-stunt-board`（每日卡片 + 三站最佳 + 累计次数）；4.9 强化 UI；存档槽位改名；7 标签档案 |
| `src/ui/HUD.js` | `ATTACK_LABELS`（含 `boomerang: '掷镖'`、`slingshot: '弹射'`）；`setWeapon / setAttackOverride / hideRingToss / hideChallenge`；挑战追踪器 / 套圈时机条 |
| `src/ui/Radar.js` | 圆形小地图：街区 / 外围 / 任务目标 / 纪念币 / 室内提示 / 警车 / 混混 / 4.9 通缉搜捕圈 |
| `src/scene/Carnival.js` / `src/game/HudState.js` | 4.9 3D 抛圈池 + `ringFlightPose` / `HudState.js` 纯 HUD 状态构建器 |
| `src/audio/AudioManager.js` / `src/ui/icons.js` | 4.10 `sfxBoomerang('throw'|'hit'|'catch')` 与 `boomerang` 图标；既有全部合成音效 / 图标 |
| `vite.config.js` | 4.8 `codeSplitting.groups` 拆分 `three-vendor` |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 399 单元（29 文件）+ 62 端到端（13 文件）+ 依赖分析（95 模块 / 283 边 / 0 循环）+ 压力测试 |
