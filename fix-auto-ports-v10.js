const fs = require("fs");
const path = require("path");

const serverPath = path.join(__dirname, "backend", "server.js");

if (!fs.existsSync(serverPath)) {
  console.error("server.js not found:", serverPath);
  process.exit(1);
}

let code = fs.readFileSync(serverPath, "utf8");

const backupDir = path.join(__dirname, "backup_before_auto_ports_v10");
if (!fs.existsSync(backupDir)) {
  fs.mkdirSync(backupDir, { recursive: true });
}
fs.writeFileSync(path.join(backupDir, "server.js"), code, "utf8");

function insertAfter(search, insert, label) {
  const index = code.indexOf(search);
  if (index === -1) {
    console.error("Patch point not found:", label);
    process.exit(1);
  }

  const insertAt = index + search.length;
  code = code.slice(0, insertAt) + insert + code.slice(insertAt);
}

function replaceAllText(search, replace) {
  code = code.split(search).join(replace);
}

// 1. Add unique port helper after nowIso
if (!code.includes("function getProjectPorts")) {
  insertAfter(
    `function nowIso() {
  return new Date().toISOString();
}
`,
    `
function getProjectPorts() {
  const seed = Date.now();
  const backendPort = 5001 + (seed % 400);
  const frontendPort = 5174 + (seed % 400);

  return {
    backendPort,
    frontendPort,
    frontendPreviewPort: frontendPort + 1000,
    backendUrl: "http://localhost:" + backendPort,
    frontendUrl: "http://localhost:" + frontendPort
  };
}
`,
    "insert getProjectPorts"
  );
}

