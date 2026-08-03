const themes = [
  "#7c3aed",
  "#155e75",
  "#b45309",
  "#be123c",
  "#1f2937",
  "#047857",
];

const templates = [
  {
    id: "trade-split",
    name: "外贸业务员 - 左右分栏",
    summary: "适合外贸业务、跟单、跨境电商岗位，侧栏突出语言/工具/证书。",
    accent: "#1f3a5f",
    profile: {
      name: "示例姓名",
      role: "外贸业务员 / 外贸跟单",
      phone: "138 0000 0000",
      email: "candidate@example.com",
      summary:
        "英语沟通能力良好，熟悉外贸业务流程，具备询盘整理、报价跟进、订单协同、单证资料准备与客户维护经验。",
    },
    render: renderTradeSplit,
  },
  {
    id: "engineer-stacked",
    name: "程序员 - 上下结构双页",
    summary: "适合技术专家、客户端、后端、系统软件、AI 工程化等经验型岗位。",
    accent: "#155e75",
    profile: {
      name: "示例姓名",
      role: "高级软件工程师 / 系统软件 / AI 工程化",
      phone: "138 0000 0000",
      email: "engineer@example.com",
      summary:
        "长期深耕系统软件、网络、多媒体客户端与工程化方向，具备从底层问题定位到产品级交付的跨栈能力。",
    },
    render: renderEngineerStacked,
  },
  {
    id: "hr-split",
    name: "人事行政 - 左右分栏",
    summary: "适合行政、人事、前台、综合支持岗位，强调细致、执行和协调能力。",
    accent: "#7f5539",
    profile: {
      name: "示例姓名",
      role: "人事行政 / 行政专员",
      phone: "138 0000 0000",
      email: "hr@example.com",
      summary:
        "具备良好的沟通协调能力和服务意识，做事细致稳妥，能快速适应团队节奏并推进日常行政与人事支持工作。",
    },
    render: renderHrSplit,
  },
  {
    id: "trade-stacked",
    name: "外贸业务员 - 上下结构",
    summary: "适合一页式通用中文简历，信息密度高，便于招聘方快速扫描。",
    accent: "#b45309",
    profile: {
      name: "示例姓名",
      role: "外贸业务员 / 跨境电商运营",
      phone: "138 0000 0000",
      email: "sales@example.com",
      summary:
        "熟悉跨境平台运营、客户询盘回复、报价单制作、订单跟进和物流协同，具备较强的执行力与客户服务意识。",
    },
    render: renderTradeStacked,
  },
];

const dom = {
  templateList: document.querySelector("#templateList"),
  resumeStage: document.querySelector("#resumeStage"),
  activeTemplateName: document.querySelector("#activeTemplateName"),
  autosaveState: document.querySelector("#autosaveState"),
  nameInput: document.querySelector("#nameInput"),
  roleInput: document.querySelector("#roleInput"),
  phoneInput: document.querySelector("#phoneInput"),
  emailInput: document.querySelector("#emailInput"),
  summaryInput: document.querySelector("#summaryInput"),
  themeSwatches: document.querySelector("#themeSwatches"),
  printButton: document.querySelector("#printButton"),
  resetButton: document.querySelector("#resetButton"),
};

let state = loadState() || {
  activeTemplateId: templates[0].id,
  customProfiles: {},
  customHtml: {},
  accent: templates[0].accent,
};

function getActiveTemplate() {
  return templates.find((template) => template.id === state.activeTemplateId) || templates[0];
}

function getActiveProfile() {
  const template = getActiveTemplate();
  return {
    ...template.profile,
    ...(state.customProfiles[template.id] || {}),
  };
}

function setAutosaveState(label) {
  dom.autosaveState.textContent = label;
  window.clearTimeout(setAutosaveState.timer);
  setAutosaveState.timer = window.setTimeout(() => {
    dom.autosaveState.textContent = "已保存到本地";
  }, 1200);
}

function saveState() {
  localStorage.setItem("dreamoffer-state", JSON.stringify(state));
  setAutosaveState("正在保存...");
}

