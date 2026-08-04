#!/usr/bin/env python3
"""JSON bridge used by the Tauri desktop app.

The desktop shell calls this module as a sidecar-like Python process so the
existing scraper remains the single source of truth for BOSS/CDP behavior.
"""

import argparse
import contextlib
import io
import json
import os
import subprocess
import sys
import traceback

try:
    from scripts import boss_cdp_raw as boss
    from scripts import job_summary
    from scripts import ai_resume
except ImportError:
    import boss_cdp_raw as boss
    import job_summary
    import ai_resume


FILTER_KEYS = {"scale", "stage", "salary", "experience", "degree", "industry"}


class DesktopApiError(Exception):
    """Raised for user-fixable desktop API errors."""


def success(data=None, logs=""):
    return {"ok": True, "data": data or {}, "error": None, "logs": logs}


def failure(message, logs=""):
    return {"ok": False, "data": None, "error": str(message), "logs": logs}


def positive_int(value, name, default):
    if value in (None, ""):
        return default
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise DesktopApiError(f"{name} must be an integer") from None
    if number < 1:
        raise DesktopApiError(f"{name} must be >= 1")
    return number


def bool_value(value, default=False):
    if value is None:
        return default
    return bool(value)


def capture_stdout(fn, *args, **kwargs):
    stream = io.StringIO()
    with contextlib.redirect_stdout(stream):
        result = fn(*args, **kwargs)
    return result, stream.getvalue()


def command_config(payload):
    name_to_code, _ = boss.load_local_city_map()
    cities = [
        {"name": name, "code": code}
        for name, code in sorted(name_to_code.items(), key=lambda item: item[0])
    ]
    return success({
        "version": boss.__version__,
        "defaultCdpPort": boss.DEFAULT_CDP_PORT,
        "defaultCity": boss.DEFAULT_CITY_INPUT,
        "maxPages": boss.MAX_PAGES,
        "resultDir": boss.DEFAULT_RESULT_DIR,
        "chromePath": boss.DEFAULT_CHROME_PATH,
        "projectName": "DreamOffer",
        "filters": {
            "scale": boss.SCALE_MAP,
            "stage": boss.STAGE_MAP,
            "salary": boss.SALARY_MAP,
            "experience": boss.EXPERIENCE_MAP,
            "degree": boss.DEGREE_MAP,
            "industry": boss.INDUSTRY_MAP,
        },
        "cities": cities,
    })


def command_install_dependencies(payload):
    requirements_path = os.path.normpath(
        os.path.join(os.path.dirname(__file__), "..", "requirements.txt")
    )
    if not os.path.isfile(requirements_path):
        raise DesktopApiError(f"requirements.txt not found: {requirements_path}")

    process = subprocess.run(
        [sys.executable, "-m", "pip", "install", "-r", requirements_path],
        text=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=False,
    )
    logs = "\n".join(part for part in (process.stdout, process.stderr) if part.strip())
    if process.returncode != 0:
        return failure(f"pip install failed with exit code {process.returncode}", logs)
    return success({"exitCode": process.returncode, "requirementsPath": requirements_path}, logs)


def command_health(payload):
    port = positive_int(payload.get("cdpPort"), "cdpPort", boss.DEFAULT_CDP_PORT)
    logs = io.StringIO()
    with contextlib.redirect_stdout(logs):
        deps_ok = boss.require_runtime_dependencies("requests", "websocket")

    chrome_exists = os.path.exists(boss.DEFAULT_CHROME_PATH)
    cdp_ready = False
    logged_in = False
    if deps_ok:
        cdp_ready = boss.is_cdp_ready(port)
        if cdp_ready and bool_value(payload.get("checkLogin"), default=False):
            with contextlib.redirect_stdout(logs):
                logged_in = boss.check_login_state(port)

    return success({
        "dependenciesOk": deps_ok,
        "chromeExists": chrome_exists,
        "chromePath": boss.DEFAULT_CHROME_PATH,
        "cdpReady": cdp_ready,
        "loggedIn": logged_in,
        "cdpPort": port,
        "resultDir": boss.DEFAULT_RESULT_DIR,
    }, logs.getvalue())


def command_start_chrome(payload):
    port = positive_int(payload.get("cdpPort"), "cdpPort", boss.DEFAULT_CDP_PORT)
    copy_login_state = bool_value(payload.get("copyLoginState"), default=False)
    reset_profile = bool_value(payload.get("resetProfile"), default=False)
    wait_login = bool_value(payload.get("waitLogin"), default=False)
    login_timeout = positive_int(
        payload.get("loginTimeout"),
        "loginTimeout",
        boss.DEFAULT_LOGIN_TIMEOUT,
    )
    code, logs = capture_stdout(
        boss.run_setup_chrome,
        cdp_port=port,
        copy_login_state=copy_login_state,
        reset_profile=reset_profile,
        wait_login=wait_login,
        login_timeout=login_timeout,
    )
    return success({"exitCode": code, "cdpPort": port}, logs) if code == 0 else failure(
        f"Chrome setup failed with exit code {code}",
        logs,
    )


def clean_filters(raw_filters):
    if not isinstance(raw_filters, dict):
        return {}
    return {
        key: str(value)
        for key, value in raw_filters.items()
        if key in FILTER_KEYS and value not in (None, "")
    }


