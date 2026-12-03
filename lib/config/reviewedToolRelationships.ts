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
      "reviewedAt": "2026-12-03",
      "reviewDueAt": "2026-12-04",
      "rationale": {
        "cn": "需要可视化跨应用 scenario 和运行级积分归因时比较 Make；重点是网页线索采集、AI 筛选和补全导出时继续评估 Bardeen。Bardeen 多步动作可分别按输出行累积积分，补全计量另有区别，未用积分在计费期末到期，不能只按最终线索数估算。Make 额度耗尽会暂停 scenario，webhook 队列满后拒绝超限请求；先核对重试和恢复路径。两者都有 AI；用同一任务核对连接器、来源权限及平台和模型费用。未实测成本优劣、可靠性或关闭浏览器后的执行。",
        "en": "Compare Make for visual cross-app scenarios and run-level credit attribution; evaluate Bardeen for web lead sourcing, AI qualification, and enriched exports. Bardeen steps can each accumulate credits by output row, enrichment is metered differently, and unused credits expire at the billing-period end: do not estimate usage from final leads alone. Make pauses scenarios when credits run out and rejects excess requests when the webhook queue is full; check retry and recovery paths first. Both offer AI. Pilot the same task to check connectors, source permissions, and platform and model charges. Relative cost, reliability, and execution with the browser closed have not been tested."
      }
    },
    {
      "relatedToolSlug": "gumloop",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-03",
      "reviewDueAt": "2026-12-06",
      "rationale": {
        "cn": "跨应用研究及后续写入需要逐工具允许、询问或拒绝设置时比较 Gumloop，先确认个人、团队或 Agent 持有的连接账号；其写入审批预设也覆盖未知风险工具。重点是网页线索采集、筛选和补全导出时继续评估 Bardeen。两者都有 AI/Agent。Gumloop 用量涉及模型、工具调用、计算及编排费，不能与 Bardeen 动作输出行积分直接等量比较；用同一任务核对来源权限、审批及总费用。未实测准确率或无人值守可靠性，审批设置不等于安全保证。",
        "en": "Compare Gumloop when cross-app research and follow-up writes need per-tool allow, ask, or deny settings, first checking whether personal, team, or agent-owned accounts will be used. Its write-approval preset also covers unknown-risk tools. Evaluate Bardeen for web lead sourcing, qualification, and enriched exports. Both offer AI/agents. Gumloop usage includes models, tool calls, compute, and orchestration fees; do not equate it with Bardeen action-output-row credits. Pilot the same task to check source access, approvals, and total charges. Accuracy and unattended reliability have not been tested; approval settings are not a safety guarantee."
      }
    }
  ],
  // Decision paths for the published Zapier page; no new Tool or index release.
  // Sources and scope: ZAPIER_CONDITIONAL_COMPARISON_2026-11-14_CN.md.
  zapier: [
    {
      "relatedToolSlug": "make",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-03",
      "reviewDueAt": "2026-12-04",
      "rationale": {
        "cn": "重视托管 scenario 画布及流程和 AI Agent 的运行级积分历史时比较 Make。Zapier 也有分支、AI 和运行记录；Next Gen/SDK 已自 12 月 1 日开始任务计费，但 Next Gen 逐运行任务数及平台外 SDK 逐脚本明细仍不可查，不能套用 Classic 的用量可见性。Make 积分到期、额度耗尽暂停及队列上限也影响恢复。先用同一流程核对连接器、账号、人工审核、失败恢复和平台及模型费用；未实测成本或可靠性。",
        "en": "Compare Make when a managed scenario canvas and run-level credit history for scenarios and AI agents matter. Zapier also offers branching, AI, and run records. Next Gen/SDK task billing has applied since December 1, but Next Gen per-run task counts and external SDK per-script breakdowns remain unavailable; do not assume Classic usage visibility carries over. Make credit expiry, exhaustion pauses, and queue limits also affect recovery. Pilot the same workflow to check connectors, accounts, human review, failure recovery, and platform and model charges; cost and reliability have not been tested."
      }
    },
    {
      "relatedToolSlug": "activepieces",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-03",
      "reviewDueAt": "2026-12-04",
      "rationale": {
        "cn": "必须在自己的基础设施运行工作流时比较 Activepieces，先核对版本、许可及数据库、队列、升级和备份责任；不愿自管时评估托管 Zapier，Activepieces 也有托管云。两者都有流程与 AI/Agent，自托管核心不代表全部付费功能免费。Activepieces 免费积分现已统一按月刷新，API/MCP 套餐资格仍有官方跨页冲突；Zapier 的 Next Gen/SDK 任务计费已生效。用同一任务核对连接器权限、人工审核及平台和模型费用，未实测运维、成本或可靠性。",
        "en": "Compare Activepieces when workflows must run on your infrastructure, checking edition, license, and ownership of databases, queues, upgrades, and backups. Evaluate managed Zapier if you do not want to operate it; Activepieces also offers managed cloud. Both offer workflows and AI/agents, and a self-hosted core does not include every paid feature. Activepieces Free credits now consistently refresh monthly, while official API/MCP plan eligibility still conflicts. Zapier Next Gen/SDK task billing is now effective. Pilot the same task to check connector permissions, human review, and platform and model charges; operations, cost, and reliability have not been tested."
      }
    }
  ],
  // Directional comparisons for the existing public Activepieces page; no index release.
  // Original scope: AUTOMATION_CONDITIONAL_COMPARISON_2026-11-12_CN.md.
  // Due review: AUTOMATION_DUE_REVIEW_2026-11-19_CN.md; shared AI/agent capabilities are not exclusive.
  activepieces: [
    {
      relatedToolSlug: 'make',
      relationshipType: 'overlaps',
      reviewedAt: '2026-12-01',
      reviewDueAt: '2026-12-04',
      rationale: {
        cn: '偏好 Make 的托管 scenario 画布与运行级用量历史时比较 Make；必须自行托管时，先核对 Activepieces 的版本范围和运维责任。两者都有流程、AI/Agent 与执行记录，不能把这些当成独有优势。Make 的 credits 在订阅期末到期，额度耗尽会暂停 scenario，webhook 队列满后拒绝超限请求；先用同一流程核对连接器、人工审核及恢复路径，并分开核算平台和模型费用。未实测成本或可靠性。',
        en: 'Compare Make if you prefer its managed scenario canvas and run-level usage history. If self-hosting is required, check the Activepieces edition and operations ownership first. Both offer workflows, AI/agents, and execution records; these are not exclusive advantages. Make credits expire at the subscription-term end, exhausted credits pause scenarios, and a full webhook queue rejects excess requests. Pilot the same workflow to check connectors, human review, and recovery paths, separating platform and model charges. Cost and reliability have not been tested.',
      },
    },
    {
      relatedToolSlug: 'gumloop',
      relationshipType: 'overlaps',
      reviewedAt: '2026-12-01',
      reviewDueAt: '2026-12-04',
      rationale: {
        cn: '需要按连接器区分读取与写入/删除、配置逐工具允许/询问/拒绝规则时比较 Gumloop；其写入审批预设也覆盖未知风险工具，应先确认使用个人、团队还是 Agent 持有的账号。偏好先明确触发、分支、循环及关键审批点时评估 Activepieces 流程。两者都有 Agent 与人工审批，不是能力二选一。用同一任务核对账号权限、审批及模型、工具、计算和编排费用；未实测成本或可靠性，配置审批不等于无人监督保证。',
        en: 'Compare Gumloop when you need connector read versus write/delete approval presets and per-tool allow/ask/deny rules. Its write-approval preset also covers unknown-risk tools; first check whether personal, team, or agent-owned accounts will be used. Evaluate Activepieces flows when you prefer explicit triggers, branches, loops, and key approval points. Both offer agents and human approvals, not mutually exclusive capabilities. Pilot the same task to check account permissions, approvals, and model, tool, compute, and orchestration charges. Cost and reliability have not been tested; configured approval does not guarantee safe unattended work.',
      },
    },
  ],
  // Due directional review Nov19: GUMLOOP_CONDITIONAL_COMPARISON_2026-11-12_CN.md.
  gumloop: [
    {
      "relatedToolSlug": "make",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-03",
      "reviewDueAt": "2026-12-04",
      "rationale": {
        "cn": "偏好用 scenario 模块画布检查跨应用步骤和运行级用量历史时比较 Make；需要明确连接账号、读取与写入/删除审批预设及逐工具允许/询问/拒绝规则时评估 Gumloop，其写入审批预设也覆盖未知风险工具。两者都有流程与 AI/Agent，不是固定流程和 Agent 的二选一。Make 额度耗尽会暂停 scenario，webhook 队列满后拒绝超限请求；先核对失败恢复。用同一任务分开核算平台与模型费用，Gumloop 还涉及工具、计算及编排用量；未实测成本或可靠性。",
        "en": "Compare Make if you prefer a scenario module canvas for cross-app steps and run-level usage history. Evaluate Gumloop for explicit connected accounts, read versus write/delete approval presets, and per-tool allow/ask/deny rules; its write-approval preset also covers unknown-risk tools. Both offer workflows and AI/agents, not a choice between fixed flows and agents. Make pauses scenarios when credits run out and rejects excess requests when its webhook queue is full; check failure recovery first. Pilot the same task to separate platform and model charges; Gumloop also meters tool use, compute, and orchestration. Cost and reliability have not been tested."
      }
    },
    {
      "relatedToolSlug": "lindy",
      "relationshipType": "overlaps",
      "reviewedAt": "2026-12-03",
      "reviewDueAt": "2026-12-06",
      "rationale": {
        "cn": "希望在团队频道或私聊委派研究、跟进和定时例行任务时比较 Lindy；偏好明确设置连接器账号及逐工具允许/询问/拒绝规则时评估 Gumloop。两者都有 Agent 和审批，工作入口及控制粒度是比较维度，不是独有能力。Lindy 活跃付费席位共用 credits；个人用量上限不是运行中任务的严格止损，充值也不自动提高个人上限。先检查暂停或过期任务的状态再重启，避免重复执行。用同一任务核对外部写入审批及实际用量；试用、上限和审批均不保证长期免费、固定成本或无人监督安全。",
        "en": "Compare Lindy for research, follow-up, and scheduled routines delegated in team channels or DMs; evaluate Gumloop if explicit connector accounts and per-tool allow/ask/deny rules are your preference. Both offer agents and approvals; entry points and control granularity are comparison dimensions, not exclusive capabilities. Lindy active paid seats share credits; a personal cap is not a strict stop-loss for an in-progress task, and top-ups do not automatically raise that cap. Check paused or expired task status before restarting to avoid duplicate work. Pilot the same task to check external-write approvals and actual usage; trials, caps, and approval settings do not guarantee ongoing free use, fixed cost, or safe unattended work."
      }
    }
  ],
  // Automation support pages can advance during the main n8n/comparison cooldown.
  // Official sources and rationale are recorded in PRODUCT_GROWTH_OPERATIONS_ACCEPTANCE_2026-11-12_CN.md.
  lindy: [
    {
      relatedToolSlug: 'n8n',
      relationshipType: 'overlaps',
      reviewedAt: '2026-11-12',
      reviewDueAt: '2026-11-26',
      rationale: {
        cn: '需要自行托管并维护工作流时比较 n8n；偏向委派团队任务时再评估 Lindy。先用相同任务核对集成、人工审核和运行成本。',
        en: 'Compare n8n when you need to host and maintain workflows yourself; evaluate Lindy for delegated team tasks. Pilot the same task to check integrations, human review, and running cost.',
      },
    },
    {
      relatedToolSlug: 'make',
      relationshipType: 'overlaps',
      reviewedAt: '2026-11-12',
      reviewDueAt: '2026-11-26',
      rationale: {
        cn: '需要在可视化画布定义步骤和查看执行历史时比较 Make；需要委派团队任务时再评估 Lindy。两者都有 AI 能力，先核对控制方式和实际用量。',
        en: 'Compare Make for defining steps on a visual canvas and inspecting execution history; evaluate Lindy for delegated team tasks. Both offer AI capabilities, so check control and actual usage on one task.',
      },
    },
  ],
  make: [
    {
      relatedToolSlug: 'n8n',
      relationshipType: 'overlaps',
      reviewedAt: '2026-11-12',
      reviewDueAt: '2026-11-26',
      rationale: {
        cn: '需要自行托管时比较 n8n，并计入部署和维护责任；留在 Make 时核对可视化流程、执行历史及所需集成。不要只按标价选择。',
        en: 'Compare n8n when self-hosting is required, including deployment and maintenance work; for Make, check visual workflows, execution history, and required integrations. Do not choose on list price alone.',
      },
    },
    {
      relatedToolSlug: 'lindy',
      relationshipType: 'overlaps',
      reviewedAt: '2026-11-12',
      reviewDueAt: '2026-11-26',
      rationale: {
        cn: '偏向委派团队任务时比较 Lindy；需要在画布定义流程和查看执行历史时评估 Make。先核对人工审核、连接权限和同一任务的用量。',
        en: 'Compare Lindy for delegated team tasks; evaluate Make for defining workflows on a canvas and inspecting run history. Check human review, connection permissions, and usage on the same task.',
      },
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
