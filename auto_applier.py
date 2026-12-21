"""Real Playwright Auto-Applier for JobHunt.

Consumes `auto_apply_queue.json` exported from the JobHunt web UI (or SQLite
`jobhunt_apps.db`), writes each job's tailored CV to disk, opens the official
job listing URL in Chromium, pre-fills standard ATS fields (name, email, cover
letter, and tailored CV upload), and pauses cleanly if a portal requires login,
2FA, or CAPTCHA verification.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "jobhunt_apps.db"
TAILORED_DIR = Path(__file__).resolve().parent / "tailored_cvs"


def load_queue(queue_json: Path | None, user_email: str) -> list[dict]:
    if queue_json and queue_json.exists():
        data = json.loads(queue_json.read_text(encoding="utf-8"))
        return [
            {
                "id": item.get("id", idx),
                "title": item["title"],
                "company": item["company"],
                "url": item["url"],
                "tailoredCv": item.get("tailoredCv", ""),
                "coverLetter": item.get("coverLetter", ""),
            }
            for idx, item in enumerate(data)
        ]

    if DB_PATH.exists():
        conn = sqlite3.connect(DB_PATH)
        rows = conn.execute(
            "SELECT id, title, company, apply_url, cover_letter FROM applications WHERE user_email = ? AND status = 'Queued for Auto-Apply'",
            (user_email,),
        ).fetchall()
        return [
            {"id": r[0], "title": r[1], "company": r[2], "url": r[3], "tailoredCv": "", "coverLetter": r[4]}
            for r in rows
        ]
    return []


def run_local_applier(user_email: str, full_name: str, queue_json: Path | None = None, fallback_cv: Path | None = None) -> None:
    from playwright.sync_api import sync_playwright

    items = load_queue(queue_json, user_email)
    if not items:
        print("No queued applications found. Export auto_apply_queue.json from JobHunt Web first.")
        return

    TAILORED_DIR.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=False)
        page = browser.new_page()
        for item in items:
            print(f"\nOpening {item['title']} at {item['company']}: {item['url']}")
            cv_file = fallback_cv
            if item["tailoredCv"]:
                safe_name = f"{item['company']}_{item['title'][:24]}_CV.txt".replace(" ", "_").replace("/", "-")
                cv_file = TAILORED_DIR / safe_name
                cv_file.write_text(item["tailoredCv"], encoding="utf-8")

            page.goto(item["url"], timeout=35000)

            for sel, val in [
                ("input[name*='name']", full_name),
                ("input[id*='first_name']", full_name.split()[0]),
                ("input[type='email']", user_email),
                ("textarea", item["coverLetter"]),
            ]:
                try:
                    if val and page.locator(sel).count() > 0:
                        page.locator(sel).first.fill(val)
                except Exception:
                    pass

            if cv_file and cv_file.exists():
                try:
                    if page.locator("input[type='file']").count() > 0:
                        page.locator("input[type='file']").first.set_input_files(str(cv_file))
                except Exception:
                    pass

            input(f"Review/submit {item['title']} in browser (complete any login/CAPTCHA), then press Enter for next...")
        browser.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="JobHunt Playwright Auto-Applier")
    parser.add_argument("--email", default="anand@example.com")
    parser.add_argument("--name", default="Anand")
    parser.add_argument("--queue", type=Path, default=Path("auto_apply_queue.json"))
    parser.add_argument("--cv", type=Path, default=None)
    args = parser.parse_args()
    run_local_applier(args.email, args.name, args.queue, args.cv)
