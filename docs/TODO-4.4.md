# Pelican City Ride 4.4 — 多存档槽位、嘉年华烟花、警察战术与架构拆分 · 开发进度

> 目标：在 4.3 稳定性基础上推进玩法与体验：3 槽位存档与备份轮换、海滨嘉年华夜间烟花秀、警察钉刺带与应急车辆信号优先，并完成 `WaypointSystem` 架构拆分第一步；同时消化 4.3 审查遗留的 UI / 音频 / 输入问题。由主会话（DeepSeek-Flash）统筹，3 名 DeepSeek-Flash 子代理并行实现互不重叠的模块。
> 状态图例：`[x]` 已完成并验证 · `[~]` 以简化方案落地

## 1. 多存档槽位与自动备份轮换（`saveData.js` + `Economy.js` + `SaveSystem.js` + `GameMenus.js`）
- [x] **3 个本地槽位**：槽位 1 沿用 `pelican_roundabout_profile_v4`（向后兼容旧档）；槽位 2/3 使用独立键；当前槽位保存在 `pelican_roundabout_active_slot_v1`。`Economy.slot`、`setSlot(n)`（先保存当前槽再载入目标；空槽从默认档 Lv.1 / ¥500 开始；旧版 v2 迁移仅作用于槽位 1）、`slotInfo(n)` 摘要（等级 / 金币 / 头衔 / 任务 / 成就，损坏槽视为空）。
- [x] **备份轮换（每槽最多 3 份）**：最新备份键保持 `pelican_roundabout_profile_v4_backup`（槽位 1），旧备份使用 `_2` / `_3` 后缀（槽位 2/3 同理派生）。`_writeBackup` 写入新快照时把旧快照依次后移、跳过完全相同内容、丢弃无效备份，keep ≤ 3。`backupInfo()` 返回最新摘要，`backupList()` 返回最多 3 份（新 → 旧），`restoreBackup(index = 0)` 可恢复任意一份；主存档损坏时按新 → 旧依次回退。每次启动 / 手动备份 / 导入 / 重置前生成快照。
- [x] **存档页 UI**：新增「存档槽位」3 张卡片（Lv / 金币 / 头衔 / 任务 / 成就，当前槽位高亮，按钮「切换 / 新建并切换」），切换经 `SaveSystem.switchSlot(n)` 刷新实时系统并在游玩 / 暂停中重开一局；当前槽位提供**二次确认**的「重置本槽位」（4 秒内再次点击确认，先把原档轮换进备份再重置为默认档）；旧备份逐条列出并可单独恢复；导出 / 导入仍作用于当前槽位；操作反馈改为内联 `#pf-save-msg`（暂停层上也可见）。

## 2. 海滨嘉年华夜间烟花秀（`Fireworks.js` + `Carnival.js` + `AudioManager.js`）
- [x] **对象池烟花系统**（`Fireworks.js`）：`FIREWORKS_SPOTS` 5 个海滩发射点（均在干沙上，避开隧道山体 / 海岸线 / 设施）、`FIREWORKS_PALETTE` 7 色节日配色、`FIREWORKS` / `FIREWORKS_QUALITY` 常量与纯函数 `fireworkQuality / nextFireworkDelay / burstParticleCount / capBurstCount / nextBurstHeight / nextRiseTime / nextParticleLife / buildBurstVelocities`。
- [x] **表现**：夜晚（`night > 0.55`）每 3.5–6.5 s 发射；火箭 1.0–1.3 s 升至 y 14–22（亮头 + 5 节拖尾）后爆发 36–64 粒（high 档）彩色粒子，带重力 / 阻力 / 寿命渐隐 / 沙地软弹跳；乘坐摩天轮时节奏 ×0.55 且有概率双发；按画质档位缩放（low 粒子 ×0.5、间隔 ×1.8；medium ×0.75 / ×1.2）；活跃粒子 ≤ 500（typed array 环形池）、火箭 ≤ 10、2 个 additive `Points`（无粒子时隐藏）；跳过白天 / 室内 / 远离 150 m / 非 PLAYING；缺失 `player / audio / effects / sm / scene` 不报错。
- [x] **音效**：`AudioManager.sfxFirework(gain)` —— 低频 boom + 带通噪声 + 高通 pop + 5 连 crackle 尾音，全部 one-shot 自动 stop，`_canSfx()` 守卫与 0.12 s 节流；爆发时按玩家距离（≤95 m）衰减触发。
- [x] **零 Game.js 接线**：沿用 `Carnival.update(dt, time, night)` 调用，`carnival.fireworks` 暴露调试字段（`burstsLaunched / activeParticles / rocketsActive / launchSpots / palette`）。

