# Pelican City Ride 4.14 — 画面与性能优化专项（不加新功能）

> 状态：**已完成并验证（4.14.0）**。本轮不新增玩法 / UI / 成就 / 存档字段，只做画面观感提升与渲染 / CPU 性能优化，保持 4.13 全部功能、存档与测试兼容。
> 按用户要求开启 Agent Team：spawn 4 名 DeepSeek-Flash 子代理（render-414-dev / geometry-414-dev / sim-414-dev / visual-414-dev，未指定 `model`）。4 个代理均在留下部分编辑后触发 Token Plan 429（按约定不重试、不换模型），由主会话接管审查、补全、修复、验证与部署。

## 1. 渲染管线 / 后处理 / 光照优化 `[x]`
- `PostFX.js`：新增 `CombinedShader`（three FXAA 3.11 + 原 `GradeShader` 公式 + 1-LSB IGN dither，uniform `uGradeMix`）与 `CombinedAAGradePass`（`setSize` 同步物理像素 `resolution`）；high 档 **5 → 4 pass**（Render + Bloom + Output + Combined FXAA·Grade）；medium 改为 Render + Output + Combined（FXAA + 0.75 调色，仍 3 pass）；ultra 保持 Render + Bloom + Output + Grade + SMAA（5 pass），并用 `_applyBloomScale` / `_bloomBaseSize` 修正 UnrealBloomPass 内部再半分辨率导致 ultra 从未真正 2× 的问题；构造器接收初始 `width/height/pixelRatio` 预分配最终尺寸（不再先建 1×1 / 半分辨率 bloom mip）；`_sizeComposer` 直接设 composer `_pixelRatio` 后只 resize 一次；`BLOOM_RADIUS 0.52 / BLOOM_THRESHOLD 1.36`、`_updateBloom` 强度 `base × (0.68 + 0.58 × night)`；保留 `bloom / fxaa / smaa / grade / composer / bloomStrength / setQuality / setBloom / setMood / setSize / render / dispose` 兼容面。
- `SceneManager.js`：high 档 `shadowEvery 1 → 2`；构造器先计算 `width/height/_dynamicScale/pixelRatio` 并把真实尺寸传给 `PostFX`；`_computePixelRatio()` = `round(max(0.6, min(dpr, cap) × dynamicScale) × 100) / 100`（先取档位上限再乘自适应倍率，1× 显示器也能降分辨率）；`_applyPixelRatio(force)` 防重复 `setSize`；`setDynamicScale` 按 1/50 量化、`<0.02` 忽略；`resize()` 尺寸 / DPR 判重；`_shadowDirty` 在构造 / 切档置位，`render()` 在首帧 / 切档 / 每 `shadowEvery` 帧刷新阴影（`(_frameIndex % every) === 1`）。
- `Lighting.js`：`SHADOW_RADIUS { low 1.8, medium 2.4, high 2.8, ultra 3.0 }`；`SUN_DISTANCE 95`；`_updateShadowTarget()` 把阴影跟随中心投影到光空间 right/up 轴并吸附到阴影贴图 texel 网格（`texel = 2 × shadowExtent / mapSize`，消除 4 m 步进跟随的边缘抖动）；`setSunDirection()` 阈值跳过（`distanceToSquared < 1e-8`）+ 归一化 + 保留地平线以上 clamp；`_updateLightRig()` 让补光位于主光反方位、轮廓光跟随主光方位并混入主光颜色，夜间抬升冷补光；`_envSignature()` 量化 sky 参数，未变化时跳过 PMREM 重烤；`dispose()` 释放 shadow map 与 sun。

## 2. 静态场景几何 / Draw Call 优化 `[x]`
- `Collectibles.js`：宝箱盖与 10 件纪念品关闭 `castShadow`（小物件不再各占一次阴影 pass draw call，保留发光环 / 光晕识别度）。
- `Environment.js`：云改为共享非索引球模板 + 顶点色（亮顶 / 冷暗底）+ `mergeGeometries`，每朵云仍是 1 Mesh（puffs 5–7，体积层次更明显）；海鸥共享材质改顶点色（白色身体 + 灰蓝翼尖）；客机全部静态零件按材质合并（~22 → **4** 个 draw call）；新增 14 个前景低丘 ridges（东侧海 / 沙滩扇区排除，复用 4 个 teal 材质，不增材质）；`outerGrass` 复用克隆草纹理。
- `OuterWorld.js`：`_optsKey()` 替代材质缓存 key 中的 `JSON.stringify`；木栈道纹理重绘（板缝高光 / 凹槽 / 木纹 / 对接缝与钉子 / 节疤 / 风化条）；沙滩 / 湿沙改用 `makeSandTexture()` 克隆纹理；集装箱实例与货轮集装箱使用 `makeContainerTexture()`；水面 shader 重写（见 §4）。
- `props.js`：抽出 `treeBlobParts(height, seed)`、`treeBlossomParts(height, seed)`、`bushParts(pos, radius, seed)`（`createTree` / `batchBush` 复用，行为与旧版逐项一致），为街道树 / 公园树的 InstancedMesh 合批预留数据接口（本轮未接线，见简化项）。
- 主 pass 基线 draw calls 427 → **422**（实测见 §7；主要收益来自 Collectibles 阴影与客机 / 云合并，阴影 pass 在 high 档减半）。

