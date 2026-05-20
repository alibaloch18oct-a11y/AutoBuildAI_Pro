const fs = require("fs");
const path = require("path");

const serverPath = path.join(__dirname, "backend", "server.js");

if (!fs.existsSync(serverPath)) {
  console.error("server.js not found:", serverPath);
  process.exit(1);
}

let code = fs.readFileSync(serverPath, "utf8");

const backupDir = path.join(__dirname, "backup_runtime_auto_ports_v10");
fs.mkdirSync(backupDir, { recursive: true });
fs.writeFileSync(path.join(backupDir, "server.js"), code, "utf8");

function replaceFunction(name, replacement) {
  const start = code.indexOf(`function ${name}`);
  if (start === -1) {
    console.error("Function not found:", name);
    process.exit(1);
  }

  const nextFunction = code.indexOf("\nfunction ", start + 10);
  if (nextFunction === -1) {
    console.error("Could not find end of function:", name);
    process.exit(1);
  }

  code = code.slice(0, start) + replacement + "\n" + code.slice(nextFunction + 1);
}

const newWebStartBat = `function generateWebStartBat(config) {
  const appName = config.appName.replace(/"/g, "");

  return \`@echo off
title \${appName} - Web Mode
color 0B

echo =====================================================
echo        \${appName}
echo        Web Mode - Auto Ports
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

powershell -ExecutionPolicy Bypass -NoProfile -Command "$backend=5001; while((Test-NetConnection 127.0.0.1 -Port $backend -InformationLevel Quiet)){ $backend++ }; $frontend=5174; while((Test-NetConnection 127.0.0.1 -Port $frontend -InformationLevel Quiet)){ $frontend++ }; Set-Content -Path '%APP_DIR%backend\\.env' -Value ('PORT=' + $backend); Set-Content -Path '%APP_DIR%frontend\\.env' -Value ('VITE_API_URL=http://localhost:' + $backend); Set-Content -Path '%APP_DIR%desktop\\.env' -Value ('BACKEND_PORT=' + $backend + [Environment]::NewLine + 'FRONTEND_PORT=' + $frontend); Set-Content -Path '%APP_DIR%ports.txt' -Value ('Backend: http://localhost:' + $backend + [Environment]::NewLine + 'Frontend: http://localhost:' + $frontend)"

echo Installing backend packages...
cd /d "%APP_DIR%backend"
call npm install

echo Installing frontend packages...
cd /d "%APP_DIR%frontend"
call npm install

for /f "tokens=2 delims=:" %%a in ('findstr /C:"Backend:" "%APP_DIR%ports.txt"') do set BACKEND_URL=http:%%a
for /f "tokens=2 delims=:" %%a in ('findstr /C:"Frontend:" "%APP_DIR%ports.txt"') do set FRONTEND_URL=http:%%a

echo Starting backend...
start "Backend - \${appName}" cmd /k "cd /d "%APP_DIR%backend" && npm run dev"

timeout /t 8 /nobreak >nul

echo Starting frontend...
start "Frontend - \${appName}" cmd /k "cd /d "%APP_DIR%frontend" && npm run dev -- --host 127.0.0.1"

timeout /t 8 /nobreak >nul

echo Opening app...
type "%APP_DIR%ports.txt"
for /f "tokens=2,* delims= " %%a in ('findstr /C:"Frontend:" "%APP_DIR%ports.txt"') do start %%a

echo.
echo Web app started with auto ports.
echo Login: admin / admin123
echo.
pause
\`;
}`;

const newDesktopStartBat = `function generateDesktopStartBat(config) {
  const appName = config.appName.replace(/"/g, "");

  return \`@echo off
title \${appName} - Desktop Mode
color 0B

echo =====================================================
echo        \${appName}
echo        Desktop Mode - Auto Ports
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

powershell -ExecutionPolicy Bypass -NoProfile -Command "$backend=5001; while((Test-NetConnection 127.0.0.1 -Port $backend -InformationLevel Quiet)){ $backend++ }; $frontend=5174; while((Test-NetConnection 127.0.0.1 -Port $frontend -InformationLevel Quiet)){ $frontend++ }; Set-Content -Path '%APP_DIR%backend\\.env' -Value ('PORT=' + $backend); Set-Content -Path '%APP_DIR%frontend\\.env' -Value ('VITE_API_URL=http://localhost:' + $backend); Set-Content -Path '%APP_DIR%desktop\\.env' -Value ('BACKEND_PORT=' + $backend + [Environment]::NewLine + 'FRONTEND_PORT=' + $frontend); Set-Content -Path '%APP_DIR%ports.txt' -Value ('Backend: http://localhost:' + $backend + [Environment]::NewLine + 'Frontend: http://localhost:' + $frontend)"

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
}`;

