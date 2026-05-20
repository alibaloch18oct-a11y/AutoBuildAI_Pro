const fs = require("fs");
const path = require("path");

const serverPath = path.join(__dirname, "backend", "server.js");

if (!fs.existsSync(serverPath)) {
  console.error("server.js not found:", serverPath);
  process.exit(1);
}

let code = fs.readFileSync(serverPath, "utf8");

code = code.replaceAll('"8.0.0"', '"9.0.0"');
code = code.replaceAll("8.0.0", "9.0.0");
code = code.replaceAll("V8 SQLite", "V9 Desktop SQLite");
code = code.replaceAll("AutoBuild AI Pro V8", "AutoBuild AI Pro V9 Desktop");
code = code.replaceAll(
  "V8 SQLite Database Engine ready. Generated apps now use local SQLite database.",
  "V9 Desktop SQLite Engine ready. Generated apps now include desktop export and SQLite database."
);

fs.writeFileSync(serverPath, code, "utf8");

console.log("Version forced to V9.");
