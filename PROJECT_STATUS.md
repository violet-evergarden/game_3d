# Pelican City Ride — 项目状态（PROJECT_STATUS）

> 供下一次 Claude Code 会话无缝接续。当前版本：**4.4.0**（`package.json`），技术栈：Three.js 0.187 + Vite 8 + pnpm，纯前端、无后端、无外部素材（全部程序化生成）。
> 最后更新：2026-12-20

## 一、如何快速起步（下一次会话）

```bash
pnpm install                 # pnpm 12 已通过 pnpm-workspace.yaml 批准 esbuild 构建脚本
pnpm test                    # Vitest 单元测试（15 文件 119 用例）
pnpm test:audit              # 模块依赖 / 循环依赖分析（tests/tools/dep-graph.mjs）
pnpm build                   # 生产构建（dist/）
pnpm test:e2e                # 自动 build + preview + Playwright（7 文件 39 用例，约 6 分钟）
# 压力测试（需先 pnpm build 并启动 pnpm preview --port 4173）：
node tests/tools/stress.mjs
```

- 浏览器自动化依赖：`@playwright/test@1.56.1`；`playwright.config.js` 优先使用本机缓存 Chromium（`~/Library/Caches/ms-playwright/chromium-1217/...Google Chrome for Testing`），否则自动回退到 Playwright 默认浏览器（需 `pnpm exec playwright install chromium`）。
- 调试入口：`window.__pelicanGame`（Game 实例）；压力钩子 `globalThis.__PELICAN_EXTRA_NPCS__`（构造前设置可增加环境 NPC 数量）。
- 关键文档：`docs/TODO-2.0.md` ~ `docs/TODO-4.4.md`、`docs/AUDIT-4.0.md`（含 4.1–4.4 增补）、`docs/screenshots/visual-*.jpg`。
- **用户偏好**：子代理 / 模型只使用 **DeepSeek-Flash**（当前默认会话模型），不要调用其他模型；可开启 Agent Team 模式，spawn 子代理时不指定 `model` 即继承主会话 DeepSeek-Flash；**遇到选择默认选推荐方案（yes），不要反复询问**。

## 二、版本演进摘要

| 版本 | 主题 | 核心内容 |
| --- | --- | --- |
| 1.x | 环岛骑行 | 鹈鹕 + 自行车、环岛城市、收集 / 道具 / 结算 |
| 2.0 | GTA 开放世界 | 7×7 街区 + 环城大道 + 海港 / 沙滩 / 工业区、昼夜天气、11 种车辆、6 处室内、13 个任务、金币经济、车库改装、警察通缉 |
| 3.0 | 动态城市生态 | 目的地路线车流、真实红绿灯、公交 2 线 19 站、居民作息 158 NPC、10 类动态事件 + 统一调度器、街头互动 |
| 3.1 | 视觉引擎升级 | PBR 材质库、ACES Filmic、动态天空 PMREM IBL、软阴影、亮 / 雨 / 雷暴 / 雾 / 夜环境、完整特效库、鹈鹕 / 车辆材质动画、四档画质、合批优化 |
| 4.0 | 长期成长系统 | 等级 / 经验 / 技能树 + 特殊技能、收集品、10 种自行车、6 类带 AI 对手竞速、成就、v4 版本化存档与导出导入；Vitest + Playwright 测试体系、依赖分析、压力测试 |
| 4.1 | 城市职业与智慧城市 | 出租车 / 快递职业、感应式自适应红绿灯、事故拖车、雷达点击导航点、自适应音乐与区域环境声 |
| 4.2 | 街头特技、城市章节与海滨嘉年华 | 空中特技与 3 处特技飞坡、6 章城市章节与头衔、海滨嘉年华（摩天轮 / 旋转木马 / 小吃摊）、存档自动备份 / 恢复、暂停菜单快捷入口 |
| 4.3 | Bug 狩猎与性能优化 | 修复主线数据断链（里程记录 / 路口发现）、保释软锁、导入恢复重开、开赛载具归还、警车清理、保释任务失败、售货机 / 小鱼统计、HTML 转义、雷达量程、横屏布局、`#app` 防滚动偏移；点光源池化、行人分桶 + 空间网格（2.94 → 0.95 ms）、嘉年华吊舱实例化与静态合并（112+ → 58） |
| 4.4 | 多存档槽位、嘉年华烟花、警察战术与架构拆分 | **3 存档槽位 + 每槽 3 份轮换备份**、**海滨嘉年华夜间烟花秀**（对象池 2 Points + 合成烟花音效）、**警察钉刺带**（3★ 部署 / 爆胎减速打滑冒烟 / 雷达警示）与**玩家应急车辆信号优先**、**WaypointSystem** 架构拆分；修复骑乘中开赛 / 接单冻结、环境循环声泄漏、导入记录注入 / 崩溃、模态 `.off` 按钮与 toast 层级、竖屏追踪面板与速度表重叠 |

