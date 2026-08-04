import { invoke } from "@tauri-apps/api/core";
import type {
  AiConfig,
  ApiEnvelope,
  DesktopConfig,
  HealthStatus,
  OptimizeResult,
  ResumeData,
  ScrapeResult
} from "./types";

async function callDesktopApi<T>(command: string, payload: Record<string, unknown> = {}): Promise<T> {
  const response = await invoke<ApiEnvelope<T>>("run_desktop_api", { command, payload });
  if (!response.ok || response.data === null) {
    throw new Error(response.error || "Desktop API request failed");
  }
  return response.data;
}

export function getConfig(): Promise<DesktopConfig> {
  return callDesktopApi<DesktopConfig>("config");
}

export function installDependencies(): Promise<{ exitCode: number; requirementsPath: string }> {
  return callDesktopApi("installDependencies");
}

export function checkHealth(cdpPort: number, checkLogin: boolean): Promise<HealthStatus> {
  return callDesktopApi<HealthStatus>("health", { cdpPort, checkLogin });
}

export function startChrome(cdpPort: number): Promise<{ exitCode: number; cdpPort: number }> {
  return callDesktopApi("startChrome", { cdpPort, waitLogin: false });
}

export function runScrape(payload: Record<string, unknown>): Promise<ScrapeResult> {
  return callDesktopApi<ScrapeResult>("scrape", payload);
}

export function optimizeResume(payload: {
  resume: ResumeData;
  job: Record<string, unknown>;
  marketSummary: string;
  aiConfig: AiConfig;
  dryRun?: boolean;
}): Promise<OptimizeResult> {
  return callDesktopApi<OptimizeResult>("optimizeResume", payload);
}