## 3. 模拟与每帧更新热路径优化 `[x]`
- `Pedestrians.js`：
  - 预计算 1 m「保证可行走」网格 `_walkBlocked`（232×232，覆盖 [-116, 116)，`WG_R 0.32`，城市边界 + `WALK_BLOCKERS / WALK_CIRCLES / TREE_TRUNKS` 做保守方块）；`canWalkFast(x, z, radius)` 仅对 `radius ≤ 0.3` 生效，命中安全格时 `_move()` 直接通过、跳过 `isCityWalkable` 的 ~300 形状精确扫描，未命中 / 半径更大时回退原函数。
  - 内联 InstancedMesh 仿射矩阵写入 `writeAffine / writePartRx / writePartRxRz`，替代原 `Euler → Quaternion → Matrix4.compose` 链与逐部件 `multiplyMatrices`；经逐项推导与原版等价（Body = T·Ry·S·T(bob)·Rx(0.05)·Rz(roll)；腿 Rx；手臂 Rx·Rz；头 Rx·Ry 并共享给 eyes / hair / bun / cap / hat；包 Rx(0.08)；雨伞 Ry·Rz(0.08)）。
  - 预计算常量三角 `C005/S005/C008/S008/C012/S012` 与平方阈值 `CHAT_R2 / SENSE_R2 / SPRINT_R2`；`Math.hypot` → `Math.sqrt(dx²+dz²)`；`_now` 缓存；`_meshList` 缓存用于 `_flush()`。
  - `pedGrid` / `carBuckets` 只清空上一帧实际使用过的 key（`_pedUsed / _carUsed`）；3×3 邻格只解析一次并复用给分离与搭话（`_cells`）；远距（>55 m）环境 NPC 半频 LOD（`((k + _frame) & 1)` 跳过更新，矩阵保留）；雨伞只在 `holdUmb || _umbOn` 时更新（隐藏 / 收伞由 `_hideItem` 清零）。
- `SkySystem.js`：`_apply()` 去掉每帧 `new THREE.Color()` 分配（`_hsC/_hgC/_tintC/_nightGrey/_whiteC/_ocTop/_ocMid/_ocHor` 复用）；星星 1200 → 1500 且 55% 沿银河带分布（`MW_NORMAL (0.42, 0.62, -0.66)`），shader 增加地平线淡出、十字星芒、双频闪烁；月亮改用 128×64 程序化月面贴图（月海 / 陨石坑 / 边缘阴影），光晕改为 `Sprite` + `makeGlowTexture`；夜空 / 晨昏关键帧调色。
- `Game.js`：`_updateAdaptiveQuality(dt)` 改为 2.4 s 节拍：`fps<34` 且 `cur>0.6` → `setDynamicScale(max(0.6, cur − 0.16))`；`fps<46` → `cur − 0.10`；`fps>56 && cur<1` 连续 `_qualityGoodTicks >= 2` → `cur + 0.08`；否则清零（`_qualityGoodTicks` 在构造器与 `startRun` 重置）。雷达每日站点标记 `_radarDaily { day, stamp, data }` 缓存，仅本地日期或 `dailyChallenge.date` 变化时重算（`dailyStatus.done` 只由 `date` 与 `dayKey` 决定，缓存等价）。

