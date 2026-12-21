# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.9.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-21

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（26 文件 331 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/：app chunk + three-vendor chunk + CSS）
pnpm test:e2e                # 自动 build + preview + Playwright（12 文件 58 用例，约 8.5 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md` ~ `docs/TODO-4.9.md`、`docs/AUDIT-4.0.md`（含 4.1–4.9 增补）、`docs/screenshots/visual-*.jpg`。
- **用户偏好**：子代理 / 模型只使用 **DeepSeek-Flash**（当前默认会话模型），不要调用其他模型；可开启 Agent Team 模式，spawn 子代理时不指定 `model` 即继承主会话 DeepSeek-Flash（用 `general-purpose`）；**遇到选择默认选推荐方案（yes），不要反复询问**。
- **注意（4.9）**：本轮子代理账号触发 Token Plan 429 额度上限，3 个子代理仅完成读文件与少量初稿后失败；主会话直接接管完成全部 4.9 工作。若下一轮子代理仍 429，直接由主会话实现即可，不要反复重试或换模型。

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
| 4.9 | 通缉搜捕圈、武器强化、3D 抛圈与 HudState 抽离 | **通缉搜捕圈**（`WantedSearch.js`：目击 / 最后目击点 / 半径与目击范围 / 逃脱判定；雷达红蓝脉冲圆环 + 边缘菱形；首次出圈提示；五星逃脱成就）；**武器强化**（4 件可购买武器 × 3 级，¥140 / 260 / 420，冷却 / 击退 / 射程 / 麻痹 / 石子速度，工具柜进度点与实时数值，存档 `weaponUpgrades`）；**套圈 3D 抛圈飞行**（池化圆环抛物线 / 落柱发光 / 脱靶落地）；**`HudState.js`** 纯 HUD 状态构建器；成就 95 项 |

## 三、已完成任务（截至 4.9）

- [x] 4.0 ~ 4.8 全部内容（见 `docs/TODO-4.0.md` ~ `TODO-4.8.md`）。
- [x] 4.9 全部内容（详见 `docs/TODO-4.9.md`、`docs/AUDIT-4.0.md` 4.9 增补）：
  - 通缉搜捕圈：新增纯模块 `src/game/WantedSearch.js`（`WANTED_SEARCH / searchRadiusForStars / sightRangeForStars / createWantedSearchState / resetWantedSearchState / updateWantedSearchState / canEscapeWanted`；半径 16 + 6×星 → 22/28/34/40/46，目击 26 + 2.5×星 → 28.5–38.5）；`Game._updateWanted` 每帧推进搜索状态，未目击 / 躲藏 / 伪装时冻结圆心、累加 `searchT`；普通状态需 `calm > 7 && nearest > 16 && outside`，伪装 `calm > 4 && nearest > 12`（不要求圈外），隐藏走既有 0.2/s 降温；首次出圈 toast「已离开搜捕圈」；`_wantedMaxStars ≥ 5` 脱身通知 `escaped5`；`_resetWanted` 重置；`Radar.js` 红蓝双虚线脉冲环 + 半透明填充 + 圆心出界边缘菱形标记；`_frame` 传入 `wantedSearch`。
  - 武器强化：`Weapons.js` 新增 `WEAPON_UPGRADE_MAX = 3`、`WEAPON_UPGRADE_COSTS = [140, 260, 420]`、`WEAPON_UPGRADES`（bat：cooldown −0.04/knock +1.2；slingshot：cooldown −0.05/projectileSpeed +3/range +2/stun +0.05；crowbar：cooldown −0.05/knock +1.5；stunRod：cooldown −0.03/stun +0.4/knock +0.4）、`normalizeWeaponUpgrades / weaponUpgradeLevel / weaponUpgradeCost / resolveWeaponStats`；`saveData.js` 顶层 `weaponUpgrades` 稀疏对象（默认 `{}`，`normalizeProfile` 净化）；`Economy` 新增 `weaponUpgradeLevel / weaponUpgradeCost / upgradeWeapon`；`Game._currentWeapon()` 用 `resolveWeaponStats`（升级数值作用于近战与弹弓投射物）、`_syncWeaponHud` 副标题追加 `· 强化 Lv.N`、`upgradeWeapon(id)` 通知 `weaponUpgrade`；`GameMenus.openWeapons` 已拥有武器卡显示「强化 N/3」进度点 / 每级收益 / 强化按钮（满级「已满级」/ 买不起 `.off`）并实时刷新；成就 `cmb_wpn_up1 / cmb_wpn_up9`。
  - 3D 抛圈：`Carnival.js` 新增 `RING_FLIGHT`（DURATION 0.45 / SETTLE 0.45 / ARC 1.6 / MAX 3 / PEG_XS / PEG_Y 1.45 / STALL_Z 236.08 / MISS_Z 234.9 / LAND_Y 0.22 本地坐标）、`ringFlightPose / ringFlightTarget`、池化 3 个 Torus 圆环、`throwRingFx / _updateRingFx / clearRingFx`；`Carnival.update` 推进；`Game._throwRing` 按圈序号调用，`startRun / _enterMenu / _enterInterior` 清理。
  - HudState：新增纯模块 `src/game/HudState.js`（`buildHudState(game)` 完整复刻 HUD state）；`Game._updatePlaying` 改为 `this.hud.update(buildHudState(this))` 并清理未使用导入。
  - 成就 / 文案：成就 92 → **95 项**（`cmb_wpn_up1`「武器强化」、`cmb_wpn_up9`「神兵利器」、`cmb_escape5star`「五星逃脱」——id 避开既有 `cmb_escape5` 逃脱大师）；帮助弹窗 / README / FAQ 更新武器强化、搜捕圈、3D 抛圈与五星逃脱。