## 三、已完成任务（截至 4.4）

- [x] 4.0 / 4.1 / 4.2 / 4.3 全部内容（见 `docs/TODO-4.0.md` ~ `TODO-4.3.md`）。
- [x] 4.4 全部内容（详见 `docs/TODO-4.4.md`、`docs/AUDIT-4.0.md` 4.4 增补）：
  - **多存档槽位 + 备份轮换**：`saveData.js`（`ACTIVE_SLOT_KEY / SLOT_COUNT / MAX_BACKUPS / slotSaveKey / slotBackupKey / normalizeSlot`）、`Economy.js`（`slot / setSlot / slotInfo / backupList / restoreBackup(index) / _writeBackup` 轮换去重）、`SaveSystem.switchSlot`、存档页槽位卡片 / 二次确认重置 / 旧备份单独恢复。
  - **嘉年华夜间烟花**：`Fireworks.js`（`FIREWORKS_SPOTS/PALETTE/QUALITY` + 纯调度函数 + `Fireworks` 环形粒子池 2 additive Points）、`Carnival.js` 接入、`AudioManager.sfxFirework`。
  - **警察战术**：`SpikeStrips.js`（部署吸附 / 扫掠命中 / 爆胎计时 / 雷达信息 / 清理；纯函数 `spikeHit / spikeSweep / emergencySignalPriority / resolveSpikePlacement`）、`PoliceSystem` 持有并 `reset` 清理、`DriveCar.tireFlatT`、`TrafficManager` 玩家应急信号优先、`Game._updateCarControl` 爆胎操控惩罚 + 冒烟 + 下车重置、`Radar` 琥珀警示标记。
  - **架构拆分第一步**：`WaypointSystem.js`（纯函数 `radarRangeForMode / radarClickOffset` + 光柱 / 光环 / HUD 芯片 / 雷达点击 / 到达检测 / 销毁）；`Game` 保留 `waypoint` getter 与兼容方法。
  - **审查追加修复**：`RaceManager / JobsManager` 开始时取消嘉年华乘坐；`AudioManager.stopAmbient()`（`setScene` 非 PLAYING 自动调用）；`normalizeProfile` 对 `missions / raceRecords / achievements` 白名单数值化 + `esc(recordTxt)`；`.off` 按钮 `disabled`；`#toast-layer` 移至 `#app` 根 z-index 80；竖屏 `.race-tracker`（含 `.job-tracker`）移至右侧避免与速度表重叠；HUD `xpProgress` 每帧一次。
- [x] 自动化测试：Vitest **15 文件 119 用例** + Playwright **7 文件 39 用例** + 依赖分析（84 模块 / 253 边 / 0 循环）+ 压力测试；4.4 新增 `tests/unit/{saveSlots,policeTactics,waypoint}.test.js`、`tests/e2e/city44.spec.js`（5 用例）。
- [x] 文档：`docs/TODO-4.4.md`、`docs/AUDIT-4.0.md` 4.4 增补、README 4.4（含 2 张 4.4 截图）、本文件、`package.json` 4.4.0、`index.html` meta、`docs/screenshots/visual-{save-slots,spike-strip}.jpg`。