// 2. Make frontend package accept dynamic port
code = code.replace(
  /function generateFrontendPackage\(\) \{[\s\S]*?function generateFrontendIndex\(config\) \{/,
  `function generateFrontendPackage(ports) {
  return JSON.stringify(
    {
      scripts: {
        dev: "vite --host 127.0.0.1 --port " + ports.frontendPort + " --strictPort",
        build: "vite build",
        preview: "vite preview --host 127.0.0.1 --port " + ports.frontendPreviewPort + " --strictPort"
      },
      dependencies: {
        "@vitejs/plugin-react": "latest",
        vite: "latest",
        react: "latest",
        "react-dom": "latest",
        "lucide-react": "latest"
      },
      devDependencies: {}
    },
    null,
    2
  );
}

function generateFrontendIndex(config) {`
);

// 3. Make App.jsx use dynamic backend URL
code = code.replace(
  /function generateFrontendApp\(config\) \{[\s\S]*?const API_URL = "http:\/\/localhost:5001";/,
  (match) => {
    return match
      .replace("function generateFrontendApp(config) {", "function generateFrontendApp(config, ports) {")
      .replace('const API_URL = "http://localhost:5001";', 'const API_URL = "' + '${ports.backendUrl}' + '";');
  }
);

// Fix possible literal bad replacement
code = code.replace('const API_URL = "${ports.backendUrl}";', 'const API_URL = "' + '${ports.backendUrl}' + '";');

// 4. Patch generated backend server function to receive ports and use dynamic PORT
code = code.replace(
  "function generateGeneratedBackendServer(config) {",
  "function generateGeneratedBackendServer(config, ports) {"
);

code = code.replace(
  "const PORT = process.env.PORT || 5001;",
  "const PORT = process.env.PORT || " + "${ports.backendPort}" + ";"
);

// Fix template literal output issue
code = code.replace('const PORT = process.env.PORT || ${ports.backendPort};', 'const PORT = process.env.PORT || ${ports.backendPort};');

// 5. Desktop package/functions dynamic ports
if (code.includes("function generateDesktopMain(config)")) {
  code = code.replace(
    "function generateDesktopMain(config) {",
    "function generateDesktopMain(config, ports) {"
  );

  code = code.replaceAll(
    'const FRONTEND_URL = "http://localhost:5174";',
    'const FRONTEND_URL = "http://localhost:${ports.frontendPort}";'
  );

  code = code.replaceAll(
    'const BACKEND_URL = "http://localhost:5001/api/meta";',
    'const BACKEND_URL = "http://localhost:${ports.backendPort}/api/meta";'
  );
}

// 6. Web/Desktop BAT dynamic ports
if (code.includes("function generateWebStartBat(config)")) {
  code = code.replace(
    "function generateWebStartBat(config) {",
    "function generateWebStartBat(config, ports) {"
  );

  code = code.replaceAll("port 5001", "port ${ports.backendPort}");
  code = code.replaceAll("port 5174", "port ${ports.frontendPort}");
  code = code.replaceAll("http://localhost:5001", "http://localhost:${ports.backendPort}");
  code = code.replaceAll("http://localhost:5174", "http://localhost:${ports.frontendPort}");
}

if (code.includes("function generateDesktopStartBat(config)")) {
  code = code.replace(
    "function generateDesktopStartBat(config) {",
    "function generateDesktopStartBat(config, ports) {"
  );
}

// 7. Original START bat dynamic ports
code = code.replace(
  "function generateStartBat(config) {",
  "function generateStartBat(config, ports) {"
);

replaceAllText("http://localhost:5001", "http://localhost:${ports.backendPort}");
replaceAllText("http://localhost:5174", "http://localhost:${ports.frontendPort}");
replaceAllText("port 5001", "port ${ports.backendPort}");
replaceAllText("port 5174", "port ${ports.frontendPort}");

// 8. Patch createProjectFiles signature and define ports
code = code.replace(
  "async function createProjectFiles(config, projectPath) {",
  "async function createProjectFiles(config, projectPath, ports) {"
);

// 9. Patch writes inside createProjectFiles
code = code.replace(
  'await fs.writeFile(path.join(frontendPath, "package.json"), generateFrontendPackage(), "utf8");',
  'await fs.writeFile(path.join(frontendPath, "package.json"), generateFrontendPackage(ports), "utf8");'
);

code = code.replace(
  'await fs.writeFile(path.join(srcPath, "App.jsx"), generateFrontendApp(config), "utf8");',
  'await fs.writeFile(path.join(srcPath, "App.jsx"), generateFrontendApp(config, ports), "utf8");'
);

code = code.replace(
  'await fs.writeFile(path.join(backendPath, "server.js"), generateGeneratedBackendServer(config), "utf8");',
  'await fs.writeFile(path.join(backendPath, "server.js"), generateGeneratedBackendServer(config, ports), "utf8");'
);

code = code.replace(
  'await fs.writeFile(path.join(backendPath, ".env"), "PORT=5001\\n", "utf8");',
  'await fs.writeFile(path.join(backendPath, ".env"), "PORT=" + ports.backendPort + "\\n", "utf8");'
);

// Desktop writes dynamic
code = code.replaceAll(
  'generateDesktopStartBat(config)',
  'generateDesktopStartBat(config, ports)'
);

code = code.replaceAll(
  'generateWebStartBat(config)',
  'generateWebStartBat(config, ports)'
);

code = code.replaceAll(
  'generateDesktopMain(config)',
  'generateDesktopMain(config, ports)'
);

// In case original START_APP uses generateStartBat
code = code.replaceAll(
  'generateStartBat(config)',
  'generateStartBat(config, ports)'
);

// Avoid double-patching definitions if replacement affected names badly
code = code.replaceAll("function generateStartBat(config, ports, ports)", "function generateStartBat(config, ports)");
code = code.replaceAll("function generateWebStartBat(config, ports, ports)", "function generateWebStartBat(config, ports)");
code = code.replaceAll("function generateDesktopStartBat(config, ports, ports)", "function generateDesktopStartBat(config, ports)");
code = code.replaceAll("function generateDesktopMain(config, ports, ports)", "function generateDesktopMain(config, ports)");

// 10. Patch buildProject to create ports and pass them
code = code.replace(
  "const config = await generateUniversalConfig(idea, template, size, projectName);",
  `const config = await generateUniversalConfig(idea, template, size, projectName);
  const ports = getProjectPorts();`
);

code = code.replace(
  "await createProjectFiles(config, projectPath);",
  "await createProjectFiles(config, projectPath, ports);"
);

// 11. Patch history URLs
code = code.replace(
  "previewUrl: GENERATED_FRONTEND_URL,",
  "previewUrl: ports.frontendUrl,"
);

code = code.replace(
  "backendUrl: GENERATED_BACKEND_URL,",
  "backendUrl: ports.backendUrl,"
);

// 12. Patch project-info urls if present
code = code.replace(
  "localFrontendUrl: GENERATED_FRONTEND_URL,",
  "localFrontendUrl: ports.frontendUrl,"
);

code = code.replace(
  "localBackendUrl: GENERATED_BACKEND_URL,",
  "localBackendUrl: ports.backendUrl,"
);

// 13. Add ports to project info/history
code = code.replace(
  'database: "SQLite",',
  'database: "SQLite",\n      ports,\n      backendPort: ports.backendPort,\n      frontendPort: ports.frontendPort,'
);

// 14. Force V10 text
code = code.replaceAll('"9.0.0"', '"10.0.0"');
code = code.replaceAll('"8.0.0"', '"10.0.0"');
code = code.replaceAll("9.0.0", "10.0.0");
code = code.replaceAll("8.0.0", "10.0.0");
code = code.replaceAll("V9 Desktop SQLite", "V10 Auto-Port Desktop SQLite");
code = code.replaceAll("V8 SQLite", "V10 Auto-Port Desktop SQLite");
code = code.replaceAll("AutoBuild AI Pro V9", "AutoBuild AI Pro V10");
code = code.replaceAll("AutoBuild AI Pro V8", "AutoBuild AI Pro V10");

// 15. Add feature text
if (!code.includes("Auto unique ports")) {
  code = code.replace(
    '"One-click launcher"',
    '"One-click launcher",\n      "Auto unique ports",\n      "No port conflict between generated apps"'
  );
}

fs.writeFileSync(serverPath, code, "utf8");

console.log("V10 Auto-Port Engine installed.");
console.log("Every new generated app will now use unique backend/frontend ports.");
console.log("Backup saved to backup_before_auto_ports_v10/server.js");
