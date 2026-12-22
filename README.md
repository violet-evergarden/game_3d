# 城市鹈鹕 · Pelican City Ride 4.14

> 一款 **GTA 风格**的 3D 卡通**开放世界**，而且是一座**会自己运转的城市**：车辆有目的地、按红绿灯通行、遇到拥堵会绕路、遇到行人会礼让；公交车沿固定线路停靠 19 个站点；150 多位居民按早中晚作息出门、吃饭、逛公园、泡电玩城；商店按时开门打烊；街头随时可能发生**街头赛车、交通事故、堵车、小偷抢劫、斗殴、警匪追逐、消防出勤、救护救援、城市节日和天气突变**——你可以参与，也可以旁观。再加上 2.0 的海港沙滩、昼夜天气、11 种车辆、6 处可进入室内、13 个任务、金币经济与车库改装，整座 Pelican City 真正「活」了起来！而 **3.1 视觉引擎升级** 则把整座城市搬进了新的 PBR 渲染管线：ACES Filmic 色调映射、动态天空 IBL、四套完整环境状态、完整特效库、四档画质（流畅 / 均衡 / 精致 / 极致）与显著的绘制调用优化，让 Low Poly 卡通世界拥有了独立游戏级的画面完成度与光影氛围。**4.0 长期成长系统** 则把自由探索升级为有长期目标的开放世界：等级 / 经验 / 技能树与特殊技能、全城收集品与图鉴、**10 种属性各异的自行车**、**6 类带 AI 对手的正式比赛**、**70 项成就**，以及支持版本化迁移与导出导入的 v4 存档。**4.1 城市职业与智慧城市** 又加入了可反复游玩的**出租车司机 / 快递配送**职业、**感应式自适应红绿灯与紧急车辆优先**、真实**拖车清理事故现场**、**雷达点击设置导航点**，以及随区域 / 时段 / 赛事 / 追捕变化的**自适应音乐与海岸环境声**。**4.2 街头特技、城市章节与海滨嘉年华** 则让城市更好玩也更有目标：骑车腾空的**转体 / 后空翻特技**与 3 处**特技飞坡**、6 章递进式**城市章节**与专属头衔、可以乘坐**摩天轮 / 旋转木马**的**沙滩嘉年华**，以及存档**自动备份 / 恢复**、暂停菜单快捷入口与 70 项成就。**4.3 质量与性能专项** 修复了章节主线数据断链（里程记录与路口发现未落盘）、保释弹窗软锁、导入 / 恢复不重开、开赛覆盖载具、警车清理遗漏等 20 余项缺陷，并将室内 / 事件点光源池化（消除运行时着色器重编译）、行人模拟耗时降低约 67%（2.94 → 0.95 ms）、嘉年华与坡道网格 112+ → 58。**4.4 玩法与体验更新** 带来 **3 个本地存档槽位 + 每槽位 3 份轮换自动备份**、**海滨嘉年华夜间烟花秀**（对象池粒子 + 合成烟花音效）、**警察钉刺带**（3★ 以上在车前路面部署，爆胎减速 / 打滑 / 冒烟 + 雷达警示）与 **玩家驾驶警车 / 救护车 / 消防车时的信号优先**，并完成首块架构拆分 `WaypointSystem.js`；同时修复骑乘嘉年华时开赛 / 接单冻结、环境循环声泄漏、导入记录 HTML 注入 / 非数字崩溃、竖屏追踪面板与速度表重叠、模态按钮与 toast 层级等问题。**4.5 成长与嘉年华更新** 带来 **自行车改装**（每种车型 3 条改装线 × 3 级，单车行直接购买并实时生效）、**幸运抽奖摊位**（¥5 加权奖池与头奖成就）、**乘坐摩天轮 / 旋转木马时城市继续运转**（车流 / 事件 / 巡逻照常，且不会被逮捕）与**夜间烟花观赏成就**，以及通关后日谈 **「传奇挑战」**（头衔「港城传奇」与丰厚奖励）。**4.6 GTA 化更新** 移除旧的道路积分与最高分体系，把角色生命值改为 **GTA 式 100 HP**（伤害数值化、40 点护盾吸收池、Second Wind、低血量告警、消耗品回血），并参考 GTA 重做 HUD 布局（左下小地图 + 绿色生命条 / 蓝色护甲条、右上金钱 / 通缉 / 时间天气、右下武器 / 速度表）与 WASTED / BUSTED 结算卡片。**4.7 街头战斗与嘉年华更新** 让右下角武器芯片真正可用：**近战武器系统**（修车厂车库「工具柜」购买棒球棍 / 撬棍 / 电击棍，按 `Q` 或点击芯片切换，各自拥有伤害 / 冷却 / 范围 / 击退 / 麻痹特性）、**沙滩 60 秒特技连招挑战**（转体 / 后空翻 / 连招计分、铜银金牌奖励、HUD 追踪面板与程序化挑战牌）、**海滨嘉年华「幸运套圈」时机小游戏**（第 4 摊位、3 环全中额外奖励），成就扩展至 **84 项**。**4.8 武器、特技与体验更新** 加入远程武器 **弹弓** 与投射物系统（5 件武器 · 车库「工具柜」5 卡商店）、**鹈鹕手持武器模型与挥击动画**（棒球棍 / 弹弓 / 撬棍 / 电击棍）、**沙滩 / 码头 / 球场三处特技挑战**（45 / 40 / 60 秒、独立奖牌线与每站最佳成绩）、**存档槽位重命名**与导出文件名、成就扩展至 **92 项**，并把 Three.js 拆为独立 vendor 包解决体积提示。**4.9 通缉与强化更新** 带来 **GTA 风格通缉搜捕圈**（警方最后目击区域 + 雷达红蓝脉冲圆环，跑出搜捕圈并保持低调才能脱身，五星逃脱成就）、**武器强化系统**（棒球棍 / 弹弓 / 撬棍 / 电击棍各 3 级：冷却 / 击退 / 射程 / 麻痹 / 石子速度提升，工具柜实时预览）、**嘉年华幸运套圈 3D 抛圈飞行**（彩色圆环沿弧线飞向套圈柱）与 **HudState 纯构建器抽离**，成就扩展至 **95 项**。**4.10 回旋镖与搜捕更新** 再添第 6 件可购买武器 **回旋镖**（¥520，掷出直飞后自动回旋，沿途可连续击倒多名混混，支持 3 级强化与「掷镖」HUD）、**警察视线遮挡与搜捕行为**（建筑阻挡目击，未目击时警车前往最后目击点搜索而非全知追踪）、**每日特技挑战与三站最佳成绩榜**（按本地日期轮换站点，当日首次完成额外 +¥120 / +60 EXP）与 **RideSystem 架构拆分**，成就扩展至 **99 项**。**4.11 搜捕与打卡更新** 深化警察 AI：警车只有在你处于前方约 ±70° **视野锥**内（9 米内除外）且视线未被建筑遮挡时才会目击，失去视线后警车会绕**最后目击点圆周搜索**，并修复玩家远离时警力生成 / 回收抖动；**回旋镖**新增手持模型与横扫投掷动作（第 5 件手持道具）；**每日特技挑战连续打卡**（`streak / best` 入档、连续 3 天 / 7 天成就「连战连捷 / 一周不辍」、章节面板连续天数与雷达今日站点标记）；抽离 **`WantedSystem.js`**，成就扩展至 **101 项**。 **4.12 体验与架构更新** 加入 **低血量屏幕边缘红色脉动警示**（≤25% 出现、≤10% 危急加速，可在设置关闭并随存档导入导出）、**回旋镖投掷期间手持道具自动隐藏**（接取 / 超时 / 清空后恢复）、**雷达每日挑战站点越界边缘标记**（纯函数 `radarRimMarker`，已完成变暗）与 **`StuntChallengeSystem.js` 抽离**。 **4.13 周挑战与搜捕更新** 加入**每周特技挑战**（ISO 周轮换站点、金牌线目标、首次达成 +¥200 / +150 EXP、章节面板本周卡片与 2 项周成就 → 103 项）、**警察深化**（搜捕圈内三环分散布点 + 路人**目击者报警**刷新最后目击点并加快增援）、**低血量合成心跳音效**、**回旋镖接取提示**与 **`RingTossSystem.js` 抽离**。 **4.14 画面与性能优化专项** 在不新增玩法、UI、成就与存档字段的前提下全面打磨渲染与模拟：后处理 high 档合并 FXAA + 调色（5 → 4 pass）、ultra bloom 真正全分辨率、阴影贴图 texel 对齐与 high 档隔帧刷新、自适应分辨率快速降档 / 持续高帧率恢复、行人 1 m 可行走网格 + 内联实例矩阵 + 远距 LOD（行人模拟 2.00 → 0.86 ms、主循环 1.52 → 0.90 ms、压力基线 37.9 → 43.9 FPS）、客机 / 云 / 小物件阴影合批，并重做银河星空与月面、分层海面与落日反射、车漆玻璃反射与全套程序化纹理细节。

一款使用 **Three.js** 从零手写的 3D 卡通休闲游戏。所有模型、场景、贴图、后处理与音乐音效都在浏览器里**程序化生成**，不需要任何后端、数据库、付费 API 或外部素材，构建后可直接托管在 **GitHub Pages** 上免费畅玩。

![主菜单](docs/screenshots/visual-menu.jpg)

| 步行开局 · 深色 HUD · 任务追踪器 · 金币与时钟天气 | 抢一辆跑车 · 开车上街（W 加速 / S 刹车倒车 / 空格鸣笛 / F 下车） |
| --- | --- |
| ![步行开局](docs/screenshots/gameplay.jpg) | ![开车](docs/screenshots/drive.jpg) |
| 极速漂移 · 胎烟与胎痕 · 漂移挑战任务进度 | 海港 · 立体停车楼与集装箱码头 |
| ![漂移](docs/screenshots/drift.jpg) | ![海港](docs/screenshots/harbor.jpg) |
| 高架桥 · 驶向海港的高速匝道 | 夜晚 + 雨天 · 亮窗、霓虹、车灯与路灯 |
| ![高架](docs/screenshots/viaduct.jpg) | ![夜雨](docs/screenshots/night-rain.jpg) |
| 海滩 · 遮阳伞、救生塔、灯塔与货轮 | 木栈码头 · 海鸥、渔船与小商贩 |
| ![沙滩](docs/screenshots/beach.jpg) | ![码头](docs/screenshots/pier.jpg) |
| 穿山隧道 | 夜间海港 · 立体停车楼与加油站灯火 |
| ![隧道](docs/screenshots/tunnel.jpg) | ![夜港](docs/screenshots/night-harbor.jpg) |
| 室内场景 · 鲜果便利店（鱼干便当 / 幸运鱼干） | 室内场景 · 星光电玩城（街机小游戏） |
| ![便利店室内](docs/screenshots/interior-shop.jpg) | ![电玩城室内](docs/screenshots/interior-arcade.jpg) |
| 任务面板（M）· 13 个任务 7 大分类 | 车库 · 车行 · 改装升级 · 取出驾驶 |
| ![任务面板](docs/screenshots/missions.jpg) | ![车库](docs/screenshots/garage.jpg) |
| 鹈鹕服装店 · 5 套服装（围巾配色 + 帽子） | 通缉 ★★★ · 通缉星级与警车追捕 |
| ![服装店](docs/screenshots/outfits.jpg) | ![通缉](docs/screenshots/police.jpg) |
| 一键俯视 · 7×7 街区 + 环城大道 + 东侧海港 | 暂停菜单 |
| ![俯视视角](docs/screenshots/overhead.jpg) | ![暂停](docs/screenshots/pause.jpg) |

| 4.14 · 黄昏海面 · 开阔海平线、浅海分区与落日反射 | 4.14 · 白天海面 · 细风纹、岸线拍岸泡沫与沙滩纹理 |
| --- | --- |
| ![4.14 黄昏海面](docs/screenshots/visual-opt-sunset.jpg) | ![4.14 白天海面](docs/screenshots/visual-opt-ocean.jpg) |
| 4.14 · 夜空 · 银河 / 星空与街景灯光 | 4.14 · 雷暴夜 · 雨夜氛围、湿地反光与亮窗 |
| ![4.14 夜空](docs/screenshots/visual-opt-night.jpg) | ![4.14 雷暴夜](docs/screenshots/visual-opt-storm.jpg) |
| 4.13 · 每周特技挑战 · 章节面板本周卡片（已完成 / 金牌线 24 分） | 4.13 · 目击者报警 · 路人旁犯罪触发通缉与「目击者报警！」 |
| --- | --- |
| ![每周特技挑战](docs/screenshots/visual-weekly-challenge.jpg) | ![目击者报警](docs/screenshots/visual-witness-alarm.jpg) |
| 4.12 · 低血量屏幕边缘红色脉动警示（8/100 HP 危急样式） | 4.12 · 设置 · 低血量警示开关（可关闭） |
| ![低血量警示](docs/screenshots/visual-low-hp.jpg) | ![设置低血量警示](docs/screenshots/visual-settings-lowhp.jpg) |
| 4.12 · 雷达每日挑战站点越界边缘标记 | 4.11 · 鹈鹕手持回旋镖 · 投掷姿态与 HUD「掷镖」 |
| ![雷达每日标记](docs/screenshots/visual-radar-daily.jpg) | ![手持回旋镖](docs/screenshots/visual-boomerang-held.jpg) |
| 4.11 · 每日连续打卡 · 章节面板「连续 4 天 · 最长 5 天」 | 4.11 · 3★ 通缉搜捕圈 · 雷达红蓝脉冲圆环 |
| ![每日连续打卡](docs/screenshots/visual-daily-streak.jpg) | ![搜捕圈](docs/screenshots/visual-police-search.jpg) |
| 4.10 · 回旋镖一次放倒两名混混 · 成就横幅与 HUD「掷镖」 | 4.10 · 每日特技挑战 · 章节面板每日卡片与三站最佳榜 |
| ![回旋镖](docs/screenshots/visual-boomerang.jpg) | ![每日挑战](docs/screenshots/visual-daily-challenge.jpg) |
| 4.10 · 6 卡五金工具柜 · 回旋镖 Lv.2 使用中 | 4.9 · 武器强化 · 工具柜 3 级强化进度与实时数值 |
| ![武器柜 4.10](docs/screenshots/visual-weapon-locker-410.jpg) | ![武器强化](docs/screenshots/visual-weapon-upgrades.jpg) |
| 4.9 · 通缉搜捕圈 · 雷达红蓝脉冲圆环与 3★ 通缉 | 4.9 · 嘉年华套圈 3D 抛圈飞行 · 圆环弧线飞向套圈柱 |
| ![通缉搜捕圈](docs/screenshots/visual-wanted-search.jpg) | ![3D 抛圈](docs/screenshots/visual-ring-flight.jpg) |
| 4.8 · 弹弓远程命中（石子 / 麻痹 / 武器芯片「弹射」） | 4.8 · 手持撬棍近战 · 武器模型与挥击动画 |
| ![弹弓](docs/screenshots/visual-slingshot.jpg) | ![手持撬棍](docs/screenshots/visual-weapon-held.jpg) |
| 4.8 · 码头特技挑战 · 45 秒 HUD 追踪面板与飞坡 | 4.8 · 存档槽位重命名 · 3 槽位内联改名与导出 |
| ![码头特技挑战](docs/screenshots/visual-stunt-quay.jpg) | ![槽位改名](docs/screenshots/visual-save-rename.jpg) |
| 4.8 · 五金工具柜 · 5 件武器（含远程弹弓） | 4.7 · 修车厂工具柜 · 近战武器商店（棒球棍 / 撬棍 / 电击棍） |
| ![武器商店 4.8](docs/screenshots/visual-weapon-locker-48.jpg) | ![武器商店](docs/screenshots/visual-weapon-locker.jpg) |
| 4.7 · 武器战斗 · 棒球棍 / 撬棍近战与武器芯片 | 4.7 · 沙滩特技连击挑战 · 60 秒 HUD 追踪面板 |
| ![武器战斗](docs/screenshots/visual-weapon-combat.jpg) | ![特技挑战](docs/screenshots/visual-stunt-challenge.jpg) |
| 4.7 · 嘉年华幸运套圈 · 第 4 摊位与时机条 | 4.6 · GTA 风格 HUD · 左下生命 / 护甲条 + 右上金钱 / 通缉 / 天气 |
| ![幸运套圈](docs/screenshots/visual-ring-toss.jpg) | ![GTA HUD](docs/screenshots/visual-hud-gta.jpg) |
| --- | --- |
| 4.6 · 护盾激活（蓝色护甲条吸收 40 伤害） | 4.6 · 低血量告警（生命条变红闪烁） |
| ![护盾 HUD](docs/screenshots/visual-hud-gta-shield.jpg) | ![低血量](docs/screenshots/visual-hud-lowhp.jpg) |
| 4.6 · WASTED 结算卡片（用时 / 等级 / 金币 / 击倒） | 4.6 · 移动端 390×844 GTA HUD（雷达 + 生命条） |
| ![WASTED](docs/screenshots/visual-wasted.jpg) | ![移动端 HUD](docs/screenshots/visual-hud-mobile.jpg) |
| 4.5 · 单车行改装 · 3 条改装线（车架 / 轮胎 / 前叉）与实时属性 | 4.5 · 章节后日谈「传奇挑战」· 通关解锁与头衔「港城传奇」 |
| ![自行车改装](docs/screenshots/visual-bike-upgrades.jpg) | ![传奇挑战](docs/screenshots/visual-challenge.jpg) |
| 4.5 · 海滨嘉年华第三摊位 · 幸运抽奖（¥5 加权奖池） | 4.4 · 多存档槽位 · 3 槽位摘要 / 轮换备份 / 导入导出 |
| ![幸运抽奖](docs/screenshots/visual-lucky-draw.jpg) | ![多存档槽位](docs/screenshots/visual-save-slots.jpg) |
| 4.4 · 警察钉刺带 · 3★ 部署、爆胎与雷达警示标记 | |
| ![钉刺带](docs/screenshots/visual-spike-strip.jpg) | |
| 4.2 · 城市章节「城市新星」· 6 章目标 / 头衔 / 奖励与进度 | 4.2 · 街头特技 · 腾空转体 + 后空翻（连击结算分数与经验） |
| --- | --- |
| ![城市章节](docs/screenshots/visual-chapters.jpg) | ![空中特技](docs/screenshots/visual-stunt-air.jpg) |
| 4.2 · 特技落地结算 · 连击 ×2 飘字 / 成就 / 升级 | 4.2 · 沙滩飞坡 · 沙滩 / 码头 / 球场 3 处特技坡道 |
| ![特技落地](docs/screenshots/visual-stunt-land.jpg) | ![特技坡道](docs/screenshots/visual-stunt-ramp.jpg) |
| 4.2 · 海滨嘉年华 · 摩天轮 / 旋转木马 / 小吃摊（白天） | 4.2 · 海滨嘉年华夜景 · 灯泡与轮缘灯发光 |
| ![嘉年华白天](docs/screenshots/visual-carnival-day.jpg) | ![嘉年华夜景](docs/screenshots/visual-carnival-night.jpg) |
| 4.2 · 乘坐摩天轮 · 吊舱升空俯瞰海滩 | 4.1 · 职业介绍所 · 出租车司机 / 快递配送（接单、战绩与状态） |
| ![乘坐摩天轮](docs/screenshots/visual-ferris-ride.jpg) | ![职业介绍所](docs/screenshots/visual-profile-jobs.jpg) |

| 4.1 · 出租车司机 · 路边乘客招手与职业追踪面板 | 4.1 · 快递配送 · 取餐 / 准时送达 / 连击小费 |
| --- | --- |
| ![出租车司机](docs/screenshots/visual-job-taxi.jpg) | ![快递配送](docs/screenshots/visual-job-delivery.jpg) |
| 4.1 · 事故拖车 · 到达现场、吊起事故车并驶离 | 4.1 · 点击雷达设置导航点 · 光柱 / 图钉 / 距离芯片 |
| ![事故拖车](docs/screenshots/visual-tow-truck.jpg) | ![导航点](docs/screenshots/visual-waypoint.jpg) |
| 4.1 · 感应式红绿灯 · 绿灯延长 / 间隙切换 / 紧急车辆优先 | |
| ![感应信号灯](docs/screenshots/visual-signals.jpg) | |

| 4.0 · 成长面板 · 等级 / 经验 / 技能树 / 技能点 | 4.0 · 城市收集图鉴 · 鱼类 / 宝箱 / 纪念品 / 特殊载具 / 自行车 |
| --- | --- |
| ![成长面板](docs/screenshots/visual-profile-growth.jpg) | ![收集图鉴](docs/screenshots/visual-profile-collection.jpg) |
| 4.0 · 城市竞速联赛 · 6 项比赛 · AI 对手 · 记录与奖励 | 4.0 · 汽车竞速进行中 · 检查点光柱 / 对手 / 实时名次 |
| ![竞速联赛](docs/screenshots/visual-profile-races.jpg) | ![竞速进行中](docs/screenshots/visual-race.jpg) |
| 4.0 · 单车行 · 10 种自行车（属性 / 外观 / 手感各不相同） | 4.0 · 解锁黄金座驾 · 黄金自行车 |
| ![单车行](docs/screenshots/visual-garage-bikes.jpg) | ![黄金自行车](docs/screenshots/visual-golden-bike.jpg) |
| 4.0 · 60 项成就 · 8 大分类与进度 | 4.0 · 版本化存档 v4 · 导出 / 导入 / 旧档迁移 |
| ![成就](docs/screenshots/visual-profile-achievements.jpg) | ![存档管理](docs/screenshots/visual-profile-save.jpg) |

| 3.1 · 晴天 · ACES Filmic + 动态天空 IBL + 云影与软阴影 | 3.1 · 黄昏 · 暖色分离色调与长影 |
| --- | --- |
| ![3.1 晴天](docs/screenshots/visual-sunny.jpg) | ![3.1 黄昏](docs/screenshots/visual-dusk.jpg) |
| 3.1 · 雨天 · 湿润 PBR 路面、积水反光、雨丝与地面涟漪 | 3.1 · 雷暴 · 最暗最冷的氛围与密集雨幕 |
| ![3.1 雨天](docs/screenshots/visual-rain.jpg) | ![3.1 雷暴](docs/screenshots/visual-storm.jpg) |
| 3.1 · 夜晚 · 星空、月光、亮窗、霓虹、路灯光池与车灯 | 3.1 · 雨夜驾驶 · 车灯光晕、轮胎水雾与湿路反射 |
| ![3.1 夜晚](docs/screenshots/visual-night.jpg) | ![3.1 雨夜驾驶](docs/screenshots/visual-night-drive.jpg) |
| 3.1 · 阴天海港 · 柔和漫射光与低对比色调 | 3.1 · 四档画质 · 流畅 / 均衡 / 精致 / 极致（+ 自动） |
| ![3.1 阴天海港](docs/screenshots/visual-harbor.jpg) | ![3.1 画质设置](docs/screenshots/visual-settings.jpg) |