## 四、正在进行任务

- 无进行中的半成品代码。4.4 已验证：
  - `pnpm test`：15 文件 **119/119** 通过；`pnpm test:e2e`：7 文件 **39/39** 通过；`pnpm test:audit`：84 模块 / 253 边 / **0 循环依赖 / 0 缺失导入**。
  - 压力复测（最终构建，系统负载略有波动）：基线 36.3 FPS / 行人 1.27 ms / `_updatePlaying` 0.97 ms；100 车 30.9 FPS；200 NPC 32.5 FPS；组合极端 43.2 FPS；`ERRORS none`。烟花 120 s 无头模拟 0.0036 ms/帧、峰值 122 粒子。
  - `pnpm build` 通过（JS 1,472.79 kB / gzip 455.41 kB、CSS 90.88 kB / gzip 18.61 kB）；子路径构建通过。
- 发布状态：4.4 已随本轮提交推送 `origin/main`（本机推送走代理，需 `git -c http.version=HTTP/1.1 -c http.postBuffer=524288000 push origin main`）；GitHub Actions “Deploy to GitHub Pages” 由 `pnpm-workspace.yaml` 的 `allowBuilds: { esbuild: true }` 保障通过，线上 `https://violet-evergarden.github.io/game_3d/` 可访问。

## 五、未完成任务 / 下一轮计划

**4.4 简化项（非阻塞）**
- 钉刺带仅对玩家车辆生效（AI 车不触发），部署吸附道路中线无实时流量判断，爆胎仅影响操控 / 冒烟不换轮胎模型；烟花为 `Points` 粒子（无倒影 / 场景照明变化）；多槽位仅本地 3 槽位无重命名 / 云同步，切换槽位会重启当前一局；架构拆分仅完成导航点，`Game.js` 仍约 3537 行。

**4.3 审查遗留低收益项**
- `SpawnSystem.update` 每帧临时 Map / 对象与全容量实例清零（估 <0.2 ms）；`Pedestrians._placeItem` 实例写入合并 / LOD 降频。

**4.2 / 4.1 / 4.0 / 3.x 简化项**
- 特技坡道无地形高度 / 碰撞；乘坐嘉年华时城市模拟暂停（可选：让车流继续运转）；章节一次性顺序完成；自动售货 / 摊位固定效果；感应信号全城统一相位对；行人过街信号未做；拖车不参与寻路；自行车无改装；比赛 AI 为运动学折线；无 SSR / SSAO。

**下一轮（4.5）候选（按价值排序）**
1. **继续架构拆分 `Game.js`**：抽离 `RideSystem`（嘉年华乘坐 + 室内 + 长椅）或 `PlayerController`（步行 / 骑行 / 跳跃 / 特技）到独立模块，附纯函数单测；保持 39 项 e2e 全绿。
2. **嘉年华与城市联动**：乘坐摩天轮 / 旋转木马时车流与行人继续运转（不冻结城市）；摊位小游戏（套圈 / 打气球）与夜间烟花观赏奖励；节日限定烟花。
3. **主线章节扩展 / 二周目**：章节奖励解锁专属任务 / 皮肤；全章完成后开启「港城传说」挑战周目（更高难度 + 新目标）。
4. **自行车改装与特技挑战**：车架 / 轮胎 / 车铃改装影响手感；坡道高度写入地形（含汽车腾空）；特技连招挑战赛。
5. **警察 / 犯罪深化**：包围战术与路障协同、钉刺带 AI 车辆同样受影响、夜巡 / 悬赏事件、警用直升机聚光灯。
6. **性能收尾**：行人 `_placeItem` 实例合并 / LOD、`SpawnSystem` 临时对象池、`HUD.update` state 复用。
7. **体验细节**：首次进入车辆几何分帧 GPU 预上传、手机触控特技提示、低配设备画质建议、多槽位重命名 / 导出单槽位。

## 六、已知 Bug / 注意事项

