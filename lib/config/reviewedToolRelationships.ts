export type ReviewedToolRelationshipType = 'alternative' | 'complements' | 'overlaps' | 'replaces';

export interface ReviewedToolRelationshipDefinition {
  rationale: { cn: string; en: string };
  relatedToolSlug: string;
  relationshipType: ReviewedToolRelationshipType;
  reviewedAt: string;
  reviewDueAt: string;
}

const REVIEWED_AT = '2026-09-02';
const REVIEW_DUE_AT = '2026-12-01';

function relationship(
  relatedToolSlug: string,
  relationshipType: ReviewedToolRelationshipType,
  rationale: ReviewedToolRelationshipDefinition['rationale'],
): ReviewedToolRelationshipDefinition {
  return {
    rationale,
    relatedToolSlug,
    relationshipType,
    reviewedAt: REVIEWED_AT,
    reviewDueAt: REVIEW_DUE_AT,
  };
}

// This is an editorial allowlist, not an algorithmic recommendation feed.
// Additions require a directional rationale and a scheduled review.
export const REVIEWED_TOOL_RELATIONSHIPS: Record<string, ReviewedToolRelationshipDefinition[]> = {
  // Decision paths for the published Bardeen page; no new Tool or index release.
  // Sources and scope: BARDEEN_CONDITIONAL_COMPARISON_2026-11-17_CN.md.
  bardeen: [
    {
      "relatedToolSlug": "make",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-27",
      "reviewDueAt": "2027-01-02",
      "rationale": {
        "cn": "当工作重点从收集网页线索转向跨应用编排，且需要按运行查看积分时，可比较 Make。需要抓取、筛选和补全网页线索时，先评估 Bardeen。它的多步操作可逐步按输出行计费，补全行费率更高，未用积分在计费期末失效。两者都有 AI。用同一批获准使用的数据核对来源权限、连接器、Make 积分条款、队列满时的处理和总费用。未实测成本、可靠性或关闭浏览器后的执行。",
        "en": "Compare Make when work shifts from sourcing web leads to coordinating apps and checking credits per run. Consider Bardeen for scraping, qualifying and enriching leads. Its steps can each bill by output row, enrichment costs more per row, and unused credits expire at the end of the billing period. Both offer AI. Use the same permitted data to check source access, connectors, Make credit terms, queue limits and total charges. Costs, reliability and closed-browser execution were not tested."
      }
    },
    {
      "relatedToolSlug": "gumloop",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-27",
      "reviewDueAt": "2027-01-03",
      "rationale": {
        "cn": "当跨应用研究和写入需要逐工具允许、询问或拒绝时，比较 Gumloop，并先确认连接的是个人、团队还是代理账户。以网页线索提取和补全导出为主时，先评估 Bardeen。两者都有 AI。Gumloop 的模型、工具调用、计算和编排费用不能直接换算成 Bardeen 的动作输出行积分。用同一任务验证权限与写入审批，另核费用。未实测准确性、审批执行或无人值守可靠性。",
        "en": "Compare Gumloop for cross-app research and writes that need per-tool allow, ask or deny controls. Check whose connected account is used. Evaluate Bardeen for web lead extraction and enriched exports. Both offer AI. Gumloop model, tool, compute and orchestration costs cannot be converted directly into Bardeen action-output-row credits. Pilot the same job to verify permissions, approvals and fees. Accuracy, approval enforcement and unattended reliability were not tested."
      }
    }
  ],
  // Decision paths for the published Zapier page; no new Tool or index release.
  // Sources and scope: ZAPIER_CONDITIONAL_COMPARISON_2026-11-14_CN.md.
  zapier: [
    {
      "relatedToolSlug": "make",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-27",
      "reviewDueAt": "2027-01-02",
      "rationale": {
        "cn": "需要托管的场景画布和逐次运行的积分记录时，可比较 Make。已有合适的应用连接且习惯按任务查看用量时，先核对 Zapier。代码型 Zap 的运行历史显示每次任务总数，外部 SDK 仍只显示账户总量。收件箱租用按实际取得的事件计费，空租用不计。两者都有 AI。用同一流程核对重试、队列、积分条款和模型费用，未实测成本或可靠性。",
        "en": "Compare Make for a managed scenario canvas and run-level credit history. Check Zapier first if its connectors fit and you track usage in tasks. Code-backed Zap runs show task totals, while external SDK usage shows an account total only. Inbox leases bill per event leased, with no charge for an empty lease. Both offer AI. Check retry behavior, queue limits, credit terms and model fees on the same workflow. Costs and reliability were not tested."
      }
    },
    {
      "relatedToolSlug": "activepieces",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-27",
      "reviewDueAt": "2027-01-03",
      "rationale": {
        "cn": "必须在自己的基础设施运行工作流时，比较 Activepieces，并确认版本许可、数据库、队列、备份与升级责任。希望直接托管时可保留 Zapier，Activepieces 也提供云服务。两者都有 AI。自托管核心不包含所有付费能力，Activepieces 的定价页与工作流说明对 API 权限口径不同。核对实际账户、Zapier 任务和模型费用，未实测成本或可靠性。",
        "en": "Compare Activepieces if workflows must run on your infrastructure. Verify the edition, license and who operates databases, queues, backups and upgrades. Stay with managed Zapier if it meets your needs without that work. Activepieces also offers cloud hosting. Both offer AI. The self-hosted core excludes some paid features, and Activepieces pricing and workflow guidance differ on API access. Check account permissions, Zapier tasks and model fees. Costs and reliability were not tested."
      }
    }
  ],
  // Directional comparisons for the existing public Activepieces page; no index release.
  // Original scope: AUTOMATION_CONDITIONAL_COMPARISON_2026-11-12_CN.md.
  // Due review: AUTOMATION_DUE_REVIEW_2026-11-19_CN.md; shared AI/agent capabilities are not exclusive.
  activepieces: [
    {
      "relatedToolSlug": "make",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-27",
      "reviewDueAt": "2027-01-02",
      "rationale": {
        "cn": "偏好 Make 的托管 scenario 画布与运行级用量历史时比较 Make；必须自行托管时，先核对 Activepieces 的版本范围和运维责任。两者都有流程、AI/Agent 与执行记录，不能把这些当成独有优势。Make 的 webhook 队列满后拒绝超限请求，速率限制也会影响恢复；积分有效期及用尽后的行为须另核当前条款。先用同一流程核对连接器、人工审核及恢复路径，并分开核算平台和模型费用。未实测成本或可靠性。",
        "en": "Compare Make if you prefer its managed scenario canvas and run-level usage history. If self-hosting is required, check the Activepieces edition and operations ownership first. Both offer workflows, AI/agents, and execution records; these are not exclusive advantages. A full Make webhook queue rejects excess requests and rate limits can affect recovery; confirm current credit expiry and exhaustion terms. Pilot the same workflow to check connectors, human review, and recovery paths, separating platform and model charges. Cost and reliability have not been tested."
      }
    },
    {
      "relatedToolSlug": "gumloop",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-27",
      "reviewDueAt": "2027-01-03",
      "rationale": {
        "cn": "需要按连接器区分读取与写入/删除、配置逐工具允许/询问/拒绝规则时比较 Gumloop；其写入审批预设也覆盖未知风险工具，应先确认使用个人、团队还是 Agent 持有的账号。偏好先明确触发、分支、循环及关键审批点时评估 Activepieces 流程。两者都有 Agent 与人工审批，不是能力二选一。用同一任务核对账号权限、审批及模型、工具、计算和编排费用；未实测成本或可靠性，配置审批不等于无人监督保证。",
        "en": "Compare Gumloop when you need connector read versus write/delete approval presets and per-tool allow/ask/deny rules. Its write-approval preset also covers unknown-risk tools; first check whether personal, team, or agent-owned accounts will be used. Evaluate Activepieces flows when you prefer explicit triggers, branches, loops, and key approval points. Both offer agents and human approvals, not mutually exclusive capabilities. Pilot the same task to check account permissions, approvals, and model, tool, compute, and orchestration charges. Cost and reliability have not been tested; configured approval does not guarantee safe unattended work."
      }
    },
  ],
  // Due directional review Nov19: GUMLOOP_CONDITIONAL_COMPARISON_2026-11-12_CN.md.
  gumloop: [
    {
      "relatedToolSlug": "make",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-27",
      "reviewDueAt": "2027-01-02",
      "rationale": {
        "cn": "偏好用 scenario 模块画布检查跨应用步骤和运行级用量历史时比较 Make；需要明确连接账号、读取与写入/删除审批预设及逐工具允许/询问/拒绝规则时评估 Gumloop，其写入审批预设也覆盖未知风险工具。两者都有流程与 AI/Agent，不是固定流程和 Agent 的二选一。Make 的 webhook 队列满后拒绝超限请求，速率限制也会影响恢复；积分有效期及用尽后的行为须另核当前条款，并检查失败恢复。用同一任务分开核算平台与模型费用，Gumloop 还涉及工具、计算及编排用量；未实测成本或可靠性。",
        "en": "Compare Make if you prefer a scenario module canvas for cross-app steps and run-level usage history. Evaluate Gumloop for explicit connected accounts, read versus write/delete approval presets, and per-tool allow/ask/deny rules; its write-approval preset also covers unknown-risk tools. Both offer workflows and AI/agents, not a choice between fixed flows and agents. Make rejects excess requests when its webhook queue is full and applies rate limits; confirm current credit expiry and exhaustion terms, and check failure recovery first. Pilot the same task to separate platform and model charges; Gumloop also meters tool use, compute, and orchestration. Cost and reliability have not been tested."
      }
    },
    {
      "relatedToolSlug": "lindy",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-27",
      "reviewDueAt": "2027-01-02",
      "rationale": {
        "cn": "希望在团队频道或私聊委派研究、跟进和定时例行任务时比较 Lindy；偏好明确设置连接器账号及逐工具允许/询问/拒绝规则时评估 Gumloop。两者都有 Agent 和审批，工作入口及控制粒度是比较维度，不是独有能力。Lindy 活跃付费席位共用 credits；个人用量上限不是运行中任务的严格止损，充值也不自动提高个人上限。先检查暂停或过期任务的状态再重启，避免重复执行。用同一任务核对外部写入审批及实际用量；用量上限和审批设置不保证固定成本或无人监督安全。",
        "en": "Compare Lindy for research, follow-up, and scheduled routines delegated in team channels or DMs; evaluate Gumloop if explicit connector accounts and per-tool allow/ask/deny rules are your preference. Both offer agents and approvals; entry points and control granularity are comparison dimensions, not exclusive capabilities. Lindy active paid seats share credits; a personal cap is not a strict stop-loss for an in-progress task, and top-ups do not automatically raise that cap. Check paused or expired task status before restarting to avoid duplicate work. Pilot the same task to check external-write approvals and actual usage; usage caps and approval settings do not guarantee fixed cost or safe unattended work."
      }
    }
  ],
  // Automation support pages can advance during the main n8n/comparison cooldown.
  // Official sources and rationale are recorded in PRODUCT_GROWTH_OPERATIONS_ACCEPTANCE_2026-11-12_CN.md.
  lindy: [
    {
      "relatedToolSlug": "n8n",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-26",
      "reviewDueAt": "2026-12-28",
      "rationale": {
        "cn": "必须自行托管工作流并承担数据库、队列、升级和备份责任时比较 n8n；偏好在团队频道或私聊委派研究、跟进和定时例行任务时继续评估 Lindy。两者都有 AI/Agent，工作入口与运维所有权才是取舍。n8n Community 不包含全部付费治理功能；面向外部客户搭建或操作工作流须另核许可，不能把可自托管理解为任意用途免费。Lindy 付费席位共用 credits，任务用量不固定，个人上限也不保证运行中任务立即停止。用同一任务核对连接权限、人工审核、失败恢复及平台、模型和运维费用；未实测成本或可靠性。",
        "en": "Compare n8n when you must self-host workflows and own databases, queues, upgrades, and backups; evaluate Lindy for research, follow-up, and scheduled routines delegated in team channels or DMs. Both offer AI/agents; entry points and operations ownership are the trade-off. n8n Community does not include every paid governance feature, and workflows built or operated for outside clients require a separate license check: self-hosting does not mean every use is free. Lindy paid seats share credits, task usage varies, and a personal cap does not guarantee an immediate stop for a running task. Pilot the same job to check connection permissions, human review, failure recovery, and platform, model, and operations costs. Cost and reliability have not been tested."
      }
    },
    {
      "relatedToolSlug": "make",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-26",
      "reviewDueAt": "2027-01-02",
      "rationale": {
        "cn": "需要在托管 scenario 画布定义跨应用步骤并查看运行级积分历史时比较 Make；偏好在团队频道或私聊委派任务时评估 Lindy。两者都有流程、AI/Agent 和执行记录，不是独有能力。Make 的模块、模型用量与 Lindy 席位共享 credits 不能按相同单位直接比价；Make 的 webhook 队列满后拒绝超限请求，速率限制也会影响恢复；积分有效期及用尽后的行为须另核当前条款。Lindy 个人上限可能被运行中任务超出，充值不自动提高个人上限；暂停或过期任务须先查已完成步骤再重启。用同一任务核对账号、外部写入审批、恢复及实际总费用；未实测成本或可靠性。",
        "en": "Compare Make for defining cross-app steps on a managed scenario canvas and inspecting run-level credit history; evaluate Lindy when you prefer delegating tasks in team channels or DMs. Both offer workflows, AI/agents, and execution records; these are not exclusive capabilities. Make module and model usage cannot be equated directly with Lindy seat-pooled credits. Make rejects excess requests when its webhook queue is full and applies rate limits; confirm current credit expiry and exhaustion behavior before relying on them. Lindy running tasks may exceed a personal cap, and top-ups do not automatically raise that cap; inspect completed steps before restarting a paused or expired task. Pilot the same job to check accounts, external-write approvals, recovery, and total charges. Cost and reliability have not been tested."
      }
    },
  ],
  make: [
    {
      "relatedToolSlug": "n8n",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-26",
      "reviewDueAt": "2026-12-28",
      "rationale": {
        "cn": "必须自行托管并掌握数据库、队列、升级和备份时比较 n8n，先核对版本及实际用途的许可；自托管核心不包含全部付费治理功能。希望使用托管 scenario 画布和运行级积分历史时继续评估 Make。两者都有流程与 AI/Agent，不能只比较首页标价。Make 的 Stop 要等待当前模块处理完全部 bundles，默认 webhook 200 仅表示入队接收，不代表后续操作完成；先确认已执行步骤，再重试或迁移。用同一任务分开核算平台、模型和运维费用，未实测成本、取消或失败恢复可靠性。",
        "en": "Compare n8n when you must self-host and own databases, queues, upgrades, and backups, checking the edition and license for your actual use; a self-hosted core does not include every paid governance feature. Evaluate Make if you prefer a managed scenario canvas and run-level credit history. Both offer workflows and AI/agents, so do not compare headline prices alone. Make Stop waits for the current module to finish all its bundles, and a default webhook 200 means queue acceptance rather than completed downstream actions. Check completed steps before retrying or migrating. Pilot the same job and separate platform, model, and operations costs; cost, cancellation, and failure-recovery reliability have not been tested."
      }
    },
    {
      "relatedToolSlug": "lindy",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-26",
      "reviewDueAt": "2027-01-02",
      "rationale": {
        "cn": "希望在团队频道或私聊委派研究、跟进和定时例行任务时比较 Lindy；偏好托管 scenario 画布与运行级用量归因时继续评估 Make。两者都有流程与 AI/Agent，工作入口与控制方式才是取舍，外部写入审批仍须按所选连接器核对。Lindy 付费席位共享 credits，个人上限可能被运行中任务超出，充值不自动提高个人上限；Make 也有 webhook 满队列拒绝和速率限制；积分有效期及用尽后的行为须另核当前条款。先检查暂停或过期任务及已完成外部写入，再决定恢复或重跑，避免重复执行。用同一任务核对连接账号、外部写入审批及平台和模型总费用；未实测成本或可靠性。",
        "en": "Compare Lindy when you prefer research, follow-up, and scheduled routines delegated in team channels or DMs; evaluate Make for a managed scenario canvas and run-level usage attribution. Both offer workflows and AI/agents; entry points and control are the trade-off, while external-write approvals still need checks for the chosen connectors. Lindy paid seats share credits, running tasks can exceed a personal cap, and top-ups do not automatically raise that cap. Make also has full-webhook-queue rejection and rate limits; confirm current credit expiry and exhaustion behavior before relying on them. Inspect paused or expired tasks and completed external writes before resuming or rerunning to avoid duplicate work. Pilot the same task to check connected accounts, external-write approvals, and total platform and model charges; cost and reliability have not been tested."
      }
    },
  ],
  claude: [
    relationship('gemini', 'alternative', {
      cn: '两者都覆盖通用知识工作；优先比较生态集成、上下文工作流和数据边界。',
      en: 'Both cover general knowledge work; compare ecosystem integration, context workflow, and data boundaries.',
    }),
    relationship('gpt_4o', 'alternative', {
      cn: '两者都可处理多步骤文本与多模态任务；重点比较模型访问方式、额度和工具调用。',
      en: 'Both support multi-step text and multimodal work; compare model access, usage limits, and tool calling.',
    }),
    relationship('poe', 'overlaps', {
      cn: 'Poe 提供多模型入口而 Claude 是直接产品体验；适合比较模型选择自由度与原生功能。',
      en: 'Poe offers a multi-model gateway while Claude is a direct product experience; compare model choice with native features.',
    }),
  ],
  gemini: [
    relationship('claude', 'alternative', {
      cn: '两者都适合研究、写作和复杂问答；重点比较 Google 生态、长上下文和数据设置。',
      en: 'Both fit research, writing, and complex questions; compare Google integration, long context, and data controls.',
    }),
    relationship('gpt_4o', 'alternative', {
      cn: '两者都覆盖多模态助手场景；应比较输入类型、应用生态、额度与实际响应质量。',
      en: 'Both cover multimodal assistant workflows; compare input modes, app ecosystem, limits, and real response quality.',
    }),
    relationship('chatgpt-mac', 'overlaps', {
      cn: '两者都能承担桌面知识助手任务，但系统集成和工作流入口不同。',
      en: 'Both can serve as desktop knowledge assistants, but their system integration and workflow entry points differ.',
    }),
  ],
  gpt_4o: [
    relationship('claude', 'alternative', {
      cn: '两者都可完成通用推理与内容任务；重点核验上下文、工具、额度和隐私条件。',
      en: 'Both handle general reasoning and content work; verify context, tools, limits, and privacy conditions.',
    }),
    relationship('gemini', 'alternative', {
      cn: '两者都具备多模态能力；选择取决于生态集成、输入方式和实际任务质量。',
      en: 'Both are multimodal; the choice depends on ecosystem integration, input modes, and task-level quality.',
    }),
    relationship('chatgpt-mac', 'complements', {
      cn: 'GPT-4o 是模型能力，ChatGPT Mac 是具体桌面入口；两页应结合查看而不是当成同一层产品。',
      en: 'GPT-4o is model capability while ChatGPT Mac is a desktop access layer; read them together rather than treating them as the same product level.',
    }),
  ],
  'chatgpt-mac': [
    relationship('gemini', 'alternative', {
      cn: '两者都能承担日常桌面助手任务；重点比较系统集成、文件上下文和账户生态。',
      en: 'Both cover everyday desktop assistant work; compare system integration, file context, and account ecosystem.',
    }),
    relationship('claude', 'alternative', {
      cn: '两者都可用于桌面写作和知识工作；重点比较客户端能力、上下文和使用限制。',
      en: 'Both support desktop writing and knowledge work; compare client features, context, and usage limits.',
    }),
    relationship('gpt_4o', 'complements', {
      cn: 'ChatGPT Mac 是产品入口，GPT-4o 页面解释底层模型能力和限制。',
      en: 'ChatGPT Mac is the product entry point, while the GPT-4o page explains underlying model capabilities and limits.',
    }),
  ],
  poe: [
    relationship('claude', 'overlaps', {
      cn: 'Poe 可接入多种模型，Claude 提供原生体验；适合比较聚合入口与直接订阅的差异。',
      en: 'Poe aggregates multiple models while Claude provides the native experience; compare gateway access with a direct subscription.',
    }),
    relationship('gemini', 'overlaps', {
      cn: '两者都能完成通用助手任务，但 Poe 强在模型切换，Gemini 强在 Google 生态。',
      en: 'Both handle general assistant tasks, but Poe emphasizes model switching while Gemini emphasizes Google integration.',
    }),
  ],
  adobe: [
    relationship('shutterstock', 'overlaps', {
      cn: '两者都覆盖创意素材工作流；重点比较素材库、生成能力、授权和团队协作。',
      en: 'Both cover creative asset workflows; compare libraries, generation, licensing, and team collaboration.',
    }),
    relationship('fastimage-ai-sketch-to-image', 'complements', {
      cn: '草图转图可作为 Adobe 完整编辑流程前的快速概念阶段，二者不是等价替代。',
      en: 'Sketch-to-image can serve as a fast concept stage before Adobe editing; the two are complements, not equivalent substitutes.',
    }),
    relationship('viggle', 'complements', {
      cn: 'Viggle 更聚焦角色与动作生成，Adobe 更适合完整创意制作和后期。',
      en: 'Viggle focuses on character motion, while Adobe covers broader creative production and finishing.',
    }),
  ],
  shutterstock: [
    relationship('adobe', 'overlaps', {
      cn: '两者都服务创意素材获取和生产；重点比较授权边界、库存与编辑生态。',
      en: 'Both support creative asset sourcing and production; compare licensing boundaries, inventory, and editing ecosystem.',
    }),
    relationship('fastimage-ai-sketch-to-image', 'complements', {
      cn: '前者偏素材库与商业授权，后者偏从草图快速生成概念图。',
      en: 'The former emphasizes stock assets and commercial licensing; the latter turns sketches into quick concepts.',
    }),
  ],
  'fastimage-ai-sketch-to-image': [
    relationship('adobe', 'complements', {
      cn: '快速概念生成后通常还需要 Adobe 类工具完成精修、排版和交付。',
      en: 'Fast concept generation often still needs an Adobe-style workflow for refinement, layout, and delivery.',
    }),
    relationship('shutterstock', 'complements', {
      cn: '需要现成授权素材时可比较 Shutterstock，需要从草图生成时再看本工具。',
      en: 'Use Shutterstock when licensed stock is the need; use this tool when the workflow starts from a sketch.',
    }),
  ],
};

export function getReviewedToolRelationshipDefinitions(toolSlug: string): ReviewedToolRelationshipDefinition[] {
  return REVIEWED_TOOL_RELATIONSHIPS[toolSlug.trim().toLowerCase()] || [];
}