const newDesktopMain = `function generateDesktopMain(config) {
  return \`const { app, BrowserWindow } = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const http = require("http");

const envPath = path.join(__dirname, ".env");

let BACKEND_PORT = "5001";
let FRONTEND_PORT = "5174";

if (fs.existsSync(envPath)) {
  const envText = fs.readFileSync(envPath, "utf8");
  envText.split(/\\\\r?\\\\n/).forEach((line) => {
    const [key, value] = line.split("=");
    if (key === "BACKEND_PORT") BACKEND_PORT = value;
    if (key === "FRONTEND_PORT") FRONTEND_PORT = value;
  });
}

const FRONTEND_URL = "http://localhost:" + FRONTEND_PORT;
const BACKEND_URL = "http://localhost:" + BACKEND_PORT + "/api/meta";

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
  child.on("error", (error) => console.error(name + " failed:", error.message));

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

function page(title, message, color) {
  return "<body style='margin:0;background:#050914;color:" + color + ";font-family:Arial;display:grid;place-items:center;height:100vh;'>" +
    "<div style='text-align:center;max-width:760px'>" +
    "<h1>" + title + "</h1>" +
    "<p>" + message + "</p>" +
    "<p style='color:#8db7d0'>Backend: " + BACKEND_URL + "</p>" +
    "<p style='color:#8db7d0'>Frontend: " + FRONTEND_URL + "</p>" +
    "</div></body>";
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

  mainWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(page("Starting Desktop App", "Starting backend and frontend...", "#5cecff")));

  const backendReady = await waitForUrl(BACKEND_URL, 60);

  if (!backendReady) {
    mainWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(page("Desktop App Could Not Start", "Backend did not start.", "#ff7b9a")));
    return;
  }

  const frontendReady = await waitForUrl(FRONTEND_URL, 90);

  if (!frontendReady) {
    mainWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(page("Desktop App Could Not Start", "Frontend did not start.", "#ff7b9a")));
    return;
  }

  mainWindow.loadURL(FRONTEND_URL);
}

app.whenReady().then(() => {
  const rootDir = path.join(__dirname, "..");
  const backendDir = path.join(rootDir, "backend");
  const frontendDir = path.join(rootDir, "frontend");

  backendProcess = startProcess("Backend", "npm", ["run", "dev"], backendDir);
  frontendProcess = startProcess("Frontend", "npm", ["run", "dev", "--", "--host", "127.0.0.1", "--port", FRONTEND_PORT, "--strictPort"], frontendDir);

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
}`;

if (code.includes("function generateWebStartBat(config)")) {
  replaceFunction("generateWebStartBat", newWebStartBat);
} else {
  console.error("generateWebStartBat not found. Run desktop fix first.");
  process.exit(1);
}

if (code.includes("function generateDesktopStartBat(config)")) {
  replaceFunction("generateDesktopStartBat", newDesktopStartBat);
} else {
  console.error("generateDesktopStartBat not found. Run desktop fix first.");
  process.exit(1);
}

if (code.includes("function generateDesktopMain(config)")) {
  replaceFunction("generateDesktopMain", newDesktopMain);
} else {
  console.error("generateDesktopMain not found. Run desktop fix first.");
  process.exit(1);
}

code = code.replaceAll('"9.0.0"', '"10.0.0"');
code = code.replaceAll('"8.0.0"', '"10.0.0"');
code = code.replaceAll("V9 Desktop SQLite", "V10 Auto-Port Desktop SQLite");
code = code.replaceAll("V8 SQLite", "V10 Auto-Port Desktop SQLite");

fs.writeFileSync(serverPath, code, "utf8");

console.log("Runtime Auto-Port V10 installed.");
console.log("New generated apps will auto-pick free ports when launched.");
