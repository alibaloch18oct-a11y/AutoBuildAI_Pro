const fs = require("fs");
const path = require("path");

const serverPath = path.join(__dirname, "backend", "server.js");

if (!fs.existsSync(serverPath)) {
  console.error("server.js not found:", serverPath);
  process.exit(1);
}

let code = fs.readFileSync(serverPath, "utf8");

if (code.includes("generateDesktopPackage")) {
  console.log("V9 Desktop Export already installed.");
  process.exit(0);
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
  const appName = config.appName.replace(/\\\\/g, "\\\\\\\\").replace(/"/g, "\\\\\\"");

  return \`const { app, BrowserWindow } = require("electron");
const path = require("path");
const { spawn } = require("child_process");

let backendProcess = null;
let frontendProcess = null;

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

function createWindow() {
  const win = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    title: "\${appName}",
    backgroundColor: "#050914",
    autoHideMenuBar: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  setTimeout(function () {
    win.loadURL("http://localhost:5174");
  }, 9000);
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

set "APP_DIR=%~dp0"

echo Starting backend on port 5001...
start "Backend - \${appName}" cmd /k "cd /d "%APP_DIR%backend" && npm install && npm run dev"

timeout /t 8 /nobreak >nul

echo Starting frontend on port 5174...
start "Frontend - \${appName}" cmd /k "cd /d "%APP_DIR%frontend" && npm install && npm run dev"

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
call npm start

echo.
echo Desktop app closed.
pause
\`;
}
`;

code = code.replace(
  "function generateStartBat(config) {",
  desktopFunctions + "\nfunction generateStartBat(config) {"
);

code = code.replace(
  '  const databasePath = path.join(projectPath, "database");\n  const srcPath = path.join(frontendPath, "src");',
  '  const databasePath = path.join(projectPath, "database");\n  const desktopPath = path.join(projectPath, "desktop");\n  const srcPath = path.join(frontendPath, "src");'
);

code = code.replace(
  "  await fs.ensureDir(databasePath);\n  await fs.ensureDir(srcPath);",
  "  await fs.ensureDir(databasePath);\n  await fs.ensureDir(desktopPath);\n  await fs.ensureDir(srcPath);"
);

code = code.replace(
  '  await fs.writeFile(path.join(projectPath, "START_APP.bat"), generateStartBat(config), "utf8");',
  `  await fs.writeFile(path.join(projectPath, "START_APP.bat"), generateDesktopStartBat(config), "utf8");
  await fs.writeFile(path.join(projectPath, "START_WEB_APP.bat"), generateWebStartBat(config), "utf8");
  await fs.writeFile(path.join(projectPath, "START_DESKTOP_APP.bat"), generateDesktopStartBat(config), "utf8");
  await fs.writeFile(path.join(desktopPath, "package.json"), generateDesktopPackage(config), "utf8");
  await fs.writeFile(path.join(desktopPath, "main.js"), generateDesktopMain(config), "utf8");`
);

code = code.replace(
  '"One-click launcher"',
  '"One-click launcher",\n      "Desktop app export",\n      "Electron wrapper"'
);

fs.writeFileSync(serverPath, code, "utf8");

console.log("V9 Desktop Export installed successfully.");
console.log("Restart backend, then generate a fresh app.");