| 3.0 · 城市节日庆典 · 舞台、气球与聚集的居民 | 3.0 · 街头赛车 · 驾车加入并穿过金色检查点 |
| --- | --- |
| ![节日庆典](docs/screenshots/event-festival.jpg) | ![街头赛车](docs/screenshots/event-race.jpg) |
| 3.0 · 红绿灯真正管事 · 车辆在停止线前排队等灯 | 3.0 · 1 路公交进站停靠 · 站牌与候车居民 |
| ![红绿灯排队](docs/screenshots/traffic-lights.jpg) | ![公交停靠](docs/screenshots/bus-stop.jpg) |
| 3.0 · 消防车出勤 · 赶到现场喷水灭火 | 3.0 · 车辆事故 · 封道、冒烟与后车绕行 |
| ![消防出勤](docs/screenshots/event-fire.jpg) | ![车辆事故](docs/screenshots/event-accident.jpg) |
| 3.0 · 坐在公园长椅上歇脚（按钮变为「起身」） | 3.0 · 与路人交谈 · 按时段/角色的情境对话 |
| ![坐下休息](docs/screenshots/interact-bench.jpg) | ![NPC 对话](docs/screenshots/interact-talk.jpg) |
| 3.0 · 自动售货机 · 买汽水 / 电话亭叫车 | 3.0 · 立体停车楼 B1 停车场（第 6 处室内） |
| ![自动售货机](docs/screenshots/interact-vending.jpg) | ![停车楼室内](docs/screenshots/interior-parking.jpg) |
| 3.0 · 夜间娱乐街 · 电玩城亮灯、人群聚集 | 3.0 · 傍晚车流 · 等灯、跟车与街头烟火气 |
| ![夜生活](docs/screenshots/night-nightlife.jpg) | ![傍晚车流](docs/screenshots/traffic-drive.jpg) |

<p>
  <img src="docs/screenshots/mobile-menu.jpg" width="23%" alt="手机竖屏首页" />
  <img src="docs/screenshots/mobile-gameplay.jpg" width="23%" alt="手机步行开局 · 任务追踪器与金币天气" />
  <img src="docs/screenshots/mobile-car.jpg" width="23%" alt="手机驾驶越野车 · 速度表与油量耐久" />
  <img src="docs/screenshots/mobile-night.jpg" width="23%" alt="手机夜间雨天" />
</p>

---

## 一、项目介绍

《城市鹈鹕 2.0》是一座**昼夜运转、天气多变**的卡通开放城市：

- **市中心**：7×7 街道网格（49 个红绿灯十字路口、36 个街区：商铺、公寓、公园、停车场、警察局、街头球场、施工工地）；
- **环城大道**：内半径 162 米、外半径 173.4 米的三车道单向环道，城与环之间是环城绿带；
- **东侧海港新区**：面积约 136×350 米，北半部是**港口 / 仓储区**（港口仓库、冷链仓库、修车厂、3 层立体停车楼、集装箱堆场、龙门吊、货轮），南半部是**工业区**（海港制造厂、渔品加工厂、加油站、货运站、储罐区），东侧海岸线是**沙滩**（遮阳伞、救生塔、沙滩屋、棕榈、排球场）与伸入海中的**木栈码头**（渔船、木箱、路灯）；一座**跨海高架桥**（桥面高 6 米，带南北两处匝道）与一条**穿山隧道**把新区与城市连成一体，灯塔在夜间射出旋转光束；
- **外围**：远处是 26 座带雪顶的低多边形山脉、20 座远丘、海鸥、环城飞行的客机与 1500 颗星星（4.14 起 55% 沿银河带分布，东侧海面地平线保持开阔）——从 09:00 晴天开始，约 **7 分钟**走完一天。

核心体验一以贯之：**步行 → 抢车 → 开车**（每局开始鹈鹕都是步行出门），路上可以抢 22 辆自行车、15 辆停放汽车与来往车流；可以飙车、漂移、飞跃、出拳斗殴，也会因为抢车、撞人、袭警而被通缉——警察现在会**巡逻、追捕、呼叫支援、在路口设路障**，而你可以**躲进室内**、**换一辆车伪装**，或者在被逮住后**交保释金出狱**。

### 0. 4.14 画面与性能优化专项（本次更新）

完整清单与实现决策见 `docs/TODO-4.14.md`，测试 / 压力 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.14 增补）。本轮**不新增玩法 / UI / 成就 / 存档字段**，专做画面观感与性能：

- **后处理管线（`PostFX.js`）**：新增 `CombinedShader`（three FXAA 3.11 + 原调色公式 + 1-LSB 防色带 dither）与 `CombinedAAGradePass`，**high 档 5 → 4 pass**（Render → Bloom → Output → Combined FXAA+Grade）；medium 3 pass 增加 0.75 调色；ultra 保持 5 pass 并修正 UnrealBloomPass 内部再半分辨率的问题（high 半分辨率 bloom 基准 720×450、ultra 真正全分辨率 1440×900）；构造器接收初始尺寸直接分配最终渲染目标（不再先建 1×1 / 半分辨率 mip）；`_sizeComposer` 只重建一次。
- **阴影、自适应分辨率与光照（`SceneManager.js` + `Lighting.js` + `Game.js`）**：high 档阴影每 2 帧刷新（首帧 / 切档立即刷新）；阴影跟随中心吸附到贴图 texel 网格，消除 4 m 步进边缘抖动；`_computePixelRatio = min(dpr, cap) × dynamicScale`（1× 显示器也能自适应降分辨率），`setDynamicScale` 1/50 量化、resize 判重；`Game._updateAdaptiveQuality` 改为 2.4 s 节拍：<34 fps 快速 −0.16、<46 fps −0.10、>56 fps 连续 2 次 +0.08 恢复（下限 0.6）；补光位于主光反方位、轮廓光跟随主光方位混色；环境贴图签名未变时跳过 PMREM 重烤；雷达每日站点标记 `_radarDaily` 缓存（`Game.js` 3969 → 3999 行）。
- **模拟热路径（`Pedestrians.js` + `SkySystem.js`）**：行人 1 m「保证可行走」网格 `_walkBlocked` 命中时跳过 ~300 形状精确碰撞扫描；`writeAffine / writePartRx / writePartRxRz` 直接写入 InstancedMesh 仿射矩阵，替代每部件 Euler→Quaternion→Matrix4 链；空间网格只清使用过的 key、3×3 邻格同时服务避让与搭话、>55 m 环境 NPC 半频 LOD、雨伞条件更新；`SkySystem._apply()` 去掉每帧颜色对象分配。压力基线行人 2.00 → **0.86 ms**、`_updatePlaying` 1.52 → **0.90 ms**、FPS 37.9 → **43.9**、p95 40.3 → **26.6 ms**。
- **画面观感（`SkySystem.js` + `Environment.js` + `OuterWorld.js` + `MaterialLibrary.js` + `textures.js` + `Collectibles.js` + `props.js`）**：夜空 / 晨昏调色；星星 1500 颗、55% 沿银河带分布 + 十字星芒 + 多频闪烁；程序化月面纹理 + Sprite 柔光晕；天空穹顶三停渐变 / 朝向太阳的地平线雾带 / 太阳圆盘 + 日冕 + 散射 / 银河带 / dither；分层海面（解析波浪斜率、细风纹、泻湖—浅海—深海分区、菲涅尔天空反射、太阳 / 月光路径与闪烁高光、拍岸泡沫带 + 水线白边 + 白浪 crest、雨滴、夜间压暗）并修正波谷穿出草地基底、打开东侧海平线；车漆 / 车玻璃 / 光泽材质反射增强；重绘沥青 / 人行道 / 草地 / 立面 / 橱窗 / 招牌 / 木栈道并新增沙滩与集装箱纹理；云单 Mesh 顶点色明暗、客机 22 → 4 draw calls、宝箱盖 / 纪念品不再投影；`props.js` 抽出可复用的树冠 / 花簇 / 灌木布局辅助函数。
- **质量保障**：不新增 / 删除用例（Vitest **37 文件 461 用例**、Playwright **16 文件 74 用例**），依赖图 **99 模块 / 297 边 / 0 循环**；`pnpm build` 通过（app JS `index-Dp5gsV0b.js` 928.72 kB / gzip 307.87 kB + `three-vendor` 686.92 kB / gzip 193.04 kB + CSS 119.13 kB / gzip 23.76 kB，子路径构建通过）；3 处墙钟计时敏感 e2e 改为轮询 / 逐帧采样加固（断言不变）；新增 4.14 截图 4 张（`visual-opt-{sunset,ocean,night,storm}.jpg`）。

### 0.005 4.13 每周特技挑战、警察分散搜索与目击者报警、低血量心跳与 RingTossSystem 拆分

完整清单与实现决策见 `docs/TODO-4.13.md`，测试 / 压力 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.13 增补）：

- **每周特技挑战（`WeeklyChallenge.js` + `saveData.js` + `GameMenus.js` + `StuntChallengeSystem.js` + `Achievements.js`）**：按 ISO 8601 周（周一至周日，周键 `YYYY-Www`）确定性轮换站点（海滩 → 码头 → 球场，每周一更换），本周目标为对应站点的**金牌线**（32 / 26 / 24 分）；本周内在该站点达到金牌线即可领取 **+¥200 / +150 EXP**（每周一次，`recordWeekly`），未达标时也会记录本周最佳；v4 存档追加 `weeklyChallenge: { week, best, claimed }` 与 `stats.weeklyChallenges`（`normalizeWeeklyChallenge` 严格周键 / 数值净化，旧档自动补默认值）；章节面板每日卡片与三站最佳榜下方新增 `.pf-weekly-card` 本周挑战卡片（周键 / 站点 / 金牌线 / 本周最佳 / 进行中或已完成 / 奖励）；结算 toast 追加「· 本周挑战 +¥200 / +150 EXP」；新增成就「周挑战先锋」（1 次）与「周挑战达人」（累计 4 次，+1 技能点），成就 101 → **103 项**。
- **警察深化：搜捕圈内分散搜索与目击者报警（`PoliceVision.js` + `PoliceSystem.js` + `WantedSystem.js`）**：`searchScatterPoint` 让追捕车在搜捕圈内的内 / 中 / 外三个环带（0.35R / 0.50R / 0.65R，2★ = 9.8 / 14 / 18.2 m，3★ = 11.9 / 17.0 / 22.1 m）与四个方向分散搜索，不再只围一个圆周绕圈；`countWitnesses` + `PoliceSystem.witnessReport` 让犯罪发生在 14 m 内路人旁时触发「目击者报警！」——立即把 `lastSeen` 与搜捕圈刷新到案发现场、清空追捕车搜索点重新布点、把下一辆增援的生成计时缩短到 ≤0.35 s（toast 2.5 s 节流）；`WantedSystem.addHeat` 在每次犯罪时调用目击者报告。
- **低血量合成心跳音效与回旋镖接取提示（`AudioManager.js` + `HUD.js` + `Game.js`）**：`AudioManager` 新增 `lowHpHeartbeatInterval`（正常 0.95 s / 危急 0.62 s）与 `setLowHp(active, critical)`，用 Web Audio 合成双拍低频心跳（`lub-dub`，危急更快 / 略高 / 略响），跟随音效开关（静音暂停、重开恢复）、音频未解锁时 armed 等待 `unlock / resume`、上下文 suspended 时轻量重试不发声；HUD 的 `_syncLowHpFx` 只在低血量 / 危急状态变化时驱动心跳（关闭低血量警示 / 隐藏 HUD / 死亡 / 回血立即停止）；回旋镖被接住时弹出世界飘字「回旋镖已接住 / 可以再次掷出」。
- **架构：`RingTossSystem.js` 抽离**：将 `Game.startRingToss / _updateRingToss / _throwRing / _cancelRingToss` 迁入 `src/game/RingTossSystem.js`（`start / update / throwRing / cancel`），`ringToss / ringStall` 状态与回合结算 `_finishRingToss` 留在 Game，4 个旧方法改为薄委托；`Game.js` 4046 → **3969 行**。
- **质量保障**：新增 `tests/unit/{ringTossSystem,weeklyChallenge,lowHpAudio,policeWitness}.test.js` 与 `tests/e2e/city413.spec.js`（4 用例：`RingTossSystem` 委托、警察分散搜索与目击者报警、低血量心跳与回旋镖接取飘字、每周挑战未达标 → 达标 → 同周不重复发奖）；测试总数 **461 项单元测试 + 74 项端到端测试**；依赖图 **99 模块 / 296 边 / 0 循环**；帮助弹窗 / README 同步 4.13 内容。

### 0.01 4.12 低血量警示、回旋镖手持同步、雷达每日边缘标记与 StuntChallengeSystem 拆分

完整清单与实现决策见 `docs/TODO-4.12.md`，测试 / 压力 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.12 增补）：

- **低血量屏幕边缘警示（`HUD.js` + `index.html` + `main.css` + `Modals.js` + `storage.js` + `saveData.js` + `Game.js` + `SaveSystem.js`）**：生命值 ≤25% 时屏幕边缘出现红色脉动暗角（`#low-hp-vignette.low-hp-vignette.visible`，径向渐变 + 1.15 s 呼吸脉动），≤10% 切换 `.critical` 更快脉动并加深颜色；死亡（HP 0）、离开 PLAYING / 打开菜单 / 恢复生命后自动隐藏，不拦截任何指针事件。设置面板新增「低血量警示」开关（`set-lowhp`，`settings.lowHpFx` 默认 `true`，持久化到 localStorage，并纳入存档设置导出 / 导入的 `normalizeSettings`）。
- **回旋镖投掷期间手持道具同步（`HeldWeapons.js` + `Pelican.js` + `Game.js`）**：`HeldWeaponRig` 新增 `setSuppressed(bool)` 与 `suppressed` 状态，`Pelican.setWeaponSuppressed` 透传；`Game._fireBoomerang` / `_updateBoomerangs` / `_clearBoomerangs` / `_syncWeaponHud` 通过 `_syncBoomerangSuppression` 在任意回旋镖在飞时隐藏右手道具（投掷挥击动画照常播放），接住 / 超时 / 清空 / 切武器后自动恢复显示；骑车隐藏 / 下车恢复与 suppress 状态互不覆盖。
- **雷达每日挑战站点越界边缘标记（`Radar.js`）**：新增纯函数 `radarRimMarker(dx, dz, { yaw, range, size, margin })`（把世界偏移按旋转雷达投影并钳制到半径 `R - margin` 的圆周，返回 `{ x, y, clamped }`）；今日每日挑战站点在雷达量程外时于边缘绘制站点色脉冲圆环 + 菱形标记（已完成时变暗并加暗色内点），在量程内则绘制原有地图内标记；与正在进行的挑战标记同站点时继续让位。
- **架构：`StuntChallengeSystem.js` 抽离**：将 `Game.startStuntChallenge / _removeChallengeLoaner / _cancelStuntChallenge / _finishStuntChallenge`（约 170 行）迁入 `src/game/StuntChallengeSystem.js` 的 `StuntChallengeSystem { start, removeLoaner, cancel, finish }`，与 `RideSystem / WantedSystem` 同为薄封装模式（`stuntChallenge` / `_challengeLoaner` 等状态仍留在 Game 上），`Game.js` 只保留 4 个薄委托；`Game.js` 4168 → **4046 行**。
- **质量保障**：新增 `tests/unit/{radarMarker,stuntChallengeSystem}.test.js`，扩容 `heldWeapons.test.js`（5 → 6）与 `saveData.test.js` 设置导出断言；新增 `tests/e2e/city412.spec.js`（4 用例：回旋镖手持隐藏 / 接取恢复 / 清空 / 骑车、低血量警示与设置开关及刷新持久化、雷达边缘每日标记像素验证、`StuntChallengeSystem` 委托回归）；测试总数 **427 项单元测试 + 70 项端到端测试**；依赖图 **97 模块 / 290 边 / 0 循环**；帮助弹窗 / README 同步 4.12 内容。

### 0.011 4.11 警察视野锥与圈内搜索、回旋镖手持模型、每日连续打卡与 WantedSystem 拆分

完整清单与实现决策见 `docs/TODO-4.11.md`，测试 / 压力 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.11 增补）：

- **警察深化：视野锥与圈内搜索（`PoliceVision.js` + `PoliceSystem.js`）**：`POLICE_VISION` 新增 `FOV_COS: 0.34`（约 ±70° 视野锥）与 `inVisionCone(copX, copZ, copYaw, targetX, targetZ)`；`canSeePlayer` 新增可选 `copYaw`——9 m 内恒可见，超过 9 m 必须位于警车前方视野锥内、处于星级目击范围（26 + 2.5×星级）且 LOS 未被建筑遮挡；`PoliceSystem` 目击判定传入 `copYaw: c.yaw`。新增 `searchWanderPoint(lastSeen, { index, elapsed, radius, count })` 纯函数，追捕车在 `searching` 状态下每 2.8 s 生成一个绕最后目击点旋转的搜索点（半径取搜捕圈半径 ×0.35，钳制 6–14 m，4 辆车均分角度），寻路以该点为目标绕圈搜索，重新目击后恢复直追玩家；`_target` 仍保持为 `lastSeen`（不影响 `nearest / nearestPlayer`）。`_spawn` 在未目击且玩家距 `lastSeen` > 80 m 时改以 `lastSeen` 为中心生成追捕车，修复玩家远离时追捕车被 `dist > 150` 立即回收的生成 / 回收抖动。
- **回旋镖手持模型与投掷姿态（`HeldWeapons.js`）**：`HELD_WEAPON_IDS` 加入 `boomerang`；新增 `buildBoomerang`（两片圆角木臂 + 深红棕握把 + 两片浅色末端条纹，共 5 个低模 Mesh，`HeldWeapon_boomerang`），随 `triggerPunch()` 做蓄力后撤 → 横扫掷出的投掷姿态；步行装备回旋镖时握在鹈鹕右手，骑车 / 开车 / 徒手自动隐藏，切换武器即时更新。
- **每日特技挑战连续打卡与雷达标记（`DailyChallenge.js` + `saveData.js` + `GameMenus.js` + `Game` + `Radar` + `Achievements`）**：存档 `dailyChallenge` 扩展为 `{ date, streak, best }`（旧档 `{ date }` 自动升级为 `streak 1 / best 1`，`normalizeDailyChallenge` 严格净化日期 / 整数 / `best >= streak`）；新增 `dailyStreak(profile, dayKey)` 与 `claimDaily` 连续逻辑——连续昨天完成则 `streak + 1`，断档或未来日期重置 1，`best` 保留历史最长；`st_streak3`「连战连捷」（连续 3 天，+¥120 / +80 EXP）与 `st_streak7`「一周不辍」（连续 7 天，+¥300 / +220 EXP / +1 技能点）两项成就（99 → **101 项**，特技 11 → 13）。章节面板每日卡片新增 `.pf-stunt-streak` 连续天数徽章（「🔥 连续 N 天 · 最长 M 天」），结算 toast 追加「· 连续 N 天」；雷达新增今日站点脉冲标记（`daily: { x, z, color, done, siteId }`，已完成变暗）。
- **架构：`WantedSystem.js` 抽离**：将 `Game._addHeat / _resetWanted / _updateWanted`（约 160 行通缉 / 热度 / 搜捕圈 / 脱身状态机）迁入 `src/game/WantedSystem.js` 的 `WantedSystem { addHeat, reset, update }`，采用与 `RideSystem` 相同的薄封装模式（状态字段留在 Game 上），`Game.js` 保留三个委托方法，行数 4281 → **4168 行**。
- **质量保障**：新增 `tests/unit/{heldWeapons,wantedSystem}.test.js` 与 `tests/e2e/city411.spec.js`（4 用例：回旋镖手持与投掷姿态、警察视野锥 / 圈内搜索点 / 远距生成修复、每日连续打卡 + 成就 + 章节榜单 + 雷达标记、`WantedSystem` 委托回归）；测试总数 **418 项单元测试 + 66 项端到端测试**；依赖图 **96 模块 / 285 边 / 0 循环**；帮助弹窗 / README 同步 4.11 内容。

### 0.012 4.10 回旋镖武器、警察视线搜捕、每日特技挑战与 RideSystem 拆分

完整清单与实现决策见 `docs/TODO-4.10.md`，测试 / 压力 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.10 增补）：