- [x] 自动化测试：Vitest **26 文件 331 用例** + Playwright **12 文件 58 用例** + 依赖分析（91 模块 / 275 边 / 0 循环）+ 压力测试；4.9 新增 `tests/unit/{weaponUpgrades,wantedSearch,ringFlight,hudState}.test.js` 与 `tests/e2e/city49.spec.js`（4），更新 `saveData / economy / achievements / stunts` 单测。
- [x] 文档：`docs/TODO-4.9.md`（COMPLETED）、`docs/AUDIT-4.0.md` 4.9 增补、README 4.9（含 3 张 4.9 截图）、本文件、`package.json` 4.9.0、`index.html` meta、`docs/screenshots/visual-{weapon-upgrades,wanted-search,ring-flight}.jpg`。

## 四、正在进行任务

- 无进行中的半成品代码。4.9 已验证：
  - `pnpm test`：26 文件 **331/331** 通过；`pnpm test:e2e`：12 文件 **58/58** 通过；`pnpm test:audit`：91 模块 / 275 边 / **0 循环依赖 / 0 缺失导入**。
  - `pnpm build` 通过：app JS `index-BPYPbd7F.js` 859.12 kB / gzip 286.80 kB、`three-vendor-BUQ2vwif.js` 686.92 kB / gzip 193.04 kB、CSS `index-BL9gR8tc.css` 118.67 kB / gzip 23.64 kB、HTML 35.67 kB / gzip 10.49 kB；子路径构建（`GITHUB_ACTIONS=true GITHUB_REPOSITORY=pelican-test/pelican-roundabout`）通过，无 1500 kB 体积警告。
  - 压力复测（最终构建，headless Chromium 1440×900，high 档，`ERRORS none`）：基线 36.6 FPS / 27.4 ms / p95 30.1 / 425 calls / 1.57 M 三角 / 行人 0.82 ms / `_updatePlaying` 0.72 ms（max 2.7）/ `sm.render` 24.33 ms；100 车 35.5 FPS；200 NPC 34.8 FPS；500 动态对象 Instanced 35.9 FPS（435 calls）；5 警车追捕 34.7 FPS；480 粒子 33.4 FPS；组合极端 43.2 FPS / `_updatePlaying` 1.16 ms；动态灯光 x6 34.2 / x12 34.5 FPS 与基线 32.4 FPS 持平；完整表格见 `docs/AUDIT-4.0.md` 4.9 增补。
  - 浏览器探针 / `city49.spec.js` 4 用例：武器强化 UI / 数值生效 / 存档 / 成就；通缉搜捕圈冻结 / 逃脱门控 / 伪装 / 五星逃脱 / 雷达接收；3D 抛圈池化 / 弧线 / 回收 / 重开清理；升级后 HUD 与 390px 手机武器柜布局回归，全部无 console error / pageerror。