def command_scrape(payload):
    keyword = str(payload.get("keyword") or "").strip()
    if not keyword:
        raise DesktopApiError("keyword is required")

    city = str(payload.get("city") or boss.DEFAULT_CITY_INPUT).strip()
    pages = min(positive_int(payload.get("pages"), "pages", 3), boss.MAX_PAGES)
    cdp_port = positive_int(payload.get("cdpPort"), "cdpPort", boss.DEFAULT_CDP_PORT)
    include_detail = bool_value(payload.get("detail"), default=True)
    include_summary = bool_value(payload.get("summary"), default=True)
    allow_dom_fallback = bool_value(payload.get("allowDomFallback"), default=False)
    fmt = str(payload.get("format") or "json")
    if fmt not in {"json", "csv"}:
        raise DesktopApiError("format must be json or csv")

    max_details = payload.get("maxDetails")
    max_details = positive_int(max_details, "maxDetails", None) if max_details not in (None, "") else None
    filters = clean_filters(payload.get("filters") or {})
    output_path = os.path.expanduser(payload.get("outputPath") or boss.default_output_path("jobs"))
    detail_output_path = os.path.expanduser(
        payload.get("detailOutputPath") or boss.default_output_path("details")
    )

    if not boss.require_runtime_dependencies("requests", "websocket"):
        raise DesktopApiError("missing Python dependencies; install requests and websocket-client")
    if not boss.check_login_state(cdp_port):
        raise DesktopApiError("BOSS login state was not detected; start Chrome and log in first")

    logs = io.StringIO()
    with contextlib.redirect_stdout(logs):
        list_data = boss.scrape_list(
            keyword,
            city,
            pages,
            filters,
            output_path,
            cdp_port=cdp_port,
            fmt=fmt,
            allow_dom_fallback=allow_dom_fallback,
        )
        details = []
        if include_detail and list_data.get("jobs"):
            details = boss.scrape_details(
                list_data,
                max_details=max_details,
                output_path=detail_output_path,
                cdp_port=cdp_port,
                fmt=fmt,
            )

    report = None
    if include_summary:
        summary = job_summary.build_summary(
            list_data.get("jobs", []),
            details or [],
            search_keyword=keyword,
            city=list_data.get("city", city),
        )
        report = {
            "summary": summary,
            "summaryText": job_summary.format_summary(summary),
            "prompt": job_summary.build_prompt(summary),
        }

    return success({
        "keyword": keyword,
        "city": list_data.get("city", city),
        "total": len(list_data.get("jobs", [])),
        "jobs": list_data.get("jobs", []),
        "details": details or [],
        "report": report,
        "outputPath": output_path,
        "detailOutputPath": detail_output_path if include_detail else None,
    }, logs.getvalue())


def command_summarize(payload):
    input_path = payload.get("inputPath")
    if not input_path:
        input_path = job_summary.find_latest_jobs_file()
    if not input_path:
        raise DesktopApiError("no jobs file found; scrape jobs first or provide inputPath")

    detail_path = payload.get("detailPath")
    top = positive_int(payload.get("top"), "top", 10)
    jobs, metadata = job_summary.load_jobs_file(input_path)
    details = job_summary.load_details_for_input(input_path, detail_path)
    summary = job_summary.build_summary(
        jobs,
        details,
        search_keyword=payload.get("keyword") or metadata.get("keyword", ""),
        city=payload.get("city") or metadata.get("city", ""),
        top=top,
    )
    return success({
        "summary": summary,
        "summaryText": job_summary.format_summary(summary),
        "prompt": job_summary.build_prompt(summary),
        "inputPath": input_path,
        "detailPath": detail_path,
    })


def command_optimize_resume(payload):
    result = ai_resume.optimize_resume(payload)
    return success(result)


COMMANDS = {
    "config": command_config,
    "health": command_health,
    "installDependencies": command_install_dependencies,
    "optimizeResume": command_optimize_resume,
    "startChrome": command_start_chrome,
    "scrape": command_scrape,
    "summarize": command_summarize,
}


def load_payload(args):
    if args.payload:
        return json.loads(args.payload)
    raw = sys.stdin.read()
    return json.loads(raw) if raw.strip() else {}


def main(argv=None):
    parser = argparse.ArgumentParser(description="Desktop JSON bridge for Boss Job Analyzer")
    parser.add_argument("command", choices=sorted(COMMANDS))
    parser.add_argument("--payload", help="JSON payload; stdin is used when omitted")
    parser.add_argument("--debug", action="store_true", help="include Python traceback in JSON errors")
    args = parser.parse_args(argv)

    try:
        payload = load_payload(args)
        if not isinstance(payload, dict):
            raise DesktopApiError("payload must be a JSON object")
        response = COMMANDS[args.command](payload)
    except (DesktopApiError, OSError, json.JSONDecodeError, ValueError) as exc:
        response = failure(exc)
        if args.debug:
            response["traceback"] = traceback.format_exc()

    print(json.dumps(response, ensure_ascii=False))
    return 0 if response.get("ok") else 1


if __name__ == "__main__":
    raise SystemExit(main())
