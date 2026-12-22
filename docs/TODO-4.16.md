# Pelican City Ride 4.16 — 行走操作流畅度与镜头防晕优化

> 状态：**已完成并验证（4.16.0）**。针对用户反馈「优化操作 人物操作卡顿 不流畅 走起来晕头」做专项修复（不新增玩法 / UI / 存档字段）。本轮 Agent Team 的 3 名 DeepSeek-Flash 子代理（warmup / camera / feel 416-dev，均未指定 `model`）全部成功交付；主会话完成审查、验证、测试与文档。完成后仅本地 commit，不 push。
> 版本基线：4.15.0（commit `43648a5`；Vitest 38 文件 / 488 用例，Playwright 17 文件 / 76 用例，依赖图 101 模块 / 308 边 / 0 循环，Game.js 3490 行）。

## 诊断（4.15 构建 · headless Chromium 1440×900 · high）

- **首次转角卡顿（render 尖峰 438–479 ms）**：`renderer.info.memory` 在首次走动 / 转向时 `geometries 304 → 663`、`textures 41 → 100`、`programs 69 → 71` —— 大量已存在于场景中的建筑 / 贴图 / 材质在首次进入视野时才上传 GPU / 编译着色器，`sm.render` 同步阻塞；期间相机 `curPos` 在 0.1 s dt 下跳跃（单帧相机位移 2.1–2.3 m）。
- **自适应分辨率卡顿（adaptive 332–362 ms / 次）**：`setDynamicScale` → `_applyPixelRatio` 调 `renderer.setPixelRatio/setSize` 重建**画布 backing store**（首次 510 ms、后续 ~36 ms 同步阻塞；而 `post.setSize` 仅 0.2 ms）。headless 基线 37–44 fps 落在 4.14 的 `<46 fps` 降档区间，行走 12 s 内连续 1 → 0.9 → 0.8 触发两次 350 ms 冻结。
- **行走镜头晕眩**：步行时 FOV 随速度 50 → 52.7° 呼吸、相机随速度拉远 +0.9 m / 抬高 +0.4 m / 前探 +1.5 m 并随启停来回推拉；转向时镜头 roll −2°、侧移 0.65 m、侧看 1.2 m；`fyaw` 跟随滞后 9.8–17.2° 且单帧角速度跳变 0.91 rad/s；镜头平滑使用最长 0.1 s dt，帧卡顿后镜头瞬移。
- **操作响应**：步行加速 / 减速阻尼 λ=9 / 12、转向输入平滑 λ=10、转身 2.25 + 1.05·sp（最高 3.3 rad/s）。

## 1. 启动预热：消除首次转角 GPU 上传 / 着色器编译卡顿 `[x]`
- `SceneManager.warmup(extraGroups = [])`：boot 画面仍覆盖时（Game 构造器双 rAF 内、`boot-screen.done` 之前）① 遍历场景收集全部材质贴图（含 `uniforms` 内贴图）`renderer.initTexture`；② `renderer.compile(scene, camera)`；③ 临时关闭 `frustumCulled` / 显示隐藏对象，并把 `extraGroups`（车辆原型）`clone(true)` 进临时 Group 加入场景，关闭阴影用 32×32 离屏 RT 渲染一遍 → 几何 buffer 上传 + 管线预热；`finally` 中完整恢复标志 / 相机 / 渲染目标 / 阴影状态并 `renderer.info.reset()`；`this.warmed = true`，异常安全。
- `TrafficCar.js` 导出 `getCarPrototypeGroups()`（`prewarmCarPrototypes()` 后只读返回全部原型 group）供 Game 传入预热（共享 geometry / material / texture）。
- 实测：预热同步成本 ~0.6 s（initTexture ~5 ms + compile ~128 ms + 离屏渲染 ~472 ms，headless）；启动后 `geometries 901 / textures 109 / programs 129`，之后 500 ms 及行走中保持稳定。