## 3. 警察战术：钉刺带与应急车辆信号优先（`SpikeStrips.js` + `PoliceSystem.js` + `TrafficManager.js` + `DriveCar.js` + `Game.js` + `Radar.js`）
- [x] **钉刺带部署**：`PoliceSystem` 持有 `this.spikes = new SpikeStrips(game)`；3★ 以上且玩家驾车 > 4 m/s 时每 14–20 s 在前方 34–46 m 沿当前道路（城市网格街 / 外区道路 / 环路切线）吸附部署，最多 2 条，存活 22 s；3D 模型为深色底板 + 黄黑警示段 + 两排钢齿 + 端柱 + 两个闪烁琥珀灯；部署时 toast 提示「前方路面有钉刺带！」。
- [x] **命中与爆胎**：扫掠检测（`spikeSweep` 防高速穿透）+ 纯函数 `spikeHit`；仅玩家车辆触发（AI 车刻意忽略）。命中后带子压扁熄灭，`vehicle.tireFlatT = 7`：`Game._updateCarControl` 应用极速 ×0.72、抓地 ×0.62、蛇形摆动与轮胎冒烟；`DriveCar.updateLights` 负责计时递减与纯视觉抖动；下车重置。提示「轮胎被钉刺带扎破！」+ 火花 / 烟雾 / 音效 / 震屏。
- [x] **雷达标记**：`police.radarSpikes()` 返回未触发的活跃带子；`Game._frame` 传入雷达，`Radar.draw` 绘制闪烁琥珀警示方块。
- [x] **玩家应急车辆信号优先**：纯函数 `emergencySignalPriority(vehicle, x, z, fx, fz, speed)` —— 驾驶 `police / ambulance / firetruck`、速度 > 1.5、沿街道接近路口 ≤ 26 m 时返回行驶轴；`TrafficManager.update` 将其作为 `setSignalPriority(prio ?? pAxis)` 的回落（AI 应急车优先）。`SpikeStrips.clear()` 在 `police.reset()` / 保释 / 重开时清理并释放几何与材质。

## 4. 架构拆分与审查遗留修复
- [x] **`WaypointSystem.js`（架构拆分第一步）**：从 `Game.js` 抽离导航点全部逻辑（光柱 / 光环组、HUD 芯片、雷达点击反算、到达检测、销毁清理）；导出纯函数 `radarRangeForMode` 与 `radarClickOffset`；`Game` 保留 `get waypoint()` 与 `setWaypoint / clearWaypoint / _onRadarClick / _radarRange` 兼容接口，旧 e2e 无缝通过。`Game.js` 由约 3590 行降至约 3537 行并消除导航点相关字段。
- [x] **骑乘中开赛 / 接单冻结**：`RaceManager.start` / `JobsManager.start` 先 `carnival.cancelRide()` 清除 `player.ride`。
- [x] **环境循环声泄漏**：`AudioManager.stopAmbient()` 淡出雨 / 风 / 城市 / 海浪循环并重置 `_rainVol / wavesLevel`；`setScene` 在非 `PLAYING`（菜单 / 暂停 / 结算）自动调用。
- [x] **导入存档记录注入 / 崩溃**：`normalizeProfile` 对 `missions / raceRecords / achievements` 做白名单与数值化（字符串 `best` → `null`，`bestRank` 非数字 → `null`，进度强制有限数），`GameMenus` 比赛记录文本 `esc()` 转义；防 HTML 注入与 `.toFixed` 崩溃。
- [x] **模态交互与提示层级**：`GameMenus._show` 后把 `button.off` 真正设为 `disabled` + `aria-disabled`；`#toast-layer` DOM 移至 `#app` 根并提升 z-index 至 80（高于 `.v2-overlay` 60 / `.modal-overlay` 70 / `.overlay` 50），模态面板内操作反馈可见。
- [x] **竖屏移动端布局**：`≤720px` 与 `≤370px` 竖屏下比赛 / 职业追踪面板（`.race-tracker` 含 `.job-tracker`）改为右侧定位（right 10/8 px），不再与左侧速度表重叠 46–60 px。
- [x] **微优化**：`HUD` 状态中 `xpProgress` 每帧只计算一次（原调用两次）。

## 5. 验证
- [x] 单元测试：新增 `tests/unit/saveSlots.test.js`、`tests/unit/policeTactics.test.js`、`tests/unit/waypoint.test.js`，扩容 `carnival.test.js`（+7 烟花用例）、`saveBackup.test.js`、`saveData.test.js`（导入记录净化）；`pnpm test` 共 **15 文件 119 用例全部通过**。
- [x] 端到端：新增 `tests/e2e/city44.spec.js`（5 用例，覆盖烟花昼夜 / 粒子上限、钉刺带 / 爆胎 / 雷达 / 应急优先、骑乘中开赛取消 + 环境声停止、多槽位 / 备份轮换 / 旧备份恢复 / 二次确认重置、记录净化 / `.off` 禁用 / toast 层级 / 390×844 与 320×568 竖屏不重叠）；`pnpm test:e2e` 共 **7 文件 39 用例全部通过**。
- [x] 依赖分析：`node tests/tools/dep-graph.mjs` —— **84 模块 / 253 边 / 0 循环依赖 / 0 缺失导入**。
- [x] 压力复测（`tests/tools/stress.mjs`）：`ERRORS none`（数据见 `docs/AUDIT-4.0.md` 4.4 增补）；烟花 120 s 无头模拟 0.0036 ms/帧、峰值 122 粒子。
- [x] `pnpm build`（JS 1,472.79 kB / gzip 455.41 kB）与子路径构建通过。
- [x] 截图：`docs/screenshots/visual-save-slots.jpg`、`visual-spike-strip.jpg`。

## 暂未实现 / 简化说明
- [~] 钉刺带仅对玩家车辆生效（AI 车不触发）；部署位置吸附道路中线，不做实时交通流量/来车方向判断；爆胎仅影响操控与冒烟，不改变轮胎模型。
- [~] 烟花为程序化 `Points` 粒子（不做烟花倒影 / 地面照明变化）；只在 PLAYING 且距离 ≤150 m 时更新。
- [~] 多槽位为本地 3 槽位，不做云同步 / 槽位重命名；切换槽位会重启当前一局（避免旧局状态混入新档）。
- [~] 架构拆分仅完成导航点模块；`Game.js` 仍约 3537 行，下一步可拆 `RideSystem / PlayerController`。
- [~] 4.3 审查遗留的低收益项（`SpawnSystem` 每帧临时 Map、`Pedestrians._placeItem` 实例写入合并与 LOD 降频）未处理。