- 发布状态：4.9 随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 保障通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

### 4.10 候选（按价值排序）

1. **继续架构拆分 `Game.js`（4104 行）**：`HudState.js` 已抽离 HUD 状态；下一步优先抽 `RideSystem`（嘉年华乘坐更新 / 进入退出）或 `CarControlSystem`（车辆操控 + 碰撞 + 爆胎）或 `WantedSystem`（通缉 / 搜索 / 脱身状态机，4.9 已具备纯模块基础），附单测并保持 58 项 e2e 全绿。
2. **通缉 / 警察深化**：警车视野锥与实体视线遮挡（建筑阻挡目击）、搜捕阶段警车在圈内绕行搜索 / 下车搜查、5★ 特警 / 直升机聚光灯、钉刺带对 AI 车生效、犯罪目击者报警机制。
3. **战斗与武器扩展**：投掷物（回旋镖 / 香蕉皮反击）、武器第 4 级「觉醒」特效、弹弓连发 / 弹药变体、近战连击 / 格挡、受伤屏幕边缘效果（可关）。
4. **特技 / 竞速扩展**：特技挑战排行榜（本地最佳表）与每日挑战、连招挑战 / 倍率机制、坡道地形高度写入（汽车可上坡腾空）、自行车改装外观联动（车架颜色 / 轮组）、更多海港 / 公园竞速路线。
5. **嘉年华二期**：幸运抽奖转盘动画与小游戏化、套圈移动靶 / 难度档位、节日限定烟花 / 摩天轮夜景拍照模式、乘坐时允许拾取 / 与事件互动。
6. **体验与性能**：低配设备画质建议（非 toast 干扰式）、首次进入车辆几何分帧 GPU 预上传、槽位颜色 / 图标、行人 `_placeItem` 实例合并 / LOD、`SpawnSystem` 对象池、HUD 状态对象复用。

**4.9 简化项（非阻塞）**
- 通缉搜捕圈的「目击」只按警车到玩家的距离判定（无建筑遮挡 / 视野锥）；搜捕圈不可见时仅给雷达边缘菱形方向标记；不改变警车实际寻路目标（未目击时仍追玩家坐标）。
- 武器强化只强化数值（无外观变化 / 满级特效 / 重置退款）；4 件武器共用同一价格曲线；强化等级不增加新动作或弹药系统。
- 3D 抛圈仅视觉飞行（逻辑仍即时判定）；圆环为 3 个池化 Torus，最多同时飞 3 个；无物理碰撞。
- `HudState.js` 只抽离状态组装（约 75 行）；`_updatePlaying` 的物理 / 交互 / 摄像机逻辑仍在 Game.js。

**4.8 简化项**
- 弹弓投射物只做 2D 扫掠判定（无建筑遮挡 / 高度差）；石子为单一灰色球体；命中车辆不扣耐久；三处特技挑战共用同一计分公式；槽位名称仅存本机 localStorage。