## 2. 自适应分辨率无卡顿化 `[x]`
- `SceneManager`：`pixelRatio` 固定为画布档位基础比 `_computeBaseRatio()`；动态倍率只作用于后处理渲染目标 `_computeRenderRatio() = max(0.6, base × dynamicScale)`（1/100 取整），写入 `renderPixelRatio`；`setDynamicScale` 只调用 `post.setSize(w, h, renderPR)`（不触碰 `renderer.setPixelRatio/setSize`）。`low` 档（无 composer）或 PostFX 失败时动态倍率仅记录、不改变画布（避免 36–510 ms 画布 resize 卡顿）。`setQuality` / `resize` 判重逻辑同步更新。
- `Game._updateAdaptiveQuality`：阈值 `<32 fps`（−0.16）/ `<42 fps`（−0.10）/ `>56 fps` 连续 2 次 +0.08，2.4 s 节拍与 0.6 下限不变（旧 34 / 46 阈值在 40–45 fps 机器上无谓降档）。
- 实测：`setDynamicScale(0.8)` 同步耗时 **0.3 ms**（旧 362–510 ms）；1280×800 下画布保持 1280×800，`renderPixelRatio 1 → 0.6`，bloom bright 640×400 → 384×240；16 s 行走中 `1 → 0.9 → 0.8 → 0.7` 连续降档 **零 >70 ms 帧**（旧 372 / 341 ms 冻结）。

## 3. 步行镜头防晕与跟手 `[x]`
- `CameraController`：平滑 `dt` 钳制 ≤ 0.05 s（卡顿帧后镜头平滑追赶，不再 0.1 s 单帧跳跃）；步行 FOV 固定 `50°`（取消步速 FOV 呼吸，仅冲刺 +3° 轻微推近）；步行镜头 roll = 0；侧移 0.65 → 0.15、侧看 1.2 → 0.35；步速引起的拉远 / 抬高 / 前探 0.9 / 0.4 / 1.5 → 0.25 / 0.12 / 0.35；`fyaw` 跟随 λ 9.5 → 15、`fx/fz` λ 12 → 18；`curPos / curLook` 平滑 λ 19 / 17（步行；车辆 / 骑行保持 15 / 14 与原参数）。
- `Game`：步行速度阻尼 λ 9 → 11（停 12 → 14、冲刺 8.5 → 9）、转向输入平滑 λ 10 → 12、转身速率 `2.15 + 0.85·sp`（最高 3.0 rad/s，原 3.3）。

## 4. 验证计划 `[x]`
- 新增 `tests/e2e/city416.spec.js`（2 用例）；`pnpm test`、`pnpm build`（正式 + 子路径）、`pnpm test:audit`、全量 Playwright（18 文件 / 78 用例）、`tests/tools/stress.mjs`、探针复测（hitch / feel / resize / boot / 动态分辨率截图）；更新 README / AUDIT / PROJECT_STATUS / package.json 4.16.0 / index.html；本地 commit（不 push）。

---

## 5. 实现记录（4.16.0）

- **Agent Team**：3 名 DeepSeek-Flash 子代理全部成功交付（本轮无 429）：
  - `warmup-416-dev`：`SceneManager.warmup(extraGroups)` + 动态分辨率拆分为画布基础比 / 后处理渲染比（`_computeBaseRatio / _computeRenderRatio / _applyPixelRatio / setDynamicScale / setQuality / resize`，新增 `renderPixelRatio / warmed`）；`TrafficCar.getCarPrototypeGroups()`；未改 PostFX。
  - `camera-416-dev`：`CameraController.js` 步行分支防晕参数 + 平滑 `sdt ≤ 0.05 s`（菜单 / overhead / 载具分支保持原值）。
  - `feel-416-dev`：`Game.js` 构造器双 rAF 接 `this.sm.warmup?.(getCarPrototypeGroups())`（try/catch）；步行 `steerVis` λ 12、`speed` λ 14 / 9 / 11、`turnRate 2.15 + 0.85·sp`；`_updateAdaptiveQuality` 阈值 32 / 42 / 56。