## 4. 视觉观感提升 `[x]`
- `SkySystem.js`：`PHASE_KEYS` 夜空更深（`0x050a1f / 0x0c1738 / 0x1c2d5e`）、晨昏更暖；银河 + 星空闪烁与星芒；月面纹理与柔光晕；云着色随调色 tint。
- `Environment.js`：天空穹顶 shader 三停渐变（horizon → mid → zenith）、贴地平线雾带（朝向太阳更强）、太阳圆盘 + 日冕 + 两层散射光晕、银河带（星带轴与 `SkySystem` 一致）、1.5/255 dither；`SphereGeometry(1900, 40, 22)`；前景低丘；云顶点色明暗；草环纹理。
- `MaterialLibrary.js`：车漆 `clearcoatRoughness 0.045 / envMapIntensity 1.35`；车玻璃 `roughness 0.035 / clearcoatRoughness 0.02 / envMapIntensity 1.9`；glossy（眼 / 喙 / 爪）`coatRough 0.06 / envMapIntensity 1.22` —— 车漆与玻璃反射更清晰。
- `textures.js`（+521 / −92 行）：沥青（修补块 / 接缝 / 裂纹 / 骨料）、人行道（倒角砖 / 污渍）、草地（三色块 / 草叶 / 三叶草点缀）、屋顶与立面、新增 `makeSandTexture()`（风纹 + 沙色斑块 + 贝壳碎屑）与 `makeContainerTexture()`（瓦楞板 + 上下横梁 + 风化条）、建筑立面窗户 / 橱窗 / 招牌阴影细节、`makeGlowTexture(size, inner, mid)` 等。
- `OuterWorld.js` 海面：解析波浪斜率（不再有限差分）、近岸细风纹（随距离淡出）、浅水泻湖 → 清澈蓝 → 深海分区、菲涅尔天空反射（沿反射方向采样天空渐变）、太阳 / 月光路径与闪烁高光（`pow 140` 小型路径 + `pow 260/40/6` 高光）、岸线拍岸泡沫带 + 水线白边 + 白浪 crest（随 storm / rain）、雨滴亮点、夜间压暗（水体 × (0.09,0.15,0.30)、泡沫 × 0.34）；顶点 swell 抬高 `0.16 + w × (0.42 + 0.28 × storm)` 避免波谷穿出草地基底圆盘；`setEnvironment` 新增 `rain` 参数写入 `uRain` 与 `uNight`。
- `Environment.js` 东侧海平线：远丘 / 山峰 / 前景 ridge 在 `px > 110`（及东侧扇区）跳过，沙滩视角不再出现海面圆顶遮挡；sub-sky 仍保留西 / 北 / 南侧山体。

## 5. 主会话优化与验证 `[x]`
- `Game.js`：自适应渲染分辨率快速降档 + 连续高帧率恢复；雷达每日标记缓存。
- 验证：`pnpm test`（37 文件 / 461 用例）、`pnpm build`（正式 + 子路径）、`pnpm test:audit`（99 模块 / 297 边 / 0 循环）、全量 Playwright（16 文件 / 74 用例）、`node tests/tools/stress.mjs`、浏览器探针（pass 链 / bloom 尺寸 / 阴影刷新节拍 / 环境贴图签名 / 自适应分辨率 / 雷达缓存）、4.14 截图 4 张；更新 README / AUDIT / PROJECT_STATUS / package.json / index.html 并部署。

---

## 6. 实现记录（4.14.0）

- **Agent Team（4 名 DeepSeek-Flash 子代理，均遇 429 后主会话接管）**：
  - `render-414-dev`：留下 `PostFX.js`（CombinedShader / CombinedAAGradePass / 初始尺寸 / bloom scale 覆写 / `_sizeComposer`）、`SceneManager.js`（初始尺寸、`_computePixelRatio`、`_applyPixelRatio` 防重、resize 判重、shadow cadence + `_shadowDirty`）、`Lighting.js`（texel snapping、灯架、`_envSignature`、SHADOW_RADIUS、dispose）的完整编辑；主会话逐项审查（FXAA 3.11 uniform / CombinedAAGradePass `setSize` / UnrealBloomPass 内部半分辨率与 `_applyBloomScale` 的尺寸推导 / 阴影快照逻辑 / 灯架方位 / 签名覆盖字段）并运行探针确认：high 4 pass、medium 3 pass、ultra 5 pass、high 30 帧内主场景阴影实际刷新 15 次。
  - `visual-414-dev`：留下 `SkySystem.js`、`Environment.js`、`OuterWorld.js`、`MaterialLibrary.js`、`textures.js` 的大部分改动；主会话修复了初版海面过曝发白（`shallowC` 线性值、`lagoon` / 菲涅尔 / sun path 系数收紧、夜间水体与泡沫压暗）、波浪波谷穿出草地基底产生的绿色条带（抬高 swell 偏移）、以及东侧海面被远丘 / 雪山 / 新 ridge 遮挡的问题（东侧 `px > 110` 排除），并复拍 day / dusk / night / rain / storm / beach day·dusk·night 共 10 张截图核对（无 console error）。
  - `sim-414-dev`：留下 `Pedestrians.js` 的网格 / 内联矩阵 / LOD / 格子复用改动；主会话删除未使用 `roles` 变量，逐行推导验证 `writeAffine / writePartRx / writePartRxRz` 与 `Euler XYZ → Quaternion → Matrix4` 的等价性（含雨伞、包、头饰），并通过全量 e2e（行人渲染、出租 / 乘客、警察、搭话吐槽、雨伞）。
  - `geometry-414-dev`：留下 `props.js` 的 `treeBlobParts / treeBlossomParts / bushParts` 抽取（City / CityGrid 的 InstancedMesh 未及实施）；主会话移除未使用 import，并在 `Collectibles.js` 关闭宝箱盖 / 纪念品阴影、在 `Environment.js` 合并飞机与云、在 `OuterWorld.js` 加深海面与纹理。
