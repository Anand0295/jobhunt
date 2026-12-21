"""JobHunt - Login Portal, CV Reader, Multi-Board Job Finder & Auto-Apply Queue."""

from __future__ import annotations

import hashlib
import re
import sqlite3
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
import requests
import streamlit as st
from pypdf import PdfReader
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

st.set_page_config(page_title="JobHunt | Autonomous CV-to-Apply", layout="wide")

DB_PATH = Path(__file__).resolve().parent / "jobhunt_apps.db"

FALLBACK_JOBS = [
    {"title": "Machine Learning Engineer", "company": "FinTech Labs", "source": "Remotive", "location": "Remote", "url": "https://remotive.com", "tags": "python scikit-learn xgboost sql streamlit docker"},
    {"title": "Data Scientist", "company": "CloudScale AI", "source": "Arbeitnow", "location": "Remote", "url": "https://www.arbeitnow.com", "tags": "python pandas numpy nlp pytorch sql"},
    {"title": "Python Backend Developer", "company": "CoreSystems", "source": "Company Career", "location": "Bengaluru / Remote", "url": "https://boards.greenhouse.io", "tags": "python fastapi postgresql docker redis"},
]


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS users (
            email TEXT PRIMARY KEY,
            full_name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            created_utc TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS applications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_email TEXT NOT NULL,
            title TEXT NOT NULL,
            company TEXT NOT NULL,
            source TEXT NOT NULL,
            match_pct REAL NOT NULL,
            apply_url TEXT NOT NULL,
            cover_letter TEXT NOT NULL,
            status TEXT NOT NULL,
            applied_utc TEXT NOT NULL
        )
        """
    )
    demo_hash = hashlib.sha256(b"jobhunt123").hexdigest()
    conn.execute(
        "INSERT OR IGNORE INTO users (email, full_name, password_hash, created_utc) VALUES (?, ?, ?, ?)",
        ("anand@example.com", "Anand", demo_hash, datetime.now(timezone.utc).isoformat()),
    )
    conn.commit()
    return conn


def extract_cv_text(uploaded) -> str:
    if uploaded.name.lower().endswith(".pdf"):
        reader = PdfReader(uploaded)
        return "\n".join(p.extract_text() or "" for p in reader.pages)
    return uploaded.read().decode("utf-8", errors="ignore")


@st.cache_data(ttl=1800)
def fetch_multi_board_jobs(query: str, gh_company: str) -> list[dict]:
    jobs = []
    # 1. Remotive live API
    try:
        r1 = requests.get("https://remotive.com/api/remote-jobs", params={"search": query, "limit": 15}, timeout=8)
        if r1.status_code == 200:
            for j in r1.json().get("jobs", []):
                jobs.append({
                    "title": j.get("title", ""),
                    "company": j.get("company_name", ""),
                    "source": "Remotive",
                    "location": j.get("candidate_required_location", "Remote"),
                    "url": j.get("url", ""),
                    "tags": " ".join(j.get("tags", [])) + " " + re.sub(r"<[^>]+>", " ", j.get("description", ""))[:400],
                })
    except Exception:
        pass

    # 2. Arbeitnow live API
    try:
        r2 = requests.get("https://www.arbeitnow.com/api/job-board-api", timeout=8)
        if r2.status_code == 200:
            for j in r2.json().get("data", [])[:15]:
                if query.lower() in (j.get("title", "") + " " + " ".join(j.get("tags", []))).lower():
                    jobs.append({
                        "title": j.get("title", ""),
                        "company": j.get("company_name", ""),
                        "source": "Arbeitnow",
                        "location": j.get("location", "Remote"),
                        "url": j.get("url", ""),
                        "tags": " ".join(j.get("tags", [])) + " " + re.sub(r"<[^>]+>", " ", j.get("description", ""))[:400],
                    })
    except Exception:
        pass

    # 3. Official Company Career Board (Greenhouse public JSON API)
    if gh_company.strip():
        try:
            r3 = requests.get(f"https://boards-api.greenhouse.io/v1/boards/{gh_company.strip().lower()}/jobs", timeout=8)
            if r3.status_code == 200:
                for j in r3.json().get("jobs", [])[:15]:
                    if query.lower() in j.get("title", "").lower():
                        jobs.append({
                            "title": j.get("title", ""),
                            "company": gh_company.strip().title(),
                            "source": "Company Career (Greenhouse)",
                            "location": j.get("location", {}).get("name", "Official Site"),
                            "url": j.get("absolute_url", ""),
                            "tags": j.get("title", ""),
                        })
        except Exception:
            pass

    return jobs if jobs else FALLBACK_JOBS


def build_board_search_links(query: str, location: str) -> dict[str, str]:
    q = urllib.parse.quote_plus(query)
    loc = urllib.parse.quote_plus(location)
    return {
        "LinkedIn": f"https://www.linkedin.com/jobs/search/?keywords={q}&location={loc}",
        "Naukri": f"https://www.naukri.com/{query.lower().replace(' ', '-')}-jobs",
        "Indeed": f"https://www.indeed.com/jobs?q={q}&l={loc}",
        "Wellfound": f"https://wellfound.com/role/{query.lower().replace(' ', '-')}",
    }


def draft_cover_letter(cv_text: str, role: str, company: str, candidate_name: str) -> str:
    skills = re.findall(r"\b(python|sql|pandas|numpy|scikit-learn|pytorch|tensorflow|fastapi|streamlit|docker|aws|gcp)\b", cv_text.lower())
    top_skills = ", ".join(sorted(set(skills))[:6]) or "Python, ML, and backend engineering"
    return (
        f"Dear {company} Hiring Team,\n\n"
        f"I am applying for the {role} role. My experience in {top_skills} aligns closely with your requirements. "
        "I build and ship production AI and software systems end-to-end.\n\n"
        f"Best regards,\n{candidate_name}"
    )


conn = get_conn()

if "jobhunt_user" not in st.session_state:
    st.session_state.jobhunt_user = None

with st.sidebar:
    st.header("JobHunt AI")
    if st.session_state.jobhunt_user:
        u = st.session_state.jobhunt_user
        st.success(f"Signed in: {u['name']}")
        st.caption(u["email"])
        if st.button("Sign Out", use_container_width=True):
            st.session_state.jobhunt_user = None
            st.rerun()
    else:
        st.info("Sign in or register to manage your CV and job applications.")
        st.caption("Demo login: anand@example.com / jobhunt123")

st.title("JobHunt - Autonomous CV Reader & Multi-Board Applier")

if not st.session_state.jobhunt_user:
    col_l, col_s = st.columns(2)
    with col_l:
        with st.container(border=True):
            st.subheader("Sign In")
            l_email = st.text_input("Email", value="anand@example.com")
            l_pass = st.text_input("Password", type="password", value="jobhunt123")
            if st.button("Login", type="primary", use_container_width=True):
                row = conn.execute("SELECT full_name, password_hash FROM users WHERE email = ?", (l_email.strip().lower(),)).fetchone()
                if row and row[1] == hashlib.sha256(l_pass.encode()).hexdigest():
                    st.session_state.jobhunt_user = {"email": l_email.strip().lower(), "name": row[0]}
                    st.rerun()
                else:
                    st.error("Invalid email or password.")

    with col_s:
        with st.container(border=True):
            st.subheader("Create Account")
            s_name = st.text_input("Full Name")
            s_email = st.text_input("Email Address")
            s_pass = st.text_input("Password", type="password")
            if st.button("Register", use_container_width=True):
                if not s_name or not s_email or len(s_pass) < 6:
                    st.error("Enter name, valid email, and password (6+ chars).")
                else:
                    conn.execute(
                        "INSERT OR REPLACE INTO users (email, full_name, password_hash, created_utc) VALUES (?, ?, ?, ?)",
                        (s_email.strip().lower(), s_name.strip(), hashlib.sha256(s_pass.encode()).hexdigest(), datetime.now(timezone.utc).isoformat()),
                    )
                    conn.commit()
                    st.success("Account registered. Sign in on the left.")
else:
    user = st.session_state.jobhunt_user
    with st.container(border=True):
        st.subheader("1. CV & Target Preferences")
        c1, c2, c3 = st.columns(3)
        search_kw = c1.text_input("Target Role Keyword", value="python")
        location = c2.text_input("Preferred Location", value="India")
        gh_board = c3.text_input("Official Company Career Slug (Greenhouse)", value="stripe")

        up_cv = st.file_uploader("Upload CV (PDF or TXT)", type=["pdf", "txt"])
        default_cv = (
            "Machine Learning & Python Engineer skilled in Python, pandas, numpy, scikit-learn, "
            "XGBoost, PyTorch, FastAPI, Streamlit, SQL, and Docker."
        )
        if up_cv is not None:
            default_cv = extract_cv_text(up_cv)
        cv_text = st.text_area("Extracted CV Content", value=default_cv, height=120)
        min_match = st.slider("Minimum Eligibility Match (%)", 0, 80, 10)

        if st.button("Scan Live Boards & Rank Eligible Jobs", type="primary"):
            raw_jobs = fetch_multi_board_jobs(search_kw, gh_board)
            corpus = [cv_text] + [f"{j['title']} {j['tags']}" for j in raw_jobs]
            sims = cosine_similarity(TfidfVectorizer(stop_words="english").fit_transform(corpus)[0:1], TfidfVectorizer(stop_words="english").fit_transform(corpus)[1:]).flatten()

            ranked = []
            for j, s in zip(raw_jobs, sims):
                pct = round(float(s) * 100.0, 1)
                if pct >= min_match or len(ranked) < 5:
                    ranked.append({
                        "title": j["title"],
                        "company": j["company"],
                        "source": j["source"],
                        "location": j["location"],
                        "match_pct": pct,
                        "url": j["url"],
                        "cover_letter": draft_cover_letter(cv_text, j["title"], j["company"], user["name"]),
                    })
            ranked.sort(key=lambda x: x["match_pct"], reverse=True)
            st.session_state.matched_jobs = ranked

    with st.container(border=True):
        st.subheader("Direct Portal Connectors (LinkedIn, Naukri, Indeed, Wellfound)")
        links = build_board_search_links(search_kw, location)
        cols = st.columns(len(links))
        for col, (bname, burl) in zip(cols, links.items()):
            col.markdown(f"[{bname} Search]({burl})")

    if "matched_jobs" in st.session_state and st.session_state.matched_jobs:
        st.subheader("2. Eligible Jobs & Auto-Apply Queue")
        if st.button("Queue All Eligible Jobs"):
            ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
            for job in st.session_state.matched_jobs:
                if job["match_pct"] >= min_match:
                    conn.execute(
                        "INSERT INTO applications (user_email, title, company, source, match_pct, apply_url, cover_letter, status, applied_utc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                        (user["email"], job["title"], job["company"], job["source"], job["match_pct"], job["url"], job["cover_letter"], "Queued for Auto-Apply", ts),
                    )
            conn.commit()
            st.success("Queued eligible jobs to SQLite tracker.")

        for idx, job in enumerate(st.session_state.matched_jobs[:10]):
            with st.container(border=True):
                c1, c2, c3 = st.columns([2.4, 0.8, 1.0])
                c1.markdown(f"**{job['title']}** at {job['company']} | `{job['source']}` ({job['location']})")
                c2.metric("Match", f"{job['match_pct']}%")
                if c3.button("Queue Apply", key=f"q_{idx}", use_container_width=True):
                    ts = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
                    conn.execute(
                        "INSERT INTO applications (user_email, title, company, source, match_pct, apply_url, cover_letter, status, applied_utc) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                        (user["email"], job["title"], job["company"], job["source"], job["match_pct"], job["url"], job["cover_letter"], "Queued for Auto-Apply", ts),
                    )
                    conn.commit()
                    st.rerun()

    app_rows = conn.execute(
        "SELECT title, company, source, match_pct, apply_url, status, applied_utc FROM applications WHERE user_email = ? ORDER BY id DESC",
        (user["email"],),
    ).fetchall()
    if app_rows:
        with st.container(border=True):
            st.subheader("3. Application Tracker & Local Playwright Runner")
            df_apps = pd.DataFrame(app_rows, columns=["Role", "Company", "Source", "Match (%)", "Apply URL", "Status", "Queued (UTC)"])
            st.dataframe(df_apps, use_container_width=True, hide_index=True)
            st.download_button(
                "Export Queue (CSV)",
                data=df_apps.to_csv(index=False).encode("utf-8"),
                file_name="jobhunt_queue.csv",
                mime="text/csv",
            )
