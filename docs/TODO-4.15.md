# Pelican City Ride 4.15 — 绿化实例化、警察目击分级、每周挑战历史与 CarControlSystem 拆分

> 状态：**已完成并验证（4.15.0）**。按 `PROJECT_STATUS.md`「4.15 候选」挑选 4 项高价值迭代；本轮 Agent Team 的 4 名 DeepSeek-Flash 子代理（foliage / police / weekly / carcontrol 415-dev，均未指定 `model`）全部在首次请求内完成交付，主会话负责审查、修复、接线（e2e / 文案 / 样式 / 文档）与全量验证。
> 版本基线：4.14.0（commit `5b78080`；Vitest 37 文件 / 461 用例，Playwright 16 文件 / 74 用例，依赖图 99 模块 / 297 边 / 0 循环，Game.js 3999 行）。
> 按用户要求：本轮完成后仅本地 commit，不 push。

## 1. 城市绿化实例化合批 `[x]`
- 新建 `src/scene/Foliage.js`（`FoliageBatch`）：按材质分桶（树干 / 叶 / 花），每个桶一个 `InstancedMesh`；树干静态矩阵（`StaticDrawUsage`），叶与花动态矩阵（`DynamicDrawUsage`），`update(t)` 逐棵重写树冠摆动矩阵，与旧版 `canopy.rotation.z / x`（X 轴角速度系数 CityGrid 0.8 / City 0.83、振幅 ×0.6）逐顶点等价。
- `props.js` 新导出 `treeGeometries = { trunk, leaf, blossom }`（复用 `createTree` 的共享基础几何，不新建几何 / 材质）。
- `CityGrid.js` 中央公园 5 棵树（种子 60+sd、高度 / 叶 / 花 / 干材质与相位保持不变，世界坐标 `(cx+lx, 0.25, cz+lz)`）改为 `this._foliage.addTree(...)` + `build(this.group, 'ParkFoliage')`，`update()` 调 `_foliage.update(this.time)`；`swayItems` 指向 `_foliage.items`。
- `City.js` 口袋公园 8 棵树（`localPolar(aP, rP, lx, lz, 0.03)` 世界坐标 + `yaw = aP + GT`）与环城 16 棵街道树同步改为实例化（`swayXSpeed 0.83`），移除未再使用的 `createTree` import。
- 实测（live 场景由 CityGrid 构建，`City.js` 当前未被 Game 实例化）：公园 5 棵树由 13 个 mesh（10 个投影）合并为 **7 个 InstancedMesh**（`TreeTrunks:trunk#5`、`TreeLeaves:{leafTeal,leafGreen×10,leafLight,leafLime}`、`TreeBlossoms:{leafBlossom×14,leafAutumn×7}`，5 个投影），新增 `tests/e2e/city415.spec.js` 验证结构与摆动。

## 2. 警察深化四期：目击者分级与逃散 `[x]`
- `PoliceVision.js`：新增 `WITNESS_TIERS`（`CLOSE_RADIUS 7 / FAR_RADIUS 14 / CLOSE_WEIGHT 1 / FAR_WEIGHT 0.5`）、`witnessTier(dist, opts)`（close / far / null，支持自定义半径）、`pedestrianPos(p)`（`wx/wz → x/z → pos.{x,z}`，跳过 hidden / inside / 非法）与 `countWitnessesWeighted(px, pz, peds, { radius, max, closeRadius })` → `{ total, close, far, weight }`；`countWitnesses` 改为返回 `.total`，签名与结果不变。
- `PoliceSystem.witnessReport(x, z)`：改用加权统计；有目击者时刷新 `lastSeen` 与活动 `wantedSearch` 圆心、未目击时清空追捕车 `searchOffset / searchT` 并 `searching = true`（4.13 行为不变）；增援计时 `spawnTimer = min(spawnTimer, close ? 0.25 : 0.35)`；14 m 内路人立即逃散（近距 `fleeT 3.2 s` / 远距 `2.4 s`）；近距目击且 `0 < wantedStars < 5` 时静默增加最多 `+0.15` 热度（封顶 `stars + 1 - 0.01`，绝不越星；`_inWitnessReport` 递归保护，构造器 / `reset()` 重置）；toast 近距「目击者报警！」/ 仅远距「有人报警！」，仍按 `_witnessToastT` 节流 2.5 s。
- 主会话微调：热度微增传入空 label（避免 `WantedSystem.addHeat` 额外弹出「通缉热度 +0.15」提示，只保留目击 toast）；`WantedSystem.js` 行为未改。