- **首次进入车辆约 0.2–0.6 s 首帧抖动**（headless 明显）：来自新视野几何体一次性 GPU 上传；着色器重编译已通过共享前照灯与 4.3 点光池化消除；分帧预上传未实现。
- **渲染是 headless 首要瓶颈**（`sm.render` CPU 提交 ~18–26 ms/帧）：headless FPS 仅作相对比较；低配设备建议 low / medium 档。
- 启动预热 38 个车流原型增加约 0.3 s 启动时间；场景常驻 4 盏点光（室内 2 + 事件 2，空闲强度 0）。
- 特技坡道无地形高度 / 碰撞；乘坐嘉年华设施时 `_updatePlaying` 提前进入 `_updateRide`，车流 / 行人 / 追捕模拟暂停约 18–24 s（可随时按 F / 空格离开）。
- **4.4 行为说明**：切换存档槽位 / 重置槽位 / 导入 / 恢复备份会重启当前一局（`startRun(true)`）；旧版 v2 迁移仅作用于槽位 1；每个槽位独立维护 3 份轮换备份；备份只在启动、手动备份、导入 / 重置前生成（自动保存不实时轮换备份，防止坏状态写入备份）。
- 钉刺带 `tireFlatT` 下车即重置（车辆停泊视为修好）；AI 车辆不触发钉刺带；烟花只在 PLAYING 且距嘉年华 ≤150 m 更新。
- `#toast-layer` 现直接挂在 `#app` 下（z-index 80）以盖过模态遮罩；`HUD.clearTransient()` 仍负责清空。
- 单例 UI 全局监听器（`GameMenus` window keydown、`Menu` / `Modals` / `PauseMenu` / `HUD`）不随 `Game.destroy()` 移除（页面级单实例）；`WaypointSystem.destroy()` 已随 `Game.destroy()` 调用。
- headless Chromium 测试中 `AudioContext` 可能处于 suspended，但 `unlock()` 仍会创建节点；实际发声需用户手势解锁。
- 成就 / 职业 / 统计在旧档迁移时从零补默认字段（不回溯历史统计）；存档仍为 v4（`saveVersion: 4`，字段向后兼容）。
- 档案面板共 **7** 个标签；存档页 4.4 起包含槽位卡片与旧备份列表；`saveData` 导入记录白名单化（`missions` 仅保留 `done / times / best / last`；`raceRecords` 保留 `best / last / bestRank / wins / runs`；`achievements` 保留 `unlocked / progress / t`）。
- 测试注意：`game.spec.js` 步行 600 ms 阈值 0.8 m 在高负载下偶发（复跑通过）；特技 e2e 需约 1.25 s 滞空；自适应信号测试需 `__sigIso` 隔离；`city44.spec.js` 烟花测试耗时 ~18 s（需等待夜间周期）；`growth.spec.js` 非法导入断言为面板内联 `#pf-save-msg`。

## 七、重要技术决策