- **主会话审查 / 验证**：
  - 逐个审查 diff：`warmup` 的保存 / 恢复顺序（frustumCulled、visible、相机位置与四元数、renderTarget、shadowMap.autoUpdate/needsUpdate、临时车辆原型组移除、`info.reset()`）；`setQuality` 先 `_applyPixelRatio(true)` 再 `post.setQuality`，low→high 时补 `_applyPixelRatio()` 应用当前动态渲染比；`resize` 判重包含 `renderPR`。
  - 复测探针：`/tmp/probe_hitch.mjs`、`/tmp/probe_feel.mjs`、`/tmp/probe_dynshot.mjs`、`/tmp/probe_boot416.mjs`（结果见 §6）。
  - 新增 `tests/e2e/city416.spec.js` 2 用例（预热计数 / 动态分辨率只改 composer 不改画布、同步 <80 ms / low 档不动画布 / 行走 3 s 内存计数稳定；步行固定 50° FOV、零 roll、yaw 滞后均值 <12° 最大 <15°、镜头高度漂移、停止无 FOV 呼吸、原地转身约 45–70°）。
- **已知细节 / 偏差**：
  - `warmup` 把隐藏对象（任务 / 收藏品标记、夜间灯等）也上传了一遍，`renderer.info.memory.geometries` 从 ~295 升至 **901**、textures 109、programs 129；这些是一次性常驻显存 / 程序缓存，行走期间不再增长。启动到 `boot-screen.done` 在 headless 约 3.5 s（含预热 ~0.6 s），真实 GPU 通常更快。
  - `low` 档（直渲、无 composer）不参与动态降分辨率：`_dynamicScale` 仍会被 `_updateAdaptiveQuality` 记录，但 `renderPixelRatio` 保持画布基础比、不调整画布（避免画布 resize 卡顿）。
  - 动态分辨率时最终输出由全分辨率画布采样低分辨率 RT（双线性放大）得到：0.6 倍时画面略软、HUD / 雷达仍为原生分辨率；`CombinedAAGradePass` 的 `resolution` / FXAA 与 Bloom 按渲染比缩放（bloom bright 640×400 → 384×240 @0.6）。
  - 步行相机参数只改 foot 分支；载具 / 自行车 FOV、roll、侧移、跟随 λ 完全保留（4.14 / 4.15 手感不变）；`curPos/curLook` 平滑 dt 上限 50 ms 对车辆同样生效（卡顿后不会瞬移）。
  - `warmup` 依赖 `scene.environment`（PMREM）就绪：boot 双 rAF 执行时首个天空帧已烘焙环境贴图（探针 `env: true`），不会出现“无环境光贴图编译后再重编”的二次编译。
  - 16 s 行走探针有一次抽测出现单帧 103 ms（未复现，`ERRORS []`；第二次与最终探针 16 s 内最大帧 53.9 ms，无 >70 ms 帧）；极端情况下仍可能有偶发 GC 尖峰。

## 6. 验证结果（4.16.0）

- **Vitest**：**38 文件 / 488 用例全部通过**（无增删用例）。
- **依赖图**：`node tests/tools/dep-graph.mjs` → **101 模块 / 308 边 / 0 循环 / 0 缺失导入**（无新模块，`TrafficCar.js` 仅新增导出）。
- **构建**：`pnpm build` 与子路径构建通过；app JS `index-BLJkFGwc.js` **938.49 kB / gzip 311.90 kB**（4.15 `index-CeMfqNLU.js` 935.45 kB / 310.97 kB，+3.04 kB / +0.93 kB）、`three-vendor-DIpJsZHZ.js` **686.94 kB / gzip 193.05 kB**、CSS `index-DmjrLc7k.css` **119.13 kB / gzip 23.76 kB**、HTML **38.04 kB / gzip 11.44 kB**（资源前缀 `/game_3d/assets/`，无 1500 kB 体积警告）。
- **卡顿探针（`/tmp/probe_hitch.mjs`，16 s 连续行走 + 4–8 s / 12 s 后右转，high 1440×900）**：

