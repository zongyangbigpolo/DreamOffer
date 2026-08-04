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

const templates = [
  { id: "engineer", name: "程序员上下结构", accent: "#155e75" },
  { id: "split", name: "左右分栏通用", accent: "#1f3a5f" },
  { id: "business", name: "外贸/运营暖色", accent: "#b45309" },
  { id: "hr", name: "人事行政稳重", accent: "#7f5539" }
] as const;

type TemplateId = (typeof templates)[number]["id"];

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
  if (Array.isArray(value)) {
    return value.map(stringValue).filter(Boolean);
  }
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

function App() {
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
  const [message, setMessage] = useState("正在加载 DreamOffer 桌面配置...");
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
        setMessage("配置已加载。先安装/检查依赖，再启动 BOSS 专用 Chrome 登录。");
      })
      .catch((error: Error) => setMessage(error.message));
  }, []);

  useEffect(() => saveJson("dreamoffer.resume", resume), [resume]);
  useEffect(() => saveJson("dreamoffer.aiConfig", aiConfig), [aiConfig]);
  useEffect(() => saveJson("dreamoffer.template", templateId), [templateId]);
  useEffect(() => saveJson("dreamoffer.accent", accent), [accent]);

  const cityNames = useMemo(() => (config?.cities || []).slice(0, 800), [config]);
  const selectedJob = result?.jobs[selectedJobIndex] || null;
  const selectedDetail = selectedJob ? findDetailForJob(selectedJob, result?.details || []) : null;
  const selectedJobPayload = selectedJob
    ? mergeJobAndDetail(selectedJob, selectedDetail)
    : null;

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

  function setFilter(key: string, value: string) {
    setForm((current) => ({
      ...current,
      filters: {
        ...current.filters,
        [key]: value
      }
    }));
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
      setMessage("Chrome 已启动。登录完成后点击“检查登录”。");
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
      setMessage(`抓取完成：${nextResult.total} 个职位，结果已保存到 ${nextResult.outputPath}`);
    });
  }

  async function handleOptimizeResume() {
    if (!selectedJobPayload) {
      setMessage("请先选择一个岗位。");
      return;
    }
    await withBusy("AI 正在根据所选 JD 优化简历，严禁虚构经历规则已写入提示词。", async () => {
      const response = await optimizeResume({
        resume,
        job: selectedJobPayload,
        marketSummary: result?.report?.summaryText || "",
        aiConfig
      });
      if (!response.optimized) {
        throw new Error("AI 没有返回 optimized 简历 JSON。");
      }
      applyOptimizedResume(response.optimized);
      setMessage("AI 简历优化完成，已更新预览和编辑区。");
    });
  }

  function applyOptimizedResume(optimized: OptimizedResume) {
    setResume((current) => ({
      ...current,
      profile: {
        ...current.profile,
        ...optimized.profile
      },
      skills: optimized.skills?.length ? optimized.skills : current.skills,
      experiences: normalizeExperiences(optimized.experiences, current.experiences),
      projects: normalizeProjects(optimized.projects, current.projects),
    }));
    setMatchReport(optimized.matchReport || null);
    setInterviewPrep(optimized.interviewPrep || []);
    setWarnings(optimized.warnings || []);
  }

  function updateProfile<K extends keyof ResumeData["profile"]>(key: K, value: ResumeData["profile"][K]) {
    setResume((current) => ({
      ...current,
      profile: {
        ...current.profile,
        [key]: value
      }
    }));
  }

  function updateExperience(index: number, next: ResumeExperience) {
    setResume((current) => ({
      ...current,
      experiences: current.experiences.map((item, itemIndex) => (itemIndex === index ? next : item))
    }));
  }

  function updateSkills(value: string) {
    setResume((current) => ({
      ...current,
      skills: listValue(value)
    }));
  }

  const activeTemplate = templates.find((template) => template.id === templateId) || templates[0];

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <div className="brand-card">
          <div className="brand-mark">D</div>
          <p className="eyebrow">DreamOffer Desktop</p>
          <h1>本地化 AI 求职作战台</h1>
          <p className="muted">
            本机登录 BOSS、本机抓取 JD、用户自配 AI 润色简历。Cookie 不上传，简历默认保存在本机。
          </p>
        </div>

        <section className="card">
          <h2>1. 环境与登录</h2>
          <dl className="status-grid">
            <div><dt>Python 依赖</dt><dd>{statusText(health?.dependenciesOk)}</dd></div>
            <div><dt>Chrome</dt><dd>{statusText(health?.chromeExists)}</dd></div>
            <div><dt>CDP</dt><dd>{statusText(health?.cdpReady)}</dd></div>
            <div><dt>BOSS 登录</dt><dd>{statusText(health?.loggedIn)}</dd></div>
          </dl>
          <div className="button-grid">
            <button disabled={busy} onClick={handleInstallDependencies}>安装依赖</button>
            <button disabled={busy} onClick={() => handleHealth(false)}>检查环境</button>
            <button disabled={busy} onClick={handleStartChrome}>启动 Chrome</button>
            <button disabled={busy} onClick={() => handleHealth(true)}>检查登录</button>
          </div>
          <p className="fine-print">
            请遵守 BOSS 直聘用户协议。DreamOffer 不绕验证码、不上传 Cookie、不做自动批量打招呼。
          </p>
        </section>

        <section className="card">
          <h2>2. AI 模型</h2>
          <label>
            Provider
            <select
              value={aiConfig.provider}
              onChange={(event) =>
                setAiConfig({ ...aiConfig, provider: event.target.value as AiConfig["provider"] })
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
              onChange={(event) => setAiConfig({ ...aiConfig, baseUrl: event.target.value })}
              placeholder="https://api.deepseek.com 或 http://127.0.0.1:11434"
            />
          </label>
          <label>
            Model
            <input
              value={aiConfig.model}
              onChange={(event) => setAiConfig({ ...aiConfig, model: event.target.value })}
              placeholder="deepseek-chat / qwen2.5"
            />
          </label>
          <label>
            API Key
            <input
              type="password"
              value={aiConfig.apiKey}
              onChange={(event) => setAiConfig({ ...aiConfig, apiKey: event.target.value })}
              placeholder="仅保存在本机 localStorage"
            />
          </label>
        </section>
      </aside>

      <section className="content">
        <div className="topbar">
          <div>
            <p className="eyebrow">Workflow</p>
            <h2>岗位搜索 → JD 分析 → AI 简历润色 → PDF 导出</h2>
          </div>
          <span className="pill">{busy ? "运行中" : "本地优先"}</span>
        </div>

        <p className={`message ${busy ? "is-busy" : ""}`}>{message}</p>

        <section className="grid two">
          <form className="card form-grid" onSubmit={handleSearch}>
            <div className="section-heading">
              <p className="eyebrow">BOSS Search</p>
              <h2>3. 搜索典型职位</h2>
            </div>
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
            <label className="checkbox">
              <input
                type="checkbox"
                checked={form.detail}
                onChange={(event) => setForm({ ...form, detail: event.target.checked })}
              />
              抓取详情 JD
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={form.summary}
                onChange={(event) => setForm({ ...form, summary: event.target.checked })}
              />
              生成市场摘要
            </label>
            <button className="primary" disabled={busy} type="submit">开始搜索岗位</button>
          </form>

          <section className="card">
            <div className="section-heading">
              <p className="eyebrow">Selected JD</p>
              <h2>4. 选择目标岗位</h2>
            </div>
            {!result ? (
              <p className="muted">搜索完成后，这里会展示职位列表和 JD。</p>
            ) : (
              <>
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
                <div className="jd-box">
                  <h3>{selectedJob?.title || "目标岗位"}</h3>
                  <p>{selectedJob?.salary || "-"} · {selectedJob?.location || "-"}</p>
                  <pre>{formatJobDetail(selectedJobPayload)}</pre>
                </div>
              </>
            )}
          </section>
        </section>

        {result?.report && (
          <section className="card report">
            <div className="section-heading">
              <p className="eyebrow">Market Summary</p>
              <h2>岗位市场摘要</h2>
            </div>
            <pre>{result.report.summaryText}</pre>
          </section>
        )}

        <section className="grid two resume-workbench">
          <section className="card resume-editor">
            <div className="section-heading">
              <p className="eyebrow">Resume Editor</p>
              <h2>5. 简历资料</h2>
            </div>
            <div className="form-grid">
              <label>
                姓名
                <input value={resume.profile.name} onChange={(event) => updateProfile("name", event.target.value)} />
              </label>
              <label>
                目标岗位
                <input value={resume.profile.role} onChange={(event) => updateProfile("role", event.target.value)} />
              </label>
              <label>
                电话
                <input value={resume.profile.phone} onChange={(event) => updateProfile("phone", event.target.value)} />
              </label>
              <label>
                邮箱
                <input value={resume.profile.email} onChange={(event) => updateProfile("email", event.target.value)} />
              </label>
            </div>
            <label>
              个人简介
              <textarea value={resume.profile.summary} onChange={(event) => updateProfile("summary", event.target.value)} rows={5} />
            </label>
            <label>
              技能关键词
              <textarea value={resume.skills.join("、")} onChange={(event) => updateSkills(event.target.value)} rows={3} />
            </label>

            <div className="experience-editor">
              {resume.experiences.map((experience, index) => (
                <details key={`${experience.company}-${index}`} open={index === 0}>
                  <summary>{experience.company} · {experience.title}</summary>
                  <label>
                    公司
                    <input
                      value={experience.company}
                      onChange={(event) => updateExperience(index, { ...experience, company: event.target.value })}
                    />
                  </label>
                  <label>
                    职位
                    <input
                      value={experience.title}
                      onChange={(event) => updateExperience(index, { ...experience, title: event.target.value })}
                    />
                  </label>
                  <label>
                    时间
                    <input
                      value={experience.period}
                      onChange={(event) => updateExperience(index, { ...experience, period: event.target.value })}
                    />
                  </label>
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

            <div className="button-row">
              <button className="primary" disabled={busy || !selectedJobPayload} onClick={handleOptimizeResume} type="button">
                根据所选 JD AI 润色
              </button>
              <button onClick={() => setResume(defaultResume)} type="button">恢复示例</button>
            </div>

            {(matchReport || interviewPrep.length > 0 || warnings.length > 0) && (
              <section className="ai-report">
                <h3>AI 匹配分析</h3>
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
          </section>

          <section className="preview-panel">
            <div className="preview-toolbar">
              <div>
                <p className="eyebrow">Resume Preview</p>
                <h2>6. 模板预览与导出</h2>
              </div>
              <div className="toolbar-actions">
                <select value={templateId} onChange={(event) => setTemplateId(event.target.value as TemplateId)}>
                  {templates.map((template) => (
                    <option key={template.id} value={template.id}>{template.name}</option>
                  ))}
                </select>
                <input
                  aria-label="主题色"
                  type="color"
                  value={accent}
                  onChange={(event) => setAccent(event.target.value)}
                />
                <button className="primary" onClick={() => window.print()} type="button">导出 PDF</button>
              </div>
            </div>
            <div className="resume-stage">
              <ResumePreview
                accent={accent || activeTemplate.accent}
                resume={resume}
                templateId={templateId}
              />
            </div>
          </section>
        </section>
      </section>
    </main>
  );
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
  return {
    ...job,
    ...(detail || {})
  };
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
  const normalized = value.filter(isRecord).map((item) => ({
    company: stringValue(item.company),
    title: stringValue(item.title),
    period: stringValue(item.period),
    bullets: listValue(item.bullets)
  })).filter((item) => item.company || item.title || item.bullets.length);
  return normalized.length ? normalized : fallback;
}

function normalizeProjects(value: unknown, fallback: ResumeProject[]): ResumeProject[] {
  if (!Array.isArray(value)) return fallback;
  const normalized = value.filter(isRecord).map((item) => ({
    name: stringValue(item.name),
    role: stringValue(item.role),
    bullets: listValue(item.bullets)
  })).filter((item) => item.name || item.role || item.bullets.length);
  return normalized.length ? normalized : fallback;
}

function ReportList({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h4>{title}</h4>
      <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
    </div>
  );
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
        <section className="split-content">
          <ResumeMainContent resume={resume} />
        </section>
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
        <div className="skill-grid">
          {resume.skills.slice(0, 12).map((skill) => <span key={skill}>{skill}</span>)}
        </div>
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
          <ResumeEntry
            key={`${experience.company}-${index}`}
            title={experience.company}
            subtitle={experience.title}
            period={experience.period}
            bullets={experience.bullets}
          />
        ))}
      </section>
      <section className="resume-section">
        <h2 className="resume-section-title">项目经历</h2>
        {resume.projects.map((project, index) => (
          <ResumeEntry
            key={`${project.name}-${index}`}
            title={project.name}
            subtitle={project.role}
            bullets={project.bullets}
          />
        ))}
      </section>
      <section className="resume-section">
        <h2 className="resume-section-title">教育背景</h2>
        {resume.education.map((item, index) => (
          <ResumeEntry
            key={`${item.school}-${index}`}
            title={item.school}
            subtitle={item.major}
            period={item.period}
            bullets={item.bullets}
          />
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
