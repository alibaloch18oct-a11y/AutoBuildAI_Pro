const fs = require("fs");
const path = require("path");

const serverPath = path.join(__dirname, "backend", "server.js");

if (!fs.existsSync(serverPath)) {
  console.error("server.js not found:", serverPath);
  process.exit(1);
}

let code = fs.readFileSync(serverPath, "utf8");

const backupDir = path.join(__dirname, "backup_before_v11_progress_flexible");
fs.mkdirSync(backupDir, { recursive: true });
fs.writeFileSync(path.join(backupDir, "server.js"), code, "utf8");

function fail(label) {
  console.error("Patch point not found:", label);
  console.error("Backup saved at backup_before_v11_progress_flexible/server.js");
  process.exit(1);
}

function insertAfter(search, insert, label) {
  const index = code.indexOf(search);
  if (index === -1) fail(label);
  const insertAt = index + search.length;
  code = code.slice(0, insertAt) + insert + code.slice(insertAt);
}

function insertBefore(search, insert, label) {
  const index = code.indexOf(search);
  if (index === -1) fail(label);
  code = code.slice(0, index) + insert + code.slice(index);
}

function replaceOnce(search, replace, label) {
  const index = code.indexOf(search);
  if (index === -1) fail(label);
  code = code.slice(0, index) + replace + code.slice(index + search.length);
}

// 1. Add build status file constant near history file
if (!code.includes("BUILD_STATUS_FILE")) {
  if (code.includes('const HISTORY_FILE = path.join(__dirname, "project-history.json");')) {
    insertAfter(
      'const HISTORY_FILE = path.join(__dirname, "project-history.json");',
      '\nconst BUILD_STATUS_FILE = path.join(__dirname, "build-status.json");',
      "BUILD_STATUS_FILE after HISTORY_FILE"
    );
  } else {
    insertAfter(
      'const DOWNLOADS_DIR = path.join(ROOT_DIR, "downloads");',
      '\nconst BUILD_STATUS_FILE = path.join(__dirname, "build-status.json");',
      "BUILD_STATUS_FILE after DOWNLOADS_DIR"
    );
  }
}

// 2. Ensure build-status.json exists after folders are created
if (!code.includes("fs.writeJsonSync(BUILD_STATUS_FILE")) {
  insertAfter(
    "fs.ensureDirSync(DOWNLOADS_DIR);",
    `

if (!fs.existsSync(BUILD_STATUS_FILE)) {
  fs.writeJsonSync(
    BUILD_STATUS_FILE,
    {
      active: false,
      status: "idle",
      message: "No build running.",
      progress: 0,
      steps: [],
      error: null,
      project: null,
      updatedAt: new Date().toISOString()
    },
    { spaces: 2 }
  );
}
`,
    "ensure build status after ensureDir"
  );
}

// 3. Add build status helpers before readHistory or before first helper
if (!code.includes("async function updateBuildStatus")) {
  const helpers = `
async function readBuildStatus() {
  try {
    return await fs.readJson(BUILD_STATUS_FILE);
  } catch {
    return {
      active: false,
      status: "idle",
      message: "No build running.",
      progress: 0,
      steps: [],
      error: null,
      project: null,
      updatedAt: new Date().toISOString()
    };
  }
}

async function updateBuildStatus(update) {
  const current = await readBuildStatus();

  const next = {
    ...current,
    ...update,
    updatedAt: new Date().toISOString()
  };

  await fs.writeJson(BUILD_STATUS_FILE, next, { spaces: 2 });

  if (next.message) {
    console.log("[Build]", next.progress + "%", next.message);
  }

  return next;
}

async function addBuildStep(label, progress) {
  const current = await readBuildStatus();

  const step = {
    label,
    progress,
    time: new Date().toISOString()
  };

  const steps = Array.isArray(current.steps) ? current.steps.concat(step) : [step];

  return updateBuildStatus({
    active: true,
    status: "running",
    message: label,
    progress,
    steps
  });
}

`;

  if (code.includes("async function readHistory")) {
    insertBefore("async function readHistory", helpers, "helpers before readHistory");
  } else if (code.includes("function field(")) {
    insertBefore("function field(", helpers, "helpers before field");
  } else {
    fail("helper insertion");
  }
}

// 4. Add build status endpoints before /api/projects or before generate route
if (!code.includes('app.get("/api/build-status"')) {
  const routes = `
app.get("/api/build-status", async function (req, res) {
  const status = await readBuildStatus();
  res.json({
    success: true,
    status
  });
});

app.get("/api/build-logs", async function (req, res) {
  const status = await readBuildStatus();
  res.json({
    success: true,
    logs: status.steps || [],
    status
  });
});

app.post("/api/build-status/reset", async function (req, res) {
  const status = await updateBuildStatus({
    active: false,
    status: "idle",
    message: "Build status reset.",
    progress: 0,
    steps: [],
    error: null,
    project: null
  });

  res.json({
    success: true,
    status
  });
});

`;

  if (code.includes('app.get("/api/projects"')) {
    insertBefore('app.get("/api/projects"', routes, "routes before /api/projects");
  } else if (code.includes('app.post("/api/generate-project"')) {
    insertBefore('app.post("/api/generate-project"', routes, "routes before /api/generate-project");
  } else if (code.includes("app.listen(PORT")) {
    insertBefore("app.listen(PORT", routes, "routes before app.listen");
  } else {
    fail("route insertion");
  }
}