**4.7 简化项**
- 近战武器只有数值 / 音效 / 粒子 / 图标差异（4.8 已补手持模型）；套圈为 UI 时机条判定（4.9 已补 3D 飞圈表现）；HP / 护盾 / 武器每局满状态开始，武器只持久化拥有 / 装备 / 强化。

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
- 4.9 通缉搜捕圈：`Game.wantedSearch` 在构造器创建、`_resetWanted` 重置、通缉解除时重置；`_updateWanted(dt)` 先调用 `updateWantedSearchState`（`nearest: this.police?.nearest ?? Infinity`）再走隐藏 / 脱身分支；普通脱身条件 `calm = min(elapsed-lastCrimeT, elapsed-_policePressureT) > 7 && nearest > 16 && wantedSearch.outside`；伪装（`_disguiseT > 0`）`calm > 4 && nearest > 12` 且不要求圈外；隐藏（室内）沿用 4×后 0.2/s 降温；首次进入圈外且未目击时 `_searchOutsideTold` 弹出一次 toast「已离开搜捕圈」，重新被目击时重置；`_wantedMaxStars` 记录本段最高星级，通缉解除时 >=5 通知 `escaped5`（成就 id `cmb_escape5star`，不是 `cmb_escape5`）；雷达 `wantedSearch` 参数为 `{ x, z, radius } | null`，红蓝双虚线环 + 圆心出界（dist > range*0.92）边缘菱形；测试手动步进 `_updateWanted` 时需先 `pauseRun()` 避免活循环覆盖状态。
- 4.9 武器强化：`profile.weaponUpgrades` 是顶层稀疏对象 `{ bat: 1..3, ... }`（**不在** `profile.weapons` 内，保持 4.7 的 `weapons: { owned, active }` 形状）；花费 `140/260/420`；`resolveWeaponStats(idOrDef, upgrades)` 返回新 def（不修改 `WEAPONS`）+ `upgradeLevel`；`_currentWeapon()` 已自动解析，`tryAttack` / `_fireSlingshot` 直接用解析后的 cooldown / knock / stun / range / projectileSpeed；HUD `setWeapon` 收到带 `sub: '… · 强化 Lv.N'` 的展示副本（pelican 仍用原始 id）；`Game.upgradeWeapon(id)` 调 `Economy.upgradeWeapon` + 通知 `weaponUpgrade` + `_syncWeaponHud`；成就 `cmb_wpn_up1`（1 次，+60 金币会在金币净变化中抵消 60，例如首级实际净扣 80）。
- 4.9 3D 抛圈：`Carnival._ringPool` 3 个 Torus 网格加在 `Carnival.group`（组 y 偏移 +0.12，`throwRingFx` 把世界 `fromY` 减去组偏移转本地；`RING_FLIGHT.PEG_Y = 1.45` / `LAND_Y = 0.22` 为本地坐标）；`Game._throwRing` 的 `index = 3 - 1 - rt.ringsLeft`（投出后 ringsLeft 已递减，0/1/2）；`throwRingFx({ fromX, fromZ, fromY, result, index })` 返回 boolean，池缺失安全 false；飞行 0.45 s + 落地停留 0.45 s 后隐藏回收；`Game` 在 `startRun / _enterMenu / _enterInterior` 调 `clearRingFx()`；`Carnival.update` 每帧 `_updateRingFx(dt)`。
- 4.9 HudState：`buildHudState(game)` 现在负责 HUD state；`Game._updatePlaying` 仍保留 `const ev = ...; const curSpd = ...` 供后续音频代码使用；新增字段或改 HUD 状态时请同步 `src/game/HudState.js` 与 `tests/unit/hudState.test.js`。
- 4.8 注意事项不变：`STUNT_CHALLENGE.id = 'beach'`（旧 `beach_stunt` 自动回退）；三站坐标 beach (294.8,180.4)/(291.5,182.8,π)、quay (293.8,-34.8)/(291,-36.2,0)、court (-93.4,15.8)/(-93.4,13.5,π/2)；`stuntRamps.group` Mesh 数 9；槽位名称键 `pelican_roundabout_slot_names_v1`；导出文件名 `pelican-city-ride-slot{slot}-{label}.json`；`three-vendor` 拆分；Vite 8 `rolldownOptions.output.codeSplitting.groups`。
- 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 在机器高负载下偶发；`city45.spec.js` 抽奖反馈断言接受世界飘字以容忍 toast 被挤出；`city46.spec.js` 真按键腾空转体在极低概率下因车流 / 帧率波动未完成一圈；`city46.spec.js` GTA HUD 测试在首次进入自行车后极低概率在 350 ms 内仍读到武器芯片可见（与 4.9 无关的历史偶发，独立与 8 次重复运行均通过）；`city47.spec.js` 套圈冻结 `ringToss.update` 停在中心，已计入 `fun_ring_perfect` +¥160 与 5 卡工具柜；`city48.spec.js` 弹弓站 6 m 外（不触发混混仇恨），弹弓进度只在 KO 时增加；`city49.spec.js` 手动步进 `_updateWanted` 前先 `pauseRun()`，抛圈 cleanup 用 `startRun(true)`（非 force 时 PLAYING 直接返回），radar spy 只记录 `wantedSearch`（radar state 本就没有 `wanted` 字段）；`bugfix43.spec.js` 坡道网格 9；烟花 e2e 需等待夜间；自适应信号测试需 `__sigIso`。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材；`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`。
2. **存档**：v4 单版本 + 追加字段 + 归一化；槽位 1 沿用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键；每槽 3 份轮换备份；`normalizeProfile` 是唯一导入净化入口（白名单字段、数值校验、旧 `stats.visited` → `stats.visits` 折叠、`bikes.upgrades` 稀疏清洗、`weapons` 经 `normalizeWeapons`、4.8 `stuntChallengeBests` 经 `normalizeStuntChallengeBests`、4.9 `weaponUpgrades` 经 `normalizeWeaponUpgrades`）；最高分已退役；槽位名称是本地 UI 元数据独立键。
3. **真源统一**：旅行里程 `records.*`；探索 `stats.visits`；自行车属性 `resolveBikeStats`；章节 `profile.chapters.completed`；玩家最大生命 `Game.maxHp()`；玩家伤害 `Game._damagePlayer`（`Health.js`）；武器数据 `weaponDef` + 强化 `resolveWeaponStats(id, economy.data.weaponUpgrades)`（`Game._currentWeapon()` 为唯一入口）；特技挑战配置 `challengeById(siteId)`；投射物 `Projectiles.js`；通缉搜索 `WantedSearch.js`；HUD 状态 `HudState.js`。
4. **4.9 纯逻辑拆分**：`WantedSearch.js / HudState.js / WeaponUpgrades（Weapons.js）/ ringFlightPose / ringFlightTarget` 均无 THREE / DOM 依赖（`HudState.js` 依赖 `DriveCar` 常量但不依赖 DOM），Vitest 直测；`Game` 负责流程编排；`Carnival` 仅负责抛圈视觉池。
5. **通缉状态机**：`Game._updateWanted` 管冷却计时与 `wantedSearch` 推进，状态转移委托 `canEscapeWanted`；普通 / 伪装 / 隐藏三条路径清晰分离，且保持 4.0 以来的隐藏降温与伪装手感。
6. **HUD 推送**：`Game` 每帧 `this.hud.update(buildHudState(this))`（4.9 起）；武器切换用 `HUD.setWeapon(def, { canCycle })` 主动推送；`HUD.hideRingToss / hideChallenge` 处理不走 `HUD.update` 的 `_updateRide` 取消路径。
7. **健康模型（4.6）**：100 HP 基线、无自动回血、护盾 40 点吸收池、1.8 s 无敌帧、Second Wind 1 HP + 3.2 s 无敌（60 s 冷却）；HP / 护盾不入档。
8. **模块边界**：纯数据 / 纯逻辑（`BikeTypes / Chapters / Stunts / Health / Weapons / StuntChallenge / RingToss / Projectiles / WantedSearch / HudState / saveData / SpikeStrips 纯函数 / Fireworks 调度`）可 Vitest 直测；角色视觉（`Pelican / PelicanAnimation / HeldWeapons`）只依赖 THREE；场景系统（`Carnival / Fireworks / WaypointSystem`）通过 `Game` 编排。
9. **灯光 / 性能预算**：场景常驻 4 盏 PointLight；行人 8 m 分桶 + 4 m 空间网格；烟花环形粒子池 ≤500；石子池 8 球体；抛圈池 3 Torus；`_updateShots / _updateRingFx` 空列表零开销。
10. **构建拆分**：Vite 8 `rolldownOptions.output.codeSplitting.groups` 将 Three.js 拆为 `three-vendor` 长缓存包（app 859.12 kB / gzip 286.80 kB + vendor 686.92 kB / gzip 193.04 kB）。
11. **Agent Team 流程**：互不重叠文件所有权 + 禁用 build/e2e + 主会话跨模块接线 / 审查 / 补测试 / 文档部署；4.9 子代理被 Token Plan 429 中断后由主会话兜底完成，后续如再遇 429 直接主会话实现。
12. **测试策略**：纯逻辑 Vitest；真实交互 / UI / 布局 / 下载 Playwright（`city49.spec.js` 守护 4.9）；压力与依赖分析写入 `tests/tools/*.json`。