- **第 6 件可购买武器「回旋镖」（`Boomerang.js` + `Weapons.js` + `Game.js`）**：修车厂工具柜新增 **回旋镖 ¥520**（远程 · 回旋，伤害 2 / 冷却 0.90 s / 射程 16 m / 击退 3.5 / 麻痹 0.6 s，飞行速度 17 m/s、回旋速度 19 m/s），`WEAPON_ORDER = ['fists','bat','slingshot','crowbar','boomerang','stunRod']`，可 3 级强化（每级冷却 −0.08 s / 射程 +2 m / 飞行与回旋速度 +2 / 麻痹 +0.1 s，花费 ¥140 / 260 / 420）；纯逻辑 `Boomerang.js`（`BOOMERANG / throwBoomerang / stepBoomerang / boomerangHits / trimBoomerangs`）驱动去程直飞 + 抛物弧线、到达射程后自动回旋追踪玩家、进入接取半径即被接住（超时 4.5 s 失效）；`Game` 使用 2 个池化 V 形双叶回旋镖网格（旋转飞行、`_clearBoomerangs` 重开 / 进室内 / 上车清空），每次投掷对同一目标只结算一次但可**连续命中多名目标**（混混 `Thugs.hitByPlayer` 击退 / 麻痹 / KO，KO 触发 `koBoomerang` 成就、`weaponKos` 与 12 EXP；行人惊散 +1 通缉；车辆「咚！」+ 0.5 通缉）；HUD 攻击按钮「掷镖」、新增 `boomerang` 图标与 `sfxBoomerang('throw'|'hit'|'catch')` 三套音效；`cmb_all_weapons` 调整为拥有全部 5 件可购买武器。
- **警察视线遮挡与搜捕行为（`PoliceVision.js` + `PoliceSystem.js` + `WantedSearch.js` + `Game._updateWanted`）**：新增纯逻辑 `PoliceVision.js`（`POLICE_VISION / hasLineOfSight / canSeePlayer`）——沿警车到玩家的线段每 1.5 m 采样 `isCityWalkable(x, z, 0.28)`，建筑 / 非步行区阻挡视线；≤9 m 内恒可见；否则需在星级目击范围（26 + 2.5×星级）内且无遮挡；躲藏 / 伪装恒不可见。`WantedSearch.updateWantedSearchState` 新增可选 `canSee` 覆盖目击判定；`PoliceSystem` 新增 `spotted / nearestPlayer / _wasWanted`：只有真正目击时才刷新 `lastSeen`，失去视线（或玩家躲藏 / 伪装）后警车不再全知追踪，而是前往 `lastSeen` 并在附近减速搜索（`searching`、寻路速度 ×0.58、随机变道），重新目击才恢复直追；新通缉段在尚无警车目击时把 `lastSeen` 初始化为玩家位置；警笛与 `Game._updateWanted` 的脱身距离判定改用 `nearestPlayer`（到玩家的真实距离）。
- **每日特技挑战与三站最佳榜（`DailyChallenge.js` + `saveData.js` + `GameMenus.js` + `Game._finishStuntChallenge`）**：新增纯逻辑 `DailyChallenge.js`（`DAILY_CHALLENGE / localDayKey / dailySiteForDay / isDailySite / dailyStatus / claimDaily`）——按本地日期 `YYYY-MM-DD` 确定性轮换 **沙滩 → 码头 → 球场** 三站；当日首次完成被选中的站点额外奖励 **+¥120 +60 EXP**（每日一次，写入 `profile.dailyChallenge.date`），结算 toast 追加「每日挑战 +¥120 / +60 EXP」，并累加 `stats.dailyChallenges`。章节面板在 7 张章节卡之后新增独立的每日特技挑战卡片（`#pf-stunt-board`：今日站点 / 日期 / 完成状态 / 奖励、三站最佳成绩与累计完成次数，不改变 `.pf-chapter` 数量 7）。新增成就「每日挑战」（1 次）与「七日连胜」（累计 7 次，+1 技能点）。
- **架构：`RideSystem.js` 抽离**：把原 `Game._updateRide` 的嘉年华乘坐更新（取消套圈 / 挑战、`elapsed`、`carnival.riderPose`、鹈鹕姿态与相机、HUD 操作覆盖 / 攻击按钮隐藏、乘坐期间 `traffic / spawn / policeDispatch / police / events` 持续运转、音频上下文与结束清理）迁入 `src/game/RideSystem.js`；`Game` 构造 `this.rides = new RideSystem(this)`，`_updatePlaying` 的 `p.ride` 分支调用 `this.rides.update(dt)`，行为保持不变。
- **成就 / 质量保障**：成就 95 → **99 项**（战斗 +2：回旋镖初体验 / 回旋镖达人；特技 +2：每日挑战 / 七日连胜）；新增 `tests/unit/{boomerang,policeVision,dailyChallenge}.test.js` 与 `tests/e2e/city410.spec.js`（4 用例：回旋镖多目标 / 接取 / 商店强化 / 成就、警察视线目击 → 失去视线冻结搜捕圈、每日挑战奖励与章节面板榜单、RideSystem 乘坐回归）；测试总数 **399 项单元测试 + 62 项端到端测试**；依赖图 **95 模块 / 283 边 / 0 循环**；帮助弹窗 / README 同步 4.10 内容。

### 0.013 4.9 通缉搜捕圈、武器强化、3D 抛圈与 HudState 抽离

完整清单与实现决策见 `docs/TODO-4.9.md`，测试 / 压力 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.9 增补）：

- **GTA 风格通缉搜捕圈（`WantedSearch.js` + `Radar.js` + `Game._updateWanted`）**：新增纯逻辑 `WantedSearch.js`（`WANTED_SEARCH / searchRadiusForStars / sightRangeForStars / createWantedSearchState / resetWantedSearchState / updateWantedSearchState / canEscapeWanted`）：搜捕半径 16 + 6×星级（1★ 22 / 2★ 28 / 3★ 34 / 4★ 40 / 5★ 46），警方目击范围 26 + 2.5×星级（28.5–38.5 m）。任一警车进入目击范围且玩家未躲藏 / 未伪装时刷新「最后目击位置」，否则搜捕圈冻结；玩家需跑出搜捕圈 + 与警车拉开 16 m + 7 秒不犯案（换车伪装 4 秒 / 12 m，不要求圈外；躲进室内 4 秒后快速降温）通缉才开始消退。雷达以红蓝脉冲虚线圆环 + 半透明填充显示搜捕圈，圆心越界时在雷达边缘显示红蓝菱形方向标记；首次离开搜捕圈弹出提示「已离开搜捕圈」；在 ★★★★★ 通缉下成功脱身解锁成就「五星逃脱」（`cmb_escape5star`）。
- **武器强化系统（`Weapons.js` + `Economy.js` + `GameMenus.js` + `saveData.js`）**：4 件可购买武器各 3 级强化，花费 `¥140 / ¥260 / ¥420`：**棒球棍**每级冷却 −0.04 s、击退 +1.2；**弹弓**每级冷却 −0.05 s、石子速度 +3、射程 +2 m、麻痹 +0.05 s；**撬棍**每级冷却 −0.05 s、击退 +1.5；**电击棍**每级冷却 −0.03 s、麻痹 +0.4 s、击退 +0.4。`Weapons.js` 新增 `WEAPON_UPGRADE_MAX / WEAPON_UPGRADE_COSTS / WEAPON_UPGRADES / normalizeWeaponUpgrades / weaponUpgradeLevel / weaponUpgradeCost / resolveWeaponStats`；v4 存档追加 `weaponUpgrades` 稀疏对象（`normalizeProfile` 净化，旧档补 `{}`）；`Economy` 新增 `weaponUpgradeLevel / weaponUpgradeCost / upgradeWeapon`；`Game._currentWeapon()` 返回解析后的武器（近战冷却 / 击退 / 麻痹与弹弓射程 / 速度 / 冷却 / 麻痹全部实机生效），HUD 武器芯片副标题追加 `· 强化 Lv.N`；工具柜每张已拥有武器卡显示「强化 N/3」进度点、每级收益、下一级价格 / 已满级 / 买不起禁用，点击即时刷新数值与存档；新增成就「武器强化」（1 次）与「神兵利器」（累计 9 次，+1 技能点）。
- **嘉年华套圈 3D 抛圈飞行（`Carnival.js` + `Game._throwRing`）**：`Carnival` 新增 `RING_FLIGHT / ringFlightPose / ringFlightTarget` 与 3 个池化 Torus 圆环（青 / 黄 / 橙，隐藏待命，`throwRingFx` / `_updateRingFx` / `clearRingFx`）；出手后圆环从鹈鹕手边沿抛物线（0.45 s、弧高 1.6 m）飞向套圈摊位：套中时落到对应套圈柱上弹跳 / 发光（完美金色光环、按档位加强发光），脱靶时落在摊位前滚动；落地停留 0.45 s 后自动回收；重开 / 回首页 / 进室内清空。
- **架构：`HudState.js` 纯构建器抽离**：把 `Game._updatePlaying` 末尾 ~75 行的 HUD state 组装抽为 `src/game/HudState.js` 的 `buildHudState(game)`（无副作用、缺失子系统安全降级），`Game.js` 只保留 `this.hud.update(buildHudState(this))`；新增 `tests/unit/hudState.test.js` 用假 game 对象逐字段断言（步行 / 骑车 / 开车、护盾 / 增益 / 冷却、提示 / 追踪器 / 室内 / 通缉、畸形对象容错）。
- **质量保障**：新增 `tests/unit/{weaponUpgrades,wantedSearch,ringFlight,hudState}.test.js` 与 `tests/e2e/city49.spec.js`（4 用例：武器强化 UI / 数值生效 / 存档 / 成就、通缉搜捕圈冻结 / 逃脱门控 / 雷达接收 / 五星逃脱、3D 抛圈池化 / 弧线 / 回收 / 重开清理、升级后 HUD 与 390px 手机武器柜布局回归）；测试总数 **331 项单元测试 + 58 项端到端测试**；依赖图 **91 模块 / 275 边 / 0 循环**；帮助弹窗 / README 同步 4.9 内容。

### 0.014 4.8 弹弓远程武器、手持模型、三地特技挑战与槽位重命名

完整清单与实现决策见 `docs/TODO-4.8.md`，测试 / 压力 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.8 增补）：

- **远程武器「弹弓」与投射物系统（`Weapons.js` + `Projectiles.js` + `Game._fireSlingshot / _updateShots`）**：5 件武器 —— 徒手 / 棒球棍 ¥240 / **弹弓 ¥360**（伤害 2 / 冷却 0.55 s / 射程 20 m / 击退 2.5 / 麻痹 0.35 s，远程发射石子 26 m/s）/ 撬棍 ¥420 / 电击棍 ¥680；`WEAPON_ORDER = ['fists','bat','slingshot','crowbar','stunRod']`。`Projectiles.js` 纯逻辑（`slingshotShot`、`stepShot` 轻微抛物线 + dt 钳制、`segmentHitsCircle / shotHits` 扫掠线段防穿透、`trimShots` 上限 8）；`Game` 用 8 个池化石子网格渲染，命中混混走 `Thugs.hitByPlayer`（`punchHit` / `weaponKos` / `koSlingshot` 成就）、行人（通缉）、停放车与车流（敲击反馈 + 通缉），超射程 / 命中后回收，重开 / 进室内 / 上车 / 回首页清空；`sfxSlingshot(hit)` 皮筋 twang + 命中声；`slingshot` 图标；HUD 攻击按钮「弹射」。
- **鹈鹕手持武器模型与挥击动画（`HeldWeapons.js` + `Pelican.js` + `PelicanAnimation.js`）**：`HeldWeaponRig` 挂在右手（`pelican.hands.R`），按需构建并缓存 4 件低模道具（木质棒球棍 / Y 形弹弓 + 皮筋 / 钢色撬棍 / 发光电击棍），`pelican.setWeapon(id)` 切换显示，徒手隐藏；只在步行时显示（骑车 / 开车自动隐藏，下车恢复）；`triggerPunch()` 挥击动画带动道具。
- **三处特技挑战与每站最佳（`StuntChallenge.js` + `StuntRamps.js` + `Game` + `saveData`）**：`STUNT_CHALLENGES` 定义 **沙滩 `beach`**（60 s · 铜 10 / 银 20 / 金 32 · ¥40 / 120 / 300）、**码头 `quay`**（45 s · 铜 8 / 银 16 / 金 26 · ¥35 / 100 / 240）、**球场 `court`**（40 s · 铜 7 / 银 14 / 金 24 · ¥30 / 90 / 220），每站独立时长 / 阈值 / 奖励 / 颜色 / 告警窗口，保留 `STUNT_CHALLENGE` = 沙滩兼容别名。3 处坡道旁各立一块程序化木牌（3 个贴图面，坡道网格 6 → 9）；F 报名按站点借车并面向对应坡道；HUD 追踪器显示站点名称 / 颜色 / 倒计时 / 金牌线；雷达显示当前挑战标记；结算写入 `stats.stuntChallengeBests = { beach, quay, court }`（并保留总最佳 `stuntChallengeBest`、提示「新纪录」），完成全部 3 站触发 `stuntChallengeAll`。
- **存档槽位重命名与导出（`SaveSystem.js` + `GameMenus.js`）**：新增本地元数据键 `pelican_roundabout_slot_names_v1`，`slotName / slotNames / setSlotName / sanitizeSlotName / slotFileSegment`（trim、去控制字符与尖括号 / 引号 / & / 反引号、按字符截断 ≤12、空值恢复「槽位 N」）；存档面板 3 个槽位卡片内联输入框 +「改名」按钮 + 回车保存，标题与当前槽位名同步；导出文件名带激活槽位 id 与自定义名称（`pelican-city-ride-slot1-我的港城档.json`），名称不写入 v4 档案 / 导出载荷，跨刷新持久化。
- **新成就 / 存档字段 / 构建优化**：成就 84 → **92 项**（战斗 +4：弹弓初体验 / 弹弓达人 / 武器收藏家 / 铜墙铁壁；特技 +2：特技挑战常客 / 三地挑战王；休闲 +2：抽奖常客 / 完美三连）；`stats` 追加 `stuntChallengeBests`（白名单对象归一化）与 `shieldAbsorbed`；`Game` 通知 `koSlingshot / shieldAbsorb / ringTossPerfect3 / stuntChallengeAll`。`vite.config.js` 用 Rolldown `codeSplitting.groups` 将 Three.js 拆为独立 `three-vendor` 包（app JS 1.51 MB → **845.91 kB / gzip 282.54 kB**，vendor **686.92 kB / gzip 193.04 kB**，消除 1500 kB 体积提示并提升缓存命中）。帮助弹窗、规则、FAQ 同步 4.8 内容。
- **质量保障**：新增 `tests/unit/projectiles.test.js`（28）、扩容 `weapons.test.js`（29）、`stuntChallenge.test.js`（24）、`saveData.test.js`（14）、`saveSlots.test.js`（17）、`stunts.test.js` 等；新增 `tests/e2e/city48.spec.js`（4 用例：弹弓 + 手持模型 + 投射物、三地挑战与每站最佳、槽位重命名 + 导出 + 刷新持久化、护盾 / 完美套圈 / 抽奖 10 次 / 全武器成就）；测试总数 **303 项单元测试 + 54 项端到端测试**；依赖图 **89 模块 / 268 边 / 0 循环**。

### 0.015 4.7 近战武器、海滩特技挑战与嘉年华幸运套圈

完整清单与实现决策见 `docs/TODO-4.7.md`，测试 / 压力 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.7 增补）：

- **近战武器系统（`Weapons.js` + 修车厂工具柜 + `Game.tryAttack` + `HUD.setWeapon`）**：4 件武器 —— **徒手**（免费，伤害 1 / 冷却 0.34 s / 距离 2.3 m，三拳 KO）、**棒球棍** ¥240（伤害 2 / 0.50 s / 2.9 m / 击退 6.0，两击 KO）、**撬棍** ¥420（伤害 3 / 0.62 s / 2.8 m / 击退 7.5，一击 KO）、**电击棍** ¥680（伤害 2 / 0.40 s / 2.6 m / 麻痹 1.4 s）。修车厂车库新增「工具柜 · 近战武器」光圈与车库入口按钮（`GameMenus.openWeapons`）：实时显示图标 / 描述 / 数值 / 价格，买不起禁用，购买自动装备并写入 v4 存档 `weapons: { owned, active }`（旧档自动补默认值）。`Q` 键或点击右下角武器芯片在已拥有武器间循环，手机攻击按钮文案随武器变为「出拳 / 挥棍 / 劈击 / 电击」；`AudioManager.sfxPunch(hit, weapon)` 按武器区分木质闷响 / 金属回响 / 电流嗡鸣；新增 `bat / crowbar` 图标；击倒混混按武器触发 `koBat / koCrowbar / koRod` 成就，购买触发 `weaponBuy`，统计 `stats.weaponKos`。
- **沙滩特技连招挑战（`StuntChallenge.js` + `StuntRamps.js` 挑战牌 + HUD 追踪器）**：沙滩飞坡旁新增程序化木牌「特技挑战 · 60 秒」（按 F 报名）。步行报名时自动借用当前座驾类型的特技车并面向飞坡（驾车状态提示先下车）。60 秒内每次落地结算：转体 1 分 / 后空翻 3 分 / 连招（≥2 动作）+2 分；**铜牌 ≥10（¥40 + 20 EXP）**、**银牌 ≥20（¥120 + 60 EXP）**、**金牌 ≥32（¥300 + 150 EXP）**。HUD 新增第 4 个追踪面板（分数 / 转体 / 后空翻 / 落地 / 倒计时，≤10 秒告警），雷达显示橙色挑战菱形；到时自动发奖并收回借车，离开 / 死亡 / 重开 / 进室内 / 上车 / 开赛自动取消；统计 `stuntChallenges / stuntChallengeBest`，成就「特技挑战者 / 金牌特技王」。
- **嘉年华「幸运套圈」（`RingToss.js` + `Carnival.js` 第 4 摊位 + `RingTossRound`）**：¥6 一局、3 个圈、15 秒；青 + 橙配色的第 4 摊位与套圈柱 / 彩环道具（占地写入 `outerZones.js` x 294.3–296.9, z 235.5–237.7，烟花发射点同步北移避免冲突）。HUD 底部中央出现时机条（青 / 绿 / 黄精度区 + 指针），指针滑到中心时按 `J` 或点击「投圈」出手：**完美（≤0.06）¥12 + 10 EXP**、**漂亮（≤0.16）¥6 + 6 EXP**、**套中（≤0.30）¥2 + 3 EXP**、脱靶 0；**3 环全部套中额外 +¥10 + 10 EXP**。逐环即时发奖与飘字 / 彩带 / 音效，离开摊位 > 6.5 m、上车、进室内、重开自动结束；统计 `ringTossGames / ringTossRings / ringTossPerfects`，成就「套圈新人 / 三环全中」。
- **成就 / 存档 / 文案 / 质量保障**：成就 76 → **84 项**（战斗 +4、特技 +2、休闲 +2）；v4 存档追加 `weapons` 与 6 个统计字段并纳入 `normalizeProfile` 白名单净化；修复 4.6 遗留的室内光圈「回 1 心」文案、帮助弹窗伤害数值（18 / 28 / 45 / 12 / 15 / 20）并补充 Q 切换、挑战牌、套圈说明。新增 `tests/unit/{weapons,stuntChallenge,ringToss}.test.js` 与 `tests/e2e/city47.spec.js`（4 用例），更新 `carnival / saveData / economy / stunts` 单测与帮助文案；测试总数 **252 项单元测试 + 50 项端到端测试**；依赖图 **87 模块 / 263 边 / 0 循环**。

### 0.016 4.6 GTA 风格 100 HP、GTA HUD 布局与移除旧道路积分

完整清单与实现决策见 `docs/TODO-4.6.md`，测试 / 压力 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.6 增补）：

- **移除旧「道路拿积分」体系**：删除 `ScoreSystem.js` 与 `storage.js` 最高分读写；路上鱼群保留为**无分值图鉴收集物**（图鉴统计 + 4 / 14 / 40 EXP，不再加分）；发现路口改为 +6 EXP（走遍全城额外 +¥150 · +60 EXP）；特技 / 飞跃 / 击倒改为 EXP 与连击提示；HUD 移除分数 / 最高分 / 发现路口环 / 爱心行，暂停改为「等级 / 金币 / 用时」，Game Over 改为 **WASTED / BUSTED** 卡片（坚持时间 / 等级 / 金币 / 击倒），主菜单与设置移除最高分记录。
- **100 HP 健康模型（`Health.js` + `constants.js` + `Progression.js` + `Game._damagePlayer`）**：3 颗爱心 → **100 HP**（初始 100，生命值技能每级 +20，上限 160）；统一伤害表 —— 车撞 18 / 重车 28 / 汽车爆炸 45 / 混混 12 / 警车 15 / 施工路障 20，1.8 s 无敌帧；**护盾 = 40 点吸收池**（先吸收、溢出扣血、耗尽破碎、10 秒过期）；**Second Wind** 致命伤害保留 1 HP + 3.2 s 无敌（60 秒冷却）；低血量（≤25%）HUD 红色告警；**不做自动回血**（GTA 3/4 式），靠汽水 / 棉花糖 / 室内小吃各 +25 HP、沙发 +30 HP、大餐回满、保释 / 重开回满。
- **GTA 风格 HUD 与界面布局**：左下 **圆形小地图 + 绿色生命条 + 蓝色护甲条**（`100 / 100` 与护盾百分比）；右上 **金钱 ¥ / 通缉星级 / 时间天气**；左上等级 / 经验、导航点与增益；右下步行显示「徒手 J」武器芯片，骑车 / 驾车切换速度表；暂停与结算卡片改为深色 GTA 风格；桌面 1280×800 与手机 390×844 / 320×568 / 568×320 横屏四档响应式布局，雷达 / 生命条 / 武器 / 触控按钮零重叠。
- **质量保障**：新增 `tests/unit/health.test.js`（22）与 `tests/e2e/city46.spec.js`（4 用例：GTA HUD 结构与暂停、100 HP 伤害 / 护盾 / 回血 / Second Wind / WASTED、无道路积分、四档布局零重叠）；同步迁移既有 5 个 e2e 的 HP 断言；测试总数 **175 项单元测试 + 46 项端到端测试**；依赖图 **84 模块 / 254 边 / 0 循环**；新增 `visual-hud-gta.jpg`、`visual-hud-gta-shield.jpg`、`visual-hud-lowhp.jpg`、`visual-hud-mobile.jpg`、`visual-wasted.jpg` 5 张截图。

### 0.013 4.5 自行车改装、幸运抽奖、乘骑城市联动与传奇挑战

完整清单与简化说明见 `docs/TODO-4.5.md`，测试 / 压力 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.5 增补）：

- **自行车改装（`BikeTypes.js` + `Economy.js` + 单车行 UI）**：每种车型独立 3 条改装线 × 3 级 —— **轻量车架**（极速 / 冲刺 +5%/级，¥120/240/420）、**抓地轮胎**（转向 +6%/级，¥100/200/360）、**特技避震前叉**（跳跃 +6%、空中速度 +5%/级，¥110/220/380）。单车行卡片显示 `改装 N/9`、进度点与价格按钮（买不起禁用 / 满级显示「已满级」），属性行与实机 `_bikeStats()` 实时生效；`bikes.upgrades` 稀疏持久化并兼容旧档；新增成就「改装学徒 / 改装大师」。
- **海滨嘉年华幸运抽奖**：第三摊位（紫金配色 + 转盘礼盒，碰撞占地已入 `outerZones`），¥5/次，6 档加权奖池（权重合计 100：汽水 ¥1、小奖 ¥3、中奖 ¥6、大奖 ¥12、幸运大奖 ¥25、嘉年华头奖 ¥66 + 30 EXP），按档位分级音效 / 彩带 / 光环；统计 `stats.carnivalDraws`；新增成就「幸运之手 / 头奖传说」。
- **乘坐时城市继续运转**：骑乘摩天轮 / 旋转木马期间车流、环境生成（AI 车 / 鱼 / 道具）、动态事件、警察调度与巡逻照常更新，不再冻结整座城市；同时禁止乘坐期间被徒步警察逮捕。夜晚乘坐摩天轮时烟花爆发解锁「夜空中最亮的星」成就。
- **通关后日谈「传奇挑战」（`Chapters.js` + 章节面板）**：6 章全部完成后解锁挑战周目（Lv.15、赢得 6 场正式比赛、25 次空中特技、乘坐嘉年华 5 次），完成后授予头衔「港城传奇」与 +¥800 / +500 EXP / +2 技能点，写入既有 `chapters.completed.ch_legend_plus`（不改存档结构）；章节面板新增挑战卡片（`#pf-challenge-card`、挑战中 / 已完成状态与目标进度）；新增「港城传奇」成就（成就总数 **76 项**）。
- **质量保障**：新增 `tests/unit/bikeUpgrades.test.js`（17）与 `tests/unit/challenge.test.js`、扩容 `carnival.test.js` / `saveData.test.js` / `chapters.test.js`；新增 `tests/e2e/city45.spec.js`（3 用例：单车行 UI 改装、抽奖头奖 / 零金币 / 乘坐城市联动 / 夜间烟花成就、挑战周目解锁与完成 + 章节面板）；测试总数 **152 项单元测试 + 42 项端到端测试**；依赖图 **84 模块 / 254 边 / 0 循环**。