1. **技术栈约束**：Three.js + Vite + pnpm，纯前端、无后端 / 无付费 API / 无外部二进制素材。`pnpm-workspace.yaml` 显式 `allowBuilds: { esbuild: true }`（pnpm 12 `strictDepBuilds` 默认开启）。
2. **存档与槽位（4.4）**：槽位 1 继续使用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键，当前槽位存 `pelican_roundabout_active_slot_v1`；备份键按槽位派生（槽位 1 最新键仍为 `pelican_roundabout_profile_v4_backup`，旧备份 `_2 / _3`），轮换去重、最多 3 份，损坏按新 → 旧回退；`normalizeProfile` 是唯一导入净化入口（白名单 + 数值化 + `stats.visited` 折叠）。
3. **行驶与交互归属**：`WaypointSystem` 拥有导航点状态与 3D 标记，`Game` 以 getter / 兼容方法转发；`SpikeStrips` 由 `PoliceSystem` 持有并随 `reset()` 清理，爆胎状态存于 `DriveCar.tireFlatT`（视觉抖动在 DriveCar，物理惩罚在 `Game._updateCarControl`）；烟花由 `Carnival` 持有并随其 `update(dt, time, night)` 驱动（零 Game 接线）。
4. **真源统一**：旅行里程唯一真源 `records.walkDist / bikeDist / driveDist / airTime`；探索唯一真源 `stats.visits`（数字键 = 路口，字符串键 = 地标）；`p.visited` 每局从存档重建。
5. **灯光数量恒定**：场景常驻 4 盏 PointLight（室内 2 + 事件 2，空闲强度 0），避免 three.js 因点光数量变化重编译全部标准材质着色器。
6. **性能预算**：行人 8 m 车辆分桶 + 4 m NPC 空间网格；烟花 typed-array 环形池 + 2 additive Points（≤500 粒子）；钉刺带 ≤2 条合并几何、`clear()` 释放；`mergeStaticMeshes` 合并静态设施；四档画质贯穿烟花粒子 / 间隔、后处理、阴影、雨丝、IBL。
7. **Agent Team 流程（4.4 实践）**：把互不重叠的模块分给只读/独占文件的子代理并行实现（明确文件所有权、禁止 build/e2e、仅允许 `pnpm test`），主会话负责跨模块接线（Game / Radar / Audio / UI）、审查、补 e2e 与 CI 部署；子代理报告须逐条核对代码与测试后再采信。
8. **测试策略**：纯逻辑走 Vitest；真实按键 / 状态流 / 布局走 Playwright（`city44.spec.js` 守护 4.4）；压力与依赖分析为独立脚本，结果写 `tests/tools/*.json`。

## 八、模块速查（4.4 新增 / 关键文件）

| 文件 | 职责 |
| --- | --- |
| `src/game/WaypointSystem.js` | 导航点系统（光柱 / 光环 / HUD 芯片 / 雷达点击反算 / 到达检测 / destroy）+ 纯函数 `radarRangeForMode / radarClickOffset` |
| `src/game/SpikeStrips.js` | 钉刺带管理（部署吸附 `resolveSpikePlacement` / 命中 `spikeHit / spikeSweep` / 爆胎 / 雷达 `radarInfo` / `clear`）+ `emergencySignalPriority` |
| `src/scene/Fireworks.js` | 烟花数据 / 纯调度函数 + `Fireworks` 对象池渲染（2 additive Points、质量缩放、距离 / 状态跳过） |
| `src/game/saveData.js` / `Economy.js` / `SaveSystem.js` | v4 存档、槽位键 / 活跃槽、3 份轮换备份、`slotInfo / backupList / restoreBackup(index) / switchSlot`、导入净化 |
| `src/scene/Carnival.js` | 嘉年华（吊舱 InstancedMesh、静态合并、乘坐 / 摊位）+ 烟花驱动 |
| `src/audio/AudioManager.js` | 自适应音乐 / 区域环境声 + `stopAmbient()` + `sfxFirework` |
| `src/game/PoliceSystem.js` / `TrafficManager.js` | 警车 / 路障 + `spikes`；信号需求 / AI 与玩家应急优先 |
| `src/entities/DriveCar.js` | `tireFlatT` 计时与视觉抖动 |
| `src/ui/GameMenus.js` / `HUD.js` / `Radar.js` | 槽位卡片 / 旧备份恢复 / 二次确认重置 / `.off` 禁用 / `esc`；toast 层移至 `#app`；钉刺带与骑行量程标记 |
| `src/styles/main.css` | 槽位卡片样式、toast z-index 80、竖屏追踪面板右移、`#app { overflow: clip }` |
| `src/game/Game.js` | 总控编排（约 3537 行）：`startRun(force)`、特技 / 乘坐 / 章节 / 职业、爆胎操控惩罚、信号 / 存档 / UI 接线 |
| `tests/unit/*`、`tests/e2e/*`、`tests/tools/*` | 119 单元 + 39 端到端 + 依赖分析（84 模块 / 253 边 / 0 循环）+ 压力测试 |
