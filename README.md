# 环岛鹈鹕 · Pelican Roundabout

> 一只长着红色大嘴的可爱鹈鹕，骑着青绿色小单车，在城市环岛上绕圈、躲车、叼鱼、刷最高分！

一款使用 **Three.js** 从零手写的 3D 卡通休闲小游戏。所有模型、场景、贴图与音乐音效都在浏览器里**程序化生成**，不需要任何后端、数据库、付费 API 或外部素材，构建后可直接托管在 **GitHub Pages** 上免费畅玩。

![主菜单](docs/screenshots/menu.jpg)

| 追尾视角 · 边骑边叼鱼 | 冲刺加速 · 撞开挡路汽车 |
| --- | --- |
| ![游戏画面](docs/screenshots/gameplay.jpg) | ![冲刺](docs/screenshots/boost.jpg) |
| 一键切换俯视全岛 | 暂停菜单 |
| ![俯视视角](docs/screenshots/overhead.jpg) | ![暂停](docs/screenshots/pause.jpg) |

<p>
  <img src="docs/screenshots/mobile-menu.jpg" width="30%" alt="手机竖屏首页" />
  &nbsp;
  <img src="docs/screenshots/mobile-gameplay.jpg" width="30%" alt="手机竖屏游戏画面" />
</p>

---

## 一、项目介绍

《环岛鹈鹕》把「圆形环岛」做成了完整的三车道跑酷赛道：

- 鹈鹕骑着自行车沿环岛**逆时针持续绕圈**，车头永远顺着道路切线，变道时平滑插值并自然倾斜。
- 环岛上不断驶来**轿车、出租车、公交车、快递车、跑车**，部分车辆会从入口道路**汇入环岛**。
- 道路上漂浮着**小鱼（+10）、金鱼（+30）、鱼王（+100）**，每完成一圈额外奖励 **+100 分**。
- 收集**冲刺、护盾、磁铁、香蕉皮**四种道具，应对越来越拥挤的车流。
- 3 颗爱心，撞车或撞上施工路障会掉一颗；掉光后进入结算界面。
- 难度按时间分为 5 个阶段，180 秒后进入「高速挑战」。
- 支持桌面键盘、手机触控按钮与左右滑动，支持追尾 / 俯视双视角与适度缩放。
- 最高分、音乐/音效开关、画质、左手模式等设置保存在浏览器 `localStorage` 中，无需登录。

### 美术与角色

- **主角鹈鹕**：全部由 Three.js 几何体程序化拼装 —— 圆滚滚的身体、长脖子、大眼睛（会眨眼）、标志性的橙红色长嘴与**鼓鼓的红色喉囊**、红色围巾、白羽毛翅膀、橙色蹼脚，骑在带辐条车轮、链条、挡泥板、后货架、车灯、车座和黄铜车铃的自行车上。
- **骑行动画**：车轮与曲柄持续旋转、蹼脚踩踏板、翅膀用双骨骼 IK 始终握住车把、身体随踩踏起伏、变道倾斜、加速前倾、围巾随风飘动、眨眼、叼鱼吞咽（喉囊鼓动）、碰撞夸张弹跳。
- **城市环岛**：三条同心车道、虚线、导向箭头、斑马线、停止线、四条入口/出口道路、红白相间路缘石、人行道与绿化带；中央岛有喷泉、金色跃鱼雕塑、睡莲、四组花坛、四棵不同颜色的树、长椅、公园灯和 8 个散步的市民。
- **外围城市**：16 栋面向环岛的卡通商铺与旅馆（鹈鹕咖啡、面包房、鱼市、单车行、书店、花店、冰淇淋、披萨屋、果汁吧、海风旅馆、玩具屋、寿司店、甜品屋、彩虹公寓）、14 栋中高层公寓与办公楼、12 栋远景天际线高楼；街区里还藏着一个带池塘、木栈道、小鸭子的「口袋公园」，一个带车位线、停放车辆、岗亭的**停车场**，以及「鹈鹕步行街」欢迎拱门、咖啡座、遮阳伞、公交站、路牌、路灯、行人和丰富的行道树。
- **远山、云朵、海鸥**与柔和雾效，共同构成明亮清新的 Low Poly 卡通世界。