### 0.023 4.4 多存档槽位、嘉年华烟花、警察战术与架构拆分

完整清单与后续项见 `docs/TODO-4.4.md`，测试 / 压力 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.4 增补）：

- **多存档槽位与备份轮换（`saveData.js` + `Economy.js` + `SaveSystem.js` + 存档页）**：3 个本地槽位（槽位 1 沿用 `pelican_roundabout_profile_v4`，槽位 2/3 独立键，当前槽位持久化）；槽位卡片显示等级 / 金币 / 头衔 / 任务 / 成就并可一键切换或新建（`SaveSystem.switchSlot` 切换后刷新实时系统 / 重开一局）；当前槽位带二次确认的「重置本槽位」。每个槽位最多保留 3 份自动备份（最新 + 2 份旧备份轮换，内容相同去重），`backupList()` 展示旧备份并可单独恢复；主存档损坏时按新 → 旧依次回退；旧版 v2 迁移仅作用于槽位 1。
- **海滨嘉年华夜间烟花（`Fireworks.js` + `AudioManager.sfxFirework`）**：夜晚（`night > 0.55`）每 3.5–6.5 秒从海滩 5 个发射点升空火箭并绽放 36–64 粒彩色烟花（重力 / 阻力 / 软弹跳 / 拖尾，7 色节日配色）；乘坐摩天轮时节奏更密并有概率双发；按画质档位缩放（low ×0.5 粒子 / 间隔 ×1.8），活跃粒子 ≤ 500、2 个 additive Points 绘制、typed-array 环形池无逐帧分配；玩家距爆点 ≤ 95 m 时触发 WebAudio 合成烟花声（boom + 噪声 + pop + crackle，带节流）。白天 / 室内 / 远离海滩自动跳过。
- **警察战术（`SpikeStrips.js` + `PoliceSystem` + `TrafficManager` + `DriveCar` + `Radar`）**：3★ 以上驾车逃窜时警方每 14–20 秒在前方 34–46 m 道路中线部署钉刺带（黄黑警示 + 两排钢齿 + 闪烁琥珀灯，最多 2 条，22 秒后回收，雷达琥珀警示方块）。玩家车辆以 >2.5 m/s 穿过即爆胎 7 秒：极速 ×0.72、抓地 ×0.62、蛇形摆动并冒烟，提示「轮胎被钉刺带扎破！」，下车重置。玩家驾驶 **警车 / 救护车 / 消防车** 接近网格路口时自动向信号控制器上报行驶轴优先（与 AI 应急车辆优先级兼容），获得绿灯放行。
- **架构拆分第一步（`WaypointSystem.js`）**：把导航点（3D 光柱 / 光环标记、HUD 距离芯片、雷达点击反算、到达检测与清理）从 `Game.js` 抽离为独立系统，纯函数 `radarRangeForMode / radarClickOffset` 可单测；`Game` 保留 `waypoint` getter 与 `setWaypoint / clearWaypoint / _onRadarClick` 兼容接口。
- **4.3 审查追加修复**：骑乘嘉年华设施时开始比赛 / 接单先取消乘坐（不再冻结赛程）；`AudioManager.stopAmbient()` 在菜单 / 暂停 / 结算淡出雨声、风声、城市底噪与海浪；导入存档的 `missions / raceRecords / achievements` 白名单数值化（防 HTML 注入与 `.toFixed` 崩溃）并转义记录文本；`.off` 按钮真正 `disabled`、toast 层移至 `#app` 并提升到 z-index 80（模态面板中可见）；竖屏手机比赛 / 职业追踪面板移到右侧，不再与左侧速度表重叠。
- **质量保障**：新增 `tests/unit/{waypoint,policeTactics,saveSlots}.test.js` 与扩容的 `carnival.test.js`、`saveBackup.test.js`、`saveData.test.js`；新增 `tests/e2e/city44.spec.js`（5 用例：烟花昼夜行为与粒子上限、钉刺带部署 / 爆胎 / 雷达 / 应急信号优先、骑乘中开赛取消与场景环境声停止、多槽位切换 / 备份轮换 / 旧备份恢复 / 二次确认重置、导入记录净化 / 按钮禁用 / toast 层级 / 390 与 320 竖屏不重叠）。测试总数 **119 项单元测试 + 39 项端到端测试**；依赖图 **84 模块 / 253 边 / 0 循环**。

### 0.11 4.3 Bug 狩猎与性能优化

完整清单与未处理项见 `docs/TODO-4.3.md`，修复 / 压测 / 测试数据见 `docs/AUDIT-4.0.md`（末尾含 4.3 增补）：

- **主线可推进性（高危数据断链）**：`_updateGrowth` 现将步行 / 骑行 / 驾车 / 腾空里程持久化到 `records.walkDist / bikeDist / driveDist / airTime`（章节目标此前恒为 0）；路口发现统一写入 `stats.visits`（旧档 `stats.visited` 自动折叠迁移），折叠时校验数值字段；新一局从存档恢复已发现路口，不重复发奖；成就「十字路口猎人 / 全城地图大师」只统计路口数字键。
- **状态与存档可靠性**：保释弹窗只能通过明确按钮选择（不再被 Esc / P / Enter / ✕ / 遮罩关闭导致无 UI 软锁）；游玩中导入 / 恢复备份强制重开新局（`startRun(true)`，取消乘坐 / 复位计分 / 刷新生命上限）；设置弹窗与菜单开关同步；暂停 / 回首页 / Game Over 停止引擎循环声；回首页清理室内状态；带生命值技能时售货机按实际上限回血；小鱼计入图鉴 `stats.fish`；被逮捕时逃脱类任务判定失败（不再自动发奖）。
- **比赛 / 警察 / 事件**：开汽车赛或自行车赛前正确泊车 / 放下旧载具再发借用载具；`PoliceSystem.reset` 遍历副本清空全部警车与路障；火灾事件池化灯空值守卫；嘉年华乘坐期间禁止冲刺 / 出拳并隐藏出拳按钮；存档文本框输入与修饰键不再误关面板。
- **UI / 移动端**：档案面板动态字符串 HTML 转义与导出框安全渲染、未知车型兜底、导入失败改为面板内联报错（暂停层上可见，面板不关闭）、暂停中可直接开始比赛 / 接单；骑行雷达量程统一（46 / 58 / 80 m）；568×320 横屏暂停菜单紧凑适配；`#app` 使用 `overflow: clip` 修复焦点滚动导致整屏偏移。
- **性能优化**：行人车辆检测改 8 m 数值分桶、分离与搭话改 4 m NPC 空间网格（O(N²) → 3×3 邻格）、隐藏 / 载客行人零矩阵只写一次、去掉每帧临时对象与字符串键；室内 2 盏共享点光 + 事件 2 盏池化点光常驻场景（点光恒为 4 盏，进出室内 / 节日 / 火灾不再触发全场景着色器重编译）；摩天轮 10 个吊舱改 8 个 InstancedMesh（框架 / 木件 / 奶油 + 5 色）、坡道与嘉年华静态设施按材质合并（嘉年华 + 坡道对象 112+ → 58）。压力复测：行人更新基线 **2.94 → 0.95 ms**、100 车 **3.91 → 1.30 ms**、200 NPC **3.41 → 1.31 ms**、`_updatePlaying` **0.92 → 0.77 ms**。
- **质量保障**：新增 `tests/e2e/bugfix43.spec.js`（7 用例：保释锁、强制重开与文本框输入、设置同步与乘坐输入、真实骑行 / 路口落盘与章节进度、UI 加固与横屏布局、比赛载具 / 警车 / 任务 / 售货机 / 小鱼 / 池化灯光 / 实例化网格、引擎声停止）与存档迁移单测；测试总数 **73 项单元测试 + 34 项端到端测试**。

### 0.12 4.2 街头特技、城市章节与海滨嘉年华

完整清单与简化说明见 `docs/TODO-4.2.md`，测试 / 构建数据见 `docs/AUDIT-4.0.md`（末尾含 4.2 增补）：

- **街头特技（`Stunts.js` + `StuntRamps.js`）**：骑自行车腾空时按住 `A/D`（或方向键 / 手机左右键）做 **360° 转体**、按住 `S` 做**后空翻**（可叠加，二段跳能延长滞空）；落地按完整圈数结算分数（转体 50 / 后空翻 120 / 连招每多 1 个动作 +30）、经验、`stunts / trickSpins / trickFlips / trickBestCombo / trickScore` 统计与飘字 / 连击提示 / 粒子 / 镜头震动。沙滩、码头、篮球场新增 3 处木质**特技飞坡**（3D 条纹坡道 + 护栏 + 三角旗），以 ≥ 4.2 m/s 冲入即弹射起飞（自行车 12.6 m/s、步行 9.2 m/s，1.6 s 冷却），首次骑车起跳会弹出一次性特技教学。新增**特技**分类 5 项成就。
- **城市章节「城市新星」（`Chapters.js`）**：6 章递进式主线 —— 新手上路 → 城市打工人 → 单车好手 → 竞速新星 → 城市收藏家 → 港城传说，每章 3 个目标全部读取持久化档案（骑行 / 任务 / 职业 / 宝箱 / 路口 / 自行车 / 腾空 / 特技 / 比赛 / 驾驶 / 纪念品 / 特殊载具 / 成就 / 等级 / 冠军类型 / 地标）；达成后自动结算金币、经验与技能点，佩戴新头衔（城市新人 → 港城传说），弹出章节完成提示并触发 `story_ch1 / story_all` 成就。`K` →「章节」标签（档案面板共 7 个标签）展示总进度、当前章节、每章目标勾选与数值、头衔与奖励。
- **海滨嘉年华（`Carnival.js`）**：沙滩南段新增**摩天轮**（10 个开放式彩色吊舱、3 色灯泡、持续旋转 ≈26 s/圈、登车平台与红顶售票亭）、**旋转木马**（红顶棚 / 彩马 / 金杆 / 灯泡，乘坐时加速）、**棉花糖摊**（¥2 回复 1 ❤，满血不扣费）与**爆米花摊**（¥3 得 15 EXP），以及彩旗绳与侧旗；全部用 `GeometryBatch` 合批并带夜间自发光。走近按 `F` 可**乘坐摩天轮（¥3）或旋转木马（¥2）**：鹈鹕坐进吊舱升空 / 站上转盘，按 `F` 或空格随时离开（HUD 按钮变为「离开摩天轮 / 离开旋转木马」），坐满自动结束并结算 `carnivalRides`、经验与**休闲**分类 3 项成就；重开 / 回首页自动清理乘坐状态，嘉年华占地已纳入碰撞并记入地标探索。
- **体验与可靠性**：**存档自动备份**（`pelican_roundabout_profile_v4_backup`，每次启动快照、导入 / 重置前自动保护、主存档损坏自动回退并在存档页提供「立即备份 / 恢复备份」与摘要）、**暂停菜单快捷入口**（成长档案 / 任务面板直接在暂停层上打开，关闭后回到暂停界面）、修复 `OUTER.swimX` 未定义、帮助弹窗补充特技按键说明；成就总数 **70 项 · 11 大分类**，v4 存档向后兼容（仅新增字段，旧档自动补默认值）。
- **质量保障**：新增 `tests/unit/{chapters,stunts,carnival,saveBackup}.test.js`（23 用例）与 `tests/e2e/city42.spec.js`（4 项端到端：真实按键特技与坡道、章节链与章节 UI、嘉年华乘坐 / 小吃 / 清理、暂停快捷入口 + 备份恢复 + 损坏回退），4.2 时测试总数为 72 项单元测试 + 27 项端到端测试（4.3 起为 73 + 34）。

### 0.15 4.1 城市职业与智慧城市

完整清单见 `docs/TODO-4.1.md`，审计 / 压测 / 测试报告见 `docs/AUDIT-4.0.md`（末尾含 4.1 增补）：

- **出租车司机（`JobsManager.js`）**：`K` → 职业 → 开始接单（不在车上时公司会在最近路边派出借用出租车）。空车巡游时附近居民会站到路边挥手拦车（头顶标记 + 雷达黄点 + HUD 提示）—— 靠边减速停车，乘客走到车边自动上车并给出目的地；开到目的地减速停靠结算：起步价 ¥12 + 实际里程 × ¥0.22 + 安全准时小费（无碰撞 ¥4–8），碰撞、超时、中途下车都会影响收入或取消订单。乘客由真实环境居民扮演（招手 / 上车 / 落座 / 下车走开），并显示 3D 光柱、雷达菱形与 HUD 职业面板（状态 / 距离 / 计时 / 预计车费）。
- **快递配送（`JobsManager.js`）**：骑上单车 / 电动单车或开车接单，先在取货点取餐（车上出现包裹箱），再在倒计时内送达顾客；配送费 = 基础 + 里程 + 准时奖励 + **连击小费**（连续准时送达连击最高 ×10，每单 +¥2×连击，超时清零）。订单自动连续派发，HUD 面板显示取货 / 配送阶段、倒计时告警、连击与预计小费。
- **职业面板 & 成就**：`K` →「职业」展示两种职业的玩法、历史战绩（完成单数 / 累计收入 / 最高连击）与开始 / 结束按钮；新增 5 项职业成就（出租车新星 / 金牌司机 / 配送新手 / 闪送之王 / 连击达人，成就总数 **60 项**）；职业收入与统计写入 v4 存档。
- **感应式自适应红绿灯（`CityGrid` + `TrafficManager`）**：不再固定 12 秒死循环 —— 有来车时延长绿灯（最长 6.6 秒）、无车时满最短 3.2 秒即间隙切换（gap-out）、全空路口超过 4.8 秒让行；**紧急车辆（警车 / 救护车 / 消防车）接近路口时自动优先放行其所在方向**；夜间自动切换更短的配时；灯球颜色与控制器相位严格同步。
- **事故拖车（`tow` 车型 + `DynamicEventManager`）**：事故收尾阶段一辆琥珀色平板拖车（吊臂 + 警示灯 + 6 轮）沿车道驶入、停靠、依次吊起两辆事故车并驶离，事件完成后拖车 / 车辆 / 障碍全部回收。
- **雷达导航点**：点击右下角雷达任意位置设置自定义导航点（青色世界光柱 + 地面光环 + 雷达图钉，超量程时贴边指向），金币行显示实时距离芯片，走过去 5 m 内自动提示到达并清除；再点图钉附近或点芯片可取消。
- **自适应音乐与区域环境声（`AudioManager`）**：同一首原创循环曲按区域与情景实时编曲 —— 海滨 / 码头（钢鼓切分、轻鼓）、海港 / 工业区（金属敲击、低沉贝斯）、公园（鸟鸣装饰音）、隧道（回声）、夜晚（稀疏鼓组 + 钟琴铺底）、比赛（四拍底鼓 + 八分贝斯 + 双倍踩镲）、通缉追捕（反拍脉冲 + 紧促军鼓）；新增**海浪**环境层（海滩 / 码头最响，随风暴增强）、海边**海鸥**与港口 / 夜景**远处雾号**，城市底噪在海岸 / 公园 / 隧道自动压低。
- **质量保障**：新增 `tests/unit/jobs.test.js`（4 用例）与 `tests/e2e/world.spec.js`（6 项端到端：出租车全流程、配送全流程与超时 / 清理、自适应信号 gap-out / 延长 / 紧急优先 / 夜间配时、事故拖车、雷达导航点、自适应音频区域与上下文），测试总数为 **49 项单元测试 + 23 项端到端测试**，全部通过；`PROJECT_STATUS.md` 记录项目当前状态与下一轮计划。

### 0.05 4.0 长期成长、收集、自行车与竞速

在 3.0 动态城市与 3.1 视觉引擎之上，4.0 把 Pelican City 变成一款有**长期成长目标**的开放世界（完整清单与说明见 `docs/TODO-4.0.md`，审计 / 压测 / 测试报告见 `docs/AUDIT-4.0.md`）：

- **主角成长（`Progression.js`）**：经验值 → 等级（Lv.1–30，每级 +1 技能点）→ 4 大分支 8 个技能节点：奔跑速度、跳跃能力、生命值（+1 ❤/级，HUD 爱心行实时增长；4.6 起改为每级 +20 最大 HP）、自行车操控、汽车驾驶，以及三个特殊技能 —— **二段跳**（空中再跳一次）、**疾风冲刺**（冲刺更久、冷却更短）、**浴火重生**（每 60 秒免死一次）。全部技能都真实作用于步行 / 骑行 / 驾驶物理、跳跃、冲刺、车损与濒死逻辑。HUD 新增等级 / 经验条；按 `K` 或右上角「成长」按钮打开面板。
- **全城收集（`Collectibles.js`）**：**8 个隐藏宝箱**（按 F 开启：公园、停车场、电玩城后巷、海港码头、栈桥尽头、沙滩、隧道口、灯塔下）、**10 件城市纪念品**（走近自动收集）、**3 辆特殊载具**（黄金自行车、黄金跑车、经典老爷车 —— 按 F 解锁后直接加入单车行 / 车库，其中两辆为新车型）、金鱼与稀有鱼王统计；`K` →「图鉴」展示鱼类 / 宝箱 / 纪念品 / 特殊载具 / 自行车 / 隐藏成就的图鉴与进度条，雷达会标出附近的收集品。
- **10 种自行车（`BikeTypes.js`）**：城市单车、山地自行车、公路自行车、BMX、复古自行车、电动自行车、赛车自行车、警用自行车、特技自行车、黄金自行车 —— 各自拥有独立的极速 / 冲刺 / 加速 / 转向 / 跳跃 / 空中速度与专属外观部件（车篮、弯把、高把、粗胎、白边胎、电池、车灯、警灯、脚踏钉、碟轮、镀金等）；骑上哪辆就使用哪辆的模型与手感；车行新增「单车行」可购买、设为座驾、「骑上它」直接召唤，街头 9 种常规车型也能随时抢骑。
- **竞速联赛（`RaceManager.js`）**：6 项可完整游玩的比赛 —— 环岛竞速、城市穿梭赛、自行车特技赛、汽车竞速（3 名 AI 车手）、警察追逐赛（起跑即 ★★ 通缉、甩开 AI 逃犯并解除通缉）、障碍赛（7 道路障）—— 全部带 **AI 对手（实时行驶、转向平滑、弯道减速、橡皮筋追赶）**、**实时排名**、**计时**、名次奖励（金币 + 经验）、最佳记录与 HUD 比赛追踪面板、雷达检查点与对手标记；完赛 / 放弃自动清理全部对手、路障与借用载具。
- **成就系统（`Achievements.js`）**：**70 项成就**分 8 类 —— 探索 8、驾驶 10、骑行 5、战斗 8、收集 11、任务 8、职业 5、特殊隐藏 5；由真实游戏事件与轮询指标驱动，解锁即发放金币 / 经验（部分奖励技能点）并弹出横幅；成就页展示分类进度、进度条与隐藏成就问号。
- **存档系统（`saveData.js` + `SaveSystem.js`）**：v4 存档 `pelican_roundabout_profile_v4` 覆盖等级 / 经验 / 技能、金币、车辆与自行车、任务与比赛记录、收集图鉴、成就、服装、统计与设置（4.6 起移除最高分）；**版本化迁移链 v2 → v3 → v4**（首次启动自动升级旧存档并回写）；`K` →「存档」支持**导出 JSON（下载文件 / 复制）与导入（粘贴 / 选择文件）**，校验签名、自动迁移旧版、应用到实时游戏，非法载荷给出中文错误且不破坏现有存档；localStorage 不可用时安全降级。
- **质量保障**：Vitest 单元测试（4.14 后共 461 用例，纯逻辑模块覆盖约 99%）、Playwright 浏览器端到端测试（4.14 后共 74 用例）、模块依赖分析脚本（99 模块 / 297 边 / **0 循环依赖**）与真实浏览器压力测试（100 车 / 200 NPC / 500 动态对象 / 5 警车 / 480 粒子 / 12 动态光源）；据此修复了车流首次生成 28 ms 尖峰（启动预热 38 个原型）、栈桥尽头不可达、车辆几何 / 贴图重复创建、比赛资源未释放、`Game` 监听器无法清理等问题（详见 `docs/AUDIT-4.0.md`）。

### 0.06 3.1 视觉引擎升级

保留 Low Poly 卡通造型，但整套渲染管线、光照、天气、特效与角色 / 车辆材质全部升级（详见 `docs/TODO-3.1.md`）：

