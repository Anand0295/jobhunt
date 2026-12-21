import React, { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark,
  Briefcase,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Home,
  LogOut,
  MapPin,
  Search,
  Send,
  Sparkles,
  Upload,
  User,
  Wand2,
  X,
} from "lucide-react";

type TabId = "discover" | "saved" | "cv" | "profile";

interface JobItem {
  id: string;
  title: string;
  company: string;
  location: string;
  salary: string;
  type: string;
  source: string;
  category: string;
  url: string;
  tags: string[];
  description: string;
}

interface AppliedEntry {
  id: string;
  title: string;
  company: string;
  match: number;
  url: string;
  tailoredCv: string;
  coverLetter: string;
  date: string;
}

const CATEGORIES = ["All", "AI / ML", "Engineering", "Design", "Product", "Remote"];

function extractSkills(text: string): string[] {
  const matches = text
    .toLowerCase()
    .match(/\b(python|react|typescript|javascript|pandas|numpy|scikit-learn|xgboost|pytorch|tensorflow|fastapi|streamlit|sql|docker|aws|gcp|figma|tailwind|node|go|rust|kubernetes)\b/g);
  return Array.from(new Set(matches ?? []));
}

function computeMatchPct(job: JobItem, cvSkills: string[]): number {
  if (cvSkills.length === 0) return 55;
  const hay = `${job.title} ${job.tags.join(" ")} ${job.description}`.toLowerCase();
  const hits = cvSkills.filter((s) => hay.includes(s)).length;
  return Math.min(98, Math.max(30, Math.round(34 + (hits / Math.max(3, cvSkills.length)) * 64)));
}

function tailorCvForJob(baseCv: string, job: JobItem, cvSkills: string[], candidateName: string): string {
  const jobSkills = extractSkills(`${job.title} ${job.tags.join(" ")} ${job.description}`);
  const aligned = jobSkills.filter((s) => cvSkills.includes(s));
  const targetKeywords = jobSkills.filter((s) => !cvSkills.includes(s));
  return [
    `${candidateName.toUpperCase()} — TARGET ROLE: ${job.title.toUpperCase()} (${job.company})`,
    `================================================================`,
    `TAILORED SUMMARY:`,
    `Results-driven engineer targeting ${job.title} at ${job.company}. Proven experience with ${
      (aligned.length ? aligned : cvSkills).slice(0, 6).join(", ")
    }, delivering production-grade software and ML systems.`,
    ``,
    `ROLE-ALIGNED KEYWORDS & FOCUS AREAS:`,
    `Core Matched Stack: ${aligned.join(", ") || cvSkills.slice(0, 5).join(", ")}`,
    targetKeywords.length ? `Highlighted Domain Alignment: ${targetKeywords.slice(0, 5).join(", ")}` : "",
    ``,
    `ORIGINAL EXPERIENCE & BACKGROUND:`,
    baseCv.trim(),
  ]
    .filter(Boolean)
    .join("\n");
}

function draftCoverLetter(job: JobItem, cvSkills: string[], candidateName: string): string {
  return (
    `Dear ${job.company} Hiring Team,\n\n` +
    `I am excited to apply for the ${job.title} position (${job.url}). My background in ` +
    `${cvSkills.slice(0, 6).join(", ") || "Python, TypeScript, and ML systems"} aligns directly with your team's goals.\n\n` +
    `Best regards,\n${candidateName}`
  );
}