function loadState() {
  try {
    const raw = localStorage.getItem("dreamoffer-state");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function renderTemplateList() {
  dom.templateList.innerHTML = templates
    .map(
      (template) => `
        <button class="template-card ${template.id === state.activeTemplateId ? "is-active" : ""}" data-template-id="${template.id}" type="button">
          <strong>${template.name}</strong>
          <span>${template.summary}</span>
        </button>
      `,
    )
    .join("");

  dom.templateList.querySelectorAll("[data-template-id]").forEach((button) => {
    button.addEventListener("click", () => {
      state.activeTemplateId = button.dataset.templateId;
      const template = getActiveTemplate();
      state.accent = template.accent;
      saveState();
      renderApp();
    });
  });
}

function renderThemeSwatches() {
  dom.themeSwatches.innerHTML = themes
    .map(
      (theme) => `
        <button
          class="swatch"
          type="button"
          title="${theme}"
          data-theme="${theme}"
          style="background:${theme}"
          aria-label="使用主题色 ${theme}"
        ></button>
      `,
    )
    .join("");

  dom.themeSwatches.querySelectorAll("[data-theme]").forEach((button) => {
    button.addEventListener("click", () => {
      state.accent = button.dataset.theme;
      dom.resumeStage.querySelector(".dream-resume")?.style.setProperty("--resume-accent", state.accent);
      saveState();
    });
  });
}

function renderEditor() {
  const profile = getActiveProfile();
  dom.nameInput.value = profile.name;
  dom.roleInput.value = profile.role;
  dom.phoneInput.value = profile.phone;
  dom.emailInput.value = profile.email;
  dom.summaryInput.value = profile.summary;
}

function bindEditor() {
  const fields = [
    ["name", dom.nameInput],
    ["role", dom.roleInput],
    ["phone", dom.phoneInput],
    ["email", dom.emailInput],
    ["summary", dom.summaryInput],
  ];

  fields.forEach(([key, input]) => {
    input.addEventListener("input", () => {
      const template = getActiveTemplate();
      state.customProfiles[template.id] = {
        ...getActiveProfile(),
        [key]: input.value,
      };
      delete state.customHtml[template.id];
      renderResume();
      saveState();
    });
  });
}

function renderResume() {
  const template = getActiveTemplate();
  const profile = getActiveProfile();
  dom.activeTemplateName.textContent = template.name;
  dom.resumeStage.innerHTML = state.customHtml[template.id] || template.render(profile, state.accent);
  dom.resumeStage.querySelector(".dream-resume")?.style.setProperty("--resume-accent", state.accent);
}

function bindResumeAutosave() {
  dom.resumeStage.addEventListener("input", () => {
    const template = getActiveTemplate();
    state.customHtml[template.id] = dom.resumeStage.innerHTML;
    saveState();
  });
}

function resetCurrentTemplate() {
  const template = getActiveTemplate();
  delete state.customProfiles[template.id];
  delete state.customHtml[template.id];
  state.accent = template.accent;
  saveState();
  renderApp();
}

function renderApp() {
  renderTemplateList();
  renderThemeSwatches();
  renderEditor();
  renderResume();
}

function renderTradeSplit(profile, accent) {
  return `
    <section class="dream-resume split-template" style="--resume-accent:${accent}">
      <aside class="split-sidebar">
        <div class="avatar">DO</div>
        <h1>${escapeHtml(profile.name)}</h1>
        <p class="role">${escapeHtml(profile.role)}</p>

        <section class="side-section">
          <h2>个人简介</h2>
          <p>${escapeHtml(profile.summary)}</p>
        </section>

        <section class="side-section">
          <h2>联系方式</h2>
          <dl>
            <div><dt>电话</dt><dd>${escapeHtml(profile.phone)}</dd></div>
            <div><dt>邮箱</dt><dd>${escapeHtml(profile.email)}</dd></div>
            <div><dt>城市</dt><dd>上海 / 可远程沟通</dd></div>
            <div><dt>状态</dt><dd>可快速到岗</dd></div>
          </dl>
        </section>

        <section class="side-section">
          <h2>核心技能</h2>
          <ul class="tag-list">
            <li>询盘回复</li><li>报价单</li><li>PI/PO</li><li>FOB/CIF</li>
            <li>订舱发货</li><li>客户跟进</li><li>外贸单证</li><li>Excel</li>
          </ul>
        </section>
      </aside>

      <section class="split-content">
        <section class="resume-section">
          <h2 class="resume-section-title">工作经历</h2>
          ${entry("某跨境贸易有限公司", "外贸业务助理", "2024.03 - 至今", [
            "整理来自国际站、邮件和展会名片的询盘，确认客户国家、产品型号、数量、目的港、贸易条款和付款方式。",
            "结合工厂成本、包装费、国内运输、货代报价与目标利润，协助制作 Quotation 与 Proforma Invoice。",
            "维护订单进度表，跟进定金到账、生产排期、验货、装柜、报关放行与 ETD/ETA。",
          ])}
          ${entry("某供应链服务有限公司", "外贸跟单实习生", "2023.09 - 2024.02", [
            "协助业务员跟进欧美及东南亚客户订单，整理客户需求、产品规格、包装要求和出货计划。",
            "整理 Commercial Invoice、Packing List、B/L Draft、C/O、报关要素和 HS Code 等资料。",
          ])}
        </section>

        <section class="resume-section">
          <h2 class="resume-section-title">校园/项目经历</h2>
          ${entry("跨境电商平台实训", "实训组长", "2023.03 - 2023.07", [
            "带领小组完成店铺搭建、选品、Listing 优化、询盘回复和数据复盘，熟悉平台规则与获客流程。",
          ])}
        </section>

        <section class="resume-section">
          <h2 class="resume-section-title">教育背景</h2>
          ${entry("某某大学", "国际经济与贸易 · 本科", "2020.09 - 2024.06", [
            "主修国际贸易实务、商务英语、跨境电商、国际结算、市场营销等课程。",
          ])}
        </section>
      </section>
    </section>
  `;
}

function renderEngineerStacked(profile, accent) {
  return `
    <section class="dream-resume stacked-template" style="--resume-accent:${accent}">
      <header class="stacked-header">
        <div>
          <h1>${escapeHtml(profile.name)}</h1>
          <p class="role">${escapeHtml(profile.role)}</p>
          <ul class="contact-inline">
            <li>电话：${escapeHtml(profile.phone)}</li>
            <li>邮箱：${escapeHtml(profile.email)}</li>
            <li>GitHub：github.com/your-name</li>
            <li>城市：南京 / 上海 / 远程</li>
          </ul>
        </div>
        <div class="avatar">DO</div>
      </header>

      <section class="resume-section">
        <h2 class="resume-section-title">技术画像</h2>
        <p class="compact-note">${escapeHtml(profile.summary)}</p>
        <div class="skill-grid">
          <div class="skill-card"><strong>语言</strong><p>C/C++、Go、Python、TypeScript、Objective-C/Swift</p></div>
          <div class="skill-card"><strong>系统</strong><p>macOS、Linux、网络协议、虚拟化、QUIC、视频编解码</p></div>
          <div class="skill-card"><strong>工程化</strong><p>CI/CD、可观测性、自动化测试、AI Agent、性能优化</p></div>
        </div>
      </section>

      <section class="resume-section">
        <h2 class="resume-section-title">工作经历</h2>
        ${entry("某云计算软件公司", "高级软件工程师", "2022.06 - 至今", [
          "负责远程会话客户端核心能力开发，包括多媒体链路、网络连接优化、端侧诊断与版本发布流程。",
          "优化视频编解码链路和网络自适应策略，降低弱网环境下的首帧时间和卡顿率。",
          "搭建自动化测试与问题闭环流程，串联崩溃采集、Issue 管理、AI 分析与持续集成。",
        ])}
        ${entry("某网络基础设施公司", "系统软件工程师", "2019.07 - 2022.05", [
          "参与高性能转发、驱动适配、内核网络栈调优与线上问题定位，支撑多个客户交付项目。",
          "负责性能压测、瓶颈分析、日志诊断工具建设，沉淀排障文档和代码走读材料。",
        ])}
      </section>

      <section class="resume-section">
        <h2 class="resume-section-title">代表项目</h2>
        ${entry("AI 自动化问题分析平台", "项目负责人", "2025.01 - 2025.06", [
          "将日志、Crash、Issue 和代码仓库打通，构建从异常发现到修复建议的自动化流程。",
          "设计可插拔 Agent 工作流，支持复现、定位、生成补丁和回归验证等步骤。",
        ])}
        ${entry("低延迟远程图形传输优化", "核心开发", "2024.04 - 2024.12", [
          "围绕编码参数、传输策略、渲染管线和诊断指标进行优化，改善复杂网络下的交互体验。",
        ])}
      </section>

      <section class="resume-section">
        <h2 class="resume-section-title">教育背景</h2>
        ${entry("某某大学", "通信工程 · 本科", "2012.09 - 2016.06", [
          "主修计算机网络、操作系统、信号处理、C/C++ 程序设计和嵌入式系统。",
        ])}
      </section>
    </section>
  `;
}

function renderHrSplit(profile, accent) {
  return `
    <section class="dream-resume split-template" style="--resume-accent:${accent}">
      <aside class="split-sidebar">
        <div class="avatar">HR</div>
        <h1>${escapeHtml(profile.name)}</h1>
        <p class="role">${escapeHtml(profile.role)}</p>

        <section class="side-section">
          <h2>自我评价</h2>
          <p>${escapeHtml(profile.summary)}</p>
        </section>

        <section class="side-section">
          <h2>基本信息</h2>
          <dl>
            <div><dt>电话</dt><dd>${escapeHtml(profile.phone)}</dd></div>
            <div><dt>邮箱</dt><dd>${escapeHtml(profile.email)}</dd></div>
            <div><dt>经验</dt><dd>3 年以上行政/人事支持经验</dd></div>
            <div><dt>状态</dt><dd>可面谈 / 可到岗</dd></div>
          </dl>
        </section>

        <section class="side-section">
          <h2>核心能力</h2>
          <ul class="tag-list">
            <li>招聘支持</li><li>入离职办理</li><li>考勤统计</li><li>合同归档</li>
            <li>会务安排</li><li>办公采购</li><li>台账管理</li><li>沟通协调</li>
          </ul>
        </section>
      </aside>

      <section class="split-content">
        <section class="resume-section">
          <h2 class="resume-section-title">我的优势</h2>
          <p class="compact-note">
            熟悉招聘支持、入离职办理、考勤统计、档案管理、会务组织和办公后勤管理。做事有条理，
            责任心强，能够在多事项并行时保持执行效率与资料准确性。
          </p>
        </section>

        <section class="resume-section">
          <h2 class="resume-section-title">工作经验</h2>
          ${entry("某企业服务有限公司", "人事行政专员", "2022.03 - 至今", [
            "负责员工入职、离职、转岗、试用期跟进等基础人事事务，整理并归档劳动合同、证件资料及人事档案。",
            "按月汇总考勤、请假、加班及异常数据，配合薪酬核算与社保公积金资料整理。",
            "协助组织新员工培训、部门例会和内部活动，负责通知发布、签到管理和会议纪要整理。",
          ])}
          ${entry("某科技有限公司", "行政助理", "2020.07 - 2022.02", [
            "执行前台接待、快递收发、会议室管理、办公用品采购和固定资产台账维护。",
            "对接采购、财务及外部供应商，处理行政类合同、费用报销、付款申请及对账工作。",
          ])}
        </section>

        <section class="resume-section">
          <h2 class="resume-section-title">教育背景</h2>
          ${entry("某职业学院", "工商企业管理", "2017.09 - 2020.06", [
            "主修管理学基础、人力资源管理、行政管理实务、办公自动化等课程。",
          ])}
        </section>
      </section>
    </section>
  `;
}

function renderTradeStacked(profile, accent) {
  return `
    <section class="dream-resume stacked-template" style="--resume-accent:${accent}">
      <header class="stacked-header">
        <div>
          <h1>${escapeHtml(profile.name)}</h1>
          <p class="role">${escapeHtml(profile.role)}</p>
          <ul class="contact-inline">
            <li>电话：${escapeHtml(profile.phone)}</li>
            <li>邮箱：${escapeHtml(profile.email)}</li>
            <li>城市：广州 / 深圳 / 上海</li>
            <li>状态：可快速到岗</li>
          </ul>
        </div>
        <div class="avatar">CV</div>
      </header>

      <section class="resume-section">
        <h2 class="resume-section-title">求职概述</h2>
        <p class="compact-note">${escapeHtml(profile.summary)}</p>
      </section>

      <section class="resume-section">
        <h2 class="resume-section-title">能力关键词</h2>
        <div class="skill-grid">
          <div class="skill-card"><strong>业务流程</strong><p>询盘、报价、PI、订单、验货、出运、回款</p></div>
          <div class="skill-card"><strong>平台工具</strong><p>阿里国际站、速卖通、Excel、ERP、CRM、邮件营销</p></div>
          <div class="skill-card"><strong>客户沟通</strong><p>需求确认、样品跟进、异常协调、售后维护、复购推动</p></div>
        </div>
      </section>

      <section class="resume-section">
        <h2 class="resume-section-title">工作经历</h2>
        ${entry("某进出口贸易公司", "外贸业务员", "2023.08 - 至今", [
          "负责目标客户开发与维护，处理英文询盘，输出产品方案、报价单和跟进计划。",
          "跟进订单生产、包装、验货、物流和清关资料准备，降低交付过程中的信息差。",
          "定期复盘客户来源、询盘质量、报价转化率和复购情况，辅助团队优化获客策略。",
        ])}
        ${entry("某跨境电商公司", "运营助理", "2021.09 - 2023.07", [
          "协助完成商品上架、关键词优化、活动报名、库存维护和订单处理。",
          "整理竞品价格、评价和卖点，支持产品页面优化与客服话术更新。",
        ])}
      </section>

      <section class="resume-section">
        <h2 class="resume-section-title">教育与证书</h2>
        ${entry("某某大学", "国际商务 / 商务英语", "2018.09 - 2022.06", [
          "CET-4 / CET-6，熟悉商务英语邮件写作、国际贸易实务和跨境平台基础运营。",
        ])}
      </section>
    </section>
  `;
}

function entry(title, subtitle, time, bullets) {
  return `
    <article class="entry">
      <div class="entry-header">
        <div>
          <h3>${escapeHtml(title)}</h3>
          <p>${escapeHtml(subtitle)}</p>
        </div>
        <time>${escapeHtml(time)}</time>
      </div>
      <ul>${bullets.map((bullet) => `<li>${escapeHtml(bullet)}</li>`).join("")}</ul>
    </article>
  `;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

dom.printButton.addEventListener("click", () => window.print());
dom.resetButton.addEventListener("click", resetCurrentTemplate);
bindEditor();
bindResumeAutosave();
renderApp();
