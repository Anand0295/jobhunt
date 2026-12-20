"""JobHunt - Autonomous Job Discovery & Resume Matcher (Streamlit)."""

from __future__ import annotations

import re

import pandas as pd
import streamlit as st

st.set_page_config(page_title="JobHunt AI Agent", layout="wide")

SAMPLE_JOBS = [
    {"Role": "Machine Learning Engineer", "Company": "FinTech Labs", "Location": "Bengaluru", "Skills": "python scikit-learn xgboost sql streamlit docker"},
    {"Role": "Data Scientist", "Company": "CloudScale AI", "Location": "Remote", "Skills": "python pandas numpy nlp pytorch sql"},
    {"Role": "Python Backend Developer", "Company": "CoreSystems", "Location": "Hyderabad", "Skills": "python fastapi postgresql docker redis"},
    {"Role": "AI Research Engineer", "Company": "AeroDefense", "Location": "New Delhi", "Skills": "python pytorch computer-vision opencv"},
]

with st.sidebar:
    st.header("JobHunt AI")
    st.write("Rank job openings against your skill profile and tailor resume keywords.")

st.title("JobHunt - AI Job Matcher & Ranker")

with st.container(border=True):
    skills_input = st.text_input(
        "Your Skills (space or comma separated)",
        value="python, pandas, numpy, scikit-learn, xgboost, streamlit, sql",
    )
    user_skills = set(re.findall(r"[a-z0-9+#-]+", skills_input.lower()))

    if st.button("Rank Matching Roles", type="primary"):
        rows = []
        for job in SAMPLE_JOBS:
            req = set(job["Skills"].split())
            matched = sorted(user_skills & req)
            missing = sorted(req - user_skills)
            score = round((len(matched) / max(1, len(req))) * 100.0, 1)
            rows.append({
                "Role": job["Role"],
                "Company": job["Company"],
                "Location": job["Location"],
                "Match (%)": score,
                "Matched Skills": ", ".join(matched),
                "Missing Skills": ", ".join(missing) or "None",
            })
        df_rank = pd.DataFrame(rows).sort_values("Match (%)", ascending=False).reset_index(drop=True)
        st.dataframe(df_rank, use_container_width=True, hide_index=True)
