# Pelican City Ride 4.3 — Bug 狩猎与性能优化 · 开发进度

> 目标：以"查 Bug + 优化"为主线，修复 4.2 发布后发现（及由 4.2 暴露）的真实缺陷，并对 4.2 引入的场景 / 模拟开销做可量化优化。所有修复均带回归测试；不删功能、不给空实现、不靠 `try/catch` 吞错。
> 状态图例：`[x]` 已完成并验证

## 1. 高危 Bug 修复

- [x] **章节主线实际无法推进（两处数据断链）**：
  - `_updateGrowth` 只把步行 / 骑行 / 驾车 / 腾空里程喂给成就事件，**从未写入 `records.walkDist / bikeDist / driveDist / airTime`**，而 4.2 章节目标读取的正是这些字段 → 第 1 章「骑行 50 米」永远 0/50，主线永久停在第一章。现在每 0.3 s 结算时累加并持久化（与最高速度合并为一次 `save()`）。
  - 路口发现 `_discoverCrossroads` 写入 `stats.visited`，而章节 `discoveredCount` 与成就 `visited` 统计读取 `stats.visits` → 第 2 章「发现 8 个路口」永远无法完成、`exp_cross10/53` 失真。现统一写入 `stats.visits`（数字键）；`normalizeProfile` 自动把旧档 `stats.visited` 折叠进 `stats.visits` 并归一化所有数值字段（防字符串污染导致累加变拼接）。
  - `startRun` 从存档恢复已发现路口到 `p.visited`，不再每局重复发放同一路口的 +6 EXP / 发现提示与错误计数。