- **细节 / 偏差**：
  - PostFX 兼容字段：`this.grade` 在 high / medium 指向 `CombinedAAGradePass`（`setMood` 直接写其 uniforms），`this.fxaa` 也指向该 pass，`this.bloom` 仍为 `UnrealBloomPass`；`low` 无 composer 直接渲染。
  - CombinedShader 的 `resolution` 为物理像素倒数（`1 / (width × pixelRatio)`），`ApplyFXAA` 与 three 的 FXAA 3.11 一致；dither 幅度 1/255，不改变 8-bit 输出以外任何逻辑。
  - Bloom：high `bloomScale 1.0` → bright RT 为半分辨率（1440×900 → 720×450，与旧版一致）；ultra `bloomScale 2.0` → 全分辨率（1440×900），真正 2× 基准；`_updateBloom` 夜间更亮（0.68× → 1.26×）。
  - 阴影：`PCFShadowMap` 始终 5 tap，radius 放大只改变采样分布；texel snapping 使用与 `THREE.Matrix4.lookAt` 一致的基（`right = normalize(cross(up, d))`、`up = cross(d, right)`），吸附 right/up 投影并保留光向深度；跟随仍按 4 m 量化。
  - 自适应分辨率：headless 1440×900 @ DPR 1 下基线 fps ~44（`<46`），探针中曾自然降到 0.9 → 0.74 → 0.6；压力基线测量窗口（`startRun` 后约 3.8 s 内）实测 `_dynamicScale = 1.0`，故基线数字为满分辨率结果；恢复需连续两次 >56 fps，每次 +0.08（步进 0.02 量化）。
  - 行人矩阵：`bob` 同时进入 Body 平移 y 与局部偏移（与原版一致）；`m.legs` 索引 `i*2`（左，rot +sw，x −0.105）/ `i*2+1`（右，rot −sw，x +0.105）；手持 `armExtra` 只加在右臂；`photoT > 0` / vendor 摆臂两臂同时覆盖；`hair / bun / cap / hat` 位移沿头部矩阵列向量相乘。
  - `_walkBlocked` 只用 1 m 格子做保守方块（含 `WG_R 0.32` 膨胀与 `WALK_CIRCLES / TREE_TRUNKS` 外接方块），因此 `canWalkFast` 为真必然是 `isCityWalkable` 的真子集；半径 > 0.3 m 的调用（例如载具 / 推车）自动回退精确查询。
  - 测试稳定性（不改变断言强度，只把墙钟固定 sleep 换成轮询 / 逐帧采样）：`city412` 投掷挥臂改为 360 ms 内按 rAF 采样 `|mount.rotation.y|` 峰值（阈值仍 >0.2），接取回旋镖改为轮询至 `boomerangs.length === 0`（≤4.5 s）；`city48` 石子过期改为轮询 `shots.length === 0`（≤3 s）后再读回收状态；`city413` 在传送到套圈摊位后等待 600 ms 让 0.3 s 节拍的地标发现奖励（沙滩假日 +40 金币）先结算，再重置金币并读取 `coinsBefore`。
  - 未新增 / 修改存档字段，成就仍 103 项，单元测试 37 文件 461 用例、e2e 16 文件 74 用例不变。

## 7. 验证结果（4.14.0）