- **统一 PBR 材质库（`MaterialLibrary.js`）**：所有共享材质集中管理 —— 清漆车漆 `carPaint()`（`MeshPhysicalMaterial` + clearcoat 0.92）、半透明车用玻璃、镀铬、带绒光 `sheen` 的鹈鹕羽毛、clearcoat 眼睛 / 喙 / 围巾，以及**湿润材质注册表**（下雨时沥青 / 铺装 / 屋顶 / 草地 / 木栈道粗糙度下降、金属度与环境反射上升、颜色变暗，雨停逐渐变干）。
- **ACES Filmic 色调管线**：线性工作空间 → **ACES Filmic** 色调映射 → sRGB 输出；逐时段 / 天气 / 昼夜平滑调节曝光；新增 `GradePass` 调色（对比度、饱和度、分离色调、暗角），按天气 mood 驱动（晴天鲜艳、阴天低对比、雨天冷色低饱和、雷暴最暗、夜晚偏冷蓝）。
- **光照与动态天空 IBL**：暖色主光（太阳 / 月亮）+ 半球天光 + 环境光 + 冷色补光 + 轮廓光；用小型天空 / 太阳 / 地面场景实时烘焙 **PMREM 环境贴图**（按档位节流刷新），车漆、玻璃、积水与羽毛反射真实天空；PCF 软阴影（1024 / 1536 / 2048 / 4096）随玩家移动并按档位刷新（low 每 3 帧 / medium 每 2 帧 / high 每 2 帧（4.14 起）/ ultra 每帧；4.14 起阴影中心吸附 texel 网格、环境贴图按量化签名跳过静止天空重烤）。
- **四套完整环境状态**：
  - **晴天**：蓝天白云、明亮主光、清晰阴影、1 个 `InstancedMesh` 的**漂移云影**；
  - **阴天**：柔和漫射光、低对比、云层加厚变灰、云影关闭；
  - **雨天**：风斜雨丝（360–1500 条按档位）、雨滴溅射、**地面扩散涟漪**、**湿润 PBR 路面**、82 处积水洼反光、**玩家与 AI 车辆的轮胎水雾**；
  - **夜晚**：**1200 颗闪烁星星**（自定义着色器）、月亮与月光阴影、亮窗、霓虹招牌、路灯 + 加法辉光 + 新增**地面暖色光池**、玩家车与 AI 车流的前后车灯光晕与照明（暴雨天也会亮灯）。
  - 另保留**雷暴**（闪电 + 最暗调色）与**雾天**（近距浓雾）。
- **完整特效库（单 `Points` + 涟漪 / 胎痕实例池）**：漂移胎烟、碰撞火花、汽车爆炸（火球 + 冲击波 + 烟柱）、落地尘环、水面波纹、金币金色光效、道具拾取粒子、警车红蓝频闪、任务完成烟花、主角受伤红色自发光闪烁 + 粒子；粒子预算按画质 190 / 300 / 480 / 640。
- **鹈鹕与车辆**：鹈鹕新增披肩 / 体侧 / 尾骶覆羽与双翅 5 片长飞羽扇面、clearcoat 眼睛与喙、**喉囊随呼吸 / 速度 / 冲刺 / 落地形变**、围巾二次谐波甩动与末端弹动、蹼足外张 / 蹬地 / 落地压缩、腾空与冲刺时双翅外展；车辆使用清漆车漆、半透明玻璃、发光车灯 + 光晕、橡胶轮胎，`DriveCar.impact()` 提供更明显的碰撞车身晃动与灯光闪烁。
- **四档画质（`low / medium / high / ultra`）+ 性能优化**：
  - 设置面板改为「自动 / 流畅 / 均衡 / 精致 / 极致」：low 直渲 + 1024 阴影（每 3 帧）+ 190 粒子；medium 加 FXAA + 1536 阴影（每 2 帧）+ 云影 / 路灯光池；high 加 Bloom + Grade + FXAA + 2048 阴影 + 车灯光晕 + 1100 雨丝；ultra 再加 **2× 缓冲区 Bloom、SMAA、4096 阴影、1500 雨丝、640 粒子**与更高频的 IBL 刷新。
  - 新增 `mergeStaticMeshes()` 把海港 / 工业 / 沙滩 / 码头等 299 个静态网格合并为 61 个绘制调用，共享材质缓存与互动道具材质外提；朝海港行驶视角 **draw calls 969 → 631（−35%）**；AI 车灯辉光、云影、涟漪、光池全部实例化；共享前照 `SpotLight` 消除上车时约 33 个着色器重编译；PMREM 环境图按档位节流。
  - headless Chromium 1440×900 实测（2.2 s 采样）：low 白天步行 46.7 FPS / 336 calls，medium 43.3 FPS，high 34.9 FPS，ultra 29.8 FPS；雨夜雷暴驾驶 low / medium / high / ultra 分别为 49.1 / 46.0 / 25.1 / 31.5 FPS（headless 波动较大，完整矩阵与优化细节见 `docs/TODO-3.1.md`）；常驻 JS 堆 88–118 MB。

### 0.1 3.0 动态城市生态模拟

城市不再只是背景：6 个职责清晰的模块让整座城市持续运转，全部由 `Game` 主循环统一驱动，支持暂停 / 重开 / 回首页完整复位。

- **城市交通模拟（`TrafficManager`）**：
  - **目的地与路线规划**：每辆环境车辆有目的地节点，使用基于车道图（68 节点 / 232 条有向边）的 Dijkstra 规划路线，计入掉头 / 转弯 / 换道代价、实时拥堵权重与封路障碍；到达目的地后自动规划下一段行程。
  - **红绿灯真正影响通行**：信号灯逻辑与路口灯球同源（12 秒周期：南北绿 5s → 黄 1s → 东西绿 5s → 黄 1s），红灯时车辆在停止线前平滑减速停稳，绿灯起步；黄灯来不及停的车辆继续通过。
  - **遵守规则与跟车**：禁止随意掉头、环路保持车道、路口按路线转弯；同车道（含正在转弯的）车辆按前车速度与间距自动减速，保持安全车距。
  - **避让行人**：车辆检测前方 8 米走廊内的行人与步行鹈鹕并平稳刹停等待（使用 8 米网格空间分桶，查询开销极小）；NPC 过马路也会停下避让车辆。
  - **事故与拥堵**：事故 / 堵车 / 起火会登记道路障碍——后车排队、该路段拥堵值上升并被计入寻路代价，上游车辆在路口改走替代路线（`reroutes` 计数）；被堵 2 秒的车辆会在下一个路口请求重新规划。
  - **公交系统**：2 条固定线路、19 个带站牌的站点（1 路市中心环线 11 站、H1 海港线 8 站）；公交沿线路行驶，到站前减速停靠 2.6 秒上下客后继续；发车数量按时段变化（早晨 3+1 班、午间 4+1 班、夜间停运），到站时附近会提示站名。
  - **时段车流密度**：早晨 / 午间 / 午后 / 傍晚 / 深夜分别有不同环境车流目标（按画质缩放），午间最繁忙、深夜稀疏；海港外围路网同样适用。
- **城市居民生活（`CityLifeManager` + `NPCScheduleManager`）**：
  - 24 小时被划分为 **早晨（05:30–11:00）/ 午间（11:00–15:00）/ 午后（15:00–18:30）/ 傍晚（18:30–22:30）/ 深夜（22:30–05:30）**，切换时弹出时段提示。
  - **早晨**：居民出门去商业区、海港或公交站等车，商店陆续开门，公交车开始运行。
  - **中午**：居民涌向海港快餐门口排起长队，中央公园里的游客和散步者变多，商业街人流增加，公交加密。
  - **下午**：海港 / 工业区与商业街保持忙碌。
  - **傍晚 / 晚上**：服装店（20:00）、修车厂（20:30）、海港快餐（22:00）陆续打烊（门口光圈变暗、交互按钮显示「已打烊」并拒绝进入），星光电玩城与娱乐街营业到深夜并聚集夜猫子人群；居民回家，夜间巡逻警力增加（巡车 2 → 3 → 4 辆，并新增 2 名夜班徒步巡警）。
  - **132 名带作息表的街区居民**（连同 24 名核心 NPC 与 2 名夜巡警共 **158 名 NPC**），全部由与 2.0 相同的实例化网格渲染；换区只在玩家视野外（> 26 米或隐藏时）发生，不会在眼前瞬移；下雨时公园与站台的人群会转往商店 / 餐厅 / 电玩城。
- **动态事件系统（`DynamicEventManager`，10 类事件）**：

| 事件 | 内容 | 玩家参与 |
| --- | --- | --- |
| 街头赛车 | 3 辆跑车沿规划路线竞速并设有 4 个金色检查点圆环 | 驾车靠近起点即可加入，率先通过 4 个检查点得 ¥160 |
| 车辆事故 | 两车追尾冒烟并封住车道，警车与救护车出动 | 旁观；后车排队、上游绕行 |
| 交通堵塞 | 路口前排队缓行、拥堵值升高，后车绕路 | 旁观；结束后排队车辆重新汇入车流 |
| 小偷抢劫 | 小偷沿人行道逃跑，路人四散 | 步行追上（1.7 米内）或出拳抓住他，追回钱包 +¥40 |
| 街头斗殴 | 两名路人互殴，群众报警，附近巡逻警力会赶来 | 出拳制止得 ¥30，或等警察到场 |
| 警察追捕 | 逃窜跑车沿路网择路狂奔，2 辆警车实时追踪并截停 | 可旁观，也可开车协助拦截 +¥80 |
| 消防车出勤 | 街边起火冒烟，消防车赶赴现场喷水扑灭 | 旁观 |
| 救护车救援 | 路人晕倒在人行道，救护车到达、现场救治后伤员起身 | 旁观 |
| 城市节日 | 中央公园搭建舞台、摊位、气球和彩灯，NPC 聚集 | 在舞台前庆祝 6 秒领取 ¥60 节日红包 |
| 随机天气事件 | 突发降雨 / 雷暴 / 大雾 / 雨过天晴 / 云层转厚 | 全城生效，路面与行人有相应反应 |

- **统一事件调度器**（`DynamicEventManager` 内置）：加权随机生成（受时段与天气影响）、**优先级**（30–95）、**生命周期**（spawning → active → done / expired → 统一回收）、**玩家附近（<80 m）高精度逐帧模拟 / 远距离每 0.4 秒步进且跳过粒子**、**避免重复**（同类型唯一 + 冷却时间 + 最小间距 52 m + 并发上限 3）、结束时回收全部车辆 / 人物 / 道具 / 障碍 / 调度单位；活动事件显示在屏幕顶部事件横幅与雷达菱形标记上。
- **警力调度（`PoliceDispatchManager`）**：按昼夜调整巡逻警力；为事件派遣警车 / 救护车 / 消防车——在事发地 22–50 米内道路生成、沿车道图寻路（可快速掉头、无视红灯与前车限速）、到场缓停、驻留作业、结束后回收；警匪追逐的警车会持续追踪移动目标。
- **城市互动（`InteractionManager`）**：自动售货机（¥8 汽水：回 1 心，满心时清零冲刺冷却）、长椅（F 坐下，专属坐姿动画，按钮变为「起身」，F 或移动键起身）、电话亭（¥5 叫出租车到附近路边）、与任意 NPC 交谈（按时段 / 角色 / 天气的情境对话，有时附送小提示）；连同 6 处可进入室内（新增「立体停车楼 · B1 停车场」）、加油站 / 修车厂与商店消费，构成完整的街头互动。

### 1. 城市与开放世界

- **7×7 街道网格与 49 个路口**：斑马线、停止线、车道虚线、导向箭头、294 个红绿灯灯球（单个 `InstancedMesh`，12 秒周期切换）；36 个街区包含 22 套商铺立面、公寓 / 办公 / 天际线塔楼、中央公园、停车场、警察局、街头球场、施工工地。
- **环城大道**：三车道逆时针单向环道、四处「环城大道」龙门牌与入口，顺车流松开方向键即可无手循迹绕城。
- **海港 / 工业区 / 海岸线**：见上文；外围道路网（5 条横向 + 3 条纵向道路）、斑马线、停止线与路灯齐全，并已接入车道图——海港街头会有**真实 AI 车流**（轿车 / 摩托 / 公交 / 送货 / 消防车等）在路口转弯，通缉时**警车也会在海港道路上追捕并设路障**；**高架桥面可正常步行、骑行与驾车**（高架上有黄色护栏、桥灯与限高杆），**隧道可穿行**（内有顶灯与深色内壁）。东侧海岸线之外可以**在海里游泳**（步行下水自动切换为游泳姿态，速度约 2.9 m/s，有划水水花与音效，不会溺水）。
- **6 处可进入室内**：走到门口按 **F**（或手机交互按钮）进入独立室内场景，室内有店员、货架 / 吧台 / 机台、发光交互光圈与悬浮标签；站在光圈上按 **F** 消费，回到门口按 **F** 离开：

| 室内 | 位置 | 可做的事 |
| --- | --- | --- |
| 鲜果便利店 | 中央大街商铺街（z=0 北侧） | 鱼干便当 ¥20 回 1 心 · 幸运鱼干 ¥35 随机获得一件道具 |
| 海港快餐 | 中央大街商铺街 | 海鲜大餐 ¥35 回满生命值 |
| 鹈鹕服装店 | 中央大街商铺街 | 打开服装店：购买 / 切换 5 套鹈鹕造型（围巾配色 + 棒球帽 / 墨镜 / 礼帽 / 赛车头盔） |
| 星光电玩城 | 西区电玩城商铺 | 街机挑战 ¥10：指针来回摆动，按空格或点「停！」停在绿色区域赢金币大奖 |
| 修车厂 · 地下车库 | 海港修车厂门口 | 打开车库 / 车行：取出已拥有车辆驾驶、升级改装、购买新车 |
| 立体停车楼 · B1 停车场 | 海港立体停车楼南侧门口 | 参观 B1 停车位与车辆；「在车里小憩 ¥10」回 1 心 |

- **加油站与修车厂（室外服务区）**：把车开进海港加油站（x≈216, z≈140）或修车厂门前（x≈256, z≈-14），右下交互按钮会变成 **「加油 ¥xx」/「修车 ¥xx」**，按 **F** 立即扣金币加满油箱 / 回满耐久（油价 ¥0.5/L，修车 ¥0.8/点耐久）。

### 2. 昼夜循环与动态天气

- **24 小时时钟**（约 7 分钟一天，从 09:00 开始）：日出 → 正午 → 黄昏 → 入夜 → 黎明，天空穹顶、雾色、太阳 / 半球光颜色与强度、环境曝光全部在 10 个关键帧之间平滑插值；HUD 左上角时钟与天气芯片实时显示时间、时段与天气。
- **5 种天气**：晴 ☀ / 阴 ☁ / 雨 🌧 / 雷暴 ⛈ / 雾 🌫，每 55–95 秒按马尔可夫权重自动过渡（也可以被雷暴闪电打断）：雨丝、地面水花、雾距、风速、太阳倍率与色调全部联动；**雷暴**会随机闪电（天空与半球光瞬间提亮）并伴随雷声。
- **雨天积水反射**：全城与海港共 82 处积水洼（`InstancedMesh`，低粗糙度 + 高金属度模拟镜面反光），透明度随地面湿度（wetness）增长；下雨后湿度逐步累积，雨停后慢慢变干。
- **夜晚**：路灯与车灯自动点亮（路灯自发光 ×3.5 倍，车辆前照灯打开 `SpotLight` 照亮路面，刹车灯 / 转向灯 / 倒车灯随操作亮起）；建筑立面按真实窗户公式生成 **InstancedMesh 亮窗**，夜晚随机逐窗点亮、并在 2.6–5.8 秒间随机翻转（塔楼约 50% 随机亮窗）；12 块霓虹招牌（便利店、电玩城、BAR、HOTEL、SEAFOOD、HARBOR、MOTEL、KARAOKE、PIZZA、REPAIR、SUSHI、星光影院）以 HDR 颜色发光，配合高画质档位的 Bloom 产生霓虹泛光；灯塔光束每夜旋转，高架桥灯与码头的灯串也会亮起。
- **后处理按画质开关**：
  - 高（high）：Render → UnrealBloom（阈值 1.32、强度 0.3）→ Output → FXAA；
  - 中（medium）：Render → Output → FXAA（无 Bloom）；
  - 低（low）：直接渲染（无额外 Pass，任何后处理异常都会自动回退到直渲）。

### 3. 鹈鹕与角色动画

- **主角鹈鹕**（延续 1.4 的白鹈鹕重建）：圆润头颅、蓬松羽冠、粉色眼圈大蓝眼睛、长直渐变喙 + 红色喙甲、可伸缩喉囊、红围巾、层叠羽片与尾羽、橙色蹼脚。
- **步行 / 奔跑 / 骑行 / 驾驶**：双骨骼 IK 迈步、奔跑前倾摆翅、骑车 IK 握把与踩踏、转向倾斜、加速前倾；驾驶时坐在车里握方向盘（方向盘随转向转动），车灯与车身随路况俯仰侧倾。
- **新增动作**：
  - **翻越（Vault）**：步行冲刺（速度 > 1.6 m/s）中按空格，鹈鹕以 0.55 秒前空翻越过护栏 / 矮障碍，落点自动前移；
  - **空中翻滚**：被车撞飞时在空中翻转并松垂四肢；
  - **游泳**：走进大海后身体前倾漂浮、双脚交替打水、双翅划水，并溅起水花；
  - **受击 / 摔倒 / 起身**：被撞、被混混或警察打中时闪白、后仰、弹飞；
  - **表情系统**：neutral / happy / angry / scared / hurt / sleepy 六种情绪会改变眼神、眉毛、眼睑与喙的角度——做任务、赢街机、吃到鱼干会开心，被通缉且警察逼近会惊恐，深夜静立会犯困，挨打会痛苦；表情会微调喉囊与张嘴幅度。
- **围巾与羽冠**：随速度、天气风速与跳跃摆动的围巾飘带与羽冠。
- **服装**：5 套造型（经典红围巾、阳光橙 + 棒球帽、薄荷青 + 墨镜、皇家紫 + 礼帽、赛车黄 + 赛车头盔）即时换装并随存档保存。

### 4. 车辆系统（11 种车型）

| 车型 | 极速 | 倒车 | 加速 | 转向 | 耐久 | 质量 | 抓地 | 油箱 | 车行售价 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 摩托车 | 19.2 m/s（69 km/h） | 3.6 | 8.6 | 2.75 | 55 | 0.45 | 0.90 | 22 L | ¥850 |
| 跑车 | 17.6 m/s（63 km/h） | 5.4 | 6.7 | 2.15 | 85 | 0.85 | 0.80 | 50 L | ¥1800 |
| 警车 | 15.4 m/s（55 km/h） | 5.2 | 5.8 | 2.05 | 120 | 1.1 | 1.08 | 55 L | ¥3200 |
| 越野车 | 14.2 m/s（51 km/h） | 5.0 | 4.9 | 1.80 | 135 | 1.4 | 1.22 | 60 L | ¥1100 |
| 轿车 | 13.8 m/s（50 km/h） | 5.0 | 5.2 | 2.00 | 100 | 1.0 | 1.05 | 45 L | ¥600 |
| 出租车 | 13.8 m/s（50 km/h） | 5.0 | 5.2 | 2.00 | 100 | 1.0 | 1.05 | 45 L | ¥750 |
| 救护车 | 13.4 m/s（48 km/h） | 4.7 | 4.9 | 1.72 | 150 | 1.6 | 1.02 | 65 L | ¥1900 |
| 快递车 | 12.4 m/s（45 km/h） | 4.6 | 4.8 | 1.75 | 125 | 1.25 | 1.00 | 50 L | ¥1000 |
| 消防车 | 11.8 m/s（42 km/h） | 4.2 | 4.2 | 1.35 | 220 | 2.8 | 1.05 | 90 L | ¥2600 |
| 公交车 | 11.2 m/s（40 km/h） | 4.0 | 4.0 | 1.45 | 180 | 2.1 | 1.05 | 85 L | ¥1600 |
| 货车 | 11.0 m/s（40 km/h） | 4.0 | 3.8 | 1.45 | 185 | 2.1 | 1.05 | 80 L | ¥1500 |

> 表中为实际物理极速；车库 / 车行界面按「表显时速 ×1.15」显示（如摩托 79 km/h、跑车 73 km/h）。升级「引擎强化」后每级极速 +7%、加速 +10%；「操控调校」每级转向 +6%、抓地 +7%；「装甲加固」每级最大耐久 +30（最多 3 级）。

- **新车型**：越野车（方正车身 + 备胎 + 行李架）、摩托车（双轮 + 前叉 + 排气管，鹈鹕骑姿）、厢式货车、救护车（白车红带 + 警灯）、消防车（红色长车 + 云梯 + 警灯）——它们都会作为路边停放车或来往车流出现，也可以购买收藏。
- **驾驶手感**：真实速度与车头朝向分离（`velYaw` 滞后 yaw）产生**漂移**：抓地越低的车型（跑车、摩托）越容易甩尾；转向时车身**侧倾 roll**、加减速时**俯仰 pitch**；碰撞时镜头震动、车身回弹。
- **漂移反馈**：侧滑角 > 0.13 且速度 > 6.5 m/s 进入漂移状态——累积漂移分（用于「极速漂移」任务）、双轮拖出**胎痕**（160 段环形缓冲 `InstancedMesh`）、车后冒出**胎烟**、并伴随胎擦音效。
- **灯光**：夜间自动开启前照灯（SpotLight + 灯罩发光）；刹车灯随 S 键 / 手刹亮起、左右转向灯随 A/D 闪烁、倒车灯在倒车时点亮；警车 / 救护车 / 消防车车顶带红蓝爆闪灯条。
- **燃油**：每辆车有独立油箱，行驶会消耗燃油（空转消耗较少）；油量过低时 HUD 速度表的油量条变红并提示——去海港加油站按 F 加满。开局 / 购买的新车为满油。
- **耐久、冒烟、起火与爆炸**：撞击、刮蹭、撞车、路障、警车都会掉耐久；耐久 ≤ 45 冒烟；< 20 车头**起火**（持续掉血、火焰粒子）；归零**爆炸**——鹈鹕被气浪掀出（护盾可挡）、停放车本局报废。可在修车厂按 F 修复，或把车开回地下车库。
- **喇叭与引擎声**：每种车型有专属引擎音色（car / sport / moto / van / truck / bus，随转速与油门变化），鸣笛音高也按车型区分（摩托高音、卡车 / 公交低沉双音）。
- **车辆收藏与车库**：在「修车厂 · 地下车库」或任务面板旁的车库界面里：**购买** 11 种车型（自动保存到存档）、对每辆已购车进行 **3 系 × 3 级改装**、点击 **「取出驾驶」** 会在修车厂门口把你拥有的那辆车召唤出来并直接上车（车内燃油、耐久、改装加成一并生效）。车行界面显示全部车型的参数与「已拥有」标签。

### 5. 警察系统升级