- [x] **保释弹窗可被关闭导致 GAME_OVER 软锁**：逮捕且付得起保释金时只弹出保释框不显示 Game Over 界面，但 ✕ / 点击遮罩 / Esc（冒泡到 `onPauseKey`）/ P 都能关闭它 → 屏幕无任何可点按钮（触屏只能刷新）。现在保释框隐藏关闭按钮且忽略遮罩 / Esc / P / Enter，只能通过「支付保释 / 重新开始 / 返回首页」明确选择；`GameMenus` 的全局 keydown 在输入框 / 文本域 / 下拉框 / contentEditable 聚焦或带 Ctrl/Cmd/Alt 修饰键时不再拦截（在存档文本框输入 `k` / `m` 不再误关面板）。
- [x] **游玩中导入 / 恢复备份不会真正重开**：`_refreshLive` 调用 `startRun()` 被 `state === PLAYING` 守卫直接吞掉，旧局分数 / 计时 / 位置 / 载具 / 乘坐状态 / 生命上限全部残留。`startRun(force = false)` 支持强制重开，存档导入与备份恢复统一 `startRun(true)`；同时修复从暂停菜单打开档案再恢复时状态为 `PAUSED` 的情况。
- [x] **开赛覆盖玩家当前载具**：`RaceManager.start` 只在 `req === 'bike'` / `'car'` 的相反情况下离车，开汽车赛时若正驾驶自己的车会直接覆盖 `this.vehicle`（旧车 `parked` 记录永久 `taken` 冻结在场景），自行车赛同理丢失旧车。现在凡不保留自有载具的赛事都会先 `_exitCar` / `_dismountBike` 正确泊车 / 放回世界，再发放借用载具。
- [x] **`PoliceSystem.reset` 漏清理一半警车 / 路障**：`for (const c of this.cars) this._retire(c)` 与路障循环在 `_retire` / `_removeBlockade` 内部 `splice` 当前数组，导致 2 辆以上警车只退役一半、被跳过者继续 `active` 冻结在场景。现在遍历数组副本。
- [x] **被逮捕保释后「警匪追逐」挑战自动完成**：`_bailOut` 重置通缉后，`escape` 类任务下一帧满足 `wantedStars === 0 && heat <= 0` 直接结算 +¥520 与逃脱记录。现在保释时调用 `missions.fail(...)` 明确判定任务失败（`Missions` 新增公开 `fail()`）。
- [x] **回首页未清理室内状态**：从室内进入暂停 → 返回首页时 `p.inside` 未清空、`interiors.leave()` 未调用，室内房间与池化灯光残留并抑制菜单天气。现在 `_enterMenu` 统一清理 `p.inside` 与室内系统。
- [x] **自动售货机回血按基础 3 心截断**：解锁「生命值」技能后（上限 4+），3 心时买汽水不回血。改为使用 `g.maxLives()`。
- [x] **小鱼不计入图鉴 / 收集统计**：小鱼只 `bump('fish')` 写入 `records.fish`，从未累加 `stats.fish`，图鉴「银鳞小鱼」恒为 0、鱼类图鉴进度漏算。现在小鱼累加 `stats.fish`（金鱼 / 鱼王各自计数不变，随下次 `bump` 落盘）。
- [x] **火灾事件池化灯为空时解引用**：两盏事件点光都被占用（并发事件 / `trigger(force)`）时 `_acquireLight` 返回 `null`，fire 的 `onScene / onDone / update` 会抛 TypeError。三处均补 `if (d.light)` 守卫。
- [x] **设置弹窗持有过期对象**：`_onSettingsChange` / 导入设置替换 `Game.settings` 后，`Modals.settings` 仍指向旧对象，导致菜单 / 暂停页切换音频后再进设置会被静默回滚。`_syncSettingsUI` 每次同步引用。
- [x] **嘉年华乘坐期间输入泄漏**：乘坐时 `p.mode` 仍为 `foot`，`tryBoost` / `tryAttack` 无 `p.ride` 守卫（可在 16 m 高空挥拳命中地面路人、冲刺计时冻结）；HUD「出拳」按钮仍显示。现在冲刺 / 出拳直接返回，乘坐期间隐藏出拳按钮、下船自动恢复。
- [x] **暂停 / 返回首页 / Game Over 引擎循环声不停**：三处补 `audio.setEngine(false, 'car', 0, 0)`（回首页同时停警笛）。
- [x] **档案面板动态字符串 HTML 注入 / 导出框被 `</textarea>` 截断**：`chapters.title` 等导入值直接拼入 `innerHTML`，导出 JSON 原样塞进 `<textarea>`。新增 `esc()` 转义头衔与导出文本、未知车型安全兜底（不再出现 `NaN km/h`）；存档页改为内联状态 / 错误提示；导入失败不再先关闭面板（暂停层上也可见）；暂停中开始比赛 / 接单先 `resumeRun()` 再开始。
- [x] **骑行雷达量程偏差**：绘制按 58 m、点击反算按 46 m（相差约 21%）。新增 `Game._radarRange(mode)` 统一步行 46 / 骑行 58 / 驾车 80，`Radar` 默认值同步。
- [x] **矮横屏暂停菜单溢出 & `#app` 被滚动后整屏错位**：新增 568×320 紧凑规则 + 遮罩顶部对齐可滚动；`#app` 使用 `overflow: clip`（含 scroll 复位兜底），修复焦点 / `scrollIntoView` 导致画布与全部固定子元素整体偏移 `-12%` 的隐蔽布局 Bug。
- [x] **4.2 遗漏清理**：嘉年华侧旗 `flagCols[sz % len]` 使用小数下标恒为 `undefined`（三面旗全白）→ `Math.floor` 修正。

## 2. 性能优化

- [x] **行人模拟热路径（`Pedestrians.update`）**：
  - 车辆检测：超过 12 辆车时每帧建 8 m 数值键分桶，行人只查 2×2 邻格（100 车场景由 O(NPC×105) 降为常数查表）；少量车辆保持原线性扫描。
  - 隐藏 / 载客 NPC：零矩阵只写一次（`_hApplied` / `_jobHidden` 标记），不再每帧对夜间 ~90 个隐藏行人重写 10+ 个实例矩阵。
  - 移除每帧无主的 `p._last = { y }` / `p._commit` 分配（全仓无读取方）。
  - 分离力与搭话扫描：每帧建 4 m 数值键 NPC 网格，两处 O(N²) 全表扫描改为 3×3 邻格查询（200 NPC 时每帧约省 2×28k 次迭代）。
  - `TrafficManager._pedBuckets` 改用数值键，去掉每帧 ~200 次模板字符串分配。
- [x] **点光源池化（消除运行时着色器重编译）**：室内每间房间预建 2 盏 `PointLight` 挂在按可见性切换的 `roomsGroup`，节日 / 火灾事件每次生成 / 销毁都 `new PointLight` 增删灯光 —— 场景点光数量变化会触发全部 `MeshStandardMaterial / MeshPhysicalMaterial` 重新编译（进入 / 离开 6 间室内与每次节日 / 火灾事件都卡顿）。现在：
  - `Interiors` 持有 2 盏永久在场景中的共享点光，进入室内时按房间主题定位 / 调色 / 调强，离开归零；
  - `DynamicEventManager` 持有 2 盏池化点光（`_acquireLight / _releaseLight`），festival / fire 借用并在 `cleanup / reset` 归还；
  - 场景点光恒为 4 盏（空闲时强度 0），进出室内与事件循环不再改变灯光数量。