## 3. 每周挑战历史记录 `[x]`
- `WeeklyChallenge.js`：新增 `WEEKLY_HISTORY_MAX = 4`、`normalizeWeeklyHistory(v)`（丢弃非法周键 / 站点，best 0..9999 取整，claimed 严格布尔，同周合并 best=max / claimed=OR，按周键降序、截断 4 条，不修改入参）与 `weeklyHistoryFor(profile)`；`recordWeekly` 在站点匹配且写入 `weeklyChallenge` 后 upsert `profile.weeklyHistory`（非本周站点 / 非法输入不改历史，返回值与 `weeklyChallenge` 行为不变）。
- `saveData.js`：`defaultProfile().weeklyHistory = []`、`normalizeProfile` 调 `normalizeWeeklyHistory`（旧档迁移补 `[]`，导出 / 导入自动携带并清洗）。
- `GameMenus.js`：`_profileStuntBoardHtml` 在 `.pf-weekly-card` 之后、`#pf-stunt-board` 内追加 `.pf-weekly-history`（`🗂 最近四周挑战` + `最近 N 周` + 每行 `.pf-weekly-hist-row[data-week][data-site][data-best][data-claimed]`，显示周键 / 站点中文名 / 最佳分 / 已完成·未完成；空历史不渲染；`.pf-chapter` 仍 7，`.pf-weekly-card` 结构 / 属性 / 文案不变）。
- 测试：`weeklyChallenge.test.js` 11 → 18、`saveData.test.js` 25 → 29。

## 4. 架构：`CarControlSystem.js` 抽离 `[x]`
- 新建 `src/game/CarControlSystem.js`（579 行）：迁入原 `Game._enterCar / _pickExitSpot / _exitCar / _carOverlapsParked / _moveCarConstrained / _updateCarControl / _updateCarWorldCollisions / _damageVehicle / _explodeVehicle` 9 个方法（`enterCar / pickExitSpot / exitCar / carOverlapsParked / moveCarConstrained / updateCarControl / updateCarWorldCollisions / damageVehicle / explodeVehicle`），薄封装 `this.g = game`，状态字段仍留在 Game。
- `Game.js`：构造器创建 `this.carControl = new CarControlSystem(this)`（`this.player` 初始化之后）；9 个旧方法改为单行薄委托（`return this.carControl.xxx(...)`）；主会话逐 token 对比迁移前后方法体（除方法名、`const g = this.g`、系统内部调用外完全一致）并移除因此不再使用的 `VEHICLE_STATS / CAR_LABELS / getCarPrototype / CAR_PELICAN_SCALE`；**Game.js 3999 → 3490 行（−509）**。
- 新增 `tests/unit/carControlSystem.test.js`（8 用例，node 环境）：薄委托 / 系统方法面、`damageVehicle` 倍率 / 低血警示 / 爆炸阈值、`carOverlapsParked` 几何边界、`pickExitSpot` 优先级与回退、`moveCarConstrained` 三态、`exitCar` 状态清理、`explodeVehicle` 调用顺序、`updateCarControl` 基础驱动路径。

## 5. 验证计划 `[x]`
- `pnpm test`、`pnpm build`（正式 + 子路径）、`pnpm test:audit`、全量 Playwright（17 文件 / 76 用例）、`node tests/tools/stress.mjs`、渲染探针、截图；更新 README / AUDIT / PROJECT_STATUS / package.json 4.15.0 / index.html meta 与帮助弹窗；本地 commit，不 push。

---

## 6. 实现记录（4.15.0）

- **Agent Team**：4 名 DeepSeek-Flash 子代理全部成功交付（本轮无 429）：
  - `foliage-415-dev`：新建 `Foliage.js` + 改 `City.js / CityGrid.js / props.js`，自带 Node 顶点对拍（最大误差 ~4e-7）。
  - `police-415-dev`：`PoliceVision.js` 分级 / 加权函数 + `PoliceSystem.witnessReport` 分级逻辑 + 单测；原 2 处 `spawnTimer === 0.35` 单元断言因目击者位于 0 m 改为 `0.25`（`city413` 的 `≤ 0.35` 仍成立）。
  - `weekly-415-dev`：`WeeklyChallenge.js` 历史 + `saveData.js` + `GameMenus.js` + 单测；`StuntChallengeSystem` 无需改（`recordWeekly` 后已有 `economy.save`，`weeklyHistory` 随整档 JSON 持久化）。
  - `carcontrol-415-dev`：`CarControlSystem.js`（579 行）+ `Game.js` 委托 + `tests/unit/carControlSystem.test.js`（511 行）。