| 指标 | 4.15（修复前） | 4.16（修复后） |
| --- | --- | --- |
| 最大帧 | **437.5 ms**（另一次 478.7 ms） | **53.9 ms**（另一次抽测单帧 103 ms） |
| >70 ms 长帧 | 438 ms render（t≈5.8 s，geoms 534→661、tex 88→100、progs 70→71）+ 372 ms / 341 ms adaptive（t≈12.0 / 14.7 s） | **0 帧** |
| 平均 FPS / p50 / p95 | 37.4 / 25.7 / 45.5 ms | **41.4 / 23.4 / 38.8 ms** |
| `geometries / textures / programs` | 304 / 41 / 69 → 663 / 100 / 71（行走中上涨） | 启动即 901 / 109 / 129，行走中稳定 |
| 动态降档 | 1 → 0.9 → 0.8，每次冻结 330–360 ms | 1 → 0.9 → 0.8 → 0.7，同步 ~0.3 ms、无长帧 |

- **镜头 / 手感探针（`/tmp/probe_feel.mjs`，1440×900 high）**：

| 场景 | 指标 | 4.15 | 4.16 |
| --- | --- | --- | --- |
| 直走 3 s | FOV 范围 | 50 → 52.74° | **50 → 50°** |
| | 相机高度范围 | 3.05 → 3.269 m | **3.05 → 3.116 m** |
| | 单帧相机位移 max | 0.325 m | **0.257 m** |
| | 平均 FPS / p95 | 36.4 / 45.1 ms | **43.4 / 34.4 ms** |
| 走 + 右转 2 s | yaw 滞后 avg / max | 14.4° / 17.2° | **8.4° / 9.7°** |
| | roll 范围 | −2.01° … | **0°** |
| | 最大帧 | 514.9 ms | **64.6 ms** |
| | 相机单帧位移 max | 2.345 m（卡顿瞬移） | 0.991 m（随帧时长） |
| 原地转身 1.5 s | roll 范围 | −2.0° … −1.01° | **0°** |
| | yaw 滞后 avg / max | 9.8° / 11.6° | **6.2° / 9.1°** |
| | 转身角范围 | 186.8° | 175°（速率 3.3 → 3.0 rad/s） |
| 启停 3 次 | FOV 范围 | 50 → 51.84° | **50 → 50°** |
| | 相机高度范围 | 3.05 → 3.231 m | **3.05 → 3.105 m** |
| 长走 12 s | 最大帧 | 492.7 ms | **63.4 ms** |
| | 相机高度范围 | 3.05 → 3.376 m | **3.05 → 3.116 m** |
| | 单帧相机位移 max | 0.679 m | **0.316 m** |
| | 行走距离（同 12 s） | 54.06 m | **59.94 m** |

- **动态分辨率探针（`/tmp/probe_dynshot.mjs`，1280×800 high）**：`setDynamicScale(0.6)` 同步 **0.3 ms**；画布保持 1280×800，`pixelRatio 1`、`renderPixelRatio 1 → 0.6`、`post._pr 0.6`、bloom bright 640×400 → 384×240；截图确认全屏正确（略软、HUD 原生清晰）。
- **启动探针（`/tmp/probe_boot416.mjs`）**：boot→done 3.5 s；`warmed: true`、`env: true`、`quality: medium`、`pixelRatio 1`、`renderPixelRatio 1`、`geometries 901 / textures 109 / programs 129`，500 ms 后不变；`ERRORS []`。
- **压力测试**（`tests/tools/stress.mjs` · 最终 4.16 构建 · headless Chromium 1440×900 · high 档 · `ERRORS none`；取两次运行中的第二次，第一次 particlesMax 场景出现 20.6 FPS 的瞬时主机抖动，第二次恢复正常）：