export function App() {
  const [user, setUser] = useState<{ name: string; email: string } | null>(() => {
    const saved = localStorage.getItem("jobhunt_user");
    return saved ? JSON.parse(saved) : { name: "Anand", email: "anand@example.com" };
  });
  const [authEmail, setAuthEmail] = useState("anand@example.com");
  const [authPass, setAuthPass] = useState("jobhunt123");
  const [authName, setAuthName] = useState("Anand");

  const [tab, setTab] = useState<TabId>("discover");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [minAutoMatch, setMinAutoMatch] = useState(40);
  const [jobs, setJobs] = useState<JobItem[]>([]);
  const [loading, setLoading] = useState(false);

  const [cvText, setCvText] = useState(
    "Machine Learning & Full-Stack Engineer experienced in Python, React, TypeScript, pandas, scikit-learn, XGBoost, PyTorch, FastAPI, Streamlit, SQL, and Docker."
  );
  const [selectedJob, setSelectedJob] = useState<JobItem | null>(null);
  const [drawerMode, setDrawerMode] = useState<"overview" | "cv">("overview");
  const [autoBanner, setAutoBanner] = useState<string | null>(null);

  const [savedIds, setSavedIds] = useState<string[]>(() => {
    const s = localStorage.getItem("jobhunt_saved");
    return s ? JSON.parse(s) : [];
  });
  const [appliedList, setAppliedList] = useState<AppliedEntry[]>(() => {
    const a = localStorage.getItem("jobhunt_applied");
    return a ? JSON.parse(a) : [];
  });

  const cvSkills = useMemo(() => extractSkills(cvText), [cvText]);

  const fetchLiveJobs = async (query: string) => {
    setLoading(true);
    const collected: JobItem[] = [];

    // 1. Official Greenhouse Company Career Boards (Stripe + Figma)
    for (const slug of ["stripe", "figma"]) {
      try {
        const ghRes = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`);
        if (ghRes.ok) {
          const ghData = await ghRes.json();
          for (const j of (ghData.jobs ?? []).slice(0, 8)) {
            collected.push({
              id: `gh-${slug}-${j.id}`,
              title: j.title,
              company: slug.charAt(0).toUpperCase() + slug.slice(1),
              location: j.location?.name || "Global",
              salary: "Official Career Band",
              type: "Full-Time",
              source: `${slug.charAt(0).toUpperCase() + slug.slice(1)} Careers`,
              category: /ai|ml|data|machine/i.test(j.title) ? "AI / ML" : /design|ui|ux/i.test(j.title) ? "Design" : /product/i.test(j.title) ? "Product" : "Engineering",
              url: j.absolute_url,
              tags: extractSkills(j.title),
              description: `Official ${slug.toUpperCase()} career listing: ${j.title} (${j.location?.name || "Global"}).`,
            });
          }
        }
      } catch {
        // ignore network hiccup on individual board
      }
    }

    // 2. Remotive live listings
    try {
      const res = await fetch(`https://remotive.com/api/remote-jobs?search=${encodeURIComponent(query)}&limit=15`);
      if (res.ok) {
        const data = await res.json();
        for (const j of data.jobs ?? []) {
          collected.push({
            id: `rem-${j.id}`,
            title: j.title,
            company: j.company_name,
            location: j.candidate_required_location || "Remote",
            salary: j.salary || "Competitive",
            type: j.job_type || "Full-Time",
            source: "Remotive",
            category: /ai|ml|data|machine/i.test(j.title) ? "AI / ML" : /design|ui|ux/i.test(j.title) ? "Design" : "Engineering",
            url: j.url,
            tags: (j.tags ?? []).slice(0, 5),
            description: (j.description || "").replace(/<[^>]+>/g, " ").slice(0, 600),
          });
        }
      }
    } catch {
      // ignore
    }

    setJobs(collected);
    setLoading(false);
  };

  useEffect(() => {
    fetchLiveJobs("");
  }, []);

  useEffect(() => {
    localStorage.setItem("jobhunt_saved", JSON.stringify(savedIds));
  }, [savedIds]);

  useEffect(() => {
    localStorage.setItem("jobhunt_applied", JSON.stringify(appliedList));
  }, [appliedList]);

  const filteredJobs = useMemo(() => {
    return jobs
      .map((j) => ({ ...j, match: computeMatchPct(j, cvSkills) }))
      .filter((j) => {
        const catOk =
          category === "All" ||
          (category === "Remote" ? /remote/i.test(j.location) : j.category === category);
        const qOk =
          !search.trim() ||
          `${j.title} ${j.company} ${j.tags.join(" ")}`.toLowerCase().includes(search.toLowerCase());
        return catOk && qOk;
      })
      .sort((a, b) => b.match - a.match);
  }, [jobs, cvSkills, category, search]);

  const toggleSave = (id: string) => {
    setSavedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const applyToJob = (job: JobItem & { match?: number }) => {
    const match = job.match ?? computeMatchPct(job, cvSkills);
    if (!appliedList.some((a) => a.id === job.id)) {
      const tailoredCv = tailorCvForJob(cvText, job, cvSkills, user?.name || "Candidate");
      const coverLetter = draftCoverLetter(job, cvSkills, user?.name || "Candidate");
      setAppliedList((prev) => [
        { id: job.id, title: job.title, company: job.company, match, url: job.url, tailoredCv, coverLetter, date: new Date().toISOString().slice(0, 10) },
        ...prev,
      ]);
    }
  };

  const runAutonomousApplyAll = () => {
    const eligible = filteredJobs.filter((j) => j.match >= minAutoMatch && !appliedList.some((a) => a.id === j.id));
    if (eligible.length === 0) {
      setAutoBanner(`All jobs >= ${minAutoMatch}% are already queued.`);
      return;
    }
    const newEntries: AppliedEntry[] = eligible.map((job) => ({
      id: job.id,
      title: job.title,
      company: job.company,
      match: job.match,
      url: job.url,
      tailoredCv: tailorCvForJob(cvText, job, cvSkills, user?.name || "Candidate"),
      coverLetter: draftCoverLetter(job, cvSkills, user?.name || "Candidate"),
      date: new Date().toISOString().slice(0, 10),
    }));
    setAppliedList((prev) => [...newEntries, ...prev]);
    setAutoBanner(`Autonomously tailored CVs & queued ${newEntries.length} eligible jobs (>= ${minAutoMatch}% match).`);
  };

  const downloadTextFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  };

  const exportCsv = () => {
    const header = "Title,Company,Match%,Official_URL,Date\n";
    const rows = appliedList.map((a) => `"${a.title}","${a.company}",${a.match},"${a.url}",${a.date}`).join("\n");
    downloadTextFile("jobhunt_applications.csv", header + rows);
  };

  const exportPlaywrightQueue = () => {
    downloadTextFile("auto_apply_queue.json", JSON.stringify(appliedList, null, 2));
  };

  const handleCvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setCvText(reader.result.slice(0, 6000));
    };
    reader.readAsText(file);
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-[#f4f6fb] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-100 p-7"
        >
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white font-bold">JH</div>
            <div>
              <h1 className="text-xl font-bold text-slate-900">JobHunt</h1>
              <p className="text-xs text-slate-500">Sign in to match your CV &amp; apply autonomously</p>
            </div>
          </div>

          <div className="space-y-3">
            <input value={authName} onChange={(e) => setAuthName(e.target.value)} placeholder="Full Name" className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm outline-none focus:border-indigo-500" />
            <input value={authEmail} onChange={(e) => setAuthEmail(e.target.value)} placeholder="Email" className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm outline-none focus:border-indigo-500" />
            <input type="password" value={authPass} onChange={(e) => setAuthPass(e.target.value)} placeholder="Password" className="w-full px-4 py-3 rounded-xl bg-slate-50 border border-slate-200 text-sm outline-none focus:border-indigo-500" />
            <button
              onClick={() => {
                const u = { name: authName || "Candidate", email: authEmail };
                localStorage.setItem("jobhunt_user", JSON.stringify(u));
                setUser(u);
              }}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm transition shadow-md shadow-indigo-200"
            >
              Continue to JobHunt
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  const navButtons: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: "discover", label: "Discover", icon: <Home className="w-4 h-4" /> },
    { id: "saved", label: "Applied", icon: <Briefcase className="w-4 h-4" /> },
    { id: "cv", label: "My CV", icon: <FileText className="w-4 h-4" /> },
    { id: "profile", label: "Portals", icon: <User className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#f4f6fb] text-slate-900 flex flex-col md:flex-row pb-20 md:pb-0">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 bg-white border-r border-slate-200/80 flex-col p-5 sticky top-0 h-screen">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-10 h-10 rounded-2xl bg-indigo-600 flex items-center justify-center text-white font-bold shadow-md shadow-indigo-200">JH</div>
          <div>
            <div className="font-bold text-base text-slate-900">JobHunt</div>
            <div className="text-[11px] text-slate-500">Autonomous CV Applier</div>
          </div>
        </div>

        <nav className="space-y-1.5 flex-1">
          {navButtons.map((n) => (
            <button
              key={n.id}
              onClick={() => setTab(n.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                tab === n.id ? "bg-indigo-600 text-white shadow-sm shadow-indigo-200" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {n.icon}
              {n.label}
              {n.id === "saved" && appliedList.length > 0 && (
                <span className="ml-auto text-[11px] px-2 py-0.5 rounded-full bg-emerald-500 text-white">{appliedList.length}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="border-t border-slate-100 pt-4 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-slate-900">{user.name}</div>
            <div className="text-[11px] text-slate-500 truncate max-w-[140px]">{user.email}</div>
          </div>
          <button
            onClick={() => {
              localStorage.removeItem("jobhunt_user");
              setUser(null);
            }}
            className="p-2 rounded-lg hover:bg-slate-100 text-slate-500"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto p-4 md:p-7">
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <p className="text-xs font-medium text-indigo-600 uppercase tracking-wider">Welcome back, {user.name}</p>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900">Find Your Next Role</h1>
          </div>

          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-2xl px-3.5 py-2 shadow-sm w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchLiveJobs(search)}
              placeholder="Search role, company, skill..."
              className="flex-1 text-sm outline-none bg-transparent"
            />
            <button onClick={() => fetchLiveJobs(search)} className="px-3 py-1 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition">
              {loading ? "..." : "Go"}
            </button>
          </div>
        </motion.div>

        {/* Autonomous Apply Action Bar */}
        {tab === "discover" && (
          <div className="bg-indigo-950 text-white rounded-2xl p-4 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-500/30 flex items-center justify-center">
                <Wand2 className="w-4 h-4 text-indigo-200" />
              </div>
              <div>
                <div className="text-sm font-bold">Autonomous CV Tailor &amp; Apply</div>
                <div className="text-xs text-indigo-200">
                  Adjusts your CV per job description &amp; queues all roles &ge; {minAutoMatch}% match.
                </div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <input
                type="range"
                min={30}
                max={85}
                step={5}
                value={minAutoMatch}
                onChange={(e) => setMinAutoMatch(Number(e.target.value))}
                className="w-24 accent-emerald-400"
              />
              <button
                onClick={runAutonomousApplyAll}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold text-xs whitespace-nowrap transition"
              >
                Auto-Apply All (&ge;{minAutoMatch}%)
              </button>
            </div>
          </div>
        )}

        {autoBanner && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-between">
            <span>{autoBanner}</span>
            <button onClick={() => setAutoBanner(null)}><X className="w-3.5 h-3.5" /></button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {tab === "discover" && (
            <motion.div key="discover" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }}>
              <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-5">
                {CATEGORIES.map((c) => (
                  <button
                    key={c}
                    onClick={() => setCategory(c)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition ${
                      category === c ? "bg-indigo-950 text-white shadow-sm" : "bg-white text-slate-600 border border-slate-200 hover:border-indigo-300"
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredJobs.map((job, idx) => {
                  const isSaved = savedIds.includes(job.id);
                  const isApplied = appliedList.some((a) => a.id === job.id);
                  return (
                    <motion.div
                      key={job.id}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(idx * 0.03, 0.3) }}
                      whileHover={{ y: -3 }}
                      onClick={() => {
                        setSelectedJob(job);
                        setDrawerMode("overview");
                      }}
                      className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm hover:shadow-md transition cursor-pointer flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-2xl bg-indigo-50 text-indigo-700 font-bold flex items-center justify-center text-sm">
                              {job.company.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <h3 className="font-bold text-sm text-slate-900 line-clamp-1">{job.title}</h3>
                              <p className="text-xs text-slate-500">{job.company} • {job.source}</p>
                            </div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleSave(job.id);
                            }}
                            className={`p-1.5 rounded-lg ${isSaved ? "text-indigo-600 bg-indigo-50" : "text-slate-400 hover:bg-slate-100"}`}
                          >
                            <Bookmark className="w-4 h-4" fill={isSaved ? "currentColor" : "none"} />
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-1.5 mb-3">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                            <MapPin className="w-3 h-3" /> {job.location}
                          </span>
                          <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                            {job.match}% Match
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                        <a
                          href={job.url}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="text-xs font-semibold text-slate-600 hover:text-indigo-600 flex items-center gap-1"
                        >
                          Official Listing <ExternalLink className="w-3 h-3" />
                        </a>
                        <span className={`text-xs font-semibold ${isApplied ? "text-emerald-600" : "text-indigo-600"}`}>
                          {isApplied ? "Tailored & Queued" : "Tailor CV & Apply ->"}
                        </span>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </motion.div>
          )}

          {tab === "saved" && (
            <motion.div key="saved" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold">Tailored &amp; Applied Roles ({appliedList.length})</h2>
                {appliedList.length > 0 && (
                  <div className="flex gap-2">
                    <button onClick={exportPlaywrightQueue} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
                      <Send className="w-3.5 h-3.5" /> Export Playwright Queue (.json)
                    </button>
                    <button onClick={exportCsv} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold">
                      <Download className="w-3.5 h-3.5" /> Export CSV
                    </button>
                  </div>
                )}
              </div>
              {appliedList.length === 0 ? (
                <p className="text-sm text-slate-500">No applications queued yet. Click Auto-Apply All or open any job card.</p>
              ) : (
                <div className="space-y-2.5">
                  {appliedList.map((a) => (
                    <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl bg-slate-50 border border-slate-100">
                      <div>
                        <div className="font-semibold text-sm">{a.title}</div>
                        <div className="text-xs text-slate-500">{a.company} • {a.match}% match • {a.date}</div>
                      </div>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => downloadTextFile(`${a.company}_${a.title.slice(0, 20)}_CV.txt`.replace(/\s+/g, "_"), a.tailoredCv)}
                          className="text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          Download Tailored CV
                        </button>
                        <a href={a.url} target="_blank" rel="noreferrer" className="text-xs font-semibold text-indigo-600 flex items-center gap-1">
                          Official Listing <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {tab === "cv" && (
            <motion.div key="cv" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold">Your Base CV &amp; Extracted Skills</h2>
                  <p className="text-xs text-slate-500">JobHunt automatically tailors this CV for each job description.</p>
                </div>
                <label className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-semibold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" /> Upload TXT/MD CV
                  <input type="file" accept=".txt,.md" onChange={handleCvUpload} className="hidden" />
                </label>
              </div>
              <textarea value={cvText} onChange={(e) => setCvText(e.target.value)} rows={7} className="w-full p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm outline-none focus:border-indigo-500" />
              <div className="flex flex-wrap gap-1.5">
                {cvSkills.map((sk) => (
                  <span key={sk} className="px-3 py-1 rounded-full bg-indigo-600 text-white text-xs font-medium">{sk}</span>
                ))}
              </div>
            </motion.div>
          )}

          {tab === "profile" && (
            <motion.div key="profile" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h2 className="text-lg font-bold">Connected Job Portals</h2>
              <p className="text-xs text-slate-500">Direct search links plus official Stripe, Figma, and Remotive listings loaded above.</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                {[
                  { name: "LinkedIn Jobs", url: `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(search || "python")}` },
                  { name: "Naukri", url: `https://www.naukri.com/${(search || "python").toLowerCase().replace(/\s+/g, "-")}-jobs` },
                  { name: "Indeed", url: `https://www.indeed.com/jobs?q=${encodeURIComponent(search || "python")}` },
                  { name: "Wellfound", url: `https://wellfound.com/role/${(search || "python").toLowerCase().replace(/\s+/g, "-")}` },
                ].map((p) => (
                  <a key={p.name} href={p.url} target="_blank" rel="noreferrer" className="flex items-center justify-between p-4 rounded-xl bg-slate-50 border border-slate-200 hover:border-indigo-400 transition">
                    <span className="font-semibold text-sm">{p.name}</span>
                    <ExternalLink className="w-4 h-4 text-indigo-600" />
                  </a>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur border-t border-slate-200 flex justify-around py-2 z-30">
        {navButtons.map((n) => (
          <button
            key={n.id}
            onClick={() => setTab(n.id)}
            className={`flex flex-col items-center gap-0.5 text-[11px] font-medium px-3 py-1 ${tab === n.id ? "text-indigo-600" : "text-slate-400"}`}
          >
            {n.icon}
            <span>{n.label}</span>
          </button>
        ))}
      </nav>

      {/* Job Detail + Tailored CV Drawer */}
      <AnimatePresence>
        {selectedJob && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedJob(null)}
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm z-40 flex justify-end"
          >
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white h-full p-6 overflow-y-auto shadow-2xl flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold uppercase text-indigo-600">{selectedJob.source}</span>
                  <button onClick={() => setSelectedJob(null)} className="p-1.5 rounded-lg hover:bg-slate-100"><X className="w-4 h-4" /></button>
                </div>
                <h2 className="text-xl font-bold text-slate-900">{selectedJob.title}</h2>
                <p className="text-sm text-slate-500 mb-4">{selectedJob.company} • {selectedJob.location}</p>

                <div className="flex gap-1.5 mb-4">
                  <button
                    onClick={() => setDrawerMode("overview")}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${drawerMode === "overview" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"}`}
                  >
                    Cover Letter &amp; Role
                  </button>
                  <button
                    onClick={() => setDrawerMode("cv")}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold ${drawerMode === "cv" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600"}`}
                  >
                    Tailored CV
                  </button>
                </div>

                {drawerMode === "overview" ? (
                  <>
                    <div className="bg-indigo-50/70 border border-indigo-100 rounded-2xl p-4 mb-4">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-700 mb-1.5">
                        <Sparkles className="w-3.5 h-3.5" /> Auto-Drafted Cover Letter
                      </div>
                      <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                        {draftCoverLetter(selectedJob, cvSkills, user.name)}
                      </p>
                    </div>
                    <h3 className="text-xs font-bold uppercase text-slate-400 mb-1.5">Role Overview</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{selectedJob.description}</p>
                  </>
                ) : (
                  <div className="space-y-3">
                    <pre className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-700 whitespace-pre-wrap font-mono max-h-80 overflow-y-auto">
                      {tailorCvForJob(cvText, selectedJob, cvSkills, user.name)}
                    </pre>
                    <button
                      onClick={() =>
                        downloadTextFile(
                          `${selectedJob.company}_${selectedJob.title.slice(0, 20)}_CV.txt`.replace(/\s+/g, "_"),
                          tailorCvForJob(cvText, selectedJob, cvSkills, user.name)
                        )
                      }
                      className="w-full py-2 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Download Tailored CV
                    </button>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-slate-100 flex gap-2 mt-6">
                <button
                  onClick={() => applyToJob(selectedJob)}
                  className="flex-1 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold flex items-center justify-center gap-2 transition"
                >
                  {appliedList.some((a) => a.id === selectedJob.id) ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" /> Tailored &amp; Queued
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" /> Tailor &amp; Apply
                    </>
                  )}
                </button>
                <a
                  href={selectedJob.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold flex items-center gap-1"
                >
                  Official URL <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default App;