## 八、模块速查（4.9 更新 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/WantedSearch.js` | **4.9 新增**：`WANTED_SEARCH / searchRadiusForStars / sightRangeForStars / createWantedSearchState / resetWantedSearchState / updateWantedSearchState / canEscapeWanted` |
| `src/game/HudState.js` | **4.9 新增**：`buildHudState(game)` 纯 HUD 状态构建器（HUD.update 的全部字段） |
| `src/game/Weapons.js` | 4.7–4.9：5 件武器 + `WEAPON_UPGRADE_MAX / WEAPON_UPGRADE_COSTS / WEAPON_UPGRADES / WEAPON_UPGRADABLE_ORDER / normalizeWeaponUpgrades / weaponUpgradeLevel / weaponUpgradeCost / resolveWeaponStats` |
| `src/game/Game.js` | 总控（4104 行）：4.9 `_updateWanted` 搜捕圈集成（`_wantedMaxStars / _searchOutsideTold`）、`_currentWeapon` 解析强化、`_syncWeaponHud` 强化副标题、`upgradeWeapon`、`_throwRing` 调用 `carnival.throwRingFx`、`startRun / _enterMenu / _enterInterior` 清 `clearRingFx`、`_updatePlaying` 改用 `buildHudState(this)` |
| `src/game/Economy.js` | 4.9 `weaponUpgradeLevel / weaponUpgradeCost / upgradeWeapon`；4.7 `weapon` 买 / 装备；既有车辆 / 自行车 / 服装 / 任务 / 槽位 |
| `src/game/saveData.js` | v4 归一化：4.9 `weaponUpgrades` 稀疏对象；4.8 `stuntChallengeBests / shieldAbsorbed`；4.7 `weapons` + 6 统计字段 |
| `src/game/Achievements.js` | **95 项成就** · 11 分类（4.9 新增 `cmb_wpn_up1 / cmb_wpn_up9 / cmb_escape5star`） |
| `src/ui/GameMenus.js` | 4.9 武器柜强化 UI（`强化 N/3` 进度点 / 每级收益 / 强化按钮 / 已满级 / 实时数值解析）；5 卡武器柜、存档槽位改名、7 标签档案 |
| `src/ui/Radar.js` | 4.9 通缉搜捕圈红蓝双虚线脉冲环 + 半透明填充 + 出界边缘菱形标记；既有全部地图 / 标记 / 玩家箭头 |
| `src/scene/Carnival.js` | 4.9 `RING_FLIGHT / ringFlightPose / ringFlightTarget` + 3 个池化 Torus 抛圈 + `throwRingFx / _updateRingFx / clearRingFx`；既有摩天轮 / 旋转木马 / 摊位 / 烟花 |
| `src/ui/HUD.js` | `ATTACK_LABELS`（含 `slingshot: '弹射'`）；`setWeapon / setAttackOverride / hideRingToss / hideChallenge`；挑战追踪器 / 套圈时机条 |
| `src/game/StuntChallenge.js` / `RingToss.js` / `Projectiles.js` | 4.7–4.8 纯逻辑（三站挑战 / 套圈 / 弹弓投射物） |
| `src/characters/HeldWeapons.js` / `Pelican.js` / `PelicanAnimation.js` | 4.8 手持武器模型与挥击 |
| `src/scene/StuntRamps.js` / `Interiors.js` / `Fireworks.js` | 三块挑战牌 / 修车厂工具柜光圈与 HP 文案 / 烟花点避让 |
| `src/game/SaveSystem.js` | 4.8 槽位自定义名称 + 下载文件名；既有导入导出 / 槽位 / 备份 |
| `src/entities/Thugs.js` / `src/controls/KeyboardControls.js` / `src/audio/AudioManager.js` / `src/ui/icons.js` | 击退麻痹参数 / Q 切换武器 / `sfxPunch(weapon)` + `sfxSlingshot` / `bat / crowbar / slingshot` 图标 |
| `vite.config.js` | 4.8 `codeSplitting.groups` 拆分 `three-vendor` |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 331 单元（26 文件）+ 58 端到端（12 文件）+ 依赖分析（91 模块 / 275 边 / 0 循环）+ 压力测试 |
