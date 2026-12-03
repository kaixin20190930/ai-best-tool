# 产品增长自动运营执行手册

更新：2026-12-03。上位路线：[产品增长路线](./PRODUCT_GROWTH_ROUTE_AND_ROADMAP_2026-11_CN.md)。本手册覆盖旧复盘中的全局等待解释。

到期观察与日常交付并行：前者负责市场反馈，后者消除当前 Cluster 的真实缺口。单个页面的冷却、GSC 缺行、某个工具索引 HOLD 都不能暂停其他已授权且可独立完成的证据复核、身份查重、对比和有条件推荐。日历决定检查时间，不强制发布。当前唯一 Cluster 是 Automation，处于 R4 repair_monitor；Make 的**索引分发**仍等待 R4 分发决策和至少 14 天有效反馈，站内支持工作不因此停止。

## 一、真实状态

- 监控修复提交 1edbe12f4d90a63ed14e01c68f9f26d11a754686 已推送。[SEO Monitoring](https://github.com/kaixin20190930/ai-best-tool/actions/runs/41995465716) 与 [Production Health Monitor](https://github.com/kaixin20190930/ai-best-tool/actions/runs/41995465820) 实际运行均 Success。
- 生产 sitemap 154 URL，comparison 仅获准的 Automation 英中两条。工作流不再拒绝获准页面；工具证据、技术信号和索引边界继续严格检查。
- 2026-11-09 已完成 GSC 生产态 OAuth 重新授权，本地 Refresh Token 已更新且真实只读拉取成功；11-12 最新成功完整日期为 2026-11-09。增长周报为 `available`，发布后信号仍须按 D+3/7/14/28 同窗验证。密钥没有复制或写入报告/Git。
- 首轮观察 8 URL、技术异常 0、生产写入 0。这不是 Google 发现/抓取/收录证明。
- 11-05 Freshness 只读盘点：150 Tool、69 到期公开工具（56 claim_due、13 entity_due）。Automation 内 Lindy、Make 复核到期；n8n 未进入当日到期工具队列。这是工具级日期队列，不是精确的到期 Claim 数。

## 二、三个调度职责（一个交付负责人）

均回到本聊天，避免新建重复项目任务。每轮先读本手册、上位路线和 reports/seo/product-growth-releases.json。

| 任务 | 上海时间 | 产物 | 修改范围 |
| --- | --- | --- | --- |
| 增长周报 | 周五 16:00 | 新指标与数据窗口/缺口 | 私有快照、汇总文档 |
| Cluster 日常推进与周复盘 | 每日 17:00；周五同轮复盘 | 实际差分、可执行产物、精确阻塞和下一步 | 沿既有授权与通用流程推进；生产及独立 QA 门禁照常 |
| 发布后观察 | 每日 10:00 | 到期 D+3/7/14/28 证据及异常 | 只读生产、观察文档 |

11-12 已通过定时任务接口原位同步 Coverage 诊断结论及 11-19 复核节点，并逐字回读确认 `ai-best-tool-cluster` 与 `ai-best-tool` 均 ACTIVE，原时间、目标聊天及职责保留，未新增任务；增长周报不变。任务配置同步通过不等于下一次定时业务执行已完成。私有回读记录为 `.local/gsc/operations/coverage-daily-automation-sync-2026-11-12.json`。

Coverage 由日常 owner 在 11-19 有界复核原 10 个未决规范目标，最多 20 个应索引 URL；若错过则下一轮补做一次，不在 11-13 或每天重做已完成诊断。先复用同日 D+14 重叠对象的真实 Inspection/技术证据和 GSC 快照，D+14 同窗最终页面×查询照常独立落账。逐目标结论、时间、复用来源和限制留在 `.local/gsc/operations/coverage-diagnosis-review-2026-11-19.json`；已完成或 waiting_data 表示本次核查已做，依据新证据确定下一必要节点，真实新异常才提前重开。4 个已收录规范目标和 3 个正常排除对照不例行重查，站点 warning 与原索引门禁保留。

11-19 用户已手动提前执行上述原 10 个目标复核：5 个旧抓取、3 个 unknown、2 个已抓取未收录且无当前技术阻塞；6 条缺失 Inspection/技术样本补齐，4 条同日证据复用，没有第二次 Search Analytics 拉取。`/cn` 已于 11-12 重抓，不能再当作尚未抓过此前首页版本；其四张英文任务卡及六分类中文取值断点按当前精确独立 QA 修复，实际发布阶段以 delivery `cn-home-localization-repair` 和[本次记录](./COVERAGE_REVIEW_AND_CN_HOME_REPAIR_2026-11-19_CN.md)为准，不在验收前提前标 production_verified。原日常 owner 接续：11-26 只复核首页修复后的必要 Google 证据，其余原未决目标 12-03 与 D+28 复用；私有账本逐目标保存下一节点。已有本次 completed/waiting_data 记录不再重复 11-19 整批诊断；站点 warning、D+14 waiting_data 和索引门禁保持，不新建任务，也不阻止其他独立日常交付。

日常任务继续检查新工具公开、对比事实/限制/适用场景、有条件推荐三类机会，每轮选一个最有用户价值的主交付、最多两个支持 Tool，优先履行到期维护；无合格新工具时接续其他可独立完成的对比或推荐。等待 Google 收录不是停工理由，也不免除原门禁：对比复用现有页面和唯一意图，推荐沿原关系流程使用新鲜理由、适合/不适合及有效日期，合格 published + monitor/noindex 工具可作站内决策去向。已完成的 Activepieces、Gumloop、Make 不重复收录、发布或补做；内容冷却和最小校验预算照常。

周报先执行 pnpm run gsc:fetch-readonly；失败本轮只试一次，保留快照，记录失败，不冒充当前数据或填零。随后 pnpm run growth:weekly-report --summary。原始查询/URL 行仅保留 .local/gsc/；仓库只保存汇总。

日常推进复用最新成功周报与观察，不重复采集。先读发布清单 delivery 状态与既有候选，选一个改变用户决策或消除阻塞的差分；已完成项不重做，HOLD 项仅在输入变化时重评。没有 manifest 时先完成精确 before/after、保护字段哈希和当前生产 preflight，再进入独立 QA；不能无限重复“缺 manifest”。签署与既有授权齐备后继续通用 rollback/commit/postcheck，不自签、不扩用旧 QA。签署不可用时落账准确阶段，继续完成批次内其他可独立项。

### 提效纪律（11-19 用户要求，原门禁不减）

- 开始即确定最小差分、有效证据及必要断言，一次准备完整审核包；优先原通用脚本和模板，不为每轮增加采集器、发布器、验收框架或多层临时包装。
- 来源、资格、结构和格式检查一次；QA 审当前差分与绑定哈希，不重跑已通过命令。生产写的精确前像、保护字段、真实回滚、授权提交和回查，以及原新工具零写幂等验证继续保留。
- 沿真实 `toolPresenter/getPublicToolSummary` 的语言回退及 Decision Card 原生链接确定断言；变化页一次验收，未变化目标/素材/sitemap 复用有效同日 PASS、原时间与指纹。验收器错误保留初始失败，只对原证据离线更正并交原 QA，不重抓、不删弱必要断言。
- 沿原 Git 发布并确认业务内容精确部署 READY。仅记录文档/落账提交且已确认运行时未变时，复用刚通过的验收，不为记录再次等待一整轮部署或采样；不能用此替代业务部署与验收。
- 私有一份当轮主记录引用原证据、执行、QA、部署与验收；公开只更新 delivery，必要时给既有对象文档补短结论，不重复新建长复盘和追踪记录。最终只说新增/更新、是否上线验收、剩余工作和下一节点。

现有 `ai-best-tool-cluster` 已通过官方任务接口原位更新并逐字回读：ACTIVE、每日上海时间 17:00、原聊天不变；观察及周报任务未改，未新增任务。配置同步不冒充后续自动业务交付完成。

### 2026-12-03 并行核查、逐批发布试运行（覆盖下文冲突的串行主页面约束）

冻结现有索引范围；Lindy/Make索引HOLD、既有canonical/robots/sitemap及必要内链边界不变，不请求收录，不铺64个无详情对象。普通合格monitor/noindex仍可按原授权公开。一个已有英文主页面的限制只控制影响搜索意图的实验，不再阻塞独立到期维护。首轮三组并行按工具/官方来源核查，每组最多两个支持Tool；共享事实供各语言和关系复用，推荐另审方向性条件与依赖新鲜度，未核实保持隐藏。完整包就绪即由该单元同一独立QA审一次，生产写入与发布逐批串行，不等所有组完成。

开头核Git/发布权限，只阻塞上线；取证、草稿、独立QA继续，恢复只审输入差异。从原通用前像/保护字段/真实rollback/commit/postcheck续作，不重做旧写或绿命令。每批前后比较受影响URL、HTTP、canonical、robots、sitemap成员和关键内链；计划外变化发布前拒发，发布后暂停后批并沿原受控流程回退该批，不新增发布框架。纯内容配置不build/tsc/全量测试；每批一次按真实消费者逐语言验收，未变化有效同日证据复用原时间与指纹。

10:00交一份可复用只读观察，17:00消化欠账并完成合格批次发布验收，周五16:00给同窗最终英文决策需求判断；17:00合并周复盘，月初首次周复盘合并治理，不重查所有来源或新增任务。已发布/发布后重抓/相关查询/选择行为分开；缺页面×查询为效果未验证，不否定发布验收、不填零、不自动改稿。首周只从现有账本统计最老欠账、到期至验收耗时、权限或重复核查返工量，索引边界意外变化须0；无历史时间标缺口，不开发仪表盘。

12-03接续三组：Lindy/Pipedream事实、Zapier事实及推荐、Bardeen/Gumloop推荐；四所有者产品各自落实际结果。D28及原十目标Coverage//cn独立QA已通过，不重复采集；剩余七目标12-17原owner有界复核。Bardeen12-01/RelevanceAI12-02整体维护继续排队，未被关系局部复核冒领。12-04优先Make和AP两推荐，AP12-05/Gumloop12-06/n8n12-14原节点保留，以delivery最新状态覆盖历史。

### 新工具收录到公开验收（11-12 已授权的日常默认流程）

用户已持续授权现行路线内合格新工具的完整交付，执行样板为[Activepieces 实际公开验收](./MANUAL_TOOL_CREATION_ACCEPTANCE_2026-11-12_CN.md)，共享契约见[OPS2 发布桥](./OPS2_UNATTENDED_PUBLISH_BRIDGE_2026-10-12_CN.md)。`draft` 只作中间状态；有资格且门禁通过的对象同轮继续到 `published + monitor/noindex` 和线上 `production_verified`，不在研究、入队、导入或内容 QA 后要求一次新的笼统授权。日常目标是交付真实可用页面，不是累积草稿，也不按每日配额凑数。

1. **续作与选题**：先读 delivery、当前任务锁和生产状态，复用已存在候选/Tool ID。已完成的 Activepieces 不重新收录或发布；待完成对象从真实阶段接续。到期维护承诺继续履行。当前队列没有合格对象时，有界研究当前 Cluster 的新候选；旧队列空、没有预制 manifest 或其他工具索引 HOLD 都不等于全产品停工。维持一个主页面、最多两个支持 Tool 的范围。
2. **研究与准备**：核对官方身份、规范化官网、alias、Tool/候选和意图去重。至少两个互补官方来源，补齐 en/cn/tw 的摘要、详情、适合/不适合、限制、费用和未实测项，按已有 Claim 契约标注冲突。使用现有模板和通用数据字段；有权使用的素材才可公开，自制图沿现有 editorial-cover/neutral-editorial 约定准确标识，不假装产品截图。
3. **内部阶段**：通用候选入队和导入分别按既有 preflight/rollback/commit/postcheck 与内部准备授权执行，nonce 不复用，真实管理员和精确前像保留；最多写入 draft。内部阶段不各开开发、QA 或用户确认任务。
4. **最终独立 QA**：每个交付单元只用一位真实独立 QA，复用已有同一任务，必要时按已授权流程安排独立 QA；返修不另开 QA。完整内容和实时前像就绪后签署，不自签、不冒用父聊天、不虚构聊天 UUID。协作任务使用共享桥支持的真实 `collaboration-agent` 身份；报告、对象、前像、真实管理员、开发/QA 身份、时间与报告哈希必须一致，原 codex-thread 分支保持有效。新的对象或哈希不能沿用 Activepieces 的签署。
5. **自动公开**：新素材或确有必要的代码先提交、部署并确认生产可用。按共享桥文档在单次私有作业设置精确授权，fresh preflight 必须仍匹配审核前像；实际事务 rollback 后继续通用 `tool commit`、`postcheck` 和一次零写幂等回查。门禁齐备即执行，不止步于 ready 或草稿。不新增工具专属发布器、数据库迁移、发布框架或长期 commit 授权。
6. **同轮线上验收**：一次定向检查 EN/CN/TW 实际 URL：200、真实标题/摘要/关键限制、无流式 not-found；主官方来源与官网去向可用；素材 200 且哈希、示意图说明及 alt 正确；self-canonical、noindex、sitemap 排除一致。回查 `published + monitor`、复核日期、发布 QA 审计和保护内容。HTTP 200、提交成功或数据库质量分都不能单独证明完成。若失败，只处理具体失败边界，先查真实状态，不能反复提交公开写入。
7. **落账与接续**：私有目录保存真实执行、QA、数据后像和验收证据，公开文档仅保存汇总。delivery 逐项记录实际阶段、公开 URL、提交/写入数、限制、nextReviewDate；只有线上验收通过才标 `production_verified`。到期复核交现有日常 owner，不另建重复任务。真实权限、QA、事实或重复实体阻塞须写明具体原因及下一触发条件，继续同批次其他合格项，不能把停草稿作为默认完成。

**公开与索引分开**：普通 monitor 公开不以 market validation、GSC 查询行或索引批准为前置条件。market validation、索引/sitemap、Task/Fit/推荐关系、合并/删除/归档仍分别走原门禁；本授权不扩大这些范围。monitorPublishedOn 与 nextReviewDate 单独记录，没有真实索引 release 不启动分发后 D+，不伪造 observationComplete 或增长结果。

### 对比与有条件推荐到线上验收（11-12 已同步日常默认流程）

用户已要求将[本轮 Activepieces → Make/Gumloop 的实际交付](./AUTOMATION_CONDITIONAL_COMPARISON_2026-11-12_CN.md)同步到日常任务。`ai-best-tool-cluster` 已通过定时任务接口原位更新并完整回读 PASS，仍 ACTIVE、每日 17:00、原目标聊天；观察和周报未变，未新建任务。私有回读记录为 `.local/gsc/operations/daily-comparison-workflow-automation-update-2026-11-12.json`。配置通过不等于未来自动业务执行已完成。

1. **选差分和去重**：先读 delivery、当前生产验收与任务锁，按主页面、目标、关系类型、内容/证据变化和复核节点接续真实阶段。一个主交付、最多两个支持 Tool；既有 Activepieces 两条关系已完成，不重做收录、公开或同版比较，到 11-19 与相关工具维护合并复核。只有新决策缺口、事实变化、到期或真实异常才重开，不能靠重复已完成项制造进展。等待 Google 收录或单项 HOLD 不阻断其他合格对比、推荐与工具公开。
2. **内容与资格**：复用现有页面/矩阵和唯一意图，说明适合/不适合、限制、双向取舍、官方来源及未实测项。普通编辑推荐沿 `lib/config/reviewedToolRelationships.ts` 与既有资格服务；当前主页面和目标须合格 published、事实新鲜，monitor/noindex 可作站内去向，过期或被排除项继续隐藏。关系带 reviewedAt、reviewDueAt 和下一复核日；到期实际核查证据后才续期，不只顺延日期。不把共有能力写成独有，不承诺实测优胜，不新增算法或推荐框架。
3. **审核并继续发布**：完整差分和当前状态就绪后，一位真实独立 QA 绑定精确文件/对象/证据哈希；复用同一 QA，返修回原任务，不沿用样板签署。通过且授权齐备即同轮继续发布，不能止于研究、草稿、ready、QA 或 Git 提交。纯编辑配置/页面内容沿普通 Git 提交、推送及现有部署确认，不重新调用 Tool enqueue/import/publication，也不把 Research relation RPC 当普通推荐发布器；确需数据写入才走该对象既有受控契约，Task/Fit 和索引权限不扩大。
4. **一次线上验收与落账**：检查实际受影响语言页面的内容、完整条件理由、本地化链接和目标锚点，以及原 canonical/robots/sitemap 边界；不只看 200。以当前消费者 DOM 为准，`PublicToolDecision` 的 Compare next 使用原生链接，不要求旧 article 卡片。页面事实日期与配置中的关系日期分别验证；TW 现有英文回退如实记。目标证据未变可复用有效同日 PASS、原时间及 HTML 指纹。验收器假设错误保留初始失败并对同一证据离线更正，真实生产失败只修具体边界；不删必要断言、不重复发布。只有实际发布且验收通过才标 production_verified，私有保存完整证据，delivery 写清 URL、提交、真实写入数、限制、nextReviewDate 和原日常 owner；真实阻塞精确落账并继续其他合格项。

本流程沿下述最小校验预算；纯内容/配置只核对来源、结构、资格、日期和格式，不跑本地 build、TypeScript 或全量测试。不为调度开发新功能，不因 Google 等待停工，也不免除现有 QA、关系或索引门禁。

**最小校验预算**：纯候选、内容、证据或配图只查来源、结构和格式，不跑 TypeScript、全量测试或本地 build；受控数据库写做必要前像、真实回滚和回查。只有实际运行时代码改动才做直接相关测试及增量 TypeScript；影响渲染、路由、构建或发布路径才做一次最终 build。每批部署后一次定向线上验收，未变化的 PASS/成功采样复用；真实新异常才重开对应检查。不重做全库内容审查或重复 GSC 采集，不为自动化另开发功能、框架或算法。

一个主页面、最多两个支持 Tool，只审到期、变化或将被引用的关键 Claim。只有状态未知才运行 bounded freshness 审计，不因周五重审全库或重复 quality inventory。排序沿用真实搜索机会、Cluster 缺口、BOFU 意图、准备度、维护成本，confidence 不计增长。新增输入核对唯一 ID、规范化官网、alias、候选与 Task Fit 意图，低置信不自动合并。月度 autoMerged 抽查维持原规则，无样本 N/A。

观察运行 pnpm run growth:observe。按 release 日期 × 对象 × 节点去重，读取 .local/gsc/operations/product-growth-milestone-*.json；损坏或重复记录报错，不能静默忽略。已记录 waiting_data/等待重抓表示本节点已核查，下一节点再看，不是每日逾期，也不是增长成功。生成区之外的 Google 证据不得覆盖。只有未落账到期节点才补采 GSC/URL Inspection，同日成功快照复用，失败只尝试一次。观察任务保持生产只读，无到期节点/异常/新数据保持安静。

交付落账到 reports/seo/product-growth-releases.json 的 delivery 字段及当轮验收，写清已完成阶段、产物、剩余门禁和下一触发条件。每日推进是机会检查频率，不是每日发版配额。公开推荐需要复核理由、有效日期及合格 published 工具；允许 monitor/noindex 工具作为站内决策去向，不等于索引审批。pending/draft/rejected/archive/merge_candidate、质量不足和过期推荐不得展示。索引、sitemap、合并、删除及归档仍走各自门禁。

## 三、指标口径

- Outcome：可见非站点品牌决策查询 clicks/impressions/CTR；排除裸品牌导航，竞品名加 pricing/vs/limits 等修饰词可以计入。
- Ranking：实体 × 意图聚合，曝光加权；Top 20 当前仅覆盖 Automation 的 n8n/Make/Lindy，未映射查询不拼成泛簇。
- Distribution：页面×查询联合行证明相关；旧快照只有独立 page/query 时 unavailable。不同语言 URL 分别计页面。
- Conversion：Compare next/Evidence/outbound 与可归因自然搜索决策访问尚缺验证报表，使用 unavailable，按路线使用 GSC 代理指标。
- Quality/Freshness：同次生产检查和真实关键 Claim 复核；工具级队列不冒充 Claim 级数目。
- 资产/工具/任务/PASS 数只作运营健康，禁止用于增长结论或补数排期。

API top rows 不穷尽、可能漏匿名查询。已返回查询的 0 点击是事实；缺数据/权限失败不填零；无曝光 CTR unavailable。无可比完整窗口，不作提升/下降因果结论。

## 四、观察与推进

n8n 与 Automation 于 11-05 完成生产技术验收；内容冷却至 11-19。节点：11-08、11-12、11-19、12-03。D+3 发现/技术，D+7 抓取，D+14/28 同窗最终查询、曝光、CTR 与页面价值。数据不成熟标 waiting_data，不提前填完成。观察日期为上海日历，GSC 窗口按 Pacific Time，不能直接混算。

Lindy 尚无**索引分发** release 日期，不启动分发后 D+；公开 monitor 始于 10-17。11-12 的官方事实、规范化身份及事前观察分别取得独立 QA，并按每次实际生产后像顺序提交，三次 postcheck 均已应用且追加写入 0；next_review_date 为 11-26，indexIdentity 与 observationComplete 已补齐。观察结论基于 7 个真实抽样日及事实/身份核查，不宣称连续可用或搜索效果。正式只读索引评审仅剩 site_health 未通过。用户已要求于 11-12 [提前完成原定 11-13 的 Coverage 诊断](./COVERAGE_DIAGNOSIS_2026-11-12_CN.md)：最新报告为 11-09，已收录 94/未收录 1,690，原因合计比总数多 1，差异保留披露。14 个当前应索引规范目标及 3 个排除对照经独立 QA；4 个规范目标已收录、6 个旧抓取、3 个 Google 未知、1 个未收录但当前无技术阻塞，3 个正常排除，未发现需要生产修复的应索引缺陷。站点健康保留 warning，不以样本假称全站恢复；该诊断已落账，11-13 不重复，下一次仅在 11-19 与既有 D+14 合并复核未决证据，真实异常可提前处理。不能把“诊断尚未做”继续作为阻塞，也不要求 noindex 候选先获得排名或暂停其他交付。Make 不为对称性放开索引，站内对比和推荐可继续。

周五推进轮合并周复盘，每月首次周复盘再合并资产/成本/授权治理，不创建第四条重复采集链。无差分不创建空 QA；遵循任务锁 R/C/H 差分校验，不为候选文档运行构建，不重复已通过的验证。

11-12 用户要求核对耽误工作的补做范围，见[实际交付与积压回收](./DAILY_GUMLOOP_DELIVERY_AND_CATCHUP_2026-11-12_CN.md)。Make 原 next_review_date=10-22 的欠账已按用户指令于 11-12 [完成实际事实更新、独立 QA、生产发布及线上验收](./MAKE_FRESHNESS_CATCH_UP_2026-11-12_CN.md)，delivery `make-freshness-catch-up` 为 `production_verified`，nextReviewDate=11-26；不重复补做，不因索引 HOLD 延误后续维护。原定 11-13 的诊断已于 11-12 提前完成；保留 11-15 n8n 到期维护及 11-19/12-03 观察节点；已完成项不重复，过去缺失的 Google 证据不补造，不按错过天数凑发布量。

## 五、验收

分别记录：代码检查、手动首轮、任务创建、ACTIVE 回读、首次调度运行、业务结果。ACTIVE 只证明配置，首次自动运行尚未发生时写待首次调度验收。

任务 ID：发布后观察 ai-best-tool、增长周报 ai-best-tool-2、日常推进与周复盘 ai-best-tool-cluster；三项 ACTIVE heartbeat 已通过工具迁至当前运营聊天 01a1be02-13bf-7ba3-a261-3b94c7fa980c，并回读确认，不另建重复任务。11-12 用户已授权把 Activepieces 跑通的完整链同步到原每日 17:00 任务；该任务提示已更新为“收录→三语言页面→独立 QA→公开→线上验收→落账”，观察与周报仍保持原来只读范围。新提示的首次调度执行尚待真实运行验收，ACTIVE/手动 PASS 不代表自动业务交付已成功。当前验收见[11-12 记录](./PRODUCT_GROWTH_OPERATIONS_ACCEPTANCE_2026-11-12_CN.md)。本机及桌面应用须保持运行（[官方说明](https://learn.chatgpt.com/docs/automations)）。

### 2026-11-13 实际调度验收

上述 11-12 的“新提示首次调度待验收”状态已由本次真实 heartbeat 更新：`ai-best-tool-cluster` 于 `2026-11-13T09:21:13.781Z` 执行，新增 Zapier 一个 Tool 及 EN/CN/TW 页面，经同一独立 QA、通用公开、一次三语言线上采样和验收更正附录 PASS 后落账 `production_verified`，保持 monitor/noindex、nextReviewDate=11-20。来源预期错误的初始 FAIL 原样保留，只在相同 HTML 上按已审 draft 与真实消费者契约更正，未重复采样或发布。见[实际交付记录](./DAILY_ZAPIER_DELIVERY_2026-11-13_CN.md)和 delivery `zapier-scheduled-new-tool`。这证明本次调度的新工具闭环，不代表所有未来运行或搜索增长；原日常 owner 按清单接续，未创建新任务。

### 2026-11-15 接续及到期维护实际完成

日常任务已将昨日 Zapier 两条比较的部署阻塞接续为生产验收通过，复用未变化的原独立 QA；初始缺链接证据保留。
今天到期 n8n 已实际读取四官方源、澄清许可及正文来源并经独立 QA、通用四阶段执行和三语言线上验收，nextReviewDate=11-29。
当前阶段及证据以 delivery 的 `zapier-conditional-comparison-scheduled`、`n8n-freshness-scheduled` 为准；不重复收录或公开。
11-19 Coverage/D+14/相关工具和关系、11-20 Zapier工具整体节点不变，均由原owner承接；等待Google不阻止其他合格交付。

11-19 实际日常 heartbeat 已按到期优先完成 [Activepieces 主页面的事实与条件推荐复核](./AUTOMATION_DUE_REVIEW_2026-11-19_CN.md)：Activepieces/Gumloop 两个 Tool 事实维护及 Activepieces→Make/Gumloop 两条关系经当前独立 QA、受控提交、生产部署和一次三语言验收，下一实际复核 11-26。随后用户明确接续的 [Gumloop→Make/Lindy 两条关系](./GUMLOOP_CONDITIONAL_COMPARISON_2026-11-12_CN.md)也已实际复核、发布并验收，下一节点 11-26；不是重发 Tool 或只延长日期。剩余 Zapier/Bardeen 四条关系保持 11-19 到期隐藏待实际复核，由下一有界日常轮接续，Zapier 整体 11-20 不变。工具事实维护不等于其他方向推荐通过，不扩大每轮一个主页面、最多两个支持 Tool 的范围。今日 Coverage/D+14、中文首页修复和四个所有者产品公开复用既有完成记录，不再整批重做，不新增任务。
