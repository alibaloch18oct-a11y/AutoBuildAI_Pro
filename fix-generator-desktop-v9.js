const fs = require("fs");
const path = require("path");

const serverPath = path.join(__dirname, "backend", "server.js");

if (!fs.existsSync(serverPath)) {
  console.error("server.js not found");
  process.exit(1);
}

let code = fs.readFileSync(serverPath, "utf8");

const desktopFunctions = `
function generateDesktopPackage(config) {
  return JSON.stringify(
    {
      scripts: {
        start: "electron main.js"
      },
      dependencies: {
        electron: "^33.4.11"
      },
      devDependencies: {}
    },
    null,
    2
  );
}

function generateDesktopMain(config) {
  return \`const { app, BrowserWindow } = require("electron");
const path = require("path");
const { spawn } = require("child_process");
const http = require("http");

const FRONTEND_URL = "http://localhost:5174";
const BACKEND_URL = "http://localhost:5001/api/meta";

let backendProcess = null;
let frontendProcess = null;
let mainWindow = null;

function startProcess(name, command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    shell: true,
    stdio: "pipe"
  });

  child.stdout.on("data", (data) => console.log("[" + name + "] " + data));
  child.stderr.on("data", (data) => console.error("[" + name + " ERROR] " + data));

  child.on("error", (error) => {
    console.error(name + " failed:", error.message);
  });

  return child;
}

function checkUrl(url) {
  return new Promise((resolve) => {
    const req = http.get(url, (res) => {
      res.resume();
      resolve(true);
    });

    req.on("error", () => resolve(false));
    req.setTimeout(2000, () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function waitForUrl(url, tries = 90) {
  for (let i = 0; i < tries; i++) {
    const ok = await checkUrl(url);
    if (ok) return true;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  return false;
}

function loadingHtml(message) {
  return \\\`
    <body style="margin:0;background:#050914;color:#5cecff;font-family:Arial;display:grid;place-items:center;height:100vh;">
      <div style="text-align:center;max-width:760px">
        <h1>Starting Desktop App</h1>
        <p>\\\${message}</p>
        <p style="color:#8db7d0">Backend: \\\${BACKEND_URL}</p>
        <p style="color:#8db7d0">Frontend: \\\${FRONTEND_URL}</p>
      </div>
    </body>
  \\\`;
}

function errorHtml(message) {
  return \\\`
    <body style="margin:0;background:#050914;color:#ff7b9a;font-family:Arial;display:grid;place-items:center;height:100vh;">
      <div style="text-align:center;max-width:760px">
        <h1>Desktop App Could Not Start</h1>
        <p>\\\${message}</p>
        <p>Run <b>START_WEB_APP.bat</b> first. If web works, keep it open, then run desktop again.</p>
        <p style="color:#8db7d0">Also check if port 5001 or 5174 is already busy.</p>
      </div>
    </body>
  \\\`;
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1450,
    height: 920,
    minWidth: 1100,
    minHeight: 720,
    title: "Generated Desktop App",
    backgroundColor: "#050914",
    autoHideMenuBar: true,
    show: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(loadingHtml("Starting backend and frontend...")));

  const backendReady = await waitForUrl(BACKEND_URL, 60);

  if (!backendReady) {
    mainWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(errorHtml("Backend did not start on port 5001.")));
    return;
  }

  mainWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(loadingHtml("Backend ready. Starting frontend...")));

  const frontendReady = await waitForUrl(FRONTEND_URL, 90);

  if (!frontendReady) {
    mainWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(errorHtml("Frontend did not start on port 5174.")));
    return;
  }

  mainWindow.loadURL(FRONTEND_URL);
}

app.whenReady().then(() => {
  const rootDir = path.join(__dirname, "..");
  const backendDir = path.join(rootDir, "backend");
  const frontendDir = path.join(rootDir, "frontend");

  backendProcess = startProcess("Backend", "npm", ["run", "dev"], backendDir);
  frontendProcess = startProcess("Frontend", "npm", ["run", "dev"], frontendDir);

  createWindow();
});

app.on("window-all-closed", () => {
  if (backendProcess) backendProcess.kill();
  if (frontendProcess) frontendProcess.kill();

  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  if (backendProcess) backendProcess.kill();
  if (frontendProcess) frontendProcess.kill();
});
\`;
}

function generateWebStartBat(config) {
  const appName = config.appName.replace(/"/g, "");

  return \`@echo off
title \${appName} - Web Mode
color 0B

echo =====================================================
echo        \${appName}
echo        Web Mode
echo =====================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Node.js is not installed.
  echo Please install Node.js LTS from https://nodejs.org
  pause
  exit /b
)

where npm >nul 2>nul
if %errorlevel% neq 0 (
  echo npm is not installed.
  echo Please reinstall Node.js with npm enabled.
  pause
  exit /b
)

set "APP_DIR=%~dp0"

echo Installing backend packages...
cd /d "%APP_DIR%backend"
call npm install

echo Installing frontend packages...
cd /d "%APP_DIR%frontend"
call npm install

echo Starting backend on port 5001...
start "Backend - \${appName}" cmd /k "cd /d "%APP_DIR%backend" && npm run dev"

timeout /t 8 /nobreak >nul

echo Starting frontend on port 5174...
start "Frontend - \${appName}" cmd /k "cd /d "%APP_DIR%frontend" && npm run dev"

timeout /t 8 /nobreak >nul

echo Opening browser...
start http://localhost:5174

echo.
echo Web app started.
echo Backend:  http://localhost:5001
echo Frontend: http://localhost:5174
echo Login: admin / admin123
echo.
pause
\`;
}

function generateDesktopStartBat(config) {
  const appName = config.appName.replace(/"/g, "");

  return \`@echo off
title \${appName} - Desktop Mode
color 0B

echo =====================================================
echo        \${appName}
echo        Desktop Mode
echo =====================================================
echo.

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo Node.js is not installed.
  echo Please install Node.js LTS from https://nodejs.org
  pause
  exit /b
)

where npm >nul 2>nul
if %errorlevel% neq 0 (
  echo npm is not installed.
  echo Please reinstall Node.js with npm enabled.
  pause
  exit /b
)

set "APP_DIR=%~dp0"

echo Installing backend packages...
cd /d "%APP_DIR%backend"
call npm install

echo Installing frontend packages...
cd /d "%APP_DIR%frontend"
call npm install

echo Installing desktop packages...
cd /d "%APP_DIR%desktop"
call npm install

echo Starting desktop app...
cd /d "%APP_DIR%desktop"
call npm start

echo.
echo Desktop app closed.
pause
\`;
}
`;

