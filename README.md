# JobHunt - Autonomous CV Reader & Multi-Board Applier

## About Project

JobHunt is an end-to-end job discovery and application automation suite built in Python and Streamlit (`app.py`), paired with a local Playwright browser worker (`auto_applier.py`).

Users sign in through a SQLite-backed authentication portal, upload their PDF or TXT CV (`pypdf`), scan live job boards (Remotive, Arbeitnow, official Greenhouse company career APIs, plus LinkedIn, Naukri, Indeed, and Wellfound connectors), rank eligible roles via TF-IDF cosine similarity, generate tailored cover letters, and queue or export applications in `jobhunt_apps.db`.

## Key Features

- **Login & Registration:** SQLite-backed user authentication (`users` table with SHA-256 password hashing).
- **CV Parser & TF-IDF Ranker:** Extracts PDF/TXT CV text and scores job openings by eligibility match percentage.
- **Multi-Board Connectors:** Live Remotive, Arbeitnow, and Greenhouse career APIs plus LinkedIn/Naukri/Indeed/Wellfound search links.
- **auto_applier.py:** Local Playwright runner that opens queued application URLs, pre-fills standard ATS fields, and pauses cleanly for user login, 2FA, or CAPTCHA.

## Potential Applications

- Automated job-board aggregation, eligibility filtering, and cover-letter drafting.
- Personal application tracking and CSV reporting.

## Learning Objectives

- Combine PDF text extraction, TF-IDF similarity scoring, and SQLite persistence in Streamlit.
- Orchestrate browser-assisted form filling safely with Playwright.

## Project Characteristics

- **Storage:** SQLite (`jobhunt_apps.db`) with `users` and `applications` tables
- **Interface:** Streamlit (`app.py`) + Playwright (`auto_applier.py`)
- **Domain:** Career Automation, NLP, and Web Workflows

This project is complete locally and ready for Streamlit Community Cloud deployment.

## Live App

- Live Demo: https://anand0295.github.io/jobhunt/
- Streamlit App: https://jobhunt-24mbkhntm2fuw8cubzdqss.streamlit.app/
