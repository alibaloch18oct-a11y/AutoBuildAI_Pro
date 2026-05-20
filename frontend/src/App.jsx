import { useEffect, useMemo, useState } from "react";
import {
  BrainCircuit,
  CheckCircle2,
  Code2,
  Database,
  Download,
  ExternalLink,
  FileCode2,
  FolderKanban,
  Gauge,
  History,
  Layers,
  Loader2,
  RefreshCcw,
  Rocket,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
  Trash2,
  Wand2,
  Zap
} from "lucide-react";

const API_URL = "http://localhost:5000";

const templates = [
  { value: "auto", label: "Universal Auto Detect" },
  { value: "school", label: "School Management" },
  { value: "inventory", label: "Inventory Management" },
  { value: "crm", label: "CRM System" },
  { value: "clinic", label: "Clinic Management" },
  { value: "restaurant", label: "Restaurant POS" },
  { value: "ecommerce", label: "Ecommerce Admin" },
  { value: "task_manager", label: "Task Manager" },
  { value: "real_estate", label: "Real Estate Dashboard" },
  { value: "hr", label: "HR Management" },
  { value: "business", label: "Business Dashboard" }
];

const sizes = [
  { value: "small", label: "Small App" },
  { value: "medium", label: "Medium App" },
  { value: "huge", label: "Huge Pro App" }
];

const presets = [
  {
    name: "Gym Management",
    template: "auto",
    size: "huge",
    projectName: "Gym Management Pro",
    idea:
      "Build me a gym management system with members, trainers, packages, attendance, payments, workout plans, reports and admin dashboard."
  },
  {
    name: "Hotel Booking",
    template: "auto",
    size: "huge",
    projectName: "Hotel Booking Pro",
    idea:
      "Build me a hotel management system with rooms, bookings, guests, payments, staff, housekeeping, reports and admin dashboard."
  },
  {
    name: "School ERP",
    template: "school",
    size: "huge",
    projectName: "School ERP Pro",
    idea:
      "Build me a school management system with students, teachers, classes, fees, attendance, results, reports and admin dashboard."
  },
  {
    name: "Clinic Manager",
    template: "clinic",
    size: "huge",
    projectName: "Clinic Manager Pro",
    idea:
      "Build me a clinic management system with patients, doctors, appointments, prescriptions, billing, reports and admin dashboard."
  },
  {
    name: "Inventory Control",
    template: "inventory",
    size: "huge",
    projectName: "Inventory Control Pro",
    idea:
      "Build me an inventory management system with products, categories, suppliers, purchases, sales, stock alerts, reports and admin dashboard."
  },
  {
    name: "Real Estate CRM",
    template: "real_estate",
    size: "huge",
    projectName: "Real Estate CRM Pro",
    idea:
      "Build me a real estate CRM with properties, clients, leads, agents, visits, deals, payments, reports and admin dashboard."
  },
  {
    name: "HR System",
    template: "hr",
    size: "huge",
    projectName: "HR Management Pro",
    idea:
      "Build me an HR management system with employees, departments, attendance, payroll, leaves, performance, reports and admin dashboard."
  },
  {
    name: "Restaurant POS",
    template: "restaurant",
    size: "huge",
    projectName: "Restaurant POS Pro",
    idea:
      "Build me a restaurant POS system with menu, orders, tables, billing, kitchen, payments, reports and admin dashboard."
  }
];

