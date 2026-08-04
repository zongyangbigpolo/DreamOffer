import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  checkHealth,
  getConfig,
  installDependencies,
  optimizeResume,
  runScrape,
  startChrome
} from "./api";
import type {
  AiConfig,
  DesktopConfig,
  HealthStatus,
  JobRecord,
  MatchReport,
  OptimizedResume,
  ResumeData,
  ResumeExperience,
  ResumeProject,
  ScrapeResult,
  SearchForm
} from "./types";

type PageId = "setup" | "search" | "resume" | "apply";
type TemplateId = "engineer" | "split" | "business" | "hr";
type ApplicationStatus = "准备投递" | "已打开BOSS" | "已投递" | "已沟通" | "跟进中" | "面试中" | "已结束" | "已拿Offer";

const pages: Array<{ id: PageId; title: string; subtitle: string; icon: string }> = [
  { id: "setup", title: "环境准备", subtitle: "安装依赖 / 登录 BOSS / 配置 AI", icon: "01" },
  { id: "search", title: "搜索职位", subtitle: "抓取岗位列表和典型 JD", icon: "02" },
  { id: "resume", title: "更新简历", subtitle: "结合 JD 与模板生成 PDF", icon: "03" },
  { id: "apply", title: "投递沟通", subtitle: "打开岗位 / 复制话术 / 跟进记录", icon: "04" }
];

const applicationStatuses: ApplicationStatus[] = ["准备投递", "已打开BOSS", "已投递", "已沟通", "跟进中", "面试中", "已结束", "已拿Offer"];

interface ApplicationRecord {
  id: string;
  jobTitle: string;
  company: string;
  salary: string;
  location: string;
  jobLink: string;
  status: ApplicationStatus;
  message: string;
  note: string;
  updatedAt: string;
}

const templates: Array<{ id: TemplateId; name: string; description: string; accent: string }> = [
  { id: "engineer", name: "程序员上下结构", description: "适合技术岗、系统软件、AI 工程化", accent: "#155e75" },
  { id: "split", name: "左右分栏通用", description: "侧边栏突出技能和联系方式", accent: "#1f3a5f" },
  { id: "business", name: "外贸/运营暖色", description: "适合外贸、运营、销售支持", accent: "#b45309" },
  { id: "hr", name: "人事行政稳重", description: "适合行政、人事、综合支持岗位", accent: "#7f5539" }
];

const emptySearchForm: SearchForm = {
  keyword: "AI Agent",
  city: "上海",
  pages: 3,
  cdpPort: 9222,
  detail: true,
  summary: true,
  maxDetails: "10",
  filters: {}
};

const defaultResume: ResumeData = {
  profile: {
    name: "示例姓名",
    role: "高级软件工程师 / AI 工程化",
    phone: "138 0000 0000",
    email: "candidate@example.com",
    summary:
      "具备系统软件、客户端工程化和 AI 自动化实践经验，能够围绕复杂业务场景完成需求拆解、方案设计、问题定位和持续交付。"
  },
  skills: ["C/C++", "Python", "TypeScript", "网络协议", "性能优化", "AI Agent", "自动化测试", "跨团队协作"],
  experiences: [
    {
      company: "某云软件公司",
      title: "高级软件工程师",
      period: "2022.06 - 至今",
      bullets: [
        "负责客户端核心能力开发和复杂线上问题闭环，覆盖网络连接、多媒体链路、诊断工具和版本发布流程。",
        "参与 AI 自动化测试与问题分析流程建设，将日志、崩溃、Issue 和代码仓库串联，提高定位与回归效率。",
        "围绕性能指标和用户体验持续优化关键链路，输出可复用的排障文档、工具和工程规范。"
      ]
    },
    {
      company: "某网络基础设施公司",
      title: "系统软件工程师",
      period: "2019.07 - 2022.05",
      bullets: [
        "参与高性能网络转发、驱动适配和内核网络栈问题定位，支撑多个客户交付项目。",
        "负责性能压测、瓶颈分析和稳定性修复，沉淀常见问题处理流程。"
      ]
    }
  ],
  projects: [
    {
      name: "AI 求职作战台",
      role: "产品与工程负责人",
      bullets: [
        "设计本地化岗位抓取、JD 分析、AI 简历润色和 PDF 导出的闭环流程。",
        "坚持本地优先和隐私保护，用户 Cookie 与简历内容默认不上传平台服务器。"
      ]
    }
  ],
  education: [
    {
      school: "某某大学",
      major: "计算机相关专业 · 本科",
      period: "2012.09 - 2016.06",
      bullets: ["主修计算机网络、操作系统、数据结构、软件工程和 C/C++ 程序设计。"]
    }
  ]
};