- **主会话审查 / 修复**：
  - 清理 `Game.js` 因迁出而不再使用的导入与常量（`VEHICLE_STATS / CAR_LABELS / getCarPrototype / CAR_PELICAN_SCALE`）；保留 `DriveCar / ParkedCars / PELICAN_SCALE`（仍用于预热 / 缩放）。
  - 警察近距热度微调改为空 label，避免额外「通缉热度 +0.15」信息 toast；同步更新 `policeWitness.test.js` 两处期望。
  - 核对 `FoliageBatch` 矩阵链与旧 `createTree`：树干 `group * T(0, trunkH·0.5+0.1, 0) · S(...)`、树冠 `T(pos + trunkH·scale) · S(scale) · Ry(yaw) · Rx(rx) · Rz(rz) · blobLocal`（`canopy.rotation` 默认 Euler XYZ → `Rx·Rz`）；`City._buildPark` 口袋公园 `localPolar` + `yaw = aP + GT`、`CityGrid` 中央公园 `(cx+lx, 0.25, cz+lz)` 与渲染截图核对（trunk / leaves / blossoms 位置正确）。
  - 核对 `CarControlSystem` 迁移：脚本 token 级对比 9 个方法（90–99% 相似，差异仅方法名、`const g = this.g`、内部调用 `this.pickExitSpot` 等，其余逐字一致）；`Game.js` 保留同名薄委托，e2e `g._enterCar / g._exitCar / g._damageVehicle` 继续可用。
  - 新增 `tests/e2e/city415.spec.js`（2 用例）。
- **已知细节 / 偏差**：
  - `City.js` 当前未被 `Game` 实例化（仅 `CityGrid` 引用 `makeBuildingBoxGeometry`），因此 live 场景的实例化收益是中央公园 5 棵树 13 → 7 个 mesh（投影 10 → 5）；`City.js` 的口袋公园 8 棵 + 街道 16 棵也已改造并保持可运行，未来若重新启用 City 场景直接受益。
  - `FoliageBatch` 叶 / 花每帧重写实例矩阵（5 棵 × 5 叶 + 21 花 ≈ 46 个矩阵），远小于旧版 29 棵树各 2–3 个 mesh 的 draw call 开销；`frustumCulled = false`，阴影投射：trunk / leaves 投射，blossoms 仅接收（与原 `createTree` 相同）。
  - `witnessReport` 远距 toast 改为「有人报警！」，`city413` 断言只检查近距（0 m）的「目击者报警」子串与节流时间戳，兼容；`countWitnesses` 仍返回总数（`city413` 未直接断言加权函数）。
  - `weeklyHistory` 仅保留最近 4 周；同周历史条目合并为一条（best 最大、claimed 取或）；`recordWeekly` 在未达标时也会写入本周历史（best < 目标、claimed=false），与非本周站点不写入的规则不同。
  - `CarControlSystem` 内部调用系统自身方法（`this.pickExitSpot / this.damageVehicle / this.explodeVehicle / ...`），若外部代码直接覆写 `g._damageVehicle` 等做拦截会绕过覆写（当前代码库无此用法，已确认）。
  - `city415` 中 `g.carControl.constructor.name` 在生产构建会被压缩，改为检查 `carControl.g === g` 与 9 个方法均为函数。

## 7. 验证结果（4.15.0）