- **Vitest**：**37 文件 / 461 用例全部通过**（无新增 / 删除用例）。
- **依赖图**：`node tests/tools/dep-graph.mjs` → **99 模块 / 297 边 / 0 循环 / 0 缺失导入**（`SkySystem.js → textures.js`、`OuterWorld.js → textures.js` 新增导出引用，+1 边）。
- **构建**：`pnpm build` 与子路径构建（`GITHUB_ACTIONS=true GITHUB_REPOSITORY=violet-evergarden/game_3d`）通过；app JS `index-Dp5gsV0b.js` **928.72 kB / gzip 307.87 kB**（4.13：`index-CHBaAoFo.js` 895.31 kB / 296.85 kB，+33.41 kB / +11.02 kB —— 新增水面 / 天空 / 组合后处理 shader 与程序化纹理绘制代码，运行期纹理仍是代码生成）；`three-vendor-BUQ2vwif.js` **686.92 kB / gzip 193.04 kB**、CSS `index-DmjrLc7k.css` **119.13 kB / gzip 23.76 kB**、HTML **37.59 kB / gzip 11.39 kB**（4.14 meta 更新后；子路径 HTML 37.61 kB / gzip 11.40 kB，资源前缀 `/game_3d/assets/`，无 1500 kB 体积警告）。
- **浏览器探针（`/tmp/probe_414.mjs` · 1440×900 · DPR 1 · high）**：
  - 后处理 pass：high `[RenderPass, UnrealBloomPass, OutputPass, CombinedAAGradePass]`（4，`gradeMix 1`，bloom bright **720×450**，strength 0.177 日间）；medium `[RenderPass, OutputPass, CombinedAAGradePass]`（3，`gradeMix 0.75`，无 bloom）；ultra `[RenderPass, UnrealBloomPass, OutputPass, ShaderPass, SMAAPass]`（5，bloom bright **1440×900**）；low 无 composer 直渲。
  - 阴影：high `shadowEvery = 2`，30 帧内主场景阴影实际刷新 **15** 次；medium 2 / low 3 / ultra 1。
  - 环境贴图签名：静态天空 4.2 s 内仅 1 次重烤，切换 `setTimeOfDay` 后 3.2 s 内 2 次。
  - 自适应分辨率：`scale 0.9 → 0.74 → 0.6`（下限钳制，canvas 1440×900 → 1094×684），连续 2 次高帧率后 `0.6 → 0.68 → 0.76` 恢复，`setDynamicScale(1)` 回到 1440×900。
  - 雷达每日标记缓存：相隔 400 ms 两次读取 `_radarDaily` 为同一对象（`day = 2026-12-22`，含站点数据）。
  - 探针全程 `ERRORS []`。
- **压力测试**（`tests/tools/stress.mjs` · 最终 4.14 构建 · headless Chromium 1440×900 · high 档 · `ERRORS none`）：

| 场景 | 4.14 FPS | 4.13 FPS | 4.14 平均帧 / p95 | 4.14 calls / 三角 | 行人更新 ms | `_updatePlaying` ms | 渲染提交 ms |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 基线（158 NPC / 5 车） | **43.9** | 37.9 | 22.8 / 26.6（旧 26.4 / 40.3） | 422 / 1.58 M（旧 427 / 1.57 M） | **0.86**（旧 2.00） | **0.90**（max 3.4；旧 1.52 / 9.5） | 19.00（旧 19.69） |
| 100 辆车（105 车，spawn 18.1 ms / 旧 25.7） | 42.7 | 34.5 | 23.4 / 29.1 | 460 / 1.72 M（旧 466） | 1.48（旧 3.12） | 2.37（max 7.9；旧 3.42 / 15.3） | 16.21（旧 18.29） |
| 200 个 NPC | 41.5 | 36.2 | 24.1 / 41.7 | 405 / 1.67 M（旧 413） | 0.77（旧 1.41） | 0.78（max 2.8；旧 1.01 / 4.7） | 21.06（旧 23.37） |
| 500 动态对象 Instanced（独立 Mesh 对照） | 39.5（41.1） | 38.3（38.2） | 25.3 / 46.1（24.3 / 33.4） | 430（566）/ 1.62 M（旧 431 / 571） | 2.60（1.41） | 2.29（max 12.7）/ 4.52（max 281.5） | 15.68 / 15.65（旧 20.46 / 20.50） |
| 5 星通缉（4 警车活动） | 32.4 | 35.6 | 30.9 / 51.5 | 399 / 1.63 M（旧 407） | 1.89（旧 1.83） | 4.57（max 143.9；旧 1.83 / 12.2） | 17.44（旧 20.83） |
| 480 粒子持续 | 39.0 | 34.7 | 25.6 / 42.9 | 383 / 1.60 M（旧 397） | 0.89（旧 1.10） | 3.30（max 53.9；旧 1.67 / 7.1） | 16.53（旧 21.24） |
| 组合极端（200 NPC + 105 车 + 4 警车 + 480 粒子 + 6 灯） | 44.9 | 44.5 | 22.3 / 35.2 | 311 / 1.38 M（旧 319 / 1.40 M） | 1.35（旧 1.21） | 2.40（max 20.9；旧 1.33 / 2.4） | 14.22（旧 17.33） |