// 5. Add progress steps inside buildProject, using safe anchors
if (!code.includes('addBuildStep("Planning app configuration"')) {
  code = code.replace(
    /async function buildProject\(\{ idea, template, size, projectName, source = "new" \}\) \{\s*/,
    `async function buildProject({ idea, template, size, projectName, source = "new" }) {
  await addBuildStep("Planning app configuration", 10);
  `
  );

  code = code.replace(
    /const config = await generateUniversalConfig\(idea, template, size, projectName\);/,
    `const config = await generateUniversalConfig(idea, template, size, projectName);
  await addBuildStep("Creating project folder", 25);`
  );

  code = code.replace(
    /await fs\.ensureDir\(projectPath\);\s*await createProjectFiles\(config, projectPath/g,
    `await fs.ensureDir(projectPath);
  await addBuildStep("Creating frontend, backend, SQLite and desktop files", 45);
  await createProjectFiles(config, projectPath`
  );

  code = code.replace(
    /const zipPath = path\.join\(DOWNLOADS_DIR, folderName \+ "\.zip"\);\s*createZip\(projectPath, zipPath\);/,
    `await addBuildStep("Creating downloadable ZIP package", 75);
  const zipPath = path.join(DOWNLOADS_DIR, folderName + ".zip");
  createZip(projectPath, zipPath);`
  );

  code = code.replace(
    /await saveHistory\(historyEntry\);\s*return historyEntry;/,
    `await addBuildStep("Saving project history", 90);
  await saveHistory(historyEntry);

  await updateBuildStatus({
    active: false,
    status: "completed",
    message: "Build complete.",
    progress: 100,
    project: historyEntry,
    error: null
  });

  return historyEntry;`
  );
}

// 6. Patch generate route start and catch
if (!code.includes('message: "Build request received."')) {
  code = code.replace(
    /app\.post\("\/api\/generate-project", async function \(req, res\) \{\s*try \{/,
    `app.post("/api/generate-project", async function (req, res) {
  const startedAt = Date.now();

  try {
    await updateBuildStatus({
      active: true,
      status: "starting",
      message: "Build request received.",
      progress: 1,
      steps: [],
      error: null,
      project: null
    });`
  );

  code = code.replace(
    /if \(!req\.body\.idea\) \{\s*return res\.status\(400\)\.json\(\{\s*success: false,\s*error: "Project idea is required\."\s*\}\);\s*\}/,
    `if (!req.body.idea) {
      await updateBuildStatus({
        active: false,
        status: "failed",
        message: "Project idea is required.",
        progress: 0,
        error: "Project idea is required."
      });

      return res.status(400).json({
        success: false,
        error: "Project idea is required."
      });
    }`
  );

  code = code.replace(
    /res\.json\(\{\s*success: true,/,
    `console.log("Generation finished in", Date.now() - startedAt, "ms");

    res.json({
      success: true,`
  );

  code = code.replace(
    /res\.status\(500\)\.json\(\{\s*success: false,\s*error: "Failed to generate project\.",\s*details: error\.message\s*\}\);/,
    `await updateBuildStatus({
      active: false,
      status: "failed",
      message: "Build failed.",
      progress: 0,
      error: {
        message: error.message,
        stack: error.stack
      }
    });

    res.status(500).json({
      success: false,
      error: "Failed to generate project.",
      details: error.message,
      stack: error.stack
    });`
  );
}

// 7. Force V11 labels/version
code = code.replaceAll('"10.0.0"', '"11.0.0"');
code = code.replaceAll('"9.0.0"', '"11.0.0"');
code = code.replaceAll('"8.0.0"', '"11.0.0"');

code = code.replaceAll("V10 Auto-Port Desktop SQLite", "V11 Progress Auto-Port Desktop SQLite");
code = code.replaceAll("V9 Desktop SQLite", "V11 Progress Auto-Port Desktop SQLite");
code = code.replaceAll("V8 SQLite", "V11 Progress Auto-Port Desktop SQLite");

code = code.replaceAll("AutoBuild AI Pro V10", "AutoBuild AI Pro V11");
code = code.replaceAll("AutoBuild AI Pro V9", "AutoBuild AI Pro V11");
code = code.replaceAll("AutoBuild AI Pro V8", "AutoBuild AI Pro V11");

if (!code.includes("Build progress tracking")) {
  code = code.replace(
    '"One-click launcher"',
    '"One-click launcher",\n      "Build progress tracking",\n      "Build error logs",\n      "Build status API"'
  );
}

fs.writeFileSync(serverPath, code, "utf8");

console.log("V11 Build Progress + Error Logs installed.");
console.log("Backup saved to backup_before_v11_progress_flexible/server.js");
console.log("Test:");
console.log("http://localhost:5000/api/build-status");
console.log("http://localhost:5000/api/build-logs");