---

## 二、技术栈

| 分类 | 技术 |
| --- | --- |
| 3D 渲染 | [Three.js](https://threejs.org/) `0.187`（WebGL2） |
| 构建工具 | [Vite](https://vite.dev/) `8` |
| 包管理 | [pnpm](https://pnpm.io/) `12` |
| 游戏逻辑 | 原生 JavaScript ES Modules |
| 界面 | HTML5 + CSS3（无 UI 框架） |
| 音频 | Web Audio API 实时合成（原创旋律 + 音效 + 骑行环境声） |
| 存储 | `localStorage`（最高分、设置、统计） |
| 自动部署 | GitHub Actions + GitHub Pages |

严格约束：**无后端、无数据库、无付费 API、无登录、无 Docker、无外部音频/图片资源**。

---

## 三、本地运行

### 环境要求

- Node.js **20.19+**（Vite 8 要求；推荐 Node 22 LTS 或更新版本）
- pnpm（`npm install -g pnpm` 或 `corepack enable`）

### 安装与启动

```bash
pnpm install
pnpm dev
```

打开终端提示的地址（默认 <http://localhost:5173/>）即可游玩。

### 构建与本地预览

```bash
# 生产构建，产物输出到 dist/
pnpm build

# 本地预览生产版本
pnpm preview
```

`pnpm preview` 默认在 <http://localhost:4173/> 提供预览。如果想在本地模拟 GitHub Pages 的**项目子路径**，可以带上与 Actions 相同的环境变量：

```bash
GITHUB_ACTIONS=true GITHUB_REPOSITORY=你的用户名/仓库名称 pnpm build
GITHUB_ACTIONS=true GITHUB_REPOSITORY=你的用户名/仓库名称 pnpm preview
# 访问 http://localhost:4173/仓库名称/
```

> 页面首次加载后即可看到 3D 主菜单；浏览器要求用户先进行一次点击 / 按键 / 触摸才会解锁声音，这是正常的自动播放限制。

---

## 四、操作说明

### 桌面端

| 按键 | 功能 |
| --- | --- |
| `A` / `←` | 向左（内侧）切换车道 |
| `D` / `→` | 向右（外侧）切换车道 |
| `W` / `↑` | 加速（按住） |
| `S` / `↓` | 减速（按住） |
| `空格` | 冲刺（有冷却时间，冲刺中撞开汽车与路障不扣血） |
| `C` | 切换追尾视角 / 俯视视角 |
| `Esc` | 暂停 / 继续；弹窗打开时关闭弹窗 |
| `Enter` | 开始游戏 / 暂停时继续 / 结算后再玩一次 |
| 鼠标滚轮 | 适度缩放摄像机（追尾与俯视视角均生效） |

屏幕底部的控制栏也可以直接用鼠标点击或按住。

### 移动端

- **左右滑动**游戏画面：切换车道。
- 左下角虚拟按钮：**左移 / 右移 / 减速**。
- 右下角虚拟按钮：**冲刺**（点击）与**加速**（按住）。
- 右上角：切换俯视视角、暂停。
- 设置中可开启「左手操作」，将左右两组按钮整体对调。

所有 UI 与触控区域均适配刘海屏安全区、横屏与竖屏。

---

## 五、玩法与规则

### 1. 得分

| 来源 | 分数 |
| --- | --- |
| 小鱼（蓝色） | +10 |
| 金鱼（金色，带光环） | +30 |
| 鱼王（粉紫色，戴皇冠，体型更大） | +100 |
| 完成一圈 | +100 |

- 分数实时显示在左上角，并同步显示「历史最高分」。
- 游戏结束时自动比较并保存最高分；打破纪录会触发「新纪录」结算特效。
- 最佳成绩不需要登录，仅保存在当前浏览器。

### 2. 生命与碰撞

- 初始 **3 颗爱心**；撞到汽车或施工路障会扣除 1 颗，并获得约 1.8 秒无敌时间（角色闪烁）。
- 碰撞后触发夸张弹跳动画、镜头震动、爆炸粒子、红屏闪烁与合成碰撞音效。
- 生命归零后播放短暂慢动作，再弹出结算界面（本次得分、收集鱼数量、完成圈数、历史最高分、坚持时间）。
- **护盾**可抵挡一次碰撞（连路障也可以挡下）；**冲刺**期间撞上汽车或路障会直接将其撞开，不扣血。

### 3. 特殊道具（道路上随机刷新）

| 道具 | 效果 |
| --- | --- |
| ⚡ 冲刺 | 2.8 秒高速冲刺（约 61 km/h），冲刺期间可撞开汽车与施工路障；冷却 7 秒 |
| 🛡 护盾 | 10 秒内抵挡一次碰撞 |
| 🧲 磁铁 | 8 秒内把周围车道的小鱼、金鱼、鱼王吸向自己 |
| 🍌 香蕉皮 | 让附近最多 34 米内的汽车原地打滑转圈，不再造成碰撞 |

标题栏左侧显示当前生效的道具与倒计时进度条；冲刺按钮外圈显示冷却充能环。

### 4. 难度曲线

| 游戏时间 | 阶段 | 变化 |
| --- | --- | --- |
| 0–30 秒 | 入门阶段 | 4 辆汽车，基础速度，少量车流 |
| 30–60 秒 | 车流增多 | 汽车目标数量提升至 6 辆，汇入车辆变多 |
| 60–120 秒 | 车流提速 | 目标 8 辆，整体车速平滑提升（约 1.2 倍角速度） |
| 120–180 秒 | 特殊障碍 | 目标 10 辆，出现**移动的施工路障车**（橙白路障 / 路锥小车），跑车比例提升 |
| 180 秒以后 | 高速挑战 | 目标 12 辆，车速约 1.48 倍，路障车与跑车更常见 |

速度倍率使用指数平滑过渡，不会在阶段切换时突然飙升。

### 5. 公平性设计（不会出现无解封路）

这是本项目最看重的玩法细节：

1. **统一角速度**：所有环岛车辆与施工路障车共享同一个角速度 ω（随难度平滑缩放），因此它们在环岛上的**相对角度间距永远不变**——不会出现不同车道车辆各自加速、逐渐并排把三条车道同时堵死的情况。
2. **扇区占用法**：把环岛离散成 48 个扇区，每辆车（含车身长度与 **3.2 米安全缓冲**）占住自己车道对应的扇区。任何新车 / 新路障只有在其覆盖的所有扇区中，**三条车道不会同时被占用**时才允许刷新。
3. **入口汇入**：从入口驶入的车辆在整个汇入过程中同样以 ω 前进，因此刷新时验证过的“始终有一条空车道”在它的整个生命周期里都成立。
4. **玩家领先 + 平滑变道**：玩家基础速度高于车流，变道使用 0.34 秒平滑插值（不是瞬移），任何时刻都至少有 3 个车身以上的反应空间。

项目自带的自动化快进测试以 3.2 米缓冲连续检查 210 秒（4 个难度阶段、5 种车型、最多 3 辆路障车），三车道完全封死的帧数为 **0**。

---

## 六、音频说明

所有声音都在 `src/audio/AudioManager.js` 中使用 Web Audio API 实时合成，没有任何外部音频文件：

- **背景音乐**：原创 8 小节循环小调（C–Am–F–G），112 BPM，包含三角波贝斯、马林巴和弦分解、旋律、底鼓、刷子沙锤与木鱼，使用 30 ms 预调度时钟循环播放；暂停时自动压低音量，切到后台时挂起 `AudioContext`。
- **音效**：车铃（双响金属泛音）、小鱼 / 金鱼 / 鱼王的递进收集音、四种道具音效、冲刺升调扫频、汽车喇叭、碰撞重低音 + 噪声、护盾弹开、路障撞击、完成一圈的铃声、开始号角、结束的滑稽下行“哇哇”音、新纪录小号角等。
- **骑行环境声**：随速度变化的轮胎滚动噪声与冲刺喷气噪声。

音乐与音效可分别开关（首页右上角按钮、暂停面板、设置弹窗都会同步状态），首次用户交互后才会创建并恢复 `AudioContext`。

---

## 七、性能优化

- **静态合批**：路面、标线、人行道、屋顶设备、长椅、路灯、花丛、车辆部件等通过 `GeometryBatch` 按材质合并；建筑使用重新分组的三材质盒体（6 个绘制组 → 3 个）。
- **实例化**：车道虚线、导向菱形、花朵、交通标志牌、外围树木使用 `InstancedMesh`；所有路灯暖光合并为 1 个 `Points` 点云。
- **单网格模型**：自行车车轮、眼睛、鱼、海鸥、小鸭子、碰撞粒子等采用顶点色合并；粒子系统全部 420 个粒子只占 1 次绘制调用。
- **阴影策略**：仅前排建筑（半径 50 m 内）投射阴影；中 / 低画质隔帧更新阴影贴图，低画质使用 1024 阴影贴图。
- **HUD 合成优化**：游戏中的 HUD 不使用 `backdrop-filter`（大面积实时模糊会让集成显卡掉帧），改用高不透明度纸面 / 墨色底色；毛玻璃只保留在暂停与弹窗层。
- **自适应分辨率**：持续监测平均 FPS，低于 42 时自动降低渲染像素比（最低约 62%）；「自动」画质会按设备类型、核心数与内存选择流畅 / 均衡 / 精致。
- **绘制调用实测**：在 2019 款 Intel Iris Plus 集成显卡、1440×900 分辨率下，游玩过程稳定在 **59–60 FPS**（`requestAnimationFrame` 帧时间 p95 ≈ 16.8 ms）。
- **固定资源 & 无泄漏**：实体（车辆、鱼、道具、路障）全部对象池化复用；共享几何体与材质；`deltaTime` 驱动全部动画；标签页隐藏时自动暂停并挂起音频。

---

## 八、项目结构

```text
pelican-roundabout/
├── public/
│   ├── favicon.svg
│   └── assets/                  # 贴图与音频全部运行时程序化生成，目录保留
│       ├── textures/
│       └── audio/
├── src/
│   ├── main.js                  # 入口：启动 Game，WebGL 失败兜底
│   ├── game/
│   │   ├── Game.js              # 总控：状态机、输入、玩法、HUD 驱动
│   │   ├── GameState.js         # MENU / PLAYING / PAUSED / GAME_OVER
│   │   ├── GameLoop.js          # 全局唯一的 requestAnimationFrame 循环
│   │   ├── CollisionSystem.js   # 玩家碰撞圆与车辆 / 路障 / 鱼 / 道具检测
│   │   ├── ScoreSystem.js       # 分数、鱼类统计、圈数、最高分持久化
│   │   ├── DifficultySystem.js  # 5 阶段难度曲线与平滑速度倍率
│   │   ├── SpawnSystem.js       # 车流 / 鱼群 / 道具 / 路障刷新与池管理、公平算法
│   │   └── constants.js         # 环岛几何、玩法数值、极坐标工具
│   ├── scene/
│   │   ├── SceneManager.js      # Renderer、Scene、Camera、尺寸 / 像素比
│   │   ├── Environment.js       # 天空穹顶、云朵、远山、海鸥、地面
│   │   ├── Roundabout.js        # 环岛道路、标线、入口、中央岛、喷泉、路牌
│   │   ├── City.js              # 商业街、公寓、公园、停车场、行道树与树木实例
│   │   ├── Pedestrians.js       # 散步的市民与简单行走动画
│   │   ├── CameraController.js  # 主菜单环绕、追尾、俯视混合、缩放与震动
│   │   ├── Lighting.js          # 日光、半球光、补光、阴影与环境贴图
│   │   ├── Effects.js           # 单绘制调用粒子系统
│   │   ├── palette.js           # 共享材质库
│   │   ├── props.js             # 树、长椅、路灯、花丛等道具工厂
│   │   └── textures.js          # Canvas 程序化贴图（立面、标牌、路面…）
│   ├── characters/
│   │   ├── Pelican.js           # 鹈鹕角色建模、护盾、叼鱼
│   │   ├── Bicycle.js           # 自行车建模、车轮 / 曲柄 / 车把 / 车铃
│   │   └── PelicanAnimation.js  # 骑行动画状态与双骨骼 IK
│   ├── entities/
│   │   ├── TrafficCar.js        # 5 种车辆原型、对象池实体、统一角速度运动
│   │   ├── Fish.js              # 小鱼 / 金鱼 / 鱼王与磁铁吸附
│   │   ├── PowerUp.js           # 冲刺 / 护盾 / 磁铁 / 香蕉皮道具
│   │   └── SpecialObstacle.js   # 移动施工路障车（路障 + 路锥）
│   ├── controls/
│   │   ├── KeyboardControls.js  # 键盘输入
│   │   └── TouchControls.js     # 虚拟按钮 + 滑动变道（Pointer Events）
│   ├── ui/
│   │   ├── Menu.js / HUD.js / PauseMenu.js / GameOver.js / Modals.js
│   │   └── icons.js             # 原创 SVG 图标与 Logo
│   ├── audio/
│   │   └── AudioManager.js      # Web Audio 合成器、音乐调度器、环境声
│   ├── utils/
│   │   ├── math.js / three.js   # 数学与 Three.js 工具、几何合批、IK
│   │   └── storage.js           # localStorage 安全读写
│   └── styles/
│       └── main.css             # 全套响应式卡通 UI 样式
├── docs/screenshots/            # README 展示截图
├── .github/workflows/deploy.yml # GitHub Actions 自动构建并发布 Pages
├── index.html
├── package.json
├── pnpm-lock.yaml
├── vite.config.js
└── README.md
```

> 贴图、渐变、建筑立面招牌、车辆涂装、音乐、音效全部在运行时由代码生成，所以 `public/assets/` 下无需任何二进制素材。

---

## 九、发布到 GitHub Pages

项目已内置自动部署工作流 `.github/workflows/deploy.yml`。**不需要手动修改仓库名称或 base 路径**：`vite.config.js` 会在 GitHub Actions 中读取 `GITHUB_REPOSITORY` 自动得到 `/<仓库名>/`；如果是 `用户名.github.io` 用户站点仓库则自动使用 `/`。

### 部署步骤

1. 在 GitHub 上新建一个空仓库（例如 `pelican-roundabout`）。
2. 在项目根目录初始化 Git 并推送：

```bash
git init -b main
git add .
git commit -m "feat: build pelican roundabout game"
git remote add origin https://github.com/你的GitHub用户名/你的仓库名.git
git push -u origin main
```

3. 打开 GitHub 仓库页面，进入：

   **Settings → Pages → Build and deployment**

   将 **Source** 设置为：

   **GitHub Actions**

4. 之后每次推送到 `main` 分支（或手动触发 `Deploy to GitHub Pages` 工作流），GitHub Actions 会自动：

   `checkout → 安装 pnpm 与 Node.js → pnpm install --frozen-lockfile → pnpm build → 上传 dist → 部署到 GitHub Pages`

5. 等待 Actions 跑完（通常 1–2 分钟），访问：

```text
https://你的GitHub用户名.github.io/你的仓库名/
```

> 用户站点仓库（仓库名形如 `用户名.github.io`）发布地址为 `https://你的GitHub用户名.github.io/`。

### 部署兼容性检查清单

- [x] 开发环境 base 为 `/`，GitHub Pages 项目站点 base 为 `/<仓库名>/`，用户站点为 `/`。
- [x] JS、CSS 全部由 Vite 按 base 注入哈希路径。
- [x] favicon 使用 `./favicon.svg` 相对路径，在子路径下同样有效。
- [x] 所有贴图与音频运行时生成，不存在丢失的静态资源与外链。
- [x] 单页应用，刷新任意路径都回到 `index.html`，不会出现 404。
- [x] 已使用 `GITHUB_ACTIONS=true GITHUB_REPOSITORY=xxx/yyy pnpm build && pnpm preview` 在 `/yyy/` 子路径下验证：首页、资源、游戏开始与刷新均无 404 或控制台错误。

### 首次部署报错 `Get Pages site failed ... Not Found`？

这是仓库的 Pages 站点尚未创建导致的（`GET /repos/{owner}/{repo}/pages` 返回 404），不是构建或代码错误。任选下面一种方式解决后，重新运行工作流即可：

**方式 A（推荐，一次性手动开启）**

1. 打开仓库页面：**Settings → Pages → Build and deployment**。
2. 将 **Source** 切换为 **GitHub Actions**（如果页面提示需要先选择 Source，按提示确认）。
   - ⚠️ 不要选择 **Deploy from a branch**：那会把仓库源码根目录直接发布出去，页面会一直停在「正在搭建环岛…」，控制台报 `/src/main.js` 404。本项目必须发布 Vite 构建产物 `dist/`。
3. 回到 **Actions → Deploy to GitHub Pages**，点击 **Re-run jobs**、**Run workflow**，或再推送一次提交。
4. 部署完成后访问 `https://<用户名>.github.io/<仓库名>/`，线上 HTML 中的脚本应是 `/仓库名/assets/index-xxxx.js` 而不是 `/src/main.js`；若浏览器仍显示旧页面，请强制刷新或使用无痕窗口。

**方式 B（可选，自动启用 Pages）**

如果希望工作流自动创建 Pages 站点：

1. 在 GitHub 生成一个 Classic Personal Access Token（勾选 `repo` 权限）。
2. 在仓库 **Settings → Secrets and variables → Actions** 新建 Repository secret，名称为 `PAGES_TOKEN`，值为该 Token。
3. 重新运行工作流。`.github/workflows/deploy.yml` 中的 `Configure GitHub Pages` 步骤会在检测到 `PAGES_TOKEN` 时使用 `enablement: true` 自动启用 Pages。

> 说明：GitHub 不允许默认的 `GITHUB_TOKEN` 创建 Pages 站点，所以没有配置 `PAGES_TOKEN` 时必须使用方式 A。
> 另外，如果仓库是 **私有仓库** 且账号为 GitHub Free 计划，GitHub Pages 不可用，需要把仓库设为 Public 或升级计划；组织仓库还需要管理员允许 Pages 与 Actions。

### 工作流权限

工作流已声明：

```yaml
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: false
```

若仓库组织策略禁用了 GitHub Pages 或 Actions，请让仓库管理员在组织 / 仓库设置中允许 Pages 的 GitHub Actions 部署来源。

---

## 十、本地存储与隐私

本项目不采集、不上传任何数据，只在本机 `localStorage` 写入三项内容：

| Key | 内容 |
| --- | --- |
| `pelican_roundabout_best_v1` | 历史最高分 |
| `pelican_roundabout_settings_v1` | 音乐 / 音效开关、画质偏好、左手模式 |
| `pelican_roundabout_stats_v1` | 累计游玩局数、收集鱼总数、完成圈总数 |

设置中的「清除最高分记录」需要连续点击两次确认才会生效。

---

## 十一、常见问题

- **没有声音？** 浏览器要求首次交互后才能播放音频，请先点击页面或按任意键；并确认右上角的音乐 / 音效开关处于「开」。
- **画面卡顿？** 打开右上角设置，将画面质量改为「流畅」；游戏也会自动降低渲染分辨率以适应设备。
- **`pnpm preview` 打开空白 / 404？** 如果你用 `GITHUB_ACTIONS=true` 构建了子路径版本，请在预览时带上相同的 `GITHUB_ACTIONS` 与 `GITHUB_REPOSITORY` 环境变量；普通 `pnpm build` + `pnpm preview` 始终使用根路径 `/`。
- **手机上怎么变道？** 在游戏画面上左右滑动，或点击底部「左移 / 右移」按钮；加减速在屏幕左右两侧，冲刺在右下角。
- **支持哪些浏览器？** 支持 WebGL2 的现代浏览器：Chrome / Edge / Safari（iOS 15+）/ Firefox 的较新版本。

---

## 十二、致谢与说明

- 渲染引擎：[Three.js](https://threejs.org/)（MIT License）。
- 其余全部代码、3D 模型、UI、图标、音乐与音效均为本项目原创并在浏览器内实时生成。
- 欢迎自由游玩、学习与二次创作；祝你绕岛愉快，刷出新高分！ 🐟🚲