- **Vitest**：**38 文件 / 488 用例全部通过**（新增 `carControlSystem.test.js` 8；扩容 `policeVision.test.js` 14 → 17、`policeWitness.test.js` 3 → 8、`weeklyChallenge.test.js` 11 → 18、`saveData.test.js` 25 → 29）。
- **依赖图**：`node tests/tools/dep-graph.mjs` → **101 模块 / 308 边 / 0 循环 / 0 缺失导入**（新增 `Foliage.js`、`CarControlSystem.js` 及相应导入）。
- **构建**：`pnpm build` 与子路径构建通过；app JS `index-CeMfqNLU.js` **935.45 kB / gzip 310.97 kB**（4.14 `index-Dp5gsV0b.js` 928.72 kB / 307.87 kB，+6.73 kB / +3.10 kB）、`three-vendor-C-fPb2Rd.js` **686.93 kB / gzip 193.05 kB**、CSS `index-DmjrLc7k.css` **119.13 kB / gzip 23.76 kB**、HTML **38.24 kB / gzip 11.74 kB**（子路径 HTML 38.26 kB / gzip 11.75 kB，资源前缀 `/game_3d/assets/`，无 1500 kB 体积警告）。
- **Playwright**：新增 `tests/e2e/city415.spec.js` 2 用例（① 公园绿化 7 个 InstancedMesh 结构 / 投影与动态 / 摆动矩阵变化 + `CarControlSystem` 9 个薄委托（源码 + 系统方法面）与进入 → 受损 → 下车真实流程；② 远距 / 近距 / hidden / 5★ 目击分级（`spawnTimer` 0.35 / 0.25、`fleeT` 2.4 / 3.2、+0.15 热度封顶不越星、toast 文案、无额外热度 toast）+ 章节面板最近四周历史（去重合并 / 非法丢弃 / 倒序 / 空历史隐藏 / `.pf-chapter` 7）），单独运行 **2/2 通过**；全量结果见下。
- **全量 e2e**：首轮全量 **75/76**（唯一失败：`city411` WantedSystem 委托用例在 `_addHeat(1.2)` 时被 4.15 近距目击热度微调 +0.15，实测 heat 1.35 vs 1.2 —— 属预期新行为；测试改为在该段委托探针期间临时清空 `g.pedestrians.list` 以隔离断言，断言仍为精确 1.2）；`city411` 复跑 4/4 通过；最终构建全量复跑 **17 文件 / 76 用例全部通过（10.7m，`76 passed`，`EXIT:0`）**。
- **渲染探针（`/tmp/probe_415.mjs` · 1440×900 · high）**：公园绿化 `items 5`、7 个 InstancedMesh（`TreeTrunks:trunk#5`、`TreeLeaves:{leafTeal#5, leafGreen#10, leafLight#5, leafLime#5}`、`TreeBlossoms:{leafBlossom#14, leafAutumn#7}`）、`swayDelta 0.01834`；high 后处理仍 4 pass；`geoms 292 / textures 36 / programs 68`；全程 `ERRORS []`。
- **压力测试**（`tests/tools/stress.mjs` · 最终 4.15 构建 · headless Chromium 1440×900 · high 档 · `ERRORS none`；本轮主机负载较 4.14 运行时偏慢约 17%，绝对 FPS 仅作参考，重点看 calls 与 JS 耗时）：
  - 基线 **36.5 FPS / 27.4 ms / p95 32.5 ms / 416 calls（4.14 422）/ 1.57 M 三角 / 行人 0.63 ms（旧 0.86）/ `_updatePlaying` 0.66 ms（max 2.9，旧 0.90）/ sm.render 24.64 ms**；100 车 38.5 FPS（spawn 12.9 ms）；200 NPC 34.4 FPS（行人 0.75 ms）；500 动态对象 Instanced 41.0 FPS / 423 calls（独立 Mesh 37.4 FPS / 563 calls）；5 星通缉 27.7 FPS；480 粒子 37.7 FPS；组合极端 52.0 FPS / 326 calls / `_updatePlaying` 1.11 ms；动态灯光 before 43.3 / x6 44.9 / x12 34.5 / after 48.8 FPS；堆 103–132 MB。
  - 固定满分辨率对照探针（关闭自适应，1440×900 @ DPR 1）：**36.5 FPS / 27.4 ms / p95 32.1 / 413 calls / 1.56 M 三角 / 行人 0.97 ms / `_updatePlaying` 1.25 ms**（4.14 同探针 43.8 FPS / 419 calls / 1.33 ms / 1.75 ms）。
  - 结论：公园绿化使主 pass draw calls 稳定 −6（13 → 7 个树 mesh、投影 10 → 5），其余功能 / 架构改动性能与 4.14 持平；完整表格见 `docs/AUDIT-4.0.md` 4.15 增补。
- **截图**：`docs/screenshots/visual-foliage.jpg`（中央公园实例化树木 — 树干 / 树冠 / 花簇与喷泉）、`docs/screenshots/visual-weekly-history.jpg`（章节面板每周卡片 + 「最近四周挑战」4 行历史）；按用户要求清理多余截图，`docs/screenshots/` 仅保留 README 展示的 6 张（`visual-menu / visual-foliage / visual-weekly-history / visual-opt-{sunset,night,storm}`）。