function App() {
  const [backendStatus, setBackendStatus] = useState("Checking backend...");
  const [backendVersion, setBackendVersion] = useState("-");
  const [idea, setIdea] = useState(presets[0].idea);
  const [projectName, setProjectName] = useState(presets[0].projectName);
  const [template, setTemplate] = useState("auto");
  const [size, setSize] = useState("huge");
  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState([]);
  const [activeProject, setActiveProject] = useState(null);
  const [logLines, setLogLines] = useState([
    "AutoBuild AI Pro Universal initialized.",
    "Universal app generator ready.",
    "Waiting for app idea..."
  ]);

  const templateLabel = useMemo(() => {
    return templates.find((item) => item.value === template)?.label || "Universal Auto Detect";
  }, [template]);

  const sizeLabel = useMemo(() => {
    return sizes.find((item) => item.value === size)?.label || "Huge Pro App";
  }, [size]);

  async function checkBackend() {
    try {
      const res = await fetch(API_URL + "/api/health");
      const data = await res.json();
      setBackendStatus(data.message || "Backend connected");
      setBackendVersion(data.version || "-");
    } catch (error) {
      setBackendStatus("Backend not connected");
      setBackendVersion("-");
    }
  }

  async function loadProjects() {
    try {
      const res = await fetch(API_URL + "/api/projects");
      const data = await res.json();

      if (data.success) {
        setProjects(data.projects || []);
      }
    } catch (error) {
      setProjects([]);
    }
  }

  useEffect(() => {
    checkBackend();
    loadProjects();
  }, []);

  function addLog(text) {
    setLogLines((prev) => {
      const next = [`${new Date().toLocaleTimeString()} — ${text}`, ...prev];
      return next.slice(0, 12);
    });
  }

  function applyPreset(preset) {
    setIdea(preset.idea);
    setProjectName(preset.projectName);
    setTemplate(preset.template);
    setSize(preset.size);
    addLog("Preset loaded: " + preset.name);
  }

  async function generateProject() {
    if (!idea.trim()) {
      addLog("Please enter an app idea first.");
      return;
    }

    setLoading(true);
    setActiveProject(null);

    addLog("Analyzing user idea...");
    addLog("Creating dynamic app modules...");
    addLog("Creating database fields...");
    addLog("Generating pro frontend...");
    addLog("Generating pro backend...");
    addLog("Creating persistent JSON database...");
    addLog("Creating START_APP.bat launcher...");
    addLog("Creating ZIP export...");

    try {
      const res = await fetch(API_URL + "/api/generate-project", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          idea,
          template,
          size,
          projectName
        })
      });

      const data = await res.json();

      if (!data.success) {
        addLog("Generation failed: " + (data.error || "Unknown error"));
        setLoading(false);
        return;
      }

      setActiveProject(data.project);
      addLog("Universal pro app generated successfully.");
      addLog("Download ZIP is ready.");
      addLog("Generated app will run on http://localhost:5174");

      await loadProjects();
    } catch (error) {
      addLog("Error: " + error.message);
    } finally {
      setLoading(false);
    }
  }

  function downloadProject(project) {
    if (!project?.downloadUrl) return;

    const link = document.createElement("a");
    link.href = API_URL + project.downloadUrl;
    link.download = project.id + ".zip";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    addLog("Download started: " + project.appName);
  }

  function previewProject(project) {
    const preview = project?.previewUrl || "http://localhost:5174";
    window.open(preview, "_blank");
    addLog("Opening preview URL: " + preview);
  }

  async function regenerateProject(project) {
    const ok = window.confirm("Regenerate this project using the same idea?");
    if (!ok) return;

    setLoading(true);
    addLog("Regenerating project: " + project.appName);

    try {
      const res = await fetch(API_URL + "/api/projects/" + project.id + "/regenerate", {
        method: "POST"
      });

      const data = await res.json();

      if (data.success) {
        setActiveProject(data.project);
        addLog("Project regenerated successfully.");
        await loadProjects();
      } else {
        addLog("Regenerate failed: " + (data.error || "Unknown error"));
      }
    } catch (error) {
      addLog("Regenerate error: " + error.message);
    } finally {
      setLoading(false);
    }
  }

  async function deleteProject(project) {
    const ok = window.confirm("Delete this project from history and disk?");
    if (!ok) return;

    try {
      const res = await fetch(API_URL + "/api/projects/" + project.id, {
        method: "DELETE"
      });

      const data = await res.json();

      if (data.success) {
        addLog("Project deleted: " + project.appName);
        await loadProjects();
      } else {
        addLog("Delete failed: " + (data.error || "Unknown error"));
      }
    } catch (error) {
      addLog("Delete error: " + error.message);
    }
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="jarvis-orb">
            <div className="orb-inner"></div>
          </div>

          <div>
            <h1>AutoBuild AI Pro</h1>
            <p>Universal App Factory</p>
          </div>
        </div>

        <nav className="nav">
          <a className="active" href="#builder">
            <Rocket size={18} />
            Universal Builder
          </a>
          <a href="#architect">
            <BrainCircuit size={18} />
            AI Architect
          </a>
          <a href="#history">
            <History size={18} />
            Projects
          </a>
          <a href="#system">
            <Server size={18} />
            System
          </a>
        </nav>

        <div className="sidebar-card">
          <p>Backend Status</p>
          <strong>{backendStatus}</strong>
        </div>

        <div className="sidebar-card">
          <p>Engine Version</p>
          <strong>{backendVersion}</strong>
        </div>

        <div className="sidebar-card glow">
          <p>Generator Mode</p>
          <strong>Universal Pro</strong>
        </div>
      </aside>

      <main className="main">
        <section className="hero">
          <div>
            <p className="eyebrow">
              <Sparkles size={16} />
              UNIVERSAL AI APP GENERATOR
            </p>

            <h2>Build pro admin apps from almost any business idea.</h2>

            <p className="hero-text">
              AutoBuild AI Pro now creates dynamic modules, database fields,
              CRUD pages, persistent JSON storage, database export, settings,
              documentation, ZIP package, and one-click launcher.
            </p>

            <div className="hero-actions">
              <a href="#builder">Start Building</a>
              <a href="#history" className="secondary">View Projects</a>
            </div>
          </div>

          <div className="hero-orb">
            <div className="ring ring-one"></div>
            <div className="ring ring-two"></div>
            <div className="ring ring-three"></div>
            <div className="core"></div>
          </div>
        </section>

        <section className="metrics" id="system">
          <div className="metric-card">
            <Gauge size={22} />
            <span>Engine</span>
            <strong>Universal</strong>
          </div>

          <div className="metric-card">
            <Layers size={22} />
            <span>Templates</span>
            <strong>Auto + Pro</strong>
          </div>

          <div className="metric-card">
            <FolderKanban size={22} />
            <span>Projects</span>
            <strong>{projects.length}</strong>
          </div>

          <div className="metric-card">
            <ShieldCheck size={22} />
            <span>Export</span>
            <strong>ZIP + BAT</strong>
          </div>
        </section>

        <section className="presets-section">
          <div className="section-title">
            <div>
              <p className="eyebrow small">
                <Wand2 size={15} />
                PRO APP PRESETS
              </p>
              <h3>Start from a strong business app idea</h3>
            </div>
          </div>

          <div className="preset-grid">
            {presets.map((preset) => (
              <button className="preset-card" key={preset.name} onClick={() => applyPreset(preset)}>
                <Sparkles size={18} />
                <span>{preset.name}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="workspace" id="builder">
          <div className="builder-panel">
            <div className="section-title">
              <div>
                <p className="eyebrow small">
                  <BrainCircuit size={15} />
                  UNIVERSAL SOFTWARE COMMAND
                </p>
                <h3>Tell AutoBuild what app to create</h3>
              </div>
            </div>

            <label>Project Name</label>
            <input
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Example: Gym Management Pro"
            />

            <label>Software Idea</label>
            <textarea
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              placeholder="Example: Build me a logistics management app with vehicles, drivers, shipments, clients, invoices and reports..."
            />

            <div className="form-grid">
              <div>
                <label>Generation Mode</label>
                <select value={template} onChange={(e) => setTemplate(e.target.value)}>
                  {templates.map((item) => (
                    <option value={item.value} key={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label>Project Size</label>
                <select value={size} onChange={(e) => setSize(e.target.value)}>
                  {sizes.map((item) => (
                    <option value={item.value} key={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="config-box">
              <div>
                <span>Mode</span>
                <strong>{templateLabel}</strong>
              </div>
              <div>
                <span>Size</span>
                <strong>{sizeLabel}</strong>
              </div>
              <div>
                <span>Generated App</span>
                <strong>localhost:5174</strong>
              </div>
            </div>

            <button className="build-btn" onClick={generateProject} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="spin" size={20} />
                  Building Pro App...
                </>
              ) : (
                <>
                  <Zap size={20} />
                  Build Universal Pro App
                </>
              )}
            </button>
          </div>

          <div className="terminal-panel">
            <div className="terminal-head">
              <div>
                <Terminal size={18} />
                <span>Build Terminal</span>
              </div>
              <small>Live Logs</small>
            </div>

            <div className="terminal-body">
              {logLines.map((line, index) => (
                <p key={index}>
                  <span>{">"}</span> {line}
                </p>
              ))}
            </div>

            {activeProject && (
              <div className="result-card">
                <p>Generated Project</p>
                <h3>{activeProject.appName}</h3>
                <span>{activeProject.path}</span>

                <div className="result-actions">
                  <button onClick={() => downloadProject(activeProject)}>
                    <Download size={18} />
                    Download ZIP
                  </button>

                  <button onClick={() => previewProject(activeProject)}>
                    <ExternalLink size={18} />
                    Preview
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="architect-section" id="architect">
          <div className="section-title">
            <div>
              <p className="eyebrow small">
                <BrainCircuit size={15} />
                GENERATED APP FEATURES
              </p>
              <h3>What every new app includes</h3>
            </div>
          </div>

          <div className="architect-grid">
            <div className="architect-card">
              <div className="architect-icon">
                <Code2 size={22} />
              </div>
              <h4>Dynamic Frontend</h4>
              <p>React app with dashboard, sidebar modules, forms, tables, edit modal, settings, and database page.</p>
            </div>

            <div className="architect-card">
              <div className="architect-icon">
                <Server size={22} />
              </div>
              <h4>Backend API</h4>
              <p>Express API with module CRUD routes, health route, meta route, database reset and export endpoints.</p>
            </div>

            <div className="architect-card">
              <div className="architect-icon">
                <Database size={22} />
              </div>
              <h4>Persistent Database</h4>
              <p>Local JSON database that saves records even after app restart, plus SQL schema for future upgrade.</p>
            </div>

            <div className="architect-card">
              <div className="architect-icon">
                <FileCode2 size={22} />
              </div>
              <h4>Ready-to-Run Package</h4>
              <p>ZIP export includes README, installation guide, blueprint, START_APP.bat launcher, frontend and backend.</p>
            </div>
          </div>

          <div className="structure-panel">
            <div>
              <h4>Generated Project Structure</h4>
              <p>Every app is packaged as a complete local full-stack project.</p>
            </div>

            <pre>{`generated_project/
├── START_APP.bat
├── frontend/
│   ├── package.json
│   └── src/
│       ├── App.jsx
│       └── styles.css
├── backend/
│   ├── server.js
│   ├── package.json
│   └── data/
│       └── database.json
├── database/
│   └── schema.sql
├── README.md
├── INSTALLATION.md
├── BLUEPRINT.md
└── project-info.json`}</pre>
          </div>
        </section>

        <section className="history-section" id="history">
          <div className="section-title">
            <div>
              <p className="eyebrow small">
                <History size={15} />
                GENERATED PROJECTS
              </p>
              <h3>Project History</h3>
            </div>

            <button className="refresh-btn" onClick={loadProjects}>
              <RefreshCcw size={16} />
              Refresh
            </button>
          </div>

          <div className="project-list">
            {projects.length === 0 ? (
              <div className="empty-state">
                <p>No projects yet. Generate your first universal pro app above.</p>
              </div>
            ) : (
              projects.map((project) => (
                <div className="project-card" key={project.id}>
                  <div>
                    <h4>
                      <CheckCircle2 size={18} />
                      {project.appName}
                    </h4>
                    <p>{project.description || project.idea}</p>

                    <div className="chips">
                      <span>{project.template}</span>
                      <span>{project.size}</span>
                      <span>CRUD</span>
                      <span>JSON DB</span>
                      <span>ZIP Ready</span>
                    </div>
                  </div>

                  <div className="project-actions">
                    <button onClick={() => downloadProject(project)}>
                      <Download size={17} />
                      ZIP
                    </button>

                    <button onClick={() => previewProject(project)}>
                      <ExternalLink size={17} />
                      Preview
                    </button>

                    <button onClick={() => regenerateProject(project)}>
                      <RefreshCcw size={17} />
                      Regenerate
                    </button>

                    <button className="danger" onClick={() => deleteProject(project)}>
                      <Trash2 size={17} />
                      Delete
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