- **巡逻**：0 星时也有 **2 辆巡逻警车**沿城市道路网慢速巡逻（不追人）；另有 **徒步巡警**在警察局、公园与商业街执勤。
- **追捕**：通缉 ≥ 1 星时，追捕警车在玩家附近生成（目标数量 = 星级，最多 4 辆；城市与海港道路均有效），速度随星级提升（6.8 + 0.55×星级），在路口贪心择路并在近距离允许掉头回转，贴近后提速冲撞。
- **呼叫支援**：低星时被甩开的警车会被回收并在更近的位置补充；3 星以上刷新间隔缩短（0.9 秒）且最多 4 辆同时追捕。
- **路口路障**：3 星及以上时，警察会在你前方道路上设置**路障**（警车 + 红蓝警灯，12–18 秒间隔）：开车撞上路障会掉耐久（12 + 速度加成）并把路障撞开，步行 / 骑车撞上会被弹开并触发徒步巡警的接触判定。
- **搜索状态**：当警察失去你的视野（距离过远或你躲进室内）后不再直接知道你的位置——追捕车会驶向**最后目击点（last seen）**并在附近道路以 0.58 倍速随机巡逻搜索；重新靠近视野会立刻恢复追捕。
- **徒步巡警**：当你是通缉中的步行状态时，附近的巡警会徒步追你并试图撞击 / 逮捕你。
- **室内躲藏**：躲进任意室内后，警察会丢失目标；在室内待满 4 秒且距上次犯罪超过 3 秒，通缉热度以 **0.2/秒**快速消退。
- **换车伪装**：被通缉时换乘另一辆车（停放的 / 车流中的 / 车库取出的都算）会触发「换车伪装！」——追捕警车目标数 −1、新警车刷得更远、搜索更早放弃；伪装状态下警车必须靠到 1.8 米内才算命中，通缉在最近警车 > 12 米且平静 4 秒后即开始衰减。
- **通缉消退**：只有最近 7 秒没有新犯罪，且最近警车 > 16 米（伪装时 > 12 米、4 秒）时热度才下降（步行 / 骑车 −0.13/秒，开车 −0.09/秒），归零弹出「通缉解除！」。
- **警察局与保释 / 拘留**：被警察撞倒 / 逮捕且身上金币足够缴纳保释金时（`保释金 = min(600, 120 + 80 × 星级)`），不会直接结算，而是弹出**保释弹窗**：交钱出狱（瞬移到警察局门口、恢复满生命值、通缉清零、时钟推进 1 小时）；金币不足或其它死因仍走普通结算界面。

### 6. NPC 系统

- **24 位市民 + 2 名骑行者**全部实例化渲染（腿 / 手臂 / 躯干 / 头 / 头发 / 帽子 / 背包 / 雨伞各一个 `InstancedMesh`），分为 **市民、顾客、游客、商贩、保安、巡警** 6 种角色，各自有固定路线 / 驻点：公园、商业街、海边木板路、沙滩、码头、海港工业区、警察局门口、球场与影院门口；两名骑行者分别沿环城大道内圈和海岸公路骑行。
- **行为**：按 waypoint 行走并在路口转向；遇到障碍会侧滑绕开；前方有车辆靠近时停下等待；NPC 之间互相分离避免重叠；相遇时会停下来闲聊；**游客**会在景点驻足“拍照”；**商贩**守着码头 / 沙滩摊位；**保安**在街区巡逻；**巡警**会追捕通缉中的步行玩家。
- **随昼夜与天气变化**：入夜后大部分市民回家（隐藏），只留下少数夜猫子与巡警；下雨 / 雷暴时行人会**撑起雨伞**（伞面颜色各异）。
- **反应**：鹈鹕冲刺靠近会吓到路人；斗殴、被撞、车辆冲来时市民会四散逃跑；被打或看到犯罪会呼救。混混系统沿用 1.4（7 个出没点、蓄力重拳、3 拳 KO）。

### 7. 任务系统（13 个任务 · 7 大分类）

按 **M** 或点击左上角旗帜按钮打开**任务面板**：显示金币余额、每个任务的分类 / 标题 / 描述 / 奖励 / 提示、最佳记录（已完成可重复挑战）与「接取 / 放弃」按钮。同一时间只能追踪一个任务；接取后左上角出现**任务追踪器**（目标、进度条、倒计时、距目标距离），世界里出现彩色光柱 + 地面光环 + 雷达上的菱形目标标记（收集任务为金色硬币标记）；指定用车任务（竞速、漂移）需要驾驶或骑行相应载具，否则会给出提示。

| 分类 | 任务 | 内容 | 奖励 |
| --- | --- | --- | --- |
| 主线 | 初来乍到 | 步行到中央公园喷泉、西区街头球场、警察局门口打卡 | ¥180 |
| 主线 | 送鱼小哥 | 从中央公园取一箱鲜鱼，限时 100 秒送到海港码头尽头（骑车 / 开车） | ¥280 |
| 主线 | 海岸新生活 | 去海港加油站、修车厂、沙滩、灯塔打卡 | ¥360 |
| 探索 | 城市探索家 | 再发现 6 个新的路口或环城入口 | ¥200 |
| 挑战 | 街头清道夫 | 步行 KO 任意 3 个混混 | ¥260 |
| 挑战 | 飞跃达人 | 骑自行车飞跃车辆 / 路障 3 次（需骑行） | ¥220 |
| 挑战 | 极速漂移 | 驾驶汽车漂移累计 120 漂移分（需开车） | ¥300 |
| 竞速 | 环城大道计时赛 | 限时 95 秒依次通过环城大道 8 个检查点 | ¥380 |
| 竞速 | 海港冲刺赛 | 限时 80 秒依次通过海港 8 个检查点（需开车） | ¥450 |
| 配送 | 海鲜加急 | 限时 150 秒连续送达 4 个配送点 | ¥420 |
| 挑战 | 警匪追逐 | 限时 160 秒内达到 ★★★ 通缉并成功甩掉警察 | ¥520 |
| 收集 | 隐藏的金色纪念币 | 找到散布在城市与海港的 5 枚金色纪念币 | ¥320 |
| 探索 | 鹈鹕游客 | 走访全城 6 处地标（公园、球场、警察局、电玩城、影院、海港） | ¥300 |

- 任务完成：金币立刻入账（+ 音效 + 彩纸 + 鹈鹕开心表情 + 结算提示），并在存档中记录完成次数与最佳成绩（竞速 / 漂移记录最佳时间或分数）；限时任务超时即失败，失败无惩罚可重新接取。

### 8. 经济系统

- **金币来源**：任务奖励、金色纪念币、发现新路口（+20 分同时也有机会触发探索任务）、竞速与挑战、街机小游戏奖金（以及开局赠送的 ¥500 启动资金）。
- **金币用途**：车行购车（¥600–¥3200）、三系改装（每级 ¥150–¥520）、服装（¥160–¥420）、加油（¥0.5/L）、修车（¥0.8/耐久）、便利店 / 快餐 / 电玩城消费、保释金。
- **真实影响**：买到的车会出现在车库并可取出驾驶；改装会立刻改变极速 / 加速 / 转向 / 抓地 / 最大耐久；服装会即时改变围巾颜色与帽子模型；加油 / 修车直接恢复油箱与耐久。
- **持久化**：金币、已购车辆（含改装等级与配色）、当前服装、任务完成记录全部写入 `localStorage`（`pelican_roundabout_profile_v2`），刷新 / 下次打开仍在；首页重开不会清空存档。

### 9. 其余保留玩法（1.4 全部保留）

- **抢车**：全城 15 辆路边停放车（含新车型：摩托车、越野车、货车、救护车、消防车，及警局门口的警车）+ 行驶中的来往车辆都能靠近按 F 抢走；每辆停放车头顶有黄色箭头，雷达上有对应光点。
- **探索与经验**：小鱼 +4 EXP（金鱼 +14 / 鱼王 +40）并计入图鉴、发现新路口 +6 EXP、走遍 53 个路口额外 ¥150 + 60 EXP、飞跃 +8 EXP、击倒混混 +12 EXP；4.6 起不再有道路积分与最高分。
- **街头斗殴**：步行 J 出拳，混混 3 拳 KO、蓄力重拳、 KO 后 13 秒复活；打路人 / 砸车也会涨通缉。
- **跳跃与飞越**：骑车空格起跳可越过轿车 / 出租车 / 跑车 / 路障；步行空格小跳、冲刺时空格翻越；开车空格鸣笛。
- **道具**：冲刺、护盾、磁铁、香蕉皮，街道随机刷新，也可在便利店用幸运鱼干随机获得。
- **车流 AI**：沿 68 节点 / 232 条有向边的完整车道图行驶（城市网格 + 连接大道 + 环道 + 2.0 新增的 15 节点 / 44 边海港外围路网），路口贝塞尔转弯、进出环城，跟车防穿模，只在远离视野后回收。
- **结算**：生命值（100 HP，生命值技能每级 +20）归零后按死因显示 GTA 风格 WASTED / BUSTED 卡片（坚持时间 / 等级 / 金币 / 击倒）；被警察逮住且付得起保释金时改为保释弹窗；浴火重生（Second Wind）每 60 秒可让致命伤害保留 1 HP。
- **近战与远程武器**：修车厂车库「工具柜」可购买棒球棍（¥240 · 伤害 2 · 距离 2.9 m）、**弹弓**（¥360 · 伤害 2 · 射程 20 m · 26 m/s 石子 · 两击 KO）、撬棍（¥420 · 伤害 3 · 一击 KO）、电击棍（¥680 · 伤害 2 · 麻痹 1.4 s）；按 `Q` 或点击右下武器芯片切换，武器模型会拿在鹈鹕右手（骑车 / 开车自动收起）；弹弓命中混混 / 路人 / 车辆各有反馈，击倒累积 `weaponKos` 并解锁武器成就（拥有全部 4 件可购买武器解锁「武器收藏家」）。
- **武器强化**：每件可购买武器可在工具柜强化 3 级（¥140 / ¥260 / ¥420）：棒球棍每级冷却 −0.04 s / 击退 +1.2（满级 0.38 s / 9.6）；弹弓每级冷却 −0.05 s / 石子速度 +3 / 射程 +2 m / 麻痹 +0.05 s（满级 0.40 s / 35 m/s / 26 m / 0.5 s）；撬棍每级冷却 −0.05 s / 击退 +1.5（满级 0.47 s / 12.0）；电击棍每级冷却 −0.03 s / 麻痹 +0.4 s / 击退 +0.4（满级 0.31 s / 2.6 s / 3.4）。强化即时生效并写入存档 `weaponUpgrades`，HUD 芯片显示 `· 强化 Lv.N`。
- **通缉搜捕圈**：通缉时雷达显示红蓝脉冲搜捕圈（警方最后目击区域；警车在目击范围内才会刷新位置，躲藏 / 伪装时冻结）。普通状态需跑出搜捕圈、与最近警车拉开 16 m 并保持 7 秒不犯案才会降温；换车伪装只需 4 秒 / 12 m（不要求圈外）；躲进室内 4 秒后快速降温。在 ★★★★★ 通缉下脱身解锁「五星逃脱」。
- **三处特技挑战**：沙滩 / 码头 / 球场飞坡旁挑战牌按 F 报名（步行自动借特技车）；转体 1 分 / 后空翻 3 分 / 连招 +2 分。沙滩 60 秒（铜 10 / 银 20 / 金 32，¥40 / 120 / 300）、码头 45 秒（铜 8 / 银 16 / 金 26，¥35 / 100 / 240）、球场 40 秒（铜 7 / 银 14 / 金 24，¥30 / 90 / 220），分别记录每站最佳成绩；三站全部完成解锁「三地挑战王」。
- **存档槽位**：按 `K` →「存档」可给 3 个槽位改名（最多 12 字，尖括号 / 引号等字符自动剔除），名称单独保存在本地不随导出档案迁移；导出文件名带当前槽位名。
- **嘉年华幸运套圈**：¥6 一局 3 环，指针滑到时机条中心黄色区时按 J 出手；完美 +¥12、漂亮 +¥6、套中 +¥2，三环全中额外 +¥10；出手后彩色圆环沿 3D 抛物线飞向套圈柱，套中落柱发光、脱靶掉在摊位前。

---

## 二、技术栈