- [x] **嘉年华 / 特技坡道绘制调用**：
  - 摩天轮 10 个吊舱由 10 组 × 4 材质（40 个独立 Mesh，阴影再翻倍）改为按材质桶共享几何体的 **InstancedMesh**（框架 / 木件 / 奶油件各 10 实例 + 5 种颜色各 2 实例 = 8 个），`_updateGondolas` 用复用的 `Matrix4 / Vector3 / Quaternion` 写实例矩阵；吊舱保持竖直微摆与乘坐同步。
  - 坡道 3 组 × 6 材质（18 Mesh）经 `mergeStaticMeshes` 合并为 6 个；嘉年华静态设施（摩天轮支架 / 售票亭 / 旋转木马底座 / 摊位 / 彩旗）按材质合并（转轮、木马与实例化吊舱除外）。
  - 嘉年华主体对象数 112+ → **52（44 静态合并 Mesh + 8 吊舱 InstancedMesh）**，坡道 **18 → 6 Mesh**。

## 3. 验证与回归

- [x] 单元测试：`tests/unit/saveData.test.js` 新增「旧 `stats.visited` 折叠 + 数值字段归一化」用例；`pnpm test` 共 **12 文件 73 用例全部通过**。
- [x] 端到端：新增 `tests/e2e/bugfix43.spec.js`（**7 用例**）：
  1. 保释弹窗不可被 Esc / P / Enter / ✕ / 遮罩关闭，显式按钮正常；
  2. 游玩中导入 / 恢复备份强制重开新局（位置 / 分数 / 计时 / 心数 / 乘坐取消），存档文本框输入 `k/m` 不关面板；
  3. 设置对象同步；乘坐嘉年华时冲刺 / 出拳被拦截、出拳按钮隐藏与恢复；
  4. 真实按住 W 骑行 / 经过路口 → `records.bikeDist` 与 `stats.visits` 落盘、章节进度增长、新一局恢复已发现路口且不重复发奖；
  5. UI 加固：HTML 注入被转义、导出 JSON 可解析、非法导入内联报错且面板不关闭、暂停中开始比赛自动恢复游戏、骑行雷达量程、568×320 横屏暂停布局；
  6. 系统加固：汽车 / 自行车赛旧载具正确归还、`police.reset()` 清空全部警车、保释使逃脱任务失败不发奖、售货机按生命上限回血、小鱼计入 `stats.fish`、点光源数量恒为 4 且室内 / 节日 / 火灾复用后释放、嘉年华吊舱 8 个实例化 Mesh + 坡道 6 Mesh；
  7. 引擎循环声在暂停 / 回首页 / Game Over 时停止。
  - 既有 `growth.spec.js` 导入失败断言同步为内联提示；`pnpm test:e2e` 共 **6 文件 34 用例全部通过**。
- [x] 依赖分析：`node tests/tools/dep-graph.mjs` —— **81 模块 / 242 边 / 0 循环依赖 / 0 缺失导入**。
- [x] 压力复测（`tests/tools/stress.mjs`，详见 `docs/AUDIT-4.0.md` 4.3 增补）：行人更新基线 2.94 → 2.24 ms、100 车 3.91 → 2.93 ms、组合极端 3.13 → 2.01 ms；`_updatePlaying` 基线 0.92 → 0.74 ms、100 车 1.76 → 1.52 ms；`ERRORS none`。
- [x] `pnpm build` 与子路径构建通过。

## 4. 暂未处理 / 后续候选
- [~] 3.0 时代即存在的轻微开销：`HUD.update` 每帧新建状态数组、`SpawnSystem.update` 每帧若干临时 Map/数组（估算 <0.2 ms），可留待后续统一对象池化；
- [~] `Pedestrians._placeItem` 仍是行人更新最大单项开销（逐人写 10+ 实例矩阵）；进一步合并实例或 LOD 降频收益更大但需视觉验证；
- [~] 节日 / 火灾在 2 盏事件灯均被占用时（`force` 并发）第二个事件无点光（仍有自发光材质），仅避免空引用崩溃。