- 灯光对照：before 42.0 / x6 42.2 / x12 40.4 / after 33.7 FPS（calls 386–390，动态点光无显著额外开销）；堆内存 107–134 MB；`ERRORS none`。
- **固定满分辨率对照探针**（1440×900 @ DPR 1，`_updateAdaptiveQuality` 置空，2.4 s 测量窗口）：**43.8 FPS / 22.8 ms / p95 25.8 / 419 calls / 1.56 M 三角 / 行人 1.33 ms / `_updatePlaying` 1.75 ms**（自适应开启时同窗口 44.0 FPS / 419 calls 且 `_dynamicScale` 保持 1.0）→ 基线提升不是降分辨率换来的，而是阴影节拍 + 后处理合并 + 行人热路径优化。
- **Playwright**：全量 e2e（16 文件 / 74 用例）首轮 **71 通过 / 3 失败**，失败全部为墙钟计时敏感用例（非功能回归）：`city412` 单次读取 `mountY` 落在挥臂零交叉 / 帧卡顿附近、`city413` 传送到沙滩后 0.3 s 地标计时恰好吃到「沙滩假日 +40」金币、`city48` 石子过期固定 1 s 睡眠被帧卡顿（dt 0.1 clamp）拖慢。按既有稳定性加固惯例：前两者改为逐帧 / 轮询采样，后者在传送后先等地标奖励结算再重置金币；3 个 spec 复跑 **12/12 通过**；随后对最终构建全量复跑：**16 文件 / 74 用例全部通过（10.8m，`74 passed`，`EXIT:0`）**。
- **截图**：`docs/screenshots/visual-opt-sunset.jpg`（黄昏沙滩海面与落日反射）、`visual-opt-ocean.jpg`（白天浅海分区 / 细风纹 / 岸线泡沫）、`visual-opt-night.jpg`（夜空 / 星空与街景灯光）、`visual-opt-storm.jpg`（雷暴夜雨与湿地反光）。

## 8. 简化项 / 4.15 候选（非阻塞）

- **静态几何合批未完全实施**：街道树（16 棵）、公园 / 广场树与灌木仍是每棵 2–3 个 Mesh（`createTree`），CityGrid 67 / PelicanRider 50 / Collectibles 25 个主 pass draw calls 仍是下一步主要空间；`props.js` 已抽出 `treeBlobParts / treeBlossomParts / bushParts` 与 `Environment.js` 的云 / 客机合批模式可直接复用；树木摆动（`swayItems`）需要实例矩阵逐帧更新或 shader sway 方案。
- **自适应分辨率**：降档 / 恢复按 2.4 s 节拍与固定阈值（34 / 46 / 56 fps），档位切换时 render target 尺寸重建可能有一帧卡顿（e2e 计时敏感用例已加固）；只降低 3D 画布分辨率，HUD / 雷达为原生 CSS / 2D canvas。
- **阴影**：high 档每 2 帧刷新（快速移动阴影最多滞后 1 帧）；未引入级联阴影或阴影缓存；低 / 中档 cadence 与 4.13 一致（3 / 2 帧）。
- **水面**：无平面反射 / 屏幕空间反射，仍为解析着色 + 天空渐变采样；夜间泻湖颜色为线性近似调色；雨滴为程序化亮点而非涟漪。
- **环境贴图签名**：按 1/64 量化，昼夜自动推进或天气过渡仍会定期重烤 PMREM（间隔仍按档位 6 / 4 / 2.4 / 1.4 s 节流）；签名仅跳过静止天空的无效重烤。
- **Bloom 观感**：radius 0.5 → 0.52、threshold 1.32 → 1.36、强度曲线 0.72 + 0.5n → 0.68 + 0.58n 为观感微调，未做逐帧自动曝光。
- 4.13 及更早简化项保持有效；4.14 不新增业务功能，存档与成就数据不变。