| 分类 | 技术 |
| --- | --- |
| 3D 渲染 | [Three.js](https://threejs.org/) `0.187`（WebGL2，Composer / UnrealBloomPass / OutputPass / FXAAPass） |
| 构建工具 | [Vite](https://vite.dev/) `8` |
| 包管理 | [pnpm](https://pnpm.io/) `12` |
| 游戏逻辑 | 原生 JavaScript ES Modules |
| 界面 | HTML5 + CSS3（无 UI 框架） |
| 音频 | Web Audio API 实时合成（原创旋律 + 多车型引擎 + 环境声 + 音效） |
| 存储 | `localStorage`（设置、统计、v4 成长存档与多槽位备份） |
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
| `W` / `↑` | 步行 / 游泳前进；骑车 / 开车时按住加速 |
| `S` / `↓` | 步行后退；骑车减速；开车刹车 / 倒车 |
| `A` `D` / `←` `→` | 转向（步行 / 骑车 / 开车通用，松开回正） |
| `F` | 交互键：**抢车** / **上下车** / **进出室内** / **使用室内光圈** / **加油** / **修车** / **坐下 · 起身** / **买汽水** / **叫车** / **与 NPC 交谈** / **打开宝箱** / **解锁特殊座驾**（按钮会随场景变化并显示对应图标） |
| `J` | 步行时出拳（打混混 / 打路人 / 砸车） |
| `空格` | 骑车跳跃飞越；步行小跳、冲刺中翻越矮障碍；开车鸣笛 |
| `Shift` / `E` | 冲刺：步行飞奔 / 骑车高速冲刺 / 开车短时提速 |
| `M` | 打开 / 关闭任务面板（可接取、放弃任务） |
| `K` | 打开 / 关闭**成长档案**：成长（技能树）· 图鉴 · 成就 · 比赛 · 职业 · 存档（也可点右上角「成长 K」按钮） |
| `C` / `V` | 切换追尾视角 / 俯视视角 |
| `Esc` / `P` | 暂停 / 继续；打开弹窗时先关闭弹窗 |
| `Enter` | 开始游戏 / 暂停时继续 / 结算后再玩一次 |
| 鼠标滚轮 | 缩放摄像机（追尾与俯视均生效） |
| 点击雷达 | 设置 / 取消自定义导航点（走到 5 米内自动清除；点金币行的导航点芯片也可清除） |

屏幕底部控制栏、右下角交互按钮（抢车 / 下车 / 加油 / 修车 / 进出）也可用鼠标点击。

### 移动端

- 左下角虚拟按钮：**左转 / 右转 / 减速**（按住生效）。
- 右下角虚拟按钮：**冲刺 / 跳跃（开车时为鸣笛） / 加速**。
- 右侧浮动按钮：靠近车或门口时出现黄色交互按钮，骑车 / 开车时变为蓝色 **下车**，服务区变为 **加油 / 修车**；步行时上方出现红色 **出拳**。
- 左下角浮层（竖屏）：**任务追踪器 → 金币 / 时钟天气 → 速度表**（驾驶 / 骑行时）自下而上堆叠；雷达在右上（竖屏）。
- 在游戏画面上左右滑动可快速轻推转向；所有 UI 与触控区域适配刘海屏安全区、横屏与竖屏，320px 窄屏也可完整排布。

---

## 五、玩法与规则补充

### 用时与天候

- 一天约 420 秒（7 分钟），开局 09:00 晴天；时钟按 `24 / 420` 小时每秒推进，HUD 显示 `HH:MM · 天气`。
- 天气每 55–95 秒自动切换；雨天 / 雷暴会降低能见度与阳光并积水；雾天雾距拉近到约 16%–34%。

### 室内与交互

- 门口附近会出现 `进入 · 店名` 的门形图标交互按钮，按 F 进入；室内雷达显示「室内 · 按 F 在门口离开」。室内不会受到车辆与警察碰撞，且躲藏会加速通缉消退。

### 存档（`localStorage`）

| Key | 内容 |
| --- | --- |
| `pelican_roundabout_profile_v4` | v4 成长存档（槽位 1；槽位 2 / 3 使用独立槽位键）：等级 / 技能 / 金币 / 车辆 / 自行车与改装 / 收集 / 成就 / 章节 / 统计（开局 500 金币；旧 v2 存档首次启动自动迁移） |
| `pelican_roundabout_profile_v4_backup*` | 每槽位 3 份轮换自动备份 |
| `pelican_roundabout_settings_v1` | 音乐 / 音效开关、画质偏好、左手模式 |
| `pelican_roundabout_stats_v1` | 累计游玩局数、收集鱼总数、累计发现路口总数 |

本项目不采集、不上传任何数据。4.6 起最高分体系与「清除最高分记录」已移除；存档槽位重置仍保留二次确认。

---

## 六、音频说明

所有声音都在 `src/audio/AudioManager.js` 中使用 Web Audio API 实时合成，没有任何外部音频文件：

- **背景音乐**：原创 8 小节循环小调（C–Am–F–G），112 BPM，三角波贝斯 + 马林巴和弦 + 旋律 + 鼓组；暂停时压低，切到后台挂起 `AudioContext`。
- **2.0 新增环境声与动态音效**：
  - **城市底噪**（低通棕噪，随昼夜变化）、**风声**（带通滤波噪声，随天气风速与车速变化）、**白天鸟鸣**（随机合成的短促啁啾）；
  - **雨声**（雨强越大越响）、**雷声**（雷暴闪电后的低频轰鸣）、**海浪 / 落水水花**；
  - **分车型引擎声**：双振荡器 + 低通滤波，按车型（car / sport / moto / van / truck / bus）切换基频与波形，随速度和油门负载变调；步行 / 骑行时自动淡出；
  - **胎擦声**（漂移时随侧滑强度响起）、碰撞重击、警笛双音、喇叭（分车型音高）；
  - 街机电子音、**加油**、**修车**、**金币 / 收银**、**开门**、**进食**、**任务成功小号角 / 任务失败下滑音**、**发现彩蛋音**、**鸟鸣 / 雷声 / 水花** 等。

音乐与音效可分别开关（首页右上角、暂停面板、设置弹窗同步状态），首次用户交互后才会创建并恢复 `AudioContext`。

---

## 七、性能与内存优化

2.0 在原有合批体系上继续坚持「能合并就合并、能实例化就实例化」：

- **静态世界合批**：海港 / 沙滩 / 工业区全部建筑、码头木板、高架桥面与匝道、隧道、灯火与标线都按材质合并进少量网格；集装箱、棕榈树、沙滩伞、外围路灯与栏杆使用 `InstancedMesh` 或顶点色合批。
- **实例化**：夜间亮窗为 1 个 `InstancedMesh`（逐实例颜色，按夜晚上限节流翻转）；积水洼 82 处为 1 个 `InstancedMesh`；雨丝为 1 组 `LineSegments`（按画质 360 / 720 / 1100 / 1500 条）；水花为 1 个 `Points`；3.1 新增的地面涟漪、水波涟漪、云影、AI 车灯辉光、路灯光池各 1 个 `InstancedMesh`；胎痕为 160 段环形缓冲 `InstancedMesh`；NPC 的肢体、帽子、背包、雨伞各 1 个 `InstancedMesh`；警车路障 / 灯火同样复用实例化。
- **后处理分级（4.14 更新）**：low 直渲；medium = Render + Output + Combined（FXAA + 0.75 调色，3 pass）；high = Render + Bloom（半分辨率基准）+ Output + Combined（FXAA + 调色合并，**4 pass**）；ultra = Render + Bloom（真正全分辨率基准）+ Output + Grade + SMAA（5 pass）；`PostFX` 在构造时即按真实尺寸分配渲染目标，捕获任何初始化 / 渲染异常并自动回退。自适应分辨率在 2.4 s 节拍按 FPS 调整动态倍率（<34 fps −0.16、<46 fps −0.10、>56 fps 连续 2 次 +0.08；下限 0.6），`_computePixelRatio = min(dpr, pixelRatioCap) × dynamicScale`。
- **海面（4.14 更新）**：自定义 ShaderMaterial（单网格 + 外环圆盘共用材质），顶点 swell `0.16 + w × (0.42 + 0.28 × storm)`；解析波浪斜率 + 近岸细风纹、浅水泻湖 → 浅海 → 深海分区、菲涅尔天空反射（沿反射方向采样天空）、太阳 / 月光路径与闪烁高光、拍岸泡沫带 + 水线白边 + 白浪 crest、雨滴亮点、夜间压暗、风暴浑浊度 + 雾融合；海港与室内场景抬高 0.8 米，避免波浪穿透地板。
- **阴影 / 光照 / 贴图（4.14 更新）**：high 档阴影每 2 帧刷新（首帧 / 切档 / ultra 每帧），跟随中心吸附阴影贴图 texel 网格；补光位于主光反方位、轮廓光跟随主光方位混色；PMREM 环境贴图按量化签名跳过静止天空的无效重烤；行人模拟 1 m 可行走网格 + 内联实例矩阵 + 远距 LOD；星星 1500 颗沿银河带分布 + 程序化月面纹理 + 天空穹顶三停渐变 / 太阳日冕 / 银河带；车漆玻璃反射增强，新增沙滩 / 集装箱纹理与多套程序化纹理细节。
- **昼夜 / 天气**：天空、雾、灯光、材质颜色全部按帧插值到共享对象，不产生新对象；环境贴图反射强度按昼夜统一缩放。
- **实测数据**（本地 Chrome 1440×900，硬件加速 headless，1440×900 视口，2.0 版本）：

| 指标 | 实测值 |
| --- | --- |
| 帧率（白天晴天 / 夜晚雨天驾驶 / 6 秒连续驾驶） | **60 / 60 / 60 FPS**（p95 帧时间 16.7–16.8 ms） |
| 低画质（直渲）绘制调用 / 三角面 | **196 次 / 约 78.4 万** |
| 渲染器几何体数量 | 245–331（随场景流式生成的新车型 / 路障 / 室内等） |
| 纹理数量 | 20–42（含渲染目标、立面图集、夜景窗与霓虹贴图） |
| 常驻 JS 堆（`performance.memory`） | **90–122 MB** |
| 多轮驾驶 / 天气切换 / 警车追捕 / 重开后的报错 | **无控制台错误**（`ERRORS none`） |

- **3.0 性能实测**（1440×900，高画质含 Bloom + FXAA，headless Chrome，158 名 NPC + 约 25–31 辆行驶车辆 + 公交 + 活动事件 + 通缉警车）：JS 侧每帧耗时约 行人 1.6 ms / 交通 0.3 ms / 车流 0.9 ms / 事件 0.1 ms / 其余管理 0.2 ms；帧率 **44–60 FPS**（受本机负载影响有波动，p95 帧时间 16.7–33 ms）；低画质（直渲）约 **207 次绘制调用 / 约 110 万三角面**，常驻 JS 堆约 **100–130 MB**。新增 NPC 复用同一组 InstancedMesh（绘制调用不随居民数量增长），车辆复用对象池与实例化车轮/阴影。

- **3.1 视觉升级性能实测**（1440×900 headless Chromium · Metal ANGLE，详见 `docs/TODO-3.1.md` 完整矩阵）：四档画质下白天步行 FPS 为 low 46.7 / medium 43.3 / high 34.9 / ultra 29.8，绘制调用 336–398（阴影 + 后处理所有 Pass 累计），三角面 1.48–1.55 M（含阴影 / 后处理重复绘制），常驻 JS 堆 88–118 MB；雨夜雷暴驾驶 + 粒子全开时 draw calls 513–567、粒子峰值 145–369。通过静态网格合批（OuterWorld 336 → 157 个对象、299 个网格合并为 61 个）、互动道具材质外提、公交站柱合并，朝海港行驶视角 draw calls 从 969 降至 631；共享前照灯让上车时程序数只增加约 8 个；PMREM 天空 IBL 刷新约占 8% 帧率（36.6 vs 39.6 FPS）。
- **4.0 性能压力测试**（`tests/tools/stress.mjs` · headless Chromium 1440×900 · high 档，完整表格与每系统 JS 分解见 `docs/AUDIT-4.0.md`）：基线 41.6 FPS / 397 calls / 1.56 M 三角，**100 辆车** 37.1 FPS（`traffic.update` 0.48 ms、`spawn.update` 0.80 ms）、**200 NPC** 37.1 FPS（`pedestrians.update` 3.89 ms，为最大 JS 热区）、**500 个动态对象**独立 Mesh 552 calls vs InstancedMesh 412 calls、**5 辆警车追捕** p95 55 ms、**480 粒子** 34.5 FPS（`effects.update` 0.01 ms）、**+6/+12 动态点光源**无显著下降（噪声内）。全部模拟逻辑 `_updatePlaying` 仅 0.84–1.82 ms/帧，**最大瓶颈是渲染提交（~19–20 ms/帧）而非游戏逻辑**；启动预热 38 个车流原型后消除了首次生成 28–41 ms 尖峰。
- **自动化测试（4.0 新增）**：`pnpm test`（Vitest，17 文件 152 用例：存档迁移 ↔ 归一化 ↔ 导出导入 ↔ 自动备份恢复、经验 / 技能树、70 项成就逻辑、10 种自行车属性、6 项比赛与奖励 / 排名、收集品定义、经济系统、4.2 城市章节 / 街头特技 / 嘉年华布局）、`pnpm test:e2e`（Playwright，42 用例：菜单 / 步行 / 抢骑自行车 / 换车型 / 汽车碰撞与爆炸 / 死亡 / 警车追捕与通缉解除 / 任务成功失败 / 暂停恢复重启 / 存档持久化与 v2 迁移 / 窗口缩放 / 手机触控与布局 / 成长技能真实生效 / 档案面板 / 单车行 / 收集 / 比赛全流程 / 存档导出导入 UI，以及 4.1 的出租车 / 配送职业、自适应信号、拖车、导航点、自适应音频，还有 4.2 的真实按键转体 / 后空翻连招与飞坡、章节链与章节 UI、嘉年华乘坐 / 小吃 / 清理、暂停快捷入口 + 备份 / 恢复 / 损坏回退）、`pnpm test:audit`（81 模块 / 243 边 / 0 循环依赖）全部通过。
- **4.14 画面与性能验证**：Vitest **37 文件 461 用例**、Playwright **16 文件 74 用例**（用例数不变；3 处计时敏感用例改为轮询 / 逐帧采样加固）、依赖图 **99 模块 / 297 边 / 0 循环**；`pnpm build` 通过（app JS 928.72 kB / gzip 307.87 kB + `three-vendor` 686.92 kB / gzip 193.04 kB + CSS 119.13 kB / gzip 23.76 kB，子路径构建通过）；压力复测基线 **43.9 FPS / 22.8 ms / p95 26.6 ms / 422 calls**（4.13：37.9 FPS / 26.4 ms / p95 40.3 ms / 427 calls），行人更新 **0.86 ms**（旧 2.00）、`_updatePlaying` **0.90 ms**（旧 1.52），满分辨率对照探针 43.8 FPS、high 后处理 5 → 4 pass、high 阴影 30 帧实际刷新 15 次、`ERRORS none`；完整表格与截图见 `docs/AUDIT-4.0.md` 4.14 增补与 `docs/TODO-4.14.md`。
- **4.13 质量验证**：Vitest **37 文件 461 用例**、Playwright **16 文件 74 用例**（新增 `ringTossSystem / weeklyChallenge / lowHpAudio / policeWitness` 单测与 `city413.spec.js` 4 用例）、依赖图 **99 模块 / 296 边 / 0 循环**；`pnpm build` 通过（app JS 895.31 kB / gzip 296.85 kB + `three-vendor` 686.92 kB / gzip 193.04 kB + CSS 119.13 kB / gzip 23.76 kB，子路径构建通过）；压力复测与浏览器探针见 `docs/AUDIT-4.0.md` 4.13 增补。
- **4.12 质量验证**：Vitest **33 文件 427 用例**、Playwright **15 文件 70 用例**（新增 `radarMarker / stuntChallengeSystem` 单测与 `city412.spec.js` 4 用例）、依赖图 **97 模块 / 290 边 / 0 循环**；`pnpm build` 通过（app JS 885.21 kB / gzip 294.26 kB + `three-vendor` 686.92 kB / gzip 193.04 kB + CSS 119.13 kB / gzip 23.76 kB，子路径构建通过）；压力复测与浏览器探针见 `docs/AUDIT-4.0.md` 4.12 增补。
- **4.11 质量验证**：Vitest **31 文件 418 用例**、Playwright **14 文件 66 用例**（新增 `heldWeapons / wantedSystem` 单测与 `city411.spec.js` 4 用例）、依赖图 **96 模块 / 285 边 / 0 循环**；`pnpm build` 通过（app JS 882.73 kB / gzip 293.42 kB + `three-vendor` 686.92 kB / gzip 193.04 kB + CSS 118.67 kB / gzip 23.64 kB，子路径构建通过）；压力复测与浏览器探针见 `docs/AUDIT-4.0.md` 4.11 增补。
- **4.10 质量验证**：Vitest **29 文件 399 用例**、Playwright **13 文件 62 用例**（新增 `boomerang / policeVision / dailyChallenge` 单测与 `city410.spec.js` 4 用例）、依赖图 **95 模块 / 283 边 / 0 循环**；`pnpm build` 通过（app JS 877.68 kB / gzip 291.97 kB + `three-vendor` 686.92 kB / gzip 193.04 kB + CSS 118.67 kB / gzip 23.64 kB，子路径构建通过）；压力复测与浏览器探针见 `docs/AUDIT-4.0.md` 4.10 增补。
- **4.9 质量验证**：Vitest **26 文件 331 用例**、Playwright **12 文件 58 用例**（新增 `weaponUpgrades / wantedSearch / ringFlight / hudState` 单测与 `city49.spec.js` 4 用例）、依赖图 **91 模块 / 275 边 / 0 循环**；`pnpm build` 通过（app JS 约 859 kB / gzip 287 kB + `three-vendor` 686.92 kB / gzip 193.04 kB，子路径构建通过）；压力复测与浏览器探针见 `docs/AUDIT-4.0.md` 4.9 增补。
- **4.8 质量验证**：Vitest **22 文件 303 用例**、Playwright **11 文件 54 用例**（新增 `projectiles.test.js` 28 与 `city48.spec.js` 4 用例）、依赖图 **89 模块 / 268 边 / 0 循环**；`pnpm build` 代码分割后 app JS **845.91 kB / gzip 282.54 kB** + `three-vendor` **686.92 kB / gzip 193.04 kB**、CSS 118.67 kB / gzip 23.64 kB、HTML 35.07 kB / gzip 10.15 kB，子路径构建通过；压力复测与浏览器探针见 `docs/AUDIT-4.0.md` 4.8 增补。
- **4.7 质量验证**：Vitest **21 文件 252 用例**、Playwright **10 文件 50 用例**（新增 `weapons.test.js` 24、`stuntChallenge.test.js` 15、`ringToss.test.js` 31 与 `city47.spec.js` 4 用例）、依赖图 **87 模块 / 263 边 / 0 循环**、`pnpm build` 与子路径构建通过；压力复测与浏览器探针确认新增武器 / 挑战 / 套圈 HUD 无控制台报错、四档视口零重叠；完整数据见 `docs/AUDIT-4.0.md` 4.7 增补。
- **4.6 质量验证**：Vitest **18 文件 175 用例**、Playwright **9 文件 46 用例**（新增 `health.test.js` 22 用例与 `city46.spec.js` 4 用例）、依赖图 **84 模块 / 254 边 / 0 循环**、`pnpm build` 与子路径构建通过；压力复测基线 **39.6 FPS**（425 calls / 1.56 M 三角 / 行人 0.99 ms / `_updatePlaying` 0.78 ms），100 车 40.9 FPS，200 NPC 39.2 FPS，组合极端 47.7 FPS，`ERRORS none`；浏览器探针确认桌面 / 低血量 / 护盾 / 移动端 HUD 与 WASTED 卡片无控制台报错。
- **自动化验证（3.1 新增）**：`visual_test`（36 项：ACES / 色彩空间 / 阴影 / IBL / 雾、四档画质预设与后处理、晴 / 阴 / 雨 / 雷暴 / 雾 / 夜环境状态与湿润材质回落、车漆 / 玻璃 / 车灯 / 光晕 / 共享前照灯、全部 4.0 特效与粒子预算、鹈鹕材质 / 羽毛 / 喉囊形变 / 受伤发光、调色 Pass、设置面板五档持久化）36/36 通过；`smoke`（14 项玩法冒烟：菜单、设置、步行、跳跃、抢车、驾驶、受损 / 爆炸、俯视、暂停 / 继续、重开、回首页、运行时切档）14/14 通过；移动端 390×844 / 844×390 / 320×568 触屏视口自动档位与五按钮布局探测通过；全部测试无控制台错误。
- **自动化验证（3.0 新增）**：`citysim_test`（11 项交通：管理器与路网、目的地与连通路线、红灯停/绿灯行、跟车、行人让行、障碍封路 + 绕行规划 + 排队 + 路口重规划、公交 19 站 / 2 线路 / 停靠离站）、`citysim_bcd`（33 项：清晨/午间/傍晚/深夜作息、商店开关、雨天人流转室内、夜间警力；调度器去重/冷却/近远 LOD/过期回收与 10 类事件逐一触发、参与、奖励、清理；长椅、售货机、电话亭、NPC 对话、停车楼、打烊门店、加油站互动）全部通过；`citysim_play` 30 秒自动运转观察（自动事件生成并完成、公交停靠、夜间巡逻提升、无报错）。
- **自动化验证（2.0 / 1.x 回归）**：`gta_foot_test`（14 项步行 / 战斗 / 拾取回归）、`gta2_mech`（29 项驾驶 / 车辆 / 警察 / 保释回归）、`gta2_ride_test`（33 项骑行 / 环道 / 跳越回归）、`gta2_mobile`（18 项移动端触控与布局）、`v2_verify`（11 项 2.0 专项：新车型 / 室内 / 任务完成与奖励 / 加油 / 修车 / 漂移任务 / 室内躲藏 / 夜雨天气与亮窗积水 / 正午晴天 / 新车流原型）、`v2_flow`（翻越 / 游泳 / 竞速 / 收集 / 逃脱 / 巡逻 / 斗殴 KO）、`p320_probe`（4 种视口 HUD 零重叠）全部通过。

---

## 八、项目结构

```text
game_3d/
├── public/
│   └── favicon.svg
├── src/
│   ├── main.js                  # 入口：启动 Game，WebGL 失败兜底
│   ├── game/
│   │   ├── Game.js              # 总控（约 3999 行）：状态机、三形态物理、抢车 / 上下车、室内、服务区、通缉 / 保释（4.11 委托 WantedSystem）、特技挑战（4.12 委托 StuntChallengeSystem）、幸运套圈（4.13 委托 RingTossSystem）、4.6 100 HP、4.7 武器化近战 / 特技挑战 / 套圈、4.8 弹弓投射物 / 三站挑战与最佳 / 手持武器同步、4.9 搜捕圈 / 武器强化解析、4.10 回旋镖池 / 警察视线集成 / 每日挑战奖励、4.11 每日连续通知 / 雷达今日标记、4.14 自适应分辨率快速降档 / 恢复与雷达每日标记缓存、HUD 驱动、3.1 画质与特效接线、4.0 成长 / 收集 / 比赛 / 成就 / 存档编排
│   │   ├── GameState.js / GameLoop.js / constants.js
│   │   ├── outerZones.js        # 2.0 海港 / 沙滩 / 码头 / 工业区 / 高架 / 隧道 / 停车楼 数据与碰撞 / 高度查询
│   │   ├── cityLayout.js / cityBlocks.js / roadGraph.js / walkArea.js
│   │   ├── PoliceSystem.js      # 巡逻警车 / 追捕 / 搜索 / 路障 / 支援 / 警灯与警笛
│   │   ├── Missions.js          # 13 个任务定义 + 接取 / 追踪 / 光柱与检查点 / 奖励 / 记录
│   │   ├── TrafficManager.js    # 3.0 车流：目的地与路线规划、红绿灯、跟车、让行、障碍封路与拥堵绕行、公交线路与站点
│   │   ├── CityLifeManager.js   # 3.0 城市作息：时段、商店营业时间、公交班次、人群密度、夜间警力、时段提示
│   │   ├── NPCScheduleManager.js# 3.0 居民作息：132 名带日程的居民、分区路线（家/商业/公园/餐厅/娱乐/海港/公交站/节日）
│   │   ├── DynamicEventManager.js # 3.0 统一事件调度器 + 10 类动态事件（赛车/事故/堵车/抢劫/斗殴/追捕/消防/救护/节日/天气）
│   │   ├── PoliceDispatchManager.js # 3.0 巡逻警力配置 + 警车/救护车/消防车派遣、寻路、到场驻留与回收
│   │   ├── InteractionManager.js# 3.0 街头互动：长椅、售货机、电话亭、NPC 对话与街边道具
│   │   ├── BikeTypes.js         # 4.0/4.5 10 种自行车定义 + 改装线（车架 / 轮胎 / 前叉 × 3 级）与属性合成
│   │   ├── saveData.js          # 4.0/4.4 版本化存档 v4：默认档案、迁移链、归一化（含导入记录白名单）、槽位键
│   │   ├── Progression.js       # 4.0 等级 / 经验曲线 / 技能树（8 节点 4 分支）/ 技能倍率
│   │   ├── Achievements.js      # 4.0–4.13 103 项成就定义（11 类，含 4.13 周挑战 st_weekly1 / st_weekly4、4.11 连续打卡）+ 事件 / 轮询管理器 + 奖励
│   │   ├── Collectibles.js      # 4.0 宝箱 / 纪念品 / 特殊载具管理器与图鉴进度
│   │   ├── RaceManager.js       # 4.0 6 项竞速联赛：AI 对手、检查点、排名、计时、路障、奖励
│   │   ├── JobsManager.js       # 4.1 城市职业：出租车司机（招手乘客 / 车费 / 小费）· 快递配送（取货 / 限时 / 连击）
│   │   ├── SpikeStrips.js       # 4.4 警察钉刺带（部署 / 爆胎判定 / 清理）+ 应急车辆信号优先纯函数
│   │   ├── WaypointSystem.js    # 4.4 自 Game 抽离的导航点系统（光柱 / 芯片 / 雷达点击反算 / 到达检测）
│   │   ├── Stunts.js            # 4.2 街头特技：空中转体 / 后空翻评估、3 处特技坡道、StuntManager
│   │   ├── Health.js            # 4.6 纯函数健康模型：100 HP、伤害 / 护盾吸收池 / 无敌帧 / 治疗 / Second Wind
│   │   ├── Weapons.js           # 4.7–4.10 武器数据与纯逻辑（6 件武器含回旋镖、归一化、循环切换、数值文案、3 级强化表与 resolveWeaponStats）
│   │   ├── Boomerang.js         # 4.10 回旋镖纯逻辑（去程直飞 + 弧线 / 回旋追踪 / 接取判定 / 扫掠命中 / 上限裁剪）
│   │   ├── PoliceVision.js      # 4.10–4.13 警察视线纯逻辑（LOS + 星级目击范围 + ±70° 视野锥 inVisionCone + 搜索绕圈 searchWanderPoint / 三环分散 searchScatterPoint + countWitnesses）
│   │   ├── DailyChallenge.js    # 4.10/4.11 每日特技挑战纯逻辑（本地日期键 / 三站轮换 / 状态 / 领奖 / 连续天数 dailyStreak 与 best）
│   │   ├── RideSystem.js        # 4.10 自 Game 抽离的嘉年华乘坐系统（乘坐姿态 / 相机 / HUD / 城市持续运转 / 音频）
│   │   ├── WantedSystem.js      # 4.11 自 Game 抽离的通缉 / 热度 / 搜捕圈 / 脱身状态机（addHeat / reset / update）
│   │   ├── StuntChallengeSystem.js # 4.12/4.13 自 Game 抽离的三站特技挑战系统（start / removeLoaner / cancel / finish；4.13 接入每周挑战结算）
│   │   ├── RingTossSystem.js    # 4.13 自 Game 抽离的嘉年华幸运套圈系统（start / update / throwRing / cancel）
│   │   ├── WeeklyChallenge.js   # 4.13 每周特技挑战纯逻辑（ISO 周键 / 周一轮换 / 金牌线目标 / weeklyStatus / recordWeekly）
│   │   ├── WantedSearch.js      # 4.9 GTA 风格通缉搜捕圈纯逻辑（目击 / 最后目击点 / 半径与目击范围 / 逃脱判定）
│   │   ├── HudState.js          # 4.9 纯 HUD 状态构建器 buildHudState(game)（从 Game._updatePlaying 抽离）
│   │   ├── Projectiles.js       # 4.8 弹弓石子投射物纯逻辑（发射 / 步进 / 扫掠命中 / 上限裁剪）
│   │   ├── StuntChallenge.js    # 4.7/4.8 三站特技连招挑战纯逻辑（沙滩 / 码头 / 球场配置、计分 / 奖牌 / 计时 / HUD 数据）
│   │   ├── RingToss.js          # 4.7 嘉年华幸运套圈纯逻辑（指针摆动 / 精度判定 / 3 环结算 / HUD 数据）
│   │   ├── Chapters.js          # 4.2/4.5 城市章节「城市新星」：6 章 + 后日谈挑战「传奇挑战」目标评估、头衔与奖励
│   │   ├── SaveSystem.js        # 4.0/4.2/4.4/4.8 存档导出 / 导入 / 下载编排、自动备份恢复、多槽位切换与槽位自定义名称
│   │   ├── Economy.js           # 金币、车辆 / 自行车购买、改装、服装、任务与比赛记录、v4 存档宿主与自动备份
│   │   ├── SpawnSystem.js / CollisionSystem.js / DifficultySystem.js
│   │   └── ...
│   ├── scene/
│   │   ├── OuterWorld.js        # 4.14 分层海面 Shader（解析波浪 / 细风纹 / 泻湖 / 菲涅尔 / 泡沫 / 雨滴 / 夜间）与沙滩 / 集装箱纹理；港口 / 沙滩 / 码头 / 工业区、立体停车楼、灯塔、高架桥、隧道
│   │   ├── Carnival.js          # 4.2/4.4 海滨嘉年华：摩天轮 / 旋转木马 / 小吃摊 / 彩旗、乘坐逻辑、夜间烟花调度
│   │   ├── Fireworks.js         # 4.4 夜间烟花秀：纯调度 / 粒子池 / 2 个 additive Points 绘制
│   │   ├── StuntRamps.js        # 4.2/4.7/4.8 特技飞坡木质坡道模型 + 三块挑战牌（GeometryBatch）
│   │   ├── SkySystem.js         # 4.14 银河星空 / 程序化月面纹理 / Sprite 光晕 / 无分配 _apply；24h 昼夜循环、天气状态机、闪电、天气调色 mood
│   │   ├── MaterialLibrary.js   # 4.14 车漆 / 玻璃 / 光泽材质反射增强；3.1 统一 PBR 材质库：车漆 / 玻璃 / 羽毛 / 灯 / 湿润材质注册表
│   │   ├── SceneManager.js      # 4.14 自适应像素比（1/50 量化）/ 防重 resize / high 阴影隔帧 + `_shadowDirty`；3.1 四档画质预设、ACES Filmic、PCF 软阴影刷新节奏、帧统计
│   │   ├── PostFX.js            # 4.14 CombinedShader（FXAA 3.11 + 调色 + dither，high 4 pass）/ Bloom 分辨率修正 / 初始尺寸预分配；后处理分级 Bloom / Grade / FXAA / SMAA
│   │   ├── Lighting.js          # 4.14 阴影 texel 对齐 / 补光轮廓光灯架 / PMREM 签名跳过；3.1 主光 / 补光 / 月光阴影 / 动态天空 PMREM IBL / 共享前照灯
│   │   ├── WeatherFx.js         # 3.1 雨丝、雨滴溅射、地面涟漪、积水洼、湿润 PBR 驱动
│   │   ├── NightLights.js       # 夜间随机亮窗、霓虹招牌与 3.1 路灯光池
│   │   ├── Interiors.js         # 6 处可进入室内场景（含立体停车楼 B1 停车场）
│   │   ├── Environment.js       # 4.14 天空穹顶三停渐变 / 太阳日冕 / 银河带 / 雾带、前景低丘、单 Mesh 顶点色云、4 draw call 客机；天空、云朵、3.1 漂移云影、远山、海鸥、环城客机、地面
│   │   ├── Effects.js           # 3.1 特效库：漂移烟 / 火花 / 爆炸 / 水波涟漪 / 金币 / 道具 / 警灯 / 任务完成 / 受伤闪烁（单 Points + 实例池）
│   │   ├── CityGrid.js          # 街区 / 环道 / 建筑 / 4.1 感应式自适应红绿灯控制器（需求输入 / 间隙切换 / 紧急优先 / 夜间配时）
│   │   ├── CameraController.js
│   │   ├── Pedestrians.js       # 4.14 1 m 可行走网格 + 内联实例仿射矩阵 + 网格 key 复用 + 远距半频 LOD；6 类 NPC + 骑行者 + 132 名作息居民（实例化渲染、避让、撑伞、闲聊、巡警）
│   │   ├── palette.js / props.js / textures.js / City.js / OuterTraffic.js / outerLayout.js
│   │   └── ...
│   ├── characters/
│   │   ├── HeldWeapons.js       # 4.8/4.11/4.12 鹈鹕手持武器道具（棒球棍 / 弹弓 / 撬棍 / 电击棍 / 回旋镖）与投掷 / 挥击姿态、飞行期间 setSuppressed 隐藏（4.13 接取飘字）
│   │   ├── Pelican.js           # 鹈鹕建模（PBR 羽毛 / clearcoat 眼喙 / 覆羽与翼尖飞羽）、服装帽子、围巾、护盾、叼鱼
│   │   ├── PelicanAnimation.js  # 步行 / 奔跑 / 骑行 / 驾驶 / 游泳 / 翻越 / 翻滚 / 受伤发光 / 喉囊形变 / 围巾甩动 / 表情
│   │   └── Bicycle.js
│   ├── entities/
│   │   ├── DriveCar.js          # VEHICLE_STATS（11 车型）、车身 / 灯光 / 悬挂、ParkedCars（15 车位）、DriveCar
│   │   ├── TrafficCar.js        # 11 种车辆原型与顶点色车身几何
│   │   ├── GridCar.js / GridFish.js / ParkedBike.js / Thugs.js / Fish.js / PowerUp.js / SpecialObstacle.js
│   │   └── ...
│   ├── controls/KeyboardControls.js / TouchControls.js
│   ├── ui/
│   │   ├── HUD.js               # 4.6–4.13 GTA 风格 HUD：小地图 + 生命 / 护甲条、低血量屏幕边缘红色脉动警示与合成心跳（≤25% / ≤10% 危急）、金钱 / 通缉 / 时钟天气、任务 / 比赛 / 职业 / 特技挑战追踪器、武器芯片 / 速度表、套圈时机条
│   │   ├── GameMenus.js         # 任务面板 / 服装店 / 车库车行 + 6 卡武器柜 / 街机 / 保释弹窗 / 7 标签档案面板（章节 + 每日挑战连续天数 / 三站最佳榜 / 本周挑战卡片 · 存档槽位重命名）
│   │   ├── Radar.js             # 圆形小地图：街区 / 外围 / 任务目标 / 纪念币 / 室内提示 / 警车 / 混混 / 4.9 通缉搜捕圈 / 4.11 每日站点标记 / 4.12 越界边缘标记（radarRimMarker）
│   │   ├── Menu.js / PauseMenu.js / GameOver.js / Modals.js / icons.js
│   ├── audio/AudioManager.js    # Web Audio 合成：音乐、多车型引擎、环境声、雨雷、全部 2.0 音效
│   ├── utils/math.js / three.js / storage.js
│   └── styles/main.css          # 响应式 HUD 与弹窗样式（含 2.0 深色皮肤）
├── tests/                       # 自动化测试
│   ├── unit/                    # Vitest 单元测试（37 文件 461 用例）
│   ├── e2e/                     # Playwright 浏览器端到端测试（16 文件 74 用例）
│   └── tools/                   # dep-graph.mjs（依赖/循环依赖）、stress.mjs（压力测试）
├── playwright.config.js / vitest.config.js
├── docs/
│   ├── screenshots/             # README 展示截图（2.0–4.14）
│   ├── TODO-2.0.md              # 2.0 分阶段开发进度与未完成项说明
│   ├── TODO-3.0.md              # 3.0 动态城市生态模拟开发进度、简化说明与验证记录
│   ├── TODO-3.1.md              # 3.1 视觉引擎升级清单、性能分析数据与简化说明
│   ├── TODO-4.0.md              # 4.0 成长 / 收集 / 10 种自行车 / 6 类比赛 / 60 项成就 / v4 存档进度
│   ├── TODO-4.1.md              # 4.1 城市职业 / 感应式红绿灯 / 拖车 / 导航点 / 自适应音乐进度
│   ├── TODO-4.2.md              # 4.2 街头特技 / 城市章节 / 海滨嘉年华 / 自动备份进度
│   ├── TODO-4.3.md              # 4.3 Bug 狩猎与性能优化清单、验证数据与后续项
│   ├── TODO-4.4.md              # 4.4 多存档槽位 / 嘉年华烟花 / 警察战术 / WaypointSystem 拆分进度
│   ├── TODO-4.5.md              # 4.5 自行车改装 / 幸运抽奖 / 乘骑城市联动 / 传奇挑战进度
│   ├── TODO-4.6.md              # 4.6 GTA 风格 100 HP / GTA HUD 布局 / 移除旧道路积分进度与实现决策
│   ├── TODO-4.7.md              # 4.7 近战武器 / 海滩特技挑战 / 嘉年华套圈 / 成就与存档扩展进度与验证
│   ├── TODO-4.8.md              # 4.8 弹弓远程武器 / 手持武器模型 / 三地特技挑战 / 槽位重命名进度与验证
│   ├── TODO-4.9.md              # 4.9 通缉搜捕圈 / 武器强化 / 3D 抛圈 / HudState 抽离进度与验证
│   ├── TODO-4.10.md             # 4.10 回旋镖 / 警察视线搜捕 / 每日特技挑战 / RideSystem 拆分进度与验证
│   ├── TODO-4.11.md             # 4.11 警察视野锥与圈内搜索 / 回旋镖手持 / 每日连续打卡 / WantedSystem 拆分进度与验证
│   ├── TODO-4.12.md             # 4.12 低血量警示 / 回旋镖手持同步 / 雷达每日边缘标记 / StuntChallengeSystem 拆分进度与验证
│   ├── TODO-4.13.md             # 4.13 每周特技挑战 / 警察分散搜索与目击者报警 / 低血量心跳 / RingTossSystem 拆分进度与验证
│   ├── TODO-4.14.md             # 4.14 画面与性能优化专项（后处理 / 阴影 / 自适应分辨率 / 行人热路径 / 天空海面视觉）进度与验证
│   └── AUDIT-4.0.md             # 代码审计、性能压力测试、修复清单、未解决问题、依赖关系、测试覆盖与构建结果（含 4.1–4.14 增补）
├── .github/workflows/deploy.yml
├── index.html
├── PROJECT_STATUS.md            # 项目当前状态（已完成 / 进行中 / 未完成 / 已知 Bug / 下一轮计划 / 技术决策）
├── package.json                 # version 4.14.0（scripts：dev/build/preview/test/test:e2e/test:stress/test:audit/test:all）
├── pnpm-lock.yaml
├── vite.config.js
└── README.md
```

> 贴图、渐变、建筑立面招牌、车辆涂装、天空 / 海面 Shader、音乐、音效全部在运行时由代码生成，`public/` 下无需任何二进制素材。

---

## 九、发布到 GitHub Pages

项目已内置自动部署工作流 `.github/workflows/deploy.yml`。**不需要手动修改仓库名称或 base 路径**：`vite.config.js` 会在 GitHub Actions 中读取 `GITHUB_REPOSITORY` 自动得到 `/<仓库名>/`；如果是 `用户名.github.io` 用户站点仓库则自动使用 `/`。

### 部署步骤

1. 在 GitHub 上新建一个空仓库（例如 `game_3d`）。
2. 在项目根目录初始化 Git 并推送：

```bash
git init -b main
git add .
git commit -m "feat: pelican city ride 2.0"
git remote add origin https://github.com/你的GitHub用户名/你的仓库名.git
git push -u origin main
```

3. 打开 GitHub 仓库页面，进入 **Settings → Pages → Build and deployment**，将 **Source** 设置为 **GitHub Actions**。
4. 之后每次推送到 `main` 分支（或手动触发 `Deploy to GitHub Pages` 工作流），GitHub Actions 会自动：`checkout → 安装 pnpm 与 Node.js → pnpm install --frozen-lockfile → pnpm build → 上传 dist → 部署到 GitHub Pages`。
5. 等待 Actions 跑完（通常 1–2 分钟），访问 `https://你的GitHub用户名.github.io/你的仓库名/`。

> 用户站点仓库（仓库名形如 `用户名.github.io`）发布地址为 `https://你的GitHub用户名.github.io/`。

### 部署兼容性检查清单

- [x] 开发环境 base 为 `/`，GitHub Pages 项目站点 base 为 `/<仓库名>/`，用户站点为 `/`。
- [x] JS、CSS 全部由 Vite 按 base 注入哈希路径；favicon 使用 `./favicon.svg` 相对路径。
- [x] 所有贴图与音频运行时生成，不存在丢失的静态资源与外链（2.0 未新增任何静态资源文件）。
- [x] 单页应用，刷新任意路径都回到 `index.html`，不会出现 404。
- [x] 已使用 `GITHUB_ACTIONS=true GITHUB_REPOSITORY=xxx/yyy pnpm build && pnpm preview` 在 `/yyy/` 子路径下验证：首页、资源、游戏开始、新系统与刷新均无 404 或控制台错误。

### 首次部署报错 `Get Pages site failed ... Not Found`？

这是仓库的 Pages 站点尚未创建导致的（`GET /repos/{owner}/{repo}/pages` 返回 404），不是构建或代码错误。

**方式 A（推荐）**：打开 **Settings → Pages → Build and deployment**，将 **Source** 切换为 **GitHub Actions**（⚠️ 不要选择 *Deploy from a branch*，那会把源码根目录直接发布出去，页面会卡在「正在搭建城市街道…」并报 `/src/main.js` 404；本项目必须发布 `dist/`），然后回到 **Actions → Deploy to GitHub Pages** 点击 **Re-run jobs** 或再推送一次提交。

**方式 B（可选）**：在仓库 **Settings → Secrets and variables → Actions** 新建 secret `PAGES_TOKEN`（Classic PAT，`repo` 权限），工作流的 `Configure GitHub Pages` 步骤会在检测到该 secret 时使用 `enablement: true` 自动启用 Pages。没有配置时使用方式 A 即可——默认的 `GITHUB_TOKEN` 不允许创建 Pages 站点。

> 私有仓库且为 GitHub Free 计划时 Pages 不可用，需要设为 Public 或升级计划；组织仓库还需要管理员允许 Pages 与 Actions。

### 工作流权限

```yaml
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: false
```

---

## 十、常见问题

- **没有声音？** 浏览器要求首次交互后才能播放音频，请先点击页面或按任意键；并确认右上角的音乐 / 音效开关处于「开」。
- **画面卡顿？** 打开右上角设置，将画面质量改为「中」（关闭 Bloom）或「流畅」（无后处理）；游戏也会自动降低渲染分辨率以适应设备。
- **任务在哪里接？** 按 `M` 或点击左上角旗帜按钮打开任务面板。接取后跟着屏幕上的光柱、雷达菱形标记与左上角追踪器走；限时任务超时会失败，可重新接取。
- **金币怎么赚、怎么花？** 做任务、捡金色纪念币、比赛、街机小游戏都能赚金币；金币可在车行买车 / 改装、服装店买造型、加油站加油、修车厂修车、便利店 / 快餐 / 电玩城消费，存档自动保存。
- **新车怎么开上？** 在车行购买后，打开车库界面（修车厂门口进室内后按 F，或点车库光圈）点击「取出驾驶」，车会直接出现在修车厂门口并让你上车。
- **车没油了 / 坏了怎么办？** 把车开到海港加油站（x≈216, z≈140）或修车厂门口（x≈256, z≈-14），右下按钮变成「加油 / 修车」，按 F 付费恢复。车头起火说明耐久 < 20，赶紧下车！
- **生命值低时屏幕边缘为什么发红、还有心跳声？** 4.12 起生命值 ≤25% 时屏幕边缘会出现红色脉动警示（≤10% 脉动加快、颜色更深），可在设置中关闭「低血量警示」，该设置会随存档导出 / 导入；4.13 起同时会有合成的低频双拍心跳声（正常 0.95 秒 / 危急 0.62 秒，静音或暂停时自动停止并恢复）。回旋镖掷出后在飞行期间手中道具会暂时隐藏，接住时会弹出提示并恢复显示；雷达边缘的彩色菱形是今日每日挑战站点的方向标记（在量程外时贴边显示）。
- **怎么躲警察？** 雷达上的红蓝脉冲圆环是警方最后目击的**搜捕圈**：警车必须真正看见你（9 米内必见；否则要在警车前方约 ±70° 视野锥内、26 + 2.5×星级的目击范围内且中间没有建筑遮挡）才会刷新搜捕圈圆心；躲到建筑后面、绕到警车背后或甩开视线后，警车会在搜捕圈内的内 / 中 / 外不同距离分散绕圈减速搜索（你跑得很远时增援也会在最后目击点一带搜索）；如果犯罪发生在路人附近，目击者会立刻报警，把最后目击点与搜捕圈刷新到案发现场并加快增援（2.5 秒内只提示一次）。跑出搜捕圈、与警车拉开 16 米并 7 秒不犯案，通缉才会开始降温；被通缉时**换一辆车**触发「换车伪装」会把埋伏时间缩短到 4 秒（距离 12 米即可，不必离开搜捕圈）；**躲进任意室内**待 4 秒以上也会快速降温（0.2/秒）。在 ★★★★★ 通缉下成功脱身可解锁「五星逃脱」。被警察逮住时如果金币足够，可以交保释金在警察局门口出狱。
- **海港怎么去？** 从环城大道东侧出口驶出即进入海港区；沿着东西向的海港大道（z=0）一路向东，可以经匝道上高架桥、到码头、沙滩、灯塔，或从南侧道路穿过隧道。步行也能通过海港大道东口步行进入，海岸线可以下海游泳。
- **手机怎么交互 / 开任务？** 靠近车、门口、服务区或室内光圈时，右侧浮动按钮会变成对应的「抢车 / 下车 / 进入 / 加油 / 修车 / 离开」；任务面板用左上角旗帜按钮打开；设置里有左手模式。
- **怎么找到全部 53 个路口？** 按 `C` 切到俯视视角可以看清整座 7×7 街道网格、环城大道与东侧海港。
- **老存档还在吗？** 旧版最高分键（`pelican_roundabout_best_v1`）4.6 起不再读取（若存在会被忽略）；v4 成长存档（3 个槽位 + 每槽 3 份轮换备份）与设置 / 统计沿用既有 Key，旧版本存档首次启动自动迁移。
- **城市里还有哪些可以做的事？** 走路时靠近长椅按 F 坐下休息；靠近自动售货机按 F 买汽水（¥8）；在电话亭按 F 花 ¥5 叫一辆出租车；靠近任何路人按 F 和他聊两句（会按时段和角色说不同的话）；6 处室内（便利店、快餐店、服装店、电玩城、修车厂车库、停车楼 B1）都能走进去，部分门店深夜会打烊。
- **为什么有的店进不去？** 商店按时段营业：便利店与停车楼 24 小时；海港快餐 06:30–22:00；修车厂 07:00–20:30；服装店 09:00–20:00；电玩城 09:00–24:00。打烊时交互按钮会显示「已打烊」。
- **街头事件怎么参加？** 屏幕顶部的事件横幅与雷达菱形标记会提示正在发生的事件：开出任意一辆车靠近街头赛车的起点即可加入；步行追上或出拳打小偷；出拳制止斗殴；开车撞停被追捕的嫌犯；到节日舞台前站 6 秒领红包；其他事件（事故、堵车、消防、救护、天气）可以围观，车流会自动绕行。
- **公交车有什么用 / 在哪坐？** 两条公交线路有 19 个带蓝色站牌的站点（市中心环线与海港线），公交会进站停靠上下客；它们按 2.0 的规则也可以被抢走驾驶。夜间 23 点后公交停运。
- **路上车太多 / 堵住了怎么办？** 车辆会自动跟车、等红灯、避让行人和障碍；发生事故或堵车时后车会排队，上游车辆会自动改走其他路线，事件结束后道路恢复。
- **怎么打工赚钱？** 按 `K` →「职业」：出租车司机要开着出租车在路边接挥手的乘客并送到目的地（车费 + 小费）；快递配送要在取货点取餐后限时送达，连续准时送达有连击小费。没有车时公司会借你出租车 / 电动自行车，收工自动归还。
- **怎么去一个很远的地方？** 直接点击右下角雷达上的位置设置导航点（青色光柱 + 雷达图钉 + 距离芯片），跟着标记走即可；走到附近会自动清除，点击芯片可取消。
- **成长系统怎么玩？** 完成任务、比赛、收集、击败混混、漂移与飞越、发现路口 / 地标都会获得经验值；升级得到技能点，按 `K` 打开成长面板分配。生命值技能每级最大 HP +20（并立即回复 20 HP），特殊技能包含二段跳、疾风冲刺与浴火重生。
- **武器在哪买、怎么强化？** 进入海港区的修车厂车库（或打开车库菜单点「工具柜 · 武器商店」），站在「工具柜」光圈上按 F 打开武器商店，可购买棒球棍、弹弓、撬棍、**回旋镖**、电击棍（共 6 件武器、5 件可购买）；已拥有的武器卡上有「强化 N/3」进度点与强化按钮（¥140 / 260 / 420），点击即可升级并实时刷新冷却 / 击退 / 射程 / 麻痹等数值。步行时按 `Q` 或点击右下角武器芯片切换武器，武器模型会拿在鹈鹕手上（回旋镖也会握在手中并带横扫投掷动作，第 5 件手持道具）；手机点红色攻击按钮出手（弹弓显示「弹射」，石子在 20–26 米内直线飞行；回旋镖显示「掷镖」，直线飞出后自动回旋追踪你，沿途可连续击倒多名混混并回到手中，可打混混、行人与车辆）。
- **特技挑战怎么参加？** 到沙滩 / 码头 / 球场任意一处飞坡旁找到挑战牌按 F（步行会自动借你一辆特技车）；冲上飞坡腾空后按住 `A/D` 转体、按住 `S` 后空翻，落地按转体 1 分 / 后空翻 3 分 / 连招 +2 分累计；沙滩 60 秒、码头 45 秒、球场 40 秒，各自按铜 / 银 / 金牌线结算并记录每站最佳成绩。每天会有一个**每日特技挑战**站点（沙滩 → 码头 → 球场轮换，雷达上以对应站点颜色的脉冲标记显示，完成后变暗；`K` →「章节」面板底部的每日特技挑战卡片查看，每日 0 点刷新），当天首次完成该站点额外奖励 +¥120 +60 EXP；连续每天完成可累积连续打卡天数（🔥 连续 N 天 · 最长 M 天），连续 3 天 / 7 天解锁成就「连战连捷 / 一周不辍」；每周一还会轮换一处**每周特技挑战**站点（海滩 → 码头 → 球场），本周内在该站点达到金牌线（海滩 32 / 码头 26 / 球场 24 分）即可领取 +¥200 / +150 EXP（每周一次，累计 1 / 4 次解锁「周挑战先锋 / 周挑战达人」），章节面板底部卡片会显示周键、金牌线、本周最佳与完成状态；三站最佳成绩与累计完成次数也在同一张卡片查看。
- **存档槽位怎么改名？** 按 `K` →「存档」标签，每个槽位卡片都有名称输入框：改成喜欢的名字（最多 12 字）后点「改名」或按回车即可；导出存档时文件名也会带上槽位名（如 `pelican-city-ride-slot1-我的港城档.json`）。
- **新增了哪些成就？** 4.8 加入「弹弓初体验 / 弹弓达人」「武器收藏家」「铜墙铁壁（护盾累计吸收 100 伤害）」「特技挑战常客 / 三地挑战王」「抽奖常客（累计抽奖 10 次）」「完美三连（单局 3 个完美套圈）」；4.9 加入「武器强化（1 次）」「神兵利器（累计 9 次强化）」「五星逃脱（★★★★★ 通缉下脱身）」；4.10 加入「回旋镖初体验 / 回旋镖达人（用回旋镖击倒 1 / 10 个混混）」「每日挑战（完成 1 次每日特技挑战）」「七日连胜（累计完成 7 次每日特技挑战）」；4.11 加入「连战连捷（每日特技挑战连续完成 3 天）」「一周不辍（连续完成 7 天）」；4.13 加入「周挑战先锋（完成 1 次每周特技挑战）」「周挑战达人（累计完成 4 次每周特技挑战）」，成就总数达到 103 项。
- **幸运套圈怎么玩？** 海滨嘉年华第 4 个摊位（青 + 橙）按 F 花 ¥6 开局；看屏幕底部中央的时机条，指针滑进黄色中心区时按 `J` 或点「投圈」，越靠中心奖励越高，3 环全中还有额外奖励。
- **黄金自行车 / 黄金跑车 / 经典老爷车在哪？** 在 4.0「图鉴」页查看线索：黄金自行车在海角灯塔旁，黄金跑车在海港码头入口，经典老爷车在西区大道停车带；靠近后按 `F` 解锁，随后可在单车行 / 车库骑出。8 个隐藏宝箱与 10 件纪念品也都有线索提示。
- **比赛在哪参加？** 按 `K` 打开档案 →「比赛」标签页，6 项比赛随时可参加；汽车赛会由赛事方在起点提供跑车，自行车赛使用你当前选中的座驾。
- **怎么备份存档？** `K` →「存档」→ 导出并下载 JSON 文件（或复制文本）；换设备 / 清理浏览器后在同一页导入即可恢复，旧版 v2 存档会在首次启动时自动迁移。
- **画面质量怎么选？** 设置里有「自动 / 流畅 / 均衡 / 精致 / 极致」四档画质（+ 自动）：手机或低配电脑建议流畅 / 均衡，普通台式机精致，高性能显卡可开极致（4096 阴影 + 全分辨率 Bloom + SMAA + 更多雨丝与粒子）；精致档自 4.14 起后处理合并为 4 pass（Bloom + 输出 + FXAA 与调色合并）且阴影每 2 帧刷新。帧率偏低时会自动按 2.4 秒节拍降低渲染分辨率（最低 0.6×，此时仍只缩放 3D 画面，HUD 保持清晰），帧率持续高于 56 FPS 时再逐步恢复。
- **这次 3.1 视觉升级都改了什么？** 完整清单、性能矩阵与简化说明见 `docs/TODO-3.1.md`。
- **支持哪些浏览器？** 支持 WebGL2 的现代浏览器：Chrome / Edge / Safari（iOS 15+）/ Firefox 的较新版本。若后处理初始化失败会自动回退为直接渲染。

---

## 十一、致谢与说明

- 渲染引擎：[Three.js](https://threejs.org/)（MIT License）。
- 其余全部代码、3D 模型、UI、图标、音乐与音效均为本项目原创并在浏览器内实时生成。
- 2.0 全部可玩内容已记录在 `docs/TODO-2.0.md`，其中暂未实现或采用简化方案的条目（动态云影、区域音乐切换、GTAO 级 AO、显式包围阵型等）也在该文档中如实列出。
- 欢迎自由游玩、学习与二次创作；祝你在 Pelican City Ride 4.14 的港城玩得开心！ 🐟🚲🚕🚓⛵