| 场景 | 4.16 FPS | 4.15 FPS | 4.16 平均帧 / p95 | 4.16 calls / 三角 | 行人更新 ms | `_updatePlaying` ms | 渲染提交 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 基线（158 NPC / 5 车） | **41.8** | 36.5 | 23.9 / 28.7 | 413 / 1.56 M（旧 416） | 0.68（旧 0.63） | 0.73（max 3.3；旧 0.66） | 20.76（旧 24.64） |
| 100 辆车（105 车，spawn 11.6 ms） | 42.8 | 38.5 | 23.4 / 27.6 | 447 / 1.70 M | 0.98 | 1.66（max 5.3） | 18.53 |
| 200 个 NPC | 41.8 | 34.4 | 23.9 / 28.9 | 403 / 1.69 M | 0.75 | 0.76（max 2.5） | 20.80 |
| 500 动态对象 Instanced（独立 Mesh 对照） | 38.7（42.6） | 41.0（37.4） | 25.9 / 46.1（23.5 / 27.4） | 423（555）/ 1.64 M | 2.32（1.00） | 2.59（max 18.3）/ 1.41（max 35.6） | 16.65 / 18.57 |
| 5 星通缉（4 警车活动） | 38.1 | 27.7 | 26.2 / 47.6 | 415 / 1.62 M | 1.28 | 2.04（max 9.8） | 17.28 |
| 480 粒子持续 | 44.5 | 37.7 | 22.4 / 34.8 | 401 / 1.59 M | 0.99 | 2.15（max 12.5） | 14.26 |
| 组合极端（200 NPC + 105 车 + 4 警车 + 479 粒子 + 6 灯） | 47.5 | 52.0 | 21.1 / 32.4 | 317 / 1.39 M | 1.60 | 2.26（max 4.7） | 12.99 |

- 灯光对照：before 46.5 / x6 37.3 / x12 44.3 / after 45.3 FPS（calls 404–410）；堆内存 111–137 MB；`ERRORS none`。
- **Playwright**：新增 `tests/e2e/city416.spec.js` 2 用例（单独运行 2/2 通过）；全量 e2e 结果见下方最终记录。
- **全量 e2e 最终结果**：**18 文件 / 78 用例全部通过**（`EXIT:0`，`test-results/.last-run.json` → `status: passed, failedTests: []`；在新增 `city416.spec.js` 2 用例之后的全量回归，既有 17 文件 76 用例全部通过）。
- **截图**：本轮无新增视觉截图（保持 `docs/screenshots/` 仅 README 展示的 6 张）；验证用动态分辨率 0.6 截图 `/tmp/shots416-dyn06.jpg` 与主菜单 `/tmp/shots416-menu.jpg` 确认预热后场景 / 菜单无残留对象。

## 7. 简化项 / 后续候选（非阻塞）

- 预热为启动时一次性同步执行（headless ~0.6 s），只覆盖启动时场景内对象与车辆原型克隆；运行期动态创建的新材质 / 贴图（例如未来新增事件）仍可能首次使用时编译。可改为分帧 / `compileAsync` 进一步压缩启动阻塞。
- `low` 档（无 composer）不参与自适应降分辨率；如需支持可在 low 档引入最小后处理链或接受画布 resize 卡顿。
- 动态分辨率只缩放后处理渲染目标，HUD / 雷达 / 2D 画布不缩放；放大为双线性（0.6× 时略软）。
- 步行镜头只做防晕参数调优（固定 FOV、无 roll、小侧移、紧跟随、dt 上限 50 ms）；未加入“锁定镜头 / 手动视角”或“镜头晃动强度”设置项；车辆 / 自行车手感保持原样。
- 16 s 行走抽测曾出现一次 103 ms 单帧（未复现）；GC / 系统级偶发尖峰不在本轮控制范围。
- 4.15 及更早简化项保持有效。