// Remove old desktop functions if already patched
if (code.includes("function generateDesktopPackage")) {
  code = code.replace(
    /function generateDesktopPackage\(config\)[\s\S]*?function generateStartBat\(config\) \{/,
    desktopFunctions + "\nfunction generateStartBat(config) {"
  );
} else {
  code = code.replace(
    "function generateStartBat(config) {",
    desktopFunctions + "\nfunction generateStartBat(config) {"
  );
}

// Ensure desktopPath exists
if (!code.includes('const desktopPath = path.join(projectPath, "desktop");')) {
  code = code.replace(
    'const databasePath = path.join(projectPath, "database");',
    'const databasePath = path.join(projectPath, "database");\n  const desktopPath = path.join(projectPath, "desktop");'
  );
}

// Ensure desktop folder is created
if (!code.includes("await fs.ensureDir(desktopPath);")) {
  code = code.replace(
    "await fs.ensureDir(databasePath);",
    "await fs.ensureDir(databasePath);\n  await fs.ensureDir(desktopPath);"
  );
}

// Ensure generated app writes fixed desktop files
if (code.includes('await fs.writeFile(path.join(desktopPath, "main.js"), generateDesktopMain(config), "utf8");')) {
  // already writes desktop files
} else {
  code = code.replace(
    'await fs.writeFile(path.join(projectPath, "START_APP.bat"), generateStartBat(config), "utf8");',
    `await fs.writeFile(path.join(projectPath, "START_APP.bat"), generateDesktopStartBat(config), "utf8");
  await fs.writeFile(path.join(projectPath, "START_WEB_APP.bat"), generateWebStartBat(config), "utf8");
  await fs.writeFile(path.join(projectPath, "START_DESKTOP_APP.bat"), generateDesktopStartBat(config), "utf8");
  await fs.writeFile(path.join(desktopPath, "package.json"), generateDesktopPackage(config), "utf8");
  await fs.writeFile(path.join(desktopPath, "main.js"), generateDesktopMain(config), "utf8");`
  );
}

// Force version text
code = code.replaceAll('"8.0.0"', '"9.0.0"');
code = code.replaceAll("8.0.0", "9.0.0");
code = code.replaceAll("V8 SQLite", "V9 Desktop SQLite");
code = code.replaceAll("AutoBuild AI Pro V8", "AutoBuild AI Pro V9 Desktop");

fs.writeFileSync(serverPath, code, "utf8");

console.log("Generator desktop fix installed.");
console.log("Every new generated app will now include fixed START_DESKTOP_APP.bat and desktop/main.js.");