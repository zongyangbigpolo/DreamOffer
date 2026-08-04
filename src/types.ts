export interface ApiEnvelope<T> {
  ok: boolean;
  data: T | null;
  error: string | null;
  logs: string;
}

export interface CityOption {
  name: string;
  code: string;
}

export interface DesktopConfig {
  version: string;
  projectName: string;
  defaultCdpPort: number;
  defaultCity: string;
  maxPages: number;
  resultDir: string;
  chromePath: string;
  filters: Record<string, Record<string, string>>;
  cities: CityOption[];
}

export interface HealthStatus {
  dependenciesOk: boolean;
  chromeExists: boolean;
  chromePath: string;
  cdpReady: boolean;
  loggedIn: boolean;
  cdpPort: number;
  resultDir: string;
}

export interface JobRecord {
  job_id?: string;
  title?: string;
  boss_name?: string;
  company?: string;
  salary?: string;
  location?: string;
  tags?: string[] | string;
  skills?: string[] | string;
  job_labels?: string[] | string;
  job_link?: string;
  [key: string]: unknown;
}

export interface ScrapeResult {
  keyword: string;
  city: string;
  total: number;
  jobs: JobRecord[];
  details: unknown[];
  report: {
    summaryText: string;
    prompt: string;
  } | null;
  outputPath: string;
  detailOutputPath: string | null;
}

export interface SearchForm {
  keyword: string;
  city: string;
  pages: number;
  cdpPort: number;
  detail: boolean;
  summary: boolean;
  maxDetails: string;
  filters: Record<string, string>;
}

export interface ResumeProfile {
  name: string;
  role: string;
  phone: string;
  email: string;
  summary: string;
}

export interface ResumeExperience {
  company: string;
  title: string;
  period: string;
  bullets: string[];
}

export interface ResumeProject {
  name: string;
  role: string;
  bullets: string[];
}

export interface ResumeEducation {
  school: string;
  major: string;
  period: string;
  bullets: string[];
}

export interface ResumeData {
  profile: ResumeProfile;
  skills: string[];
  experiences: ResumeExperience[];
  projects: ResumeProject[];
  education: ResumeEducation[];
}

export interface AiConfig {
  provider: "openai-compatible" | "ollama";
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
}

export interface MatchReport {
  score: number | string;
  strengths: string[];
  gaps: string[];
  keywords: string[];
}

export interface OptimizedResume {
  profile?: Partial<ResumeProfile>;
  skills?: string[];
  experiences?: ResumeExperience[];
  projects?: ResumeProject[];
  matchReport?: Partial<MatchReport>;
  interviewPrep?: string[];
  warnings?: string[];
}

export interface OptimizeResult {
  provider: string;
  optimized?: OptimizedResume;
  prompt?: string;
  raw?: string;
}
