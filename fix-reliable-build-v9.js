const fs = require("fs");
const path = require("path");

const serverPath = path.join(__dirname, "backend", "server.js");

if (!fs.existsSync(serverPath)) {
  console.error("server.js not found:", serverPath);
  process.exit(1);
}

let code = fs.readFileSync(serverPath, "utf8");

// Backup current file
const backupDir = path.join(__dirname, "backup_reliable_build_fix");
if (!fs.existsSync(backupDir)) {
  fs.mkdirSync(backupDir, { recursive: true });
}
fs.writeFileSync(path.join(backupDir, "server.js"), code, "utf8");

// Add reliable AI timeout constants if missing
if (!code.includes("AI_TIMEOUT_MS")) {
  code = code.replace(
    'const GENERATED_BACKEND_URL = "http://localhost:5001";',
    `const GENERATED_BACKEND_URL = "http://localhost:5001";

const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 15000);
const FORCE_FALLBACK_ENGINE = process.env.FORCE_FALLBACK_ENGINE === "true";`
  );
}

// Make AI optional and fallback faster
code = code.replace(
  /if \(!process\.env\.GROQ_API_KEY \|\| process\.env\.GROQ_API_KEY === "your_groq_api_key_here"\) \{/g,
  `if (FORCE_FALLBACK_ENGINE || !process.env.GROQ_API_KEY || process.env.GROQ_API_KEY === "your_groq_api_key_here") {`
);

// Reduce slow AI timeout
code = code.replace(/timeout:\s*45000/g, "timeout: AI_TIMEOUT_MS");
code = code.replace(/timeout:\s*40000/g, "timeout: AI_TIMEOUT_MS");
code = code.replace(/timeout:\s*30000/g, "timeout: AI_TIMEOUT_MS");

// Make axios AI failure message cleaner
code = code.replace(
  /console\.error\("AI config failed:", error\.response\?\.data \|\| error\.message\);/g,
  `console.error("AI config failed, using fallback engine:", error.response?.data || error.message);`
);

// Add reliable route logging if not already there
if (!code.includes("GENERATION_STARTED_LOG")) {
  code = code.replace(
    `app.post("/api/generate-project", async function (req, res) {
  try {`,
    `app.post("/api/generate-project", async function (req, res) {
  const GENERATION_STARTED_LOG = true;
  const startedAt = Date.now();

  try {
    console.log("Generation started:", {
      idea: req.body.idea,
      template: req.body.template || "auto",
      size: req.body.size || "medium"
    });`
  );

  code = code.replace(
    `res.json({
      success: true,
      message: "V9 Desktop SQLite app generated successfully.",
      project
    });`,
    `console.log("Generation completed in", Date.now() - startedAt, "ms:", project.id);

    res.json({
      success: true,
      message: "V9 Desktop SQLite app generated successfully.",
      project
    });`
  );

  code = code.replace(
    `res.json({
      success: true,
      message: "V8 SQLite app generated successfully.",
      project
    });`,
    `console.log("Generation completed in", Date.now() - startedAt, "ms:", project.id);

    res.json({
      success: true,
      message: "V9 Desktop SQLite app generated successfully.",
      project
    });`
  );
}

// Force V9 display
code = code.replaceAll('"8.0.0"', '"9.0.0"');
code = code.replaceAll("8.0.0", "9.0.0");
code = code.replaceAll("V8 SQLite", "V9 Desktop SQLite");
code = code.replaceAll("AutoBuild AI Pro V8", "AutoBuild AI Pro V9 Desktop");

// Add .env safe defaults
const envPath = path.join(__dirname, "backend", ".env");
let env = "";
if (fs.existsSync(envPath)) {
  env = fs.readFileSync(envPath, "utf8");
}

if (!env.includes("AI_TIMEOUT_MS=")) {
  env += "\nAI_TIMEOUT_MS=15000\n";
}

if (!env.includes("FORCE_FALLBACK_ENGINE=")) {
  env += "FORCE_FALLBACK_ENGINE=false\n";
}

fs.writeFileSync(envPath, env.trim() + "\n", "utf8");

fs.writeFileSync(serverPath, code, "utf8");

console.log("Reliable build fix installed.");
console.log("AI timeout set to 15 seconds.");
console.log("If AI is slow, AutoBuild will use fallback engine instead of hanging.");
console.log("Backup saved to backup_reliable_build_fix/server.js");