const defaultAiConfig: AiConfig = {
  provider: "openai-compatible",
  baseUrl: "https://api.deepseek.com",
  apiKey: "",
  model: "deepseek-chat",
  temperature: 0.2
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function listValue(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(stringValue).filter(Boolean);
  if (typeof value === "string") {
    return value
      .split(/[,，、|｜\n]/)
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function statusText(value?: boolean): string {
  if (value === undefined) return "未检查";
  return value ? "正常" : "需要处理";
}

function statusTone(value?: boolean): "idle" | "ok" | "warn" {
  if (value === undefined) return "idle";
  return value ? "ok" : "warn";
}

function App() {
  const [activePage, setActivePage] = useState<PageId>("setup");
  const [config, setConfig] = useState<DesktopConfig | null>(null);
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [form, setForm] = useState<SearchForm>(emptySearchForm);
  const [result, setResult] = useState<ScrapeResult | null>(null);
  const [selectedJobIndex, setSelectedJobIndex] = useState(0);
  const [resume, setResume] = useState<ResumeData>(() => loadJson("dreamoffer.resume", defaultResume));
  const [aiConfig, setAiConfig] = useState<AiConfig>(() => loadJson("dreamoffer.aiConfig", defaultAiConfig));
  const [templateId, setTemplateId] = useState<TemplateId>(() => loadJson("dreamoffer.template", "engineer" as TemplateId));
  const [accent, setAccent] = useState<string>(() => loadJson("dreamoffer.accent", templates[0].accent));
  const [matchReport, setMatchReport] = useState<Partial<MatchReport> | null>(null);
  const [interviewPrep, setInterviewPrep] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [applications, setApplications] = useState<ApplicationRecord[]>(() => loadJson("dreamoffer.applications", []));
  const [message, setMessage] = useState("欢迎使用 DreamOffer。先完成环境准备，然后搜索职位。");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getConfig()
      .then((nextConfig) => {
        setConfig(nextConfig);
        setForm((current) => ({
          ...current,
          city: nextConfig.defaultCity,
          cdpPort: nextConfig.defaultCdpPort
        }));
        setMessage("配置已加载。请按第一页指引安装依赖、登录 BOSS、配置 AI。");
      })
      .catch((error: Error) => setMessage(error.message));
  }, []);

  useEffect(() => saveJson("dreamoffer.resume", resume), [resume]);
  useEffect(() => saveJson("dreamoffer.aiConfig", aiConfig), [aiConfig]);
  useEffect(() => saveJson("dreamoffer.template", templateId), [templateId]);
  useEffect(() => saveJson("dreamoffer.accent", accent), [accent]);
  useEffect(() => saveJson("dreamoffer.applications", applications), [applications]);

  const cityNames = useMemo(() => (config?.cities || []).slice(0, 800), [config]);
  const selectedJob = result?.jobs[selectedJobIndex] || null;
  const selectedDetail = selectedJob ? findDetailForJob(selectedJob, result?.details || []) : null;
  const selectedJobPayload = selectedJob ? mergeJobAndDetail(selectedJob, selectedDetail) : null;
  const activeTemplate = templates.find((template) => template.id === templateId) || templates[0];

  async function withBusy(label: string, task: () => Promise<void>) {
    setBusy(true);
    setMessage(label);
    try {
      await task();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleInstallDependencies() {
    await withBusy("正在安装 Python 依赖 requests / websocket-client...", async () => {
      const response = await installDependencies();
      setMessage(`依赖安装完成：${response.requirementsPath}`);
    });
  }

  async function handleHealth(checkLogin: boolean) {
    await withBusy(checkLogin ? "正在检查 BOSS 登录状态..." : "正在检查本机环境...", async () => {
      const nextHealth = await checkHealth(form.cdpPort, checkLogin);
      setHealth(nextHealth);
      setMessage(checkLogin ? "登录状态检查完成。" : "环境检查完成。");
    });
  }

  async function handleStartChrome() {
    await withBusy("正在启动 BOSS 专用 Chrome，请在弹出的浏览器里登录 zhipin.com。", async () => {
      await startChrome(form.cdpPort);
      setMessage("Chrome 已启动。登录完成后回到第一页点击“检查 BOSS 登录”。");
    });
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await withBusy("正在本地抓取 BOSS 岗位和 JD，请不要关闭专用 Chrome。", async () => {
      const maxDetails = form.maxDetails.trim() ? Number(form.maxDetails) : undefined;
      const nextResult = await runScrape({
        keyword: form.keyword,
        city: form.city,
        pages: form.pages,
        cdpPort: form.cdpPort,
        detail: form.detail,
        summary: form.summary,
        maxDetails,
        filters: form.filters
      });
      setResult(nextResult);
      setSelectedJobIndex(0);
      setActivePage("resume");
      setMessage(`抓取完成：${nextResult.total} 个职位。已自动切到“更新简历”页。`);
    });
  }

  async function handleOptimizeResume() {
    if (!selectedJobPayload) {
      setMessage("请先在第二页搜索并选择一个岗位。");
      return;
    }
    await withBusy("AI 正在根据所选 JD 优化简历，严禁虚构经历规则已写入提示词。", async () => {
      const response = await optimizeResume({
        resume,
        job: selectedJobPayload,
        marketSummary: result?.report?.summaryText || "",
        aiConfig
      });
      if (!response.optimized) throw new Error("AI 没有返回 optimized 简历 JSON。");
      applyOptimizedResume(response.optimized);
      setMessage("AI 简历优化完成。请检查内容真实性后再导出 PDF。");
    });
  }

  function applyOptimizedResume(optimized: OptimizedResume) {
    setResume((current) => ({
      ...current,
      profile: { ...current.profile, ...optimized.profile },
      skills: optimized.skills?.length ? optimized.skills : current.skills,
      experiences: normalizeExperiences(optimized.experiences, current.experiences),
      projects: normalizeProjects(optimized.projects, current.projects)
    }));
    setMatchReport(optimized.matchReport || null);
    setInterviewPrep(optimized.interviewPrep || []);
    setWarnings(optimized.warnings || []);
  }

  function upsertApplication(status: ApplicationStatus = "准备投递") {
    if (!selectedJobPayload) {
    setMessage("请先选择一个岗位，再创建投递记录。");
    return null;
    }
    const record = buildApplicationRecord(selectedJobPayload, resume, status);
    setApplications((current) => {
    const index = current.findIndex((item) => item.id === record.id);
    if (index < 0) return [record, ...current];
    return current.map((item, itemIndex) => (
      itemIndex === index
        ? { ...item, ...record, note: item.note, status, updatedAt: new Date().toISOString() }
        : item
    ));
    });
    return record;
  }

  function updateApplication(id: string, patch: Partial<ApplicationRecord>) {
    setApplications((current) =>
    current.map((item) =>
      item.id === id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item
    )
    );
  }

  function removeApplication(id: string) {
    setApplications((current) => current.filter((item) => item.id !== id));
  }

  function openSelectedJob() {
    const record = upsertApplication("已打开BOSS");
    const link = normalizeJobLink(record?.jobLink || stringValue(selectedJobPayload?.job_link));
    if (!link) {
    setMessage("当前岗位没有可打开的 job_link。可以在 BOSS 手动搜索该职位。");
    return;
    }
    window.open(link, "_blank", "noopener,noreferrer");
    setMessage("已打开岗位页面。请在 BOSS 页面手动投递/沟通，DreamOffer 只负责辅助记录。");
  }

  async function copyHrMessage(text?: string) {
    const messageToCopy = text || buildHrMessage(resume, selectedJobPayload);
    if (!messageToCopy) {
    setMessage("请先选择岗位，才能生成沟通话术。");
    return;
    }
    await navigator.clipboard.writeText(messageToCopy);
    upsertApplication("准备投递");
    setMessage("沟通话术已复制。请在 BOSS 聊天窗口手动粘贴发送。");
  }

  function setFilter(key: string, value: string) {
    setForm((current) => ({ ...current, filters: { ...current.filters, [key]: value } }));
  }

  function updateProfile<K extends keyof ResumeData["profile"]>(key: K, value: ResumeData["profile"][K]) {
    setResume((current) => ({ ...current, profile: { ...current.profile, [key]: value } }));
  }

  function updateExperience(index: number, next: ResumeExperience) {
    setResume((current) => ({
      ...current,
      experiences: current.experiences.map((item, itemIndex) => (itemIndex === index ? next : item))
    }));
  }

  function updateSkills(value: string) {
    setResume((current) => ({ ...current, skills: listValue(value) }));
  }

  return (
    <main className="app-frame">
      <aside className="app-nav">
        <div className="nav-brand">
          <div className="brand-logo">D</div>
          <div>
            <strong>DreamOffer</strong>
            <span>本地化 AI 求职作战台</span>
          </div>
        </div>

        <nav className="nav-menu" aria-label="DreamOffer 页面导航">
          {pages.map((page) => (
            <button
              className={activePage === page.id ? "nav-item is-active" : "nav-item"}
              key={page.id}
              onClick={() => setActivePage(page.id)}
              type="button"
            >
              <span className="nav-index">{page.icon}</span>
              <span>
                <strong>{page.title}</strong>
                <small>{page.subtitle}</small>
              </span>
            </button>
          ))}
        </nav>

        <div className="nav-status">
          <span className={busy ? "live-dot is-busy" : "live-dot"} />
          <p>{message}</p>
        </div>
      </aside>

      <section className="app-main">
        {activePage === "setup" && (
          <SetupPage
            aiConfig={aiConfig}
            busy={busy}
            form={form}
            health={health}
            onAiConfigChange={setAiConfig}
            onCheckEnv={() => handleHealth(false)}
            onCheckLogin={() => handleHealth(true)}
            onInstallDependencies={handleInstallDependencies}
            onStartChrome={handleStartChrome}
          />
        )}

        {activePage === "search" && (
          <SearchPage
            busy={busy}
            cityNames={cityNames}
            config={config}
            form={form}
            result={result}
            selectedJobIndex={selectedJobIndex}
            selectedJobPayload={selectedJobPayload}
            setFilter={setFilter}
            setForm={setForm}
            setSelectedJobIndex={setSelectedJobIndex}
            onSearch={handleSearch}
            onGoResume={() => setActivePage("resume")}
          />
        )}

        {activePage === "resume" && (
          <ResumePage
            accent={accent || activeTemplate.accent}
            busy={busy}
            interviewPrep={interviewPrep}
            matchReport={matchReport}
            resume={resume}
            selectedJobPayload={selectedJobPayload}
            selectedJob={selectedJob}
            setAccent={setAccent}
            setResume={setResume}
            setTemplateId={setTemplateId}
            templateId={templateId}
            updateExperience={updateExperience}
            updateProfile={updateProfile}
            updateSkills={updateSkills}
            warnings={warnings}
            onGoSearch={() => setActivePage("search")}
            onOptimize={handleOptimizeResume}
            onGoApply={() => setActivePage("apply")}
          />
        )}

        {activePage === "apply" && (
          <ApplyPage
            applications={applications}
            resume={resume}
            selectedJob={selectedJob}
            selectedJobPayload={selectedJobPayload}
            onCopyMessage={copyHrMessage}
            onOpenJob={openSelectedJob}
            onRemoveApplication={removeApplication}
            onSaveApplication={() => {
              upsertApplication("准备投递");
              setMessage("已保存投递记录。");
            }}
            onUpdateApplication={updateApplication}
            onGoSearch={() => setActivePage("search")}
          />
        )}
      </section>
    </main>
  );
}

function SetupPage({
  aiConfig,
  busy,
  form,
  health,
  onAiConfigChange,
  onCheckEnv,
  onCheckLogin,
  onInstallDependencies,
  onStartChrome
}: {
  aiConfig: AiConfig;
  busy: boolean;
  form: SearchForm;
  health: HealthStatus | null;
  onAiConfigChange: (value: AiConfig) => void;
  onCheckEnv: () => void;
  onCheckLogin: () => void;
  onInstallDependencies: () => void;
  onStartChrome: () => void;
}) {
  return (
    <div className="page-stack">
      <PageHero
        eyebrow="STEP 01"
        title="先把本机环境准备好"
        description="DreamOffer 是本地化工具：BOSS 登录、岗位抓取和简历生成都在你的电脑上完成。普通用户安装包只需要 Chrome、Python 和 AI Key；源码开发才需要 Node/Rust。"
      />

      <section className="setup-grid">
        <RequirementCard title="Google Chrome" status="必须" description="用于打开 BOSS 专用登录窗口，Cookie 只保存在本机专用 Profile。" />
        <RequirementCard title="Python 3.10+" status="必须" description="运行 BOSS/CDP bridge 与 AI 请求逻辑。安装包用户也需要本机 Python。" />
        <RequirementCard title="requests / websocket-client" status="一键安装" description="点击下方“安装 Python 依赖”，会执行 requirements.txt。" />
        <RequirementCard title="AI Key 或 Ollama" status="二选一" description="云模型用 OpenAI-compatible API；隐私优先可用本地 Ollama。" />
        <RequirementCard title="Node.js / Rust" status="开发者需要" description="只有从源码运行 npm run dev / build 时才需要。" />
        <RequirementCard title="BOSS 账号" status="用户自行登录" description="不保存密码，不上传 Cookie，不绕验证码，不自动打招呼。" />
      </section>

      <section className="panel setup-actions">
        <div className="panel-title">
          <span>环境检查</span>
          <h2>按顺序点这几个按钮</h2>
        </div>
        <div className="status-cards">
          <StatusCard title="Python 依赖" value={statusText(health?.dependenciesOk)} tone={statusTone(health?.dependenciesOk)} />
          <StatusCard title="Chrome" value={statusText(health?.chromeExists)} tone={statusTone(health?.chromeExists)} />
          <StatusCard title="CDP 端口" value={`${form.cdpPort} · ${statusText(health?.cdpReady)}`} tone={statusTone(health?.cdpReady)} />
          <StatusCard title="BOSS 登录" value={statusText(health?.loggedIn)} tone={statusTone(health?.loggedIn)} />
        </div>
        <div className="action-row">
          <button disabled={busy} onClick={onInstallDependencies} type="button">1. 安装 Python 依赖</button>
          <button disabled={busy} onClick={onCheckEnv} type="button">2. 检查环境</button>
          <button disabled={busy} onClick={onStartChrome} type="button">3. 启动 BOSS Chrome</button>
          <button className="primary" disabled={busy} onClick={onCheckLogin} type="button">4. 检查 BOSS 登录</button>
        </div>
      </section>

      <section className="panel">
        <div className="panel-title">
          <span>AI Provider</span>
          <h2>配置简历润色模型</h2>
        </div>
        <div className="settings-form">
          <label>
            Provider
            <select
              value={aiConfig.provider}
              onChange={(event) =>
                onAiConfigChange({ ...aiConfig, provider: event.target.value as AiConfig["provider"] })
              }
            >
              <option value="openai-compatible">OpenAI Compatible</option>
              <option value="ollama">Ollama 本地模型</option>
            </select>
          </label>
          <label>
            Base URL
            <input
              value={aiConfig.baseUrl}
              onChange={(event) => onAiConfigChange({ ...aiConfig, baseUrl: event.target.value })}
              placeholder="https://api.deepseek.com 或 http://127.0.0.1:11434"
            />
          </label>
          <label>
            Model
            <input
              value={aiConfig.model}
              onChange={(event) => onAiConfigChange({ ...aiConfig, model: event.target.value })}
              placeholder="deepseek-chat / qwen2.5:7b"
            />
          </label>
          <label>
            API Key
            <input
              type="password"
              value={aiConfig.apiKey}
              onChange={(event) => onAiConfigChange({ ...aiConfig, apiKey: event.target.value })}
              placeholder="Ollama 可留空；云模型请填写 Key"
            />
          </label>
        </div>
      </section>
    </div>
  );
}

function SearchPage({
  busy,
  cityNames,
  config,
  form,
  result,
  selectedJobIndex,
  selectedJobPayload,
  setFilter,
  setForm,
  setSelectedJobIndex,
  onSearch,
  onGoResume
}: {
  busy: boolean;
  cityNames: Array<{ name: string; code: string }>;
  config: DesktopConfig | null;
  form: SearchForm;
  result: ScrapeResult | null;
  selectedJobIndex: number;
  selectedJobPayload: Record<string, unknown> | null;
  setFilter: (key: string, value: string) => void;
  setForm: (value: SearchForm) => void;
  setSelectedJobIndex: (value: number) => void;
  onSearch: (event: FormEvent<HTMLFormElement>) => void;
  onGoResume: () => void;
}) {
  return (
    <div className="page-stack">
      <PageHero
        eyebrow="STEP 02"
        title="搜索职位，抓取典型 JD"
        description="输入关键词、城市和筛选条件。DreamOffer 会复用你本机 BOSS 专用 Chrome 的登录态，本地抓取岗位列表与详情 JD。"
      />

      <section className="search-layout">
        <form className="panel search-form" onSubmit={onSearch}>
          <div className="panel-title">
            <span>BOSS Search</span>
            <h2>岗位搜索条件</h2>
          </div>
          <div className="form-grid">
            <label>
              关键词
              <input value={form.keyword} onChange={(event) => setForm({ ...form, keyword: event.target.value })} />
            </label>
            <label>
              城市
              <input list="city-list" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} />
              <datalist id="city-list">
                {cityNames.map((city) => (
                  <option key={city.code} value={city.name}>{city.code}</option>
                ))}
              </datalist>
            </label>
            <label>
              页数
              <input
                type="number"
                min={1}
                max={config?.maxPages || 10}
                value={form.pages}
                onChange={(event) => setForm({ ...form, pages: Number(event.target.value) })}
              />
            </label>
            <label>
              详情上限
              <input value={form.maxDetails} onChange={(event) => setForm({ ...form, maxDetails: event.target.value })} />
            </label>
            {config && Object.entries(config.filters).slice(0, 4).map(([key, options]) => (
              <label key={key}>
                {filterLabel(key)}
                <select value={form.filters[key] || ""} onChange={(event) => setFilter(key, event.target.value)}>
                  <option value="">不限</option>
                  {Object.entries(options).map(([label, value]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="check-row">
            <label className="checkbox">
              <input type="checkbox" checked={form.detail} onChange={(event) => setForm({ ...form, detail: event.target.checked })} />
              抓取详情 JD
            </label>
            <label className="checkbox">
              <input type="checkbox" checked={form.summary} onChange={(event) => setForm({ ...form, summary: event.target.checked })} />
              生成市场摘要
            </label>
          </div>
          <button className="primary full" disabled={busy} type="submit">开始搜索岗位</button>
        </form>

        <section className="panel result-panel">
          <div className="panel-title">
            <span>Search Results</span>
            <h2>职位列表</h2>
          </div>
          {!result ? (
            <EmptyState title="还没有职位结果" description="完成 BOSS 登录后，填写左侧条件并开始搜索。" />
          ) : (
            <>
              <div className="result-summary">
                <strong>{result.total}</strong>
                <span>个职位 · {result.keyword} · {result.city}</span>
                <button onClick={onGoResume} type="button">去更新简历</button>
              </div>
              <div className="job-list">
                {result.jobs.slice(0, 30).map((job, index) => (
                  <button
                    className={index === selectedJobIndex ? "job-card is-active" : "job-card"}
                    key={`${job.job_id || job.job_link || job.title || "job"}-${index}`}
                    onClick={() => setSelectedJobIndex(index)}
                    type="button"
                  >
                    <strong>{job.title || "未命名职位"}</strong>
                    <span>{job.salary || "-"} · {job.location || "-"}</span>
                    <small>{job.boss_name || job.company || "未知公司"}</small>
                  </button>
                ))}
              </div>
            </>
          )}
        </section>
      </section>

      <section className="panel jd-preview">
        <div className="panel-title">
          <span>JD Preview</span>
          <h2>当前选择的岗位 JD</h2>
        </div>
        <pre>{formatJobDetail(selectedJobPayload)}</pre>
      </section>

      {result?.report && (
        <section className="panel report">
          <div className="panel-title">
            <span>Market Summary</span>
            <h2>岗位市场摘要</h2>
          </div>
          <pre>{result.report.summaryText}</pre>
        </section>
      )}
    </div>
  );
}

function ResumePage({
  accent,
  busy,
  interviewPrep,
  matchReport,
  resume,
  selectedJob,
  selectedJobPayload,
  setAccent,
  setResume,
  setTemplateId,
  templateId,
  updateExperience,
  updateProfile,
  updateSkills,
  warnings,
  onGoSearch,
  onOptimize,
  onGoApply
}: {
  accent: string;
  busy: boolean;
  interviewPrep: string[];
  matchReport: Partial<MatchReport> | null;
  resume: ResumeData;
  selectedJob: JobRecord | null;
  selectedJobPayload: Record<string, unknown> | null;
  setAccent: (value: string) => void;
  setResume: (value: ResumeData) => void;
  setTemplateId: (value: TemplateId) => void;
  templateId: TemplateId;
  updateExperience: (index: number, value: ResumeExperience) => void;
  updateProfile: <K extends keyof ResumeData["profile"]>(key: K, value: ResumeData["profile"][K]) => void;
  updateSkills: (value: string) => void;
  warnings: string[];
  onGoSearch: () => void;
  onOptimize: () => void;
  onGoApply: () => void;
}) {
  return (
    <div className="page-stack">
      <PageHero
        eyebrow="STEP 03"
        title="结合 JD 和模板更新简历"
        description="先选择目标岗位，再让 AI 根据 JD 重写摘要、技能和经历要点。最后选择模板和主题色，检查事实真实性后导出 PDF。"
      />

      <section className="resume-layout">
        <div className="left-column">
          <section className="panel target-jd-card">
            <div className="panel-title">
              <span>Target JD</span>
              <h2>目标岗位</h2>
            </div>
            {selectedJobPayload ? (
              <>
                <h3>{selectedJob?.title || "目标岗位"}</h3>
                <p>{selectedJob?.salary || "-"} · {selectedJob?.location || "-"} · {selectedJob?.boss_name || selectedJob?.company || "未知公司"}</p>
                <pre>{formatJobDetail(selectedJobPayload)}</pre>
                <button className="primary full" disabled={busy} onClick={onOptimize} type="button">
                  根据所选 JD AI 润色
                </button>
                <button className="full" onClick={onGoApply} type="button">
                  去投递沟通页
                </button>
              </>
            ) : (
              <EmptyState title="还没有选择 JD" description="请先到第二页搜索职位并选择目标岗位。">
                <button onClick={onGoSearch} type="button">去搜索职位</button>
              </EmptyState>
            )}
          </section>

          <section className="panel">
            <div className="panel-title">
              <span>Template</span>
              <h2>选择简历模板</h2>
            </div>
            <div className="template-grid">
              {templates.map((template) => (
                <button
                  className={templateId === template.id ? "template-card is-active" : "template-card"}
                  key={template.id}
                  onClick={() => {
                    setTemplateId(template.id);
                    setAccent(template.accent);
                  }}
                  type="button"
                >
                  <strong>{template.name}</strong>
                  <span>{template.description}</span>
                </button>
              ))}
            </div>
            <label className="color-field">
              主题色
              <input type="color" value={accent} onChange={(event) => setAccent(event.target.value)} />
            </label>
          </section>

          <section className="panel resume-editor">
            <div className="panel-title">
              <span>Resume Data</span>
              <h2>简历内容</h2>
            </div>
            <div className="form-grid">
              <label>姓名<input value={resume.profile.name} onChange={(event) => updateProfile("name", event.target.value)} /></label>
              <label>目标岗位<input value={resume.profile.role} onChange={(event) => updateProfile("role", event.target.value)} /></label>
              <label>电话<input value={resume.profile.phone} onChange={(event) => updateProfile("phone", event.target.value)} /></label>
              <label>邮箱<input value={resume.profile.email} onChange={(event) => updateProfile("email", event.target.value)} /></label>
            </div>
            <label>个人简介<textarea value={resume.profile.summary} onChange={(event) => updateProfile("summary", event.target.value)} rows={5} /></label>
            <label>技能关键词<textarea value={resume.skills.join("、")} onChange={(event) => updateSkills(event.target.value)} rows={3} /></label>
            <div className="experience-editor">
              {resume.experiences.map((experience, index) => (
                <details key={`${experience.company}-${index}`} open={index === 0}>
                  <summary>{experience.company} · {experience.title}</summary>
                  <label>公司<input value={experience.company} onChange={(event) => updateExperience(index, { ...experience, company: event.target.value })} /></label>
                  <label>职位<input value={experience.title} onChange={(event) => updateExperience(index, { ...experience, title: event.target.value })} /></label>
                  <label>时间<input value={experience.period} onChange={(event) => updateExperience(index, { ...experience, period: event.target.value })} /></label>
                  <label>
                    经历要点
                    <textarea
                      value={experience.bullets.join("\n")}
                      onChange={(event) => updateExperience(index, { ...experience, bullets: listValue(event.target.value) })}
                      rows={5}
                    />
                  </label>
                </details>
              ))}
            </div>
            <button onClick={() => setResume(defaultResume)} type="button">恢复示例简历</button>
          </section>

          {(matchReport || interviewPrep.length > 0 || warnings.length > 0) && (
            <section className="panel ai-report">
              <div className="panel-title">
                <span>AI Review</span>
                <h2>匹配分析</h2>
              </div>
              {matchReport && (
                <div className="score-card">
                  <strong>{matchReport.score ?? "-"}</strong>
                  <span>匹配度</span>
                </div>
              )}
              <ReportList title="优势" items={matchReport?.strengths || []} />
              <ReportList title="缺口" items={matchReport?.gaps || []} />
              <ReportList title="关键词" items={matchReport?.keywords || []} />
              <ReportList title="面试准备" items={interviewPrep} />
              <ReportList title="风险提示" items={warnings} />
            </section>
          )}
        </div>

        <section className="preview-panel">
          <div className="preview-header">
            <div>
              <span>Live Preview</span>
              <h2>简历预览</h2>
            </div>
            <button className="primary" onClick={() => window.print()} type="button">导出 PDF</button>
          </div>
          <div className="resume-stage">
            <ResumePreview accent={accent} resume={resume} templateId={templateId} />
          </div>
        </section>
      </section>
    </div>
  );
}

function ApplyPage({
  applications,
  resume,
  selectedJob,
  selectedJobPayload,
  onCopyMessage,
  onGoSearch,
  onOpenJob,
  onRemoveApplication,
  onSaveApplication,
  onUpdateApplication
}: {
  applications: ApplicationRecord[];
  resume: ResumeData;
  selectedJob: JobRecord | null;
  selectedJobPayload: Record<string, unknown> | null;
  onCopyMessage: (text?: string) => void;
  onGoSearch: () => void;
  onOpenJob: () => void;
  onRemoveApplication: (id: string) => void;
  onSaveApplication: () => void;
  onUpdateApplication: (id: string, patch: Partial<ApplicationRecord>) => void;
}) {
  const draftMessage = buildHrMessage(resume, selectedJobPayload);

  return (
    <div className="page-stack">
      <PageHero
        eyebrow="STEP 04"
        title="投递简历和 HR 沟通辅助"
        description="这里不做自动批量投递，也不会自动发消息。它会帮你打开岗位页、生成给 HR 的第一句话、复制话术，并在本地记录投递状态。"
      />

      <section className="apply-layout">
        <section className="panel message-compose">
          <div className="panel-title">
            <span>Manual Delivery</span>
            <h2>当前岗位投递卡片</h2>
          </div>
          {selectedJobPayload ? (
            <>
              <div className="apply-job-card">
                <strong>{selectedJob?.title || stringValue(selectedJobPayload.title) || "目标岗位"}</strong>
                <span>{selectedJob?.salary || stringValue(selectedJobPayload.salary) || "-"} · {selectedJob?.location || stringValue(selectedJobPayload.location) || "-"}</span>
                <small>{selectedJob?.boss_name || selectedJob?.company || stringValue(selectedJobPayload.company) || "未知公司"}</small>
              </div>
              <label>
                给 HR 的沟通话术
                <textarea readOnly rows={8} value={draftMessage} />
              </label>
              <div className="action-row">
                <button className="primary" onClick={() => onCopyMessage(draftMessage)} type="button">复制沟通话术</button>
                <button onClick={onOpenJob} type="button">打开 BOSS 岗位页</button>
                <button onClick={onSaveApplication} type="button">保存投递记录</button>
              </div>
              <p className="compliance-note">
                建议流程：打开岗位页 → 手动确认岗位仍在招聘 → 手动投递简历 → 粘贴话术沟通 → 回到这里更新状态。
              </p>
            </>
          ) : (
            <EmptyState title="还没有目标岗位" description="请先搜索职位并选择一个 JD，再进入投递沟通。">
              <button onClick={onGoSearch} type="button">去搜索职位</button>
            </EmptyState>
          )}
        </section>

        <section className="panel pipeline-panel">
          <div className="panel-title">
            <span>Pipeline</span>
            <h2>本地投递跟进</h2>
          </div>
          {applications.length === 0 ? (
            <EmptyState title="还没有投递记录" description="保存投递记录后，你可以在这里维护状态、备注和后续跟进。" />
          ) : (
            <div className="pipeline-list">
              {applications.map((item) => (
                <article className="pipeline-item" key={item.id}>
                  <div className="pipeline-head">
                    <div>
                      <strong>{item.jobTitle}</strong>
                      <span>{item.company} · {item.salary} · {item.location}</span>
                    </div>
                    <select
                      value={item.status}
                      onChange={(event) => onUpdateApplication(item.id, { status: event.target.value as ApplicationStatus })}
                    >
                      {applicationStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
                    </select>
                  </div>
                  <label>
                    沟通话术
                    <textarea
                      rows={4}
                      value={item.message}
                      onChange={(event) => onUpdateApplication(item.id, { message: event.target.value })}
                    />
                  </label>
                  <label>
                    跟进备注
                    <textarea
                      rows={3}
                      value={item.note}
                      onChange={(event) => onUpdateApplication(item.id, { note: event.target.value })}
                      placeholder="例如：已投递，HR 让周五下午电话沟通；下次跟进时间..."
                    />
                  </label>
                  <div className="pipeline-actions">
                    <button onClick={() => onCopyMessage(item.message)} type="button">复制话术</button>
                    {item.jobLink && <button onClick={() => window.open(normalizeJobLink(item.jobLink), "_blank", "noopener,noreferrer")} type="button">打开岗位</button>}
                    <button onClick={() => onRemoveApplication(item.id)} type="button">删除</button>
                    <small>更新：{new Date(item.updatedAt).toLocaleString()}</small>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </section>

      <section className="panel optimize-roadmap">
        <div className="panel-title">
          <span>Next Improvements</span>
          <h2>后续还可以继续优化</h2>
        </div>
        <div className="roadmap-grid">
          <RequirementCard title="岗位匹配看板" status="建议" description="按技能匹配度、薪资、距离、公司规模给岗位排序。" />
          <RequirementCard title="多版本简历库" status="建议" description="针对 C++、AI、客户端、外贸等方向保存多份简历。" />
          <RequirementCard title="面试准备包" status="建议" description="根据 JD 自动生成面试题、项目追问和反问 HR 的问题。" />
          <RequirementCard title="跟进提醒" status="建议" description="本地提醒 24/48/72 小时后是否需要再次沟通。" />
          <RequirementCard title="聊天草稿优化" status="合规" description="只生成草稿并复制，由用户手动发送，避免自动骚扰。" />
          <RequirementCard title="数据导出" status="建议" description="投递记录导出 CSV，方便复盘不同渠道转化率。" />
        </div>
      </section>
    </div>
  );
}

function PageHero({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <header className="page-hero">
      <p>{eyebrow}</p>
      <h1>{title}</h1>
      <span>{description}</span>
    </header>
  );
}

function RequirementCard({ title, status, description }: { title: string; status: string; description: string }) {
  return (
    <article className="requirement-card">
      <div>
        <strong>{title}</strong>
        <span>{description}</span>
      </div>
      <em>{status}</em>
    </article>
  );
}

function StatusCard({ title, value, tone }: { title: string; value: string; tone: "idle" | "ok" | "warn" }) {
  return (
    <article className={`status-card tone-${tone}`}>
      <span>{title}</span>
      <strong>{value}</strong>
    </article>
  );
}

function EmptyState({ title, description, children }: { title: string; description: string; children?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <strong>{title}</strong>
      <p>{description}</p>
      {children}
    </div>
  );
}

function ReportList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="report-list">
      <h4>{title}</h4>
      <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
}

function buildApplicationRecord(job: Record<string, unknown>, resume: ResumeData, status: ApplicationStatus): ApplicationRecord {
  const jobTitle = stringValue(job.title || job.jobName || job.positionName) || "目标岗位";
  const company = stringValue(job.company || job.boss_name || job.brandName) || "未知公司";
  const salary = stringValue(job.salary || job.salaryDesc) || "-";
  const location = stringValue(job.location || job.cityName || job.areaDistrict) || "-";
  const jobLink = stringValue(job.job_link || job.url || job.link);
  const id = stringValue(job.job_id || job.encryptJobId || jobLink || `${company}-${jobTitle}`);

  return {
    id,
    jobTitle,
    company,
    salary,
    location,
    jobLink,
    status,
    message: buildHrMessage(resume, job),
    note: "",
    updatedAt: new Date().toISOString()
  };
}

function buildHrMessage(resume: ResumeData, job: Record<string, unknown> | null): string {
  if (!job) return "";
  const jobTitle = stringValue(job.title || job.jobName || job.positionName) || "这个岗位";
  const company = stringValue(job.company || job.boss_name || job.brandName);
  const skillText = resume.skills.slice(0, 5).join("、");
  const companyPrefix = company && company !== "未知公司" ? `贵司「${company}」` : "贵司";

  return [
    `您好，我对${companyPrefix}的「${jobTitle}」岗位很感兴趣。`,
    `我的求职方向是「${resume.profile.role}」，主要经验包括${resume.profile.summary}`,
    skillText ? `我熟悉 ${skillText}，已根据该岗位 JD 准备了针对版简历。` : "我已根据该岗位 JD 准备了针对版简历。",
    "想了解下岗位目前是否还在招聘，方便的话希望进一步沟通，谢谢！"
  ].join("");
}

function normalizeJobLink(link: string): string {
  const raw = link.trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("//")) return `https:${raw}`;
  if (raw.startsWith("/")) return `https://www.zhipin.com${raw}`;
  return raw;
}

function filterLabel(key: string): string {
  const labels: Record<string, string> = {
    scale: "公司规模",
    stage: "融资阶段",
    salary: "薪资",
    experience: "经验",
    degree: "学历",
    industry: "行业"
  };
  return labels[key] || key;
}

function findDetailForJob(job: JobRecord, details: unknown[]): Record<string, unknown> | null {
  const jobId = stringValue(job.job_id);
  for (const detail of details) {
    if (!isRecord(detail)) continue;
    if (jobId && stringValue(detail.job_id) === jobId) return detail;
    if (job.job_link && stringValue(detail.job_link) === job.job_link) return detail;
  }
  return null;
}

function mergeJobAndDetail(job: JobRecord, detail: Record<string, unknown> | null): Record<string, unknown> {
  return { ...job, ...(detail || {}) };
}

function formatJobDetail(job: Record<string, unknown> | null): string {
  if (!job) return "暂无 JD。";
  const parts = [
    ["公司", job.company || job.boss_name],
    ["薪资", job.salary],
    ["地点", job.location],
    ["标签", listValue(job.tags || job.skills || job.job_labels).join("、")],
    ["JD", job.jd || job.description || job.jobDesc || job.detail]
  ]
    .filter(([, value]) => stringValue(value).trim())
    .map(([label, value]) => `${label}：${stringValue(value)}`);
  return parts.join("\n\n") || JSON.stringify(job, null, 2);
}

function normalizeExperiences(value: unknown, fallback: ResumeExperience[]): ResumeExperience[] {
  if (!Array.isArray(value)) return fallback;
  const normalized = value
    .filter(isRecord)
    .map((item) => ({
      company: stringValue(item.company),
      title: stringValue(item.title),
      period: stringValue(item.period),
      bullets: listValue(item.bullets)
    }))
    .filter((item) => item.company || item.title || item.bullets.length);
  return normalized.length ? normalized : fallback;
}

function normalizeProjects(value: unknown, fallback: ResumeProject[]): ResumeProject[] {
  if (!Array.isArray(value)) return fallback;
  const normalized = value
    .filter(isRecord)
    .map((item) => ({
      name: stringValue(item.name),
      role: stringValue(item.role),
      bullets: listValue(item.bullets)
    }))
    .filter((item) => item.name || item.role || item.bullets.length);
  return normalized.length ? normalized : fallback;
}

function ResumePreview({ resume, templateId, accent }: { resume: ResumeData; templateId: TemplateId; accent: string }) {
  const split = templateId === "split" || templateId === "hr";
  if (split) {
    return (
      <article className="dream-resume split-template" style={{ "--resume-accent": accent } as React.CSSProperties}>
        <aside className="split-sidebar">
          <div className="avatar">DO</div>
          <h1>{resume.profile.name}</h1>
          <p className="role">{resume.profile.role}</p>
          <ResumeSideSection title="个人简介"><p>{resume.profile.summary}</p></ResumeSideSection>
          <ResumeSideSection title="联系方式">
            <dl>
              <div><dt>电话</dt><dd>{resume.profile.phone}</dd></div>
              <div><dt>邮箱</dt><dd>{resume.profile.email}</dd></div>
              <div><dt>状态</dt><dd>可沟通 / 可到岗</dd></div>
            </dl>
          </ResumeSideSection>
          <ResumeSideSection title="核心技能">
            <ul className="tag-list">{resume.skills.map((skill) => <li key={skill}>{skill}</li>)}</ul>
          </ResumeSideSection>
        </aside>
        <section className="split-content"><ResumeMainContent resume={resume} /></section>
      </article>
    );
  }

  return (
    <article className="dream-resume stacked-template" style={{ "--resume-accent": accent } as React.CSSProperties}>
      <header className="stacked-header">
        <div>
          <h1>{resume.profile.name}</h1>
          <p className="role">{resume.profile.role}</p>
          <ul className="contact-inline">
            <li>电话：{resume.profile.phone}</li>
            <li>邮箱：{resume.profile.email}</li>
          </ul>
        </div>
        <div className="avatar">DO</div>
      </header>
      <section className="resume-section">
        <h2 className="resume-section-title">求职概述</h2>
        <p className="compact-note">{resume.profile.summary}</p>
      </section>
      <section className="resume-section">
        <h2 className="resume-section-title">能力关键词</h2>
        <div className="skill-grid">{resume.skills.slice(0, 12).map((skill) => <span key={skill}>{skill}</span>)}</div>
      </section>
      <ResumeMainContent resume={resume} />
    </article>
  );
}

function ResumeSideSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="side-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

function ResumeMainContent({ resume }: { resume: ResumeData }) {
  return (
    <>
      <section className="resume-section">
        <h2 className="resume-section-title">工作经历</h2>
        {resume.experiences.map((experience, index) => (
          <ResumeEntry key={`${experience.company}-${index}`} title={experience.company} subtitle={experience.title} period={experience.period} bullets={experience.bullets} />
        ))}
      </section>
      <section className="resume-section">
        <h2 className="resume-section-title">项目经历</h2>
        {resume.projects.map((project, index) => (
          <ResumeEntry key={`${project.name}-${index}`} title={project.name} subtitle={project.role} bullets={project.bullets} />
        ))}
      </section>
      <section className="resume-section">
        <h2 className="resume-section-title">教育背景</h2>
        {resume.education.map((item, index) => (
          <ResumeEntry key={`${item.school}-${index}`} title={item.school} subtitle={item.major} period={item.period} bullets={item.bullets} />
        ))}
      </section>
    </>
  );
}

function ResumeEntry({ title, subtitle, period, bullets }: { title: string; subtitle: string; period?: string; bullets: string[] }) {
  return (
    <article className="entry">
      <div className="entry-header">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        {period && <time>{period}</time>}
      </div>
      <ul>{bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>
    </article>
  );
}

export default App;
