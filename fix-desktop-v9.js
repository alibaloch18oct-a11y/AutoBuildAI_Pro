const fs = require("fs");
const path = require("path");

const rootDir = __dirname;
const backupServerPath = path.join(rootDir, "backup_before_desktop_v9", "server.js");
const serverPath = path.join(rootDir, "backend", "server.js");

if (!fs.existsSync(backupServerPath)) {
  console.error("Clean backup not found:", backupServerPath);
  process.exit(1);
}

let code = fs.readFileSync(backupServerPath, "utf8");

if (code.includes("generateDesktopPackage")) {
  console.error("Backup already contains desktop patch. Need clean backup_before_desktop_v9/server.js.");
  process.exit(1);
}

function insertAfter(search, insert, label) {
  const index = code.indexOf(search);
  if (index === -1) {
    console.error("Patch point not found:", label);
    process.exit(1);
  }

  const insertAt = index + search.length;
  code = code.slice(0, insertAt) + insert + code.slice(insertAt);
}

function insertBefore(search, insert, label) {
  const index = code.indexOf(search);
  if (index === -1) {
    console.error("Patch point not found:", label);
    process.exit(1);
  }

  code = code.slice(0, index) + insert + code.slice(index);
}

function replaceFirst(search, replace, label) {
  const index = code.indexOf(search);
  if (index === -1) {
    console.error("Patch point not found:", label);
    process.exit(1);
  }

  code = code.slice(0, index) + replace + code.slice(index + search.length);
}

const desktopFunctions = `
function generateDesktopPackage(config) {
  return JSON.stringify(
    {
      scripts: {
        start: "electron main.js"
      },
      dependencies: {
        electron: "latest"
      },
      devDependencies: {}
    },
    null,
    2
  );
}

function generateDesktopMain(config) {
  const appTitle = JSON.stringify(config.appName || "Generated Desktop App");

  return \`const { app, BrowserWindow } = require("electron");
const path = require("path");
const { spawn } = require("child_process");
const http = require("http");

const APP_TITLE = \${appTitle};
const FRONTEND_URL = "http://localhost:5174";

let backendProcess = null;
let frontendProcess = null;
let mainWindow = null;

function startProcess(name, command, args, cwd) {
  const child = spawn(command, args, {
    cwd,
    shell: true,
    stdio: "inherit"
  });

  child.on("error", function (error) {
    console.error(name + " failed:", error.message);
  });

  return child;
}

function waitForFrontend(attemptsLeft) {
  return new Promise(function (resolve) {
    function check() {
      http
        .get(FRONTEND_URL, function () {
          resolve(true);
        })
        .on("error", function () {
          if (attemptsLeft <= 0) {
            resolve(false);
            return;
          }

          attemptsLeft -= 1;
          setTimeout(check, 1000);
        });
    }

    check();
  });
}

async function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1450,
    height: 920,
    minWidth: 1100,
    minHeight: 720,
    title: APP_TITLE,
    backgroundColor: "#050914",
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.once("ready-to-show", function () {
    mainWindow.show();
  });

  mainWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(
    "<body style='margin:0;background:#050914;color:#5cecff;font-family:Arial;display:grid;place-items:center;height:100vh;'>" +
    "<div style='text-align:center'>" +
    "<h1>" + APP_TITLE + "</h1>" +
    "<p>Starting desktop app...</p>" +
    "<p>Please wait while backend and frontend load.</p>" +
    "</div>" +
    "</body>"
  ));

  const ready = await waitForFrontend(60);

  if (ready) {
    mainWindow.loadURL(FRONTEND_URL);
  } else {
    mainWindow.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(
      "<body style='margin:0;background:#050914;color:#ff7b9a;font-family:Arial;display:grid;place-items:center;height:100vh;'>" +
      "<div style='text-align:center;max-width:760px'>" +
      "<h1>Frontend did not start</h1>" +
      "<p>Close this window and run START_WEB_APP.bat to see backend/frontend logs.</p>" +
      "<p>Usually this means npm install failed, port 5174 is busy, or frontend has a code error.</p>" +
      "</div>" +
      "</body>"
    ));
  }
}

app.whenReady().then(function () {
  const rootDir = path.join(__dirname, "..");
  const backendDir = path.join(rootDir, "backend");
  const frontendDir = path.join(rootDir, "frontend");

  backendProcess = startProcess("Backend", "npm", ["run", "dev"], backendDir);
  frontendProcess = startProcess("Frontend", "npm", ["run", "dev"], frontendDir);

  createWindow();
});

app.on("window-all-closed", function () {
  if (backendProcess) backendProcess.kill();
  if (frontendProcess) frontendProcess.kill();

  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", function () {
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

insertBefore("function generateStartBat(config) {", desktopFunctions, "insert desktop functions");

// Add desktopPath after databasePath line, regardless of nearby srcPath formatting.
insertAfter(
  'const databasePath = path.join(projectPath, "database");',
  '\n  const desktopPath = path.join(projectPath, "desktop");',
  "add desktopPath"
);

// Add ensureDir(desktopPath) after ensureDir(databasePath), regardless of nearby srcPath formatting.
insertAfter(
  "await fs.ensureDir(databasePath);",
  "\n  await fs.ensureDir(desktopPath);",
  "ensure desktopPath"
);

// Replace generated START_APP write with desktop/web/desktop files.
replaceFirst(
  'await fs.writeFile(path.join(projectPath, "START_APP.bat"), generateStartBat(config), "utf8");',
  `await fs.writeFile(path.join(projectPath, "START_APP.bat"), generateDesktopStartBat(config), "utf8");
  await fs.writeFile(path.join(projectPath, "START_WEB_APP.bat"), generateWebStartBat(config), "utf8");
  await fs.writeFile(path.join(projectPath, "START_DESKTOP_APP.bat"), generateDesktopStartBat(config), "utf8");
  await fs.writeFile(path.join(desktopPath, "package.json"), generateDesktopPackage(config), "utf8");
  await fs.writeFile(path.join(desktopPath, "main.js"), generateDesktopMain(config), "utf8");`,
  "write desktop files"
);

code = code.replace(/version: "8\\.0\\.0"/g, 'version: "9.0.0"');
code = code.replace(/V8 SQLite/g, "V9 Desktop SQLite");
code = code.replace(/V8 SQLite Database Engine/g, "V9 Desktop SQLite Engine");
code = code.replace(
  '"One-click launcher"',
  '"One-click launcher",\n      "Desktop app export",\n      "Electron desktop wrapper"'
);

fs.writeFileSync(serverPath, code, "utf8");

console.log("V9 Fixed Desktop Export installed successfully.");
console.log("Restart backend, then generate a fresh app.");
