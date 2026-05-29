const express = require("express");
const cors = require("cors");
const fs = require("fs-extra");
const path = require("path");
const AdmZip = require("adm-zip");
const axios = require("axios");
require("dotenv").config();

const app = express();

const PORT = process.env.PORT || 5000;
const ROOT_DIR = path.join(__dirname, "..");
const GENERATED_DIR = path.join(ROOT_DIR, "generated_projects");
const DOWNLOADS_DIR = path.join(ROOT_DIR, "downloads");
const HISTORY_FILE = path.join(__dirname, "project-history.json");

const GENERATED_FRONTEND_URL = "http://localhost:5174";
const GENERATED_BACKEND_URL = "http://localhost:5001";

const AI_TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS || 15000);
const FORCE_FALLBACK_ENGINE = process.env.FORCE_FALLBACK_ENGINE === "true";

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "*",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "x-user-id"]
  })
);
app.use(express.json({ limit: "50mb" }));

fs.ensureDirSync(GENERATED_DIR);
fs.ensureDirSync(DOWNLOADS_DIR);

if (!fs.existsSync(HISTORY_FILE)) {
  fs.writeJsonSync(HISTORY_FILE, [], { spaces: 2 });
}

function nowIso() {
  return new Date().toISOString();
}

function safeName(value) {
  return String(value || "autobuild_project")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
}

function titleCase(value) {
  return String(value || "AutoBuild Project")
    .replace(/[_-]+/g, " ")
    .replace(/\w\S*/g, function (word) {
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
    });
}

function keyFromTitle(title) {
  return safeName(title || "records").replace(/_+/g, "_");
}

function singular(value) {
  const text = String(value || "").trim();
  if (text.endsWith("ies")) return text.slice(0, -3) + "y";
  if (text.endsWith("ses")) return text.slice(0, -2);
  if (text.endsWith("s")) return text.slice(0, -1);
  return text;
}

async function readHistory() {
  try {
    const history = await fs.readJson(HISTORY_FILE);
    return Array.isArray(history) ? history : [];
  } catch {
    return [];
  }
}

async function writeHistory(history) {
  await fs.writeJson(HISTORY_FILE, history.slice(0, 300), { spaces: 2 });
}

async function saveHistory(entry) {
  const history = await readHistory();
  history.unshift(entry);
  await writeHistory(history);
}

function field(key, label, type = "text", extra = {}) {
  return {
    key,
    label,
    type,
    required: Boolean(extra.required),
    options: extra.options || [],
    relation: extra.relation || null
  };
}

function relationField(key, label, moduleKey) {
  return field(key, label, "relation", {
    relation: {
      module: moduleKey
    }
  });
}

function statusField(options) {
  return field("status", "Status", "select", {
    required: true,
    options: options || ["Active", "Pending", "Completed", "Inactive"]
  });
}

function baseFields(entityName) {
  return [
    field("name", entityName + " Name", "text", { required: true }),
    field("email", "Email", "email"),
    field("phone", "Phone", "text"),
    field("description", "Description", "textarea"),
    statusField()
  ];
}

function module(title, fields) {
  return {
    key: keyFromTitle(title),
    title,
    fields: fields || baseFields(title)
  };
}

function inferTemplate(idea) {
  const text = String(idea || "").toLowerCase();

  if (text.includes("gym") || text.includes("fitness") || text.includes("member")) return "gym";
  if (text.includes("school") || text.includes("student") || text.includes("teacher")) return "school";
  if (text.includes("clinic") || text.includes("doctor") || text.includes("patient") || text.includes("hospital")) return "clinic";
  if (text.includes("inventory") || text.includes("stock") || text.includes("warehouse")) return "inventory";
  if (text.includes("construction") || text.includes("contractor") || text.includes("site")) return "construction";
  if (text.includes("law") || text.includes("case") || text.includes("lawyer")) return "law_firm";
  if (text.includes("hotel") || text.includes("room") || text.includes("booking")) return "hotel";
  if (text.includes("transport") || text.includes("vehicle") || text.includes("fleet") || text.includes("shipment")) return "transport";
  if (text.includes("crm") || text.includes("customer") || text.includes("lead")) return "crm";
  if (text.includes("restaurant") || text.includes("pos") || text.includes("food")) return "restaurant";
  if (text.includes("ecommerce") || text.includes("shop") || text.includes("store")) return "ecommerce";
  if (text.includes("hr") || text.includes("employee") || text.includes("payroll")) return "hr";

  return "universal";
}

function getFallbackConfig(idea, template, size, projectName) {
  const selected = template && template !== "auto" ? template : inferTemplate(idea);

  const configs = {
    gym: {
      appName: "Gym Management Pro",
      description: "A connected gym management system with members, trainers, packages, attendance, payments, reports and workout plans.",
      modules: [
        module("Trainers", [
          field("name", "Trainer Name", "text", { required: true }),
          field("specialty", "Specialty", "text"),
          field("phone", "Phone", "text"),
          field("email", "Email", "email"),
          statusField(["Active", "On Leave", "Inactive"])
        ]),
        module("Packages", [
          field("name", "Package Name", "text", { required: true }),
          field("price", "Price", "number", { required: true }),
          field("duration", "Duration", "text"),
          field("description", "Description", "textarea"),
          statusField(["Active", "Inactive"])
        ]),
        module("Members", [
          field("name", "Member Name", "text", { required: true }),
          field("phone", "Phone", "text"),
          field("email", "Email", "email"),
          relationField("trainerId", "Assigned Trainer", "trainers"),
          relationField("packageId", "Membership Package", "packages"),
          field("joinDate", "Join Date", "date"),
          statusField(["Active", "Pending", "Expired", "Inactive"])
        ]),
        module("Workout Plans", [
          field("name", "Plan Name", "text", { required: true }),
          relationField("memberId", "Member", "members"),
          relationField("trainerId", "Trainer", "trainers"),
          field("goal", "Goal", "text"),
          field("description", "Workout Details", "textarea"),
          statusField(["Active", "Completed", "Paused"])
        ]),
        module("Attendance", [
          relationField("memberId", "Member", "members"),
          relationField("trainerId", "Trainer", "trainers"),
          field("date", "Date", "date", { required: true }),
          field("checkIn", "Check In Time", "text"),
          statusField(["Present", "Absent", "Late"])
        ]),
        module("Payments", [
          relationField("memberId", "Member", "members"),
          relationField("packageId", "Package", "packages"),
          field("amount", "Amount", "number", { required: true }),
          field("paymentDate", "Payment Date", "date"),
          statusField(["Paid", "Unpaid", "Partial"])
        ])
      ]
    },

    construction: {
      appName: "Construction Management Pro",
      description: "A connected construction management system with clients, projects, workers, materials, tasks, payments and reports.",
      modules: [
        module("Clients", baseFields("Client")),
        module("Projects", [
          field("name", "Project Name", "text", { required: true }),
          relationField("clientId", "Client", "clients"),
          field("location", "Location", "text"),
          field("startDate", "Start Date", "date"),
          statusField(["Active", "Pending", "Completed", "On Hold"])
        ]),
        module("Workers", [
          field("name", "Worker Name", "text", { required: true }),
          field("phone", "Phone", "text"),
          field("skill", "Skill", "text"),
          relationField("projectId", "Assigned Project", "projects"),
          statusField(["Active", "On Leave", "Inactive"])
        ]),
        module("Materials", [
          field("name", "Material Name", "text", { required: true }),
          relationField("projectId", "Project", "projects"),
          field("quantity", "Quantity", "number"),
          field("cost", "Cost", "number"),
          statusField(["Available", "Used", "Ordered"])
        ]),
        module("Tasks", [
          field("name", "Task Name", "text", { required: true }),
          relationField("projectId", "Project", "projects"),
          relationField("workerId", "Worker", "workers"),
          field("dueDate", "Due Date", "date"),
          statusField(["Pending", "In Progress", "Completed"])
        ]),
        module("Payments", [
          relationField("clientId", "Client", "clients"),
          relationField("projectId", "Project", "projects"),
          field("amount", "Amount", "number"),
          statusField(["Paid", "Unpaid", "Partial"])
        ])
      ]
    },

    school: {
      appName: "School Management Pro",
      description: "A connected school management system with students, teachers, classes, fees, attendance, results and reports.",
      modules: [
        module("Teachers", baseFields("Teacher")),
        module("Classes", [
          field("name", "Class Name", "text", { required: true }),
          field("section", "Section", "text"),
          relationField("classTeacherId", "Class Teacher", "teachers"),
          statusField(["Active", "Inactive"])
        ]),
        module("Students", [
          field("name", "Student Name", "text", { required: true }),
          field("guardianName", "Guardian Name", "text"),
          field("phone", "Phone", "text"),
          relationField("classId", "Class", "classes"),
          relationField("teacherId", "Teacher", "teachers"),
          statusField(["Active", "Pending", "Graduated", "Inactive"])
        ]),
        module("Fees", [
          relationField("studentId", "Student", "students"),
          relationField("classId", "Class", "classes"),
          field("amount", "Amount", "number", { required: true }),
          field("dueDate", "Due Date", "date"),
          statusField(["Paid", "Unpaid", "Partial"])
        ]),
        module("Attendance", [
          relationField("studentId", "Student", "students"),
          relationField("classId", "Class", "classes"),
          field("date", "Date", "date"),
          statusField(["Present", "Absent", "Late"])
        ]),
        module("Results", [
          relationField("studentId", "Student", "students"),
          relationField("classId", "Class", "classes"),
          field("subject", "Subject", "text"),
          field("marks", "Marks", "number"),
          statusField(["Pass", "Fail", "Pending"])
        ])
      ]
    },

    clinic: {
      appName: "Clinic Manager Pro",
      description: "A connected clinic system with patients, doctors, appointments, prescriptions, billing and reports.",
      modules: [
        module("Doctors", baseFields("Doctor")),
        module("Patients", baseFields("Patient")),
        module("Appointments", [
          relationField("patientId", "Patient", "patients"),
          relationField("doctorId", "Doctor", "doctors"),
          field("date", "Appointment Date", "date"),
          field("description", "Reason", "textarea"),
          statusField(["Scheduled", "Completed", "Cancelled"])
        ]),
        module("Prescriptions", [
          relationField("patientId", "Patient", "patients"),
          relationField("doctorId", "Doctor", "doctors"),
          field("medicine", "Medicine", "textarea"),
          field("notes", "Notes", "textarea"),
          statusField(["Active", "Completed"])
        ]),
        module("Billing", [
          relationField("patientId", "Patient", "patients"),
          relationField("doctorId", "Doctor", "doctors"),
          field("amount", "Amount", "number"),
          statusField(["Paid", "Unpaid", "Partial"])
        ])
      ]
    },

    hotel: {
      appName: "Hotel Management Pro",
      description: "A connected hotel management system with guests, rooms, bookings, staff, services, payments and reports.",
      modules: [
        module("Guests", baseFields("Guest")),
        module("Rooms", [
          field("name", "Room Name/Number", "text", { required: true }),
          field("type", "Room Type", "select", { options: ["Single", "Double", "Suite", "Deluxe"] }),
          field("price", "Price", "number"),
          statusField(["Available", "Booked", "Maintenance"])
        ]),
        module("Bookings", [
          relationField("guestId", "Guest", "guests"),
          relationField("roomId", "Room", "rooms"),
          field("checkIn", "Check In", "date"),
          field("checkOut", "Check Out", "date"),
          statusField(["Booked", "Checked In", "Checked Out", "Cancelled"])
        ]),
        module("Staff", baseFields("Staff")),
        module("Services", [
          field("name", "Service Name", "text", { required: true }),
          relationField("bookingId", "Booking", "bookings"),
          field("amount", "Amount", "number"),
          statusField(["Requested", "Completed", "Cancelled"])
        ]),
        module("Payments", [
          relationField("guestId", "Guest", "guests"),
          relationField("bookingId", "Booking", "bookings"),
          field("amount", "Amount", "number"),
          statusField(["Paid", "Unpaid", "Partial"])
        ])
      ]
    },

    inventory: {
      appName: "Inventory Control Pro",
      description: "A connected inventory system with products, categories, suppliers, purchases, sales and reports.",
      modules: [
        module("Categories", baseFields("Category")),
        module("Suppliers", baseFields("Supplier")),
        module("Products", [
          field("name", "Product Name", "text", { required: true }),
          field("sku", "SKU", "text"),
          relationField("categoryId", "Category", "categories"),
          relationField("supplierId", "Supplier", "suppliers"),
          field("quantity", "Quantity", "number"),
          field("price", "Price", "number"),
          statusField(["In Stock", "Low Stock", "Out of Stock"])
        ]),
        module("Purchases", [
          relationField("productId", "Product", "products"),
          relationField("supplierId", "Supplier", "suppliers"),
          field("quantity", "Quantity", "number"),
          field("amount", "Amount", "number"),
          statusField(["Received", "Pending", "Cancelled"])
        ]),
        module("Sales", [
          relationField("productId", "Product", "products"),
          field("customer", "Customer", "text"),
          field("quantity", "Quantity", "number"),
          field("amount", "Amount", "number"),
          statusField(["Completed", "Pending", "Returned"])
        ])
      ]
    },

    law_firm: {
      appName: "Law Firm Case Manager Pro",
      description: "A connected law firm system with clients, cases, lawyers, hearings, documents, payments and reports.",
      modules: [
        module("Clients", baseFields("Client")),
        module("Lawyers", baseFields("Lawyer")),
        module("Cases", [
          field("name", "Case Title", "text", { required: true }),
          relationField("clientId", "Client", "clients"),
          relationField("lawyerId", "Assigned Lawyer", "lawyers"),
          field("caseNumber", "Case Number", "text"),
          field("description", "Case Details", "textarea"),
          statusField(["Open", "Pending", "Closed"])
        ]),
        module("Hearings", [
          relationField("caseId", "Case", "cases"),
          relationField("lawyerId", "Lawyer", "lawyers"),
          field("date", "Hearing Date", "date"),
          field("notes", "Notes", "textarea"),
          statusField(["Scheduled", "Completed", "Delayed"])
        ]),
        module("Documents", [
          field("name", "Document Name", "text", { required: true }),
          relationField("caseId", "Case", "cases"),
          field("description", "Description", "textarea"),
          statusField(["Draft", "Filed", "Approved"])
        ]),
        module("Payments", [
          relationField("clientId", "Client", "clients"),
          relationField("caseId", "Case", "cases"),
          field("amount", "Amount", "number"),
          statusField(["Paid", "Unpaid", "Partial"])
        ])
      ]
    },

    universal: {
      appName: projectName || "Universal Connected Business App",
      description: "A connected business application generated from the user's idea with SQLite database, reports, relationships, CRUD and exports.",
      modules: [
        module("Clients", baseFields("Client")),
        module("Projects", [
          field("name", "Project Name", "text", { required: true }),
          relationField("clientId", "Client", "clients"),
          field("description", "Description", "textarea"),
          statusField(["Active", "Pending", "Completed", "Inactive"])
        ]),
        module("Tasks", [
          field("name", "Task Name", "text", { required: true }),
          relationField("projectId", "Project", "projects"),
          relationField("clientId", "Client", "clients"),
          field("dueDate", "Due Date", "date"),
          statusField(["Pending", "In Progress", "Completed"])
        ]),
        module("Payments", [
          relationField("clientId", "Client", "clients"),
          relationField("projectId", "Project", "projects"),
          field("amount", "Amount", "number"),
          statusField(["Paid", "Unpaid", "Partial"])
        ]),
        module("Reports", [
          field("name", "Report Name", "text", { required: true }),
          relationField("projectId", "Project", "projects"),
          field("description", "Description", "textarea"),
          statusField(["Draft", "Completed", "Archived"])
        ])
      ]
    }
  };

  const config = configs[selected] || configs.universal;

  return {
    appName: titleCase(projectName || config.appName),
    description: config.description,
    idea,
    template: selected,
    size: size || "medium",
    modules: config.modules,
    aiBlueprint: ""
  };
}

function cleanAiJson(text) {
  const raw = String(text || "").trim();
  const withoutFence = raw.replace(/^```json/i, "").replace(/^```/i, "").replace(/```$/i, "").trim();
  const firstBrace = withoutFence.indexOf("{");
  const lastBrace = withoutFence.lastIndexOf("}");

  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return withoutFence.slice(firstBrace, lastBrace + 1);
  }

  return withoutFence;
}

function normalizeField(rawField) {
  const type = ["text", "email", "number", "date", "textarea", "select", "relation"].includes(rawField.type)
    ? rawField.type
    : "text";

  const key = keyFromTitle(rawField.key || rawField.label || "field");

  const normalized = {
    key,
    label: rawField.label || titleCase(key),
    type,
    required: Boolean(rawField.required),
    options: Array.isArray(rawField.options) ? rawField.options : [],
    relation: null
  };

  if (type === "relation" && rawField.relation && rawField.relation.module) {
    normalized.relation = {
      module: keyFromTitle(rawField.relation.module)
    };
  }

  return normalized;
}

function hasRelationTo(moduleItem, targetKey) {
  return moduleItem.fields.some((fieldItem) => {
    return fieldItem.type === "relation" && fieldItem.relation && fieldItem.relation.module === targetKey;
  });
}

function addRelationIfPossible(moduleItem, targetModule, label) {
  if (!targetModule) return;
  if (moduleItem.key === targetModule.key) return;
  if (hasRelationTo(moduleItem, targetModule.key)) return;

  const baseKey = singular(targetModule.key) + "Id";
  let finalKey = baseKey;
  let count = 2;

  while (moduleItem.fields.some((item) => item.key === finalKey)) {
    finalKey = baseKey + count;
    count += 1;
  }

  moduleItem.fields.splice(
    Math.min(2, moduleItem.fields.length),
    0,
    relationField(finalKey, label || titleCase(singular(targetModule.title)), targetModule.key)
  );
}

function findModuleByAny(modules, words) {
  return modules.find((mod) => {
    const text = (mod.key + " " + mod.title).toLowerCase();
    return words.some((word) => text.includes(word));
  });
}

function autoConnectModules(modules) {
  const cloned = JSON.parse(JSON.stringify(modules));

  const clients = findModuleByAny(cloned, ["client", "customer", "guest", "patient", "student", "member"]);
  const users = findModuleByAny(cloned, ["employee", "worker", "staff", "trainer", "teacher", "doctor", "lawyer", "agent", "driver"]);
  const projects = findModuleByAny(cloned, ["project", "case", "booking", "order", "shipment", "job", "property", "room"]);
  const products = findModuleByAny(cloned, ["product", "item", "material", "inventory", "package", "service"]);

  cloned.forEach((mod) => {
    const key = mod.key.toLowerCase();

    if (key.includes("project") || key.includes("case") || key.includes("booking") || key.includes("order") || key.includes("job") || key.includes("shipment")) {
      addRelationIfPossible(mod, clients, clients ? singular(clients.title) : "Client");
    }

    if (key.includes("task") || key.includes("work") || key.includes("assignment")) {
      addRelationIfPossible(mod, projects, projects ? singular(projects.title) : "Project");
      addRelationIfPossible(mod, users, users ? singular(users.title) : "Assigned User");
      addRelationIfPossible(mod, clients, clients ? singular(clients.title) : "Client");
    }

    if (key.includes("payment") || key.includes("invoice") || key.includes("billing") || key.includes("fee")) {
      addRelationIfPossible(mod, clients, clients ? singular(clients.title) : "Client");
      addRelationIfPossible(mod, projects, projects ? singular(projects.title) : "Project");
      addRelationIfPossible(mod, products, products ? singular(products.title) : "Item");
    }

    if (key.includes("attendance") || key.includes("visit") || key.includes("appointment") || key.includes("hearing")) {
      addRelationIfPossible(mod, clients, clients ? singular(clients.title) : "Person");
      addRelationIfPossible(mod, users, users ? singular(users.title) : "Staff");
      addRelationIfPossible(mod, projects, projects ? singular(projects.title) : "Related Record");
    }

    if (key.includes("document") || key.includes("file") || key.includes("report") || key.includes("note")) {
      addRelationIfPossible(mod, clients, clients ? singular(clients.title) : "Client");
      addRelationIfPossible(mod, projects, projects ? singular(projects.title) : "Project");
    }

    if (key.includes("product") || key.includes("material") || key.includes("service")) {
      const category = findModuleByAny(cloned, ["category"]);
      const supplier = findModuleByAny(cloned, ["supplier", "vendor"]);
      addRelationIfPossible(mod, category, "Category");
      addRelationIfPossible(mod, supplier, "Supplier");
    }

    if (key.includes("member") || key.includes("student") || key.includes("patient")) {
      addRelationIfPossible(mod, users, users ? singular(users.title) : "Assigned Staff");
      addRelationIfPossible(mod, products, products ? singular(products.title) : "Package");
    }
  });

  cloned.forEach((mod) => {
    mod.fields = mod.fields.slice(0, 12);
  });

  return cloned;
}

function normalizeConfig(config, fallback) {
  const safe = {
    appName: titleCase(config.appName || fallback.appName),
    description: config.description || fallback.description,
    idea: fallback.idea,
    template: config.template || fallback.template,
    size: fallback.size,
    modules: Array.isArray(config.modules) && config.modules.length ? config.modules : fallback.modules,
    aiBlueprint: config.aiBlueprint || ""
  };

  safe.modules = safe.modules
    .filter((item) => item && item.title)
    .slice(0, 12)
    .map((item) => {
      const title = titleCase(item.title);
      let fields = Array.isArray(item.fields) && item.fields.length ? item.fields.slice(0, 10) : baseFields(title);

      fields = fields.map(normalizeField);

      if (!fields.some((item) => item.key === "name")) {
        fields.unshift(field("name", singular(title) + " Name", "text", { required: true }));
      }

      if (!fields.some((item) => item.key === "status")) {
        fields.push(statusField());
      }

      return {
        key: keyFromTitle(item.key || title),
        title,
        fields
      };
    });

  safe.modules = autoConnectModules(safe.modules);

  return safe;
}

async function generateUniversalConfig(idea, template, size, projectName) {
  const fallback = getFallbackConfig(idea, template, size, projectName);

  if (FORCE_FALLBACK_ENGINE || !process.env.GROQ_API_KEY || process.env.GROQ_API_KEY === "your_groq_api_key_here") {
    fallback.aiBlueprint =
      "# V12 Supabase Auto-Port Database Engine\n\nGroq API key is missing, so AutoBuild used its built-in SQLite relationship and reports engine.";
    fallback.modules = autoConnectModules(fallback.modules);
    return fallback;
  }

  const prompt = `
You are AutoBuild AI Pro V12. Convert the user's app idea into a professional CONNECTED business/admin software configuration.

User idea:
${idea}

Project name:
${projectName || "Auto detected"}

Size:
${size || "medium"}

Return ONLY valid JSON. No markdown. No comments.

Schema:
{
  "appName": "Short professional app name",
  "description": "One sentence app description",
  "template": "category name",
  "modules": [
    {
      "key": "lowercase_plural_module_key",
      "title": "Module Title",
      "fields": [
        { "key": "name", "label": "Name", "type": "text", "required": true },
        { "key": "description", "label": "Description", "type": "textarea", "required": false },
        { "key": "clientId", "label": "Client", "type": "relation", "relation": { "module": "clients" }, "required": false },
        { "key": "amount", "label": "Amount", "type": "number", "required": false },
        { "key": "status", "label": "Status", "type": "select", "options": ["Active","Pending","Completed","Inactive"], "required": true }
      ]
    }
  ],
  "aiBlueprint": "Detailed markdown blueprint describing workflow, SQLite database tables, relationships and reports"
}

Strict rules:
- Build a real connected workflow, not isolated CRUD pages.
- Create 5 to 10 practical modules for this exact idea.
- Every module must have 4 to 9 fields.
- Use relation fields whenever records should connect.
- Relation module values must exactly match another module key.
- Every module must include name or title field.
- Every module must include status field.
- Field type must be one of: text, email, number, date, textarea, select, relation.
- Add payments/invoices module when money is involved.
- Add reports/documents module when useful.
- Add number fields such as amount, cost, price, quantity where reports need totals.
- Make it useful as a working local admin system with SQLite database.
`;

  try {
    const response = await axios.post(
      "https://api.groq.com/openai/v1/chat/completions",
      {
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: "Return valid JSON only." },
          { role: "user", content: prompt }
        ],
        temperature: 0.18,
        max_tokens: 4500
      },
      {
        headers: {
          Authorization: "Bearer " + process.env.GROQ_API_KEY,
          "Content-Type": "application/json"
        },
        timeout: AI_TIMEOUT_MS
      }
    );

    const content = response.data.choices[0].message.content;
    const parsed = JSON.parse(cleanAiJson(content));
    return normalizeConfig(parsed, fallback);
  } catch (error) {
    console.error("AI config failed, using fallback engine:", error.response?.data || error.message);
    fallback.aiBlueprint =
      "# AI Config Failed\n\nAutoBuild used the built-in V12 Supabase Auto-Port reports and relationship engine.\n\nError: " +
      (error.response?.data?.error?.message || error.message);
    fallback.modules = autoConnectModules(fallback.modules);
    return fallback;
  }
}

function generateFrontendPackage() {
  return JSON.stringify(
    {
      scripts: {
        dev: "vite --host 127.0.0.1",
        build: "vite build",
        preview: "vite preview --host 127.0.0.1"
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


function generateFrontendIndex(config) {
  return `<!doctype html>
<html>
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${config.appName}</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.jsx"></script>
  </body>
</html>`;
}

function generateMainJsx() {
  return `import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);`;
}

function generateFrontendApp(config) {
  return `import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Database,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  GitBranch,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Plus,
  Printer,
  RefreshCcw,
  Save,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Trash2,
  User,
  UserRound,
  X,
  Zap
} from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5001";

function App() {
  const [meta, setMeta] = useState(null);
  const [authUser, setAuthUser] = useState(() => {
    const saved = localStorage.getItem("authUser");
    return saved ? JSON.parse(saved) : null;
  });
  const [loginForm, setLoginForm] = useState({ username: "admin", password: "admin123" });
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState("");
  const [activeModule, setActiveModule] = useState("dashboard");
  const [records, setRecords] = useState([]);
  const [database, setDatabase] = useState({});
  const [reports, setReports] = useState(null);
  const [health, setHealth] = useState("Checking backend...");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [notification, setNotification] = useState("");
  const [selectedRecord, setSelectedRecord] = useState(null);

  const currentModule = useMemo(() => {
    if (!meta) return null;
    return meta.modules.find((item) => item.key === activeModule);
  }, [meta, activeModule]);

  const relationFields = useMemo(() => {
    if (!currentModule) return [];
    return currentModule.fields.filter((field) => field.type === "relation" && field.relation?.module);
  }, [currentModule]);

  const filteredRecords = useMemo(() => {
    const text = search.toLowerCase();
    return records.filter((item) => JSON.stringify(item).toLowerCase().includes(text));
  }, [records, search]);

  const totalRecords = useMemo(() => {
    if (!database || !database.modules) return 0;
    return Object.values(database.modules).reduce((sum, list) => sum + list.length, 0);
  }, [database]);

  const totalRelations = useMemo(() => {
    if (!meta) return 0;
    return meta.modules.reduce((sum, mod) => {
      return sum + mod.fields.filter((field) => field.type === "relation").length;
    }, 0);
  }, [meta]);

  function showNote(text) {
    setNotification(text);
    setTimeout(() => setNotification(""), 2500);
  }

  async function loadMeta() {
    const res = await fetch(API_URL + "/api/meta");
    const data = await res.json();
    setMeta(data.meta);
  }

  async function loadHealth() {
    try {
      const res = await fetch(API_URL + "/api/health");
      const data = await res.json();
      setHealth(data.message);
    } catch {
      setHealth("Backend not connected");
    }
  }

  async function loadDatabase() {
    const res = await fetch(API_URL + "/api/database");
    const data = await res.json();
    setDatabase(data.database || {});
  }

  async function loadReports() {
    const res = await fetch(API_URL + "/api/reports");
    const data = await res.json();
    setReports(data.reports || null);
  }

  async function loadRecords(moduleKey) {
    if (!moduleKey || moduleKey === "dashboard" || moduleKey === "database" || moduleKey === "settings" || moduleKey === "relationships" || moduleKey === "reports") return;
    const res = await fetch(API_URL + "/api/modules/" + moduleKey);
    const data = await res.json();
    setRecords(data.records || []);
  }

  useEffect(() => {
    loadMeta();
    loadHealth();
    loadDatabase();
    loadReports();
  }, []);

  useEffect(() => {
    setSelectedRecord(null);
    loadRecords(activeModule);
  }, [activeModule]);

  async function login(e) {
    e.preventDefault();
    setLoginError("");

    try {
      const res = await fetch(API_URL + "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(loginForm)
      });

      const data = await res.json();

      if (!data.success) {
        setLoginError(data.error || "Invalid login");
        return;
      }

      localStorage.setItem("authUser", JSON.stringify(data.user));
      setAuthUser(data.user);
      showNote("Login successful");
    } catch {
      setLoginError("Backend not connected");
    }
  }

  function logout() {
    localStorage.removeItem("authUser");
    setAuthUser(null);
    setActiveModule("dashboard");
  }

  function getRelationList(field) {
    if (!field.relation?.module) return [];
    return database.modules?.[field.relation.module] || [];
  }

  function getRecordLabel(record) {
    if (!record) return "Unknown";
    return record.name || record.title || record.email || "Record " + record.id;
  }

  function getRelationLabel(field, value) {
    if (!value) return "-";
    const list = getRelationList(field);
    const found = list.find((item) => String(item.id) === String(value));
    return found ? getRecordLabel(found) : "Missing linked record";
  }

  function displayValue(field, record) {
    const value = record[field.key];

    if (field.type === "relation") {
      return getRelationLabel(field, value);
    }

    if (!value) return "-";
    return String(value);
  }

  function getRelatedRecords(record) {
    if (!meta || !record || !currentModule) return [];

    const results = [];

    meta.modules.forEach((mod) => {
      const links = mod.fields.filter((field) => {
        return field.type === "relation" && field.relation?.module === currentModule.key;
      });

      if (!links.length) return;

      const list = database.modules?.[mod.key] || [];

      links.forEach((linkField) => {
        const matched = list.filter((item) => String(item[linkField.key]) === String(record.id));

        if (matched.length) {
          results.push({
            moduleTitle: mod.title,
            moduleKey: mod.key,
            fieldLabel: linkField.label,
            records: matched
          });
        }
      });
    });

    return results;
  }

  function emptyForm(module) {
    const next = {};

    module.fields.forEach((field) => {
      if (field.type === "select") {
        next[field.key] = field.options?.[0] || "Active";
      } else if (field.type === "relation") {
        const list = getRelationList(field);
        next[field.key] = list[0]?.id || "";
      } else if (field.type === "date") {
        next[field.key] = new Date().toISOString().slice(0, 10);
      } else {
        next[field.key] = "";
      }
    });

    return next;
  }

  function startCreate() {
    if (!currentModule) return;
    setEditing({ mode: "create" });
    setForm(emptyForm(currentModule));
  }

  function startEdit(record) {
    setEditing({ mode: "edit", id: record.id });
    setForm({ ...record });
  }

  async function saveRecord(e) {
    e.preventDefault();

    const method = editing.mode === "edit" ? "PUT" : "POST";
    const url =
      editing.mode === "edit"
        ? API_URL + "/api/modules/" + activeModule + "/" + editing.id
        : API_URL + "/api/modules/" + activeModule;

    const res = await fetch(url, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-user-id": authUser?.id || ""
      },
      body: JSON.stringify(form)
    });

    const data = await res.json();

    if (data.success) {
      setEditing(null);
      await loadRecords(activeModule);
      await loadDatabase();
      await loadReports();
      showNote(editing.mode === "edit" ? "Record updated" : "Record created");
    }
  }

  async function deleteRecord(id) {
    const ok = confirm("Delete this record?");
    if (!ok) return;

    const res = await fetch(API_URL + "/api/modules/" + activeModule + "/" + id, {
      method: "DELETE",
      headers: { "x-user-id": authUser?.id || "" }
    });

    const data = await res.json();

    if (data.success) {
      await loadRecords(activeModule);
      await loadDatabase();
      await loadReports();
      showNote("Record deleted");
    }
  }

  async function resetDatabase() {
    const ok = confirm("Reset SQLite database to starter data?");
    if (!ok) return;

    const res = await fetch(API_URL + "/api/database/reset", {
      method: "POST",
      headers: { "x-user-id": authUser?.id || "" }
    });

    const data = await res.json();

    if (data.success) {
      await loadDatabase();
      await loadReports();
      await loadRecords(activeModule);
      showNote("SQLite database reset");
    }
  }

  function exportDatabase() {
    window.open(API_URL + "/api/database/export", "_blank");
  }

  function exportModuleCsv(moduleKey) {
    window.open(API_URL + "/api/modules/" + moduleKey + "/export.csv", "_blank");
  }

  function printReport() {
    window.print();
  }

  if (!meta) {
    return (
      <div className="loading">
        <div className="orb"></div>
        <h1>Loading generated app...</h1>
      </div>
    );
  }

  if (!authUser) {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="orb"></div>
          <p className="eyebrow">SQLITE POWERED APP</p>
          <h1>{meta.appName}</h1>
          <p>{meta.description}</p>

          <form onSubmit={login}>
            <label>Username</label>
            <div className="input-icon">
              <User size={17} />
              <input
                value={loginForm.username}
                onChange={(e) => setLoginForm({ ...loginForm, username: e.target.value })}
                placeholder="admin"
              />
            </div>

            <label>Password</label>
            <div className="input-icon">
              <Lock size={17} />
              <input
                type={showPassword ? "text" : "password"}
                value={loginForm.password}
                onChange={(e) => setLoginForm({ ...loginForm, password: e.target.value })}
                placeholder="admin123"
              />
              <button type="button" onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>

            {loginError && <div className="login-error">{loginError}</div>}

            <div className="login-box">
              <span>Default Admin</span>
              <strong>Username: admin | Password: admin123</strong>
            </div>

            <button className="login-btn">
              <ShieldCheck size={20} />
              Login to Dashboard
            </button>
          </form>
        </div>
      </div>
    );
  }

  const visibleFields = currentModule?.fields?.slice(0, 4) || [];

  return (
    <div className="app">
      {notification && <div className="toast">{notification}</div>}

      <aside className="sidebar">
        <div className="brand">
          <div className="brand-orb"></div>
          <div>
            <h1>{meta.appName}</h1>
            <p>SQLite Business System</p>
          </div>
        </div>

        <div className="user-card">
          <UserRound size={18} />
          <div>
            <strong>{authUser.name}</strong>
            <span>{authUser.role}</span>
          </div>
        </div>

        <nav>
          <button className={activeModule === "dashboard" ? "active" : ""} onClick={() => setActiveModule("dashboard")}>
            <LayoutDashboard size={17} />
            Dashboard
          </button>

          {meta.modules.map((item) => (
            <button className={activeModule === item.key ? "active" : ""} onClick={() => setActiveModule(item.key)} key={item.key}>
              <FileText size={17} />
              {item.title}
            </button>
          ))}

          <button className={activeModule === "relationships" ? "active" : ""} onClick={() => setActiveModule("relationships")}>
            <GitBranch size={17} />
            Relationships
          </button>

          <button className={activeModule === "reports" ? "active" : ""} onClick={() => setActiveModule("reports")}>
            <BarChart3 size={17} />
            Reports
          </button>

          <button className={activeModule === "database" ? "active" : ""} onClick={() => setActiveModule("database")}>
            <Database size={17} />
            SQLite DB
          </button>

          <button className={activeModule === "settings" ? "active" : ""} onClick={() => setActiveModule("settings")}>
            <Settings size={17} />
            Settings
          </button>
        </nav>

        <button className="logout" onClick={logout}>
          <LogOut size={17} />
          Logout
        </button>
      </aside>

      <main className="main">
        <section className="topbar">
          <div>
            <p className="eyebrow">
              <Zap size={15} />
              SQLITE FULL STACK SYSTEM
            </p>
            <h2>
              {activeModule === "dashboard"
                ? "Dashboard"
                : activeModule === "database"
                ? "SQLite Database"
                : activeModule === "settings"
                ? "Settings"
                : activeModule === "relationships"
                ? "Relationships"
                : activeModule === "reports"
                ? "Reports"
                : currentModule?.title}
            </h2>
          </div>

          <div className="backend-pill">
            <Server size={17} />
            {health}
          </div>
        </section>

        {activeModule === "dashboard" && (
          <>
            <section className="stats">
              <div>
                <BarChart3 size={22} />
                <span>Total Records</span>
                <strong>{totalRecords}</strong>
              </div>
              <div>
                <Database size={22} />
                <span>Database</span>
                <strong>SQLite</strong>
              </div>
              <div>
                <GitBranch size={22} />
                <span>Relationships</span>
                <strong>{totalRelations}</strong>
              </div>
              <div>
                <ShieldCheck size={22} />
                <span>User Role</span>
                <strong>{authUser.role}</strong>
              </div>
            </section>

            <section className="dashboard-grid">
              <div className="panel big">
                <h3>System Overview</h3>
                <p>{meta.description}</p>
                <div className="feature-grid">
                  <div>SQLite Database</div>
                  <div>Connected Tables</div>
                  <div>Reports + CSV</div>
                  <div>Print Reports</div>
                  <div>Related Record View</div>
                  <div>One-Click Launcher</div>
                </div>
              </div>

              <div className="panel">
                <h3>Quick Open</h3>
                <div className="module-list">
                  {meta.modules.slice(0, 8).map((item) => (
                    <button key={item.key} onClick={() => setActiveModule(item.key)}>
                      {item.title}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        {currentModule && (
          <section className="content-layout">
            <div className="panel">
              <div className="records-head">
                <div>
                  <h3>{currentModule.title} Records</h3>
                  <p>Data is stored in a real local SQLite database.</p>
                </div>

                <div className="actions">
                  <div className="search-box">
                    <Search size={16} />
                    <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search..." />
                  </div>

                  <button onClick={() => exportModuleCsv(activeModule)}>
                    <Download size={17} />
                    CSV
                  </button>

                  <button className="primary-btn" onClick={startCreate}>
                    <Plus size={17} />
                    Add Record
                  </button>
                </div>
              </div>

              {relationFields.length > 0 && (
                <div className="relation-strip">
                  {relationFields.map((field) => (
                    <span key={field.key}>
                      <Link2 size={14} />
                      {field.label} → {meta.modules.find((m) => m.key === field.relation.module)?.title || field.relation.module}
                    </span>
                  ))}
                </div>
              )}

              <div className="table">
                <div className="table-row table-head dynamic">
                  {visibleFields.map((field) => (
                    <span key={field.key}>{field.label}</span>
                  ))}
                  <span>Actions</span>
                </div>

                {filteredRecords.map((item) => (
                  <div className="table-row dynamic" key={item.id}>
                    {visibleFields.map((field) => (
                      <span key={field.key}>
                        {field.type === "relation" ? (
                          <b className="relation-pill">{displayValue(field, item)}</b>
                        ) : field.key === "status" ? (
                          <b>{displayValue(field, item)}</b>
                        ) : (
                          displayValue(field, item)
                        )}
                      </span>
                    ))}

                    <span className="row-actions">
                      <button onClick={() => setSelectedRecord(item)}>View</button>
                      <button onClick={() => startEdit(item)}><Edit3 size={15} /></button>
                      <button onClick={() => deleteRecord(item.id)}><Trash2 size={15} /></button>
                    </span>
                  </div>
                ))}
              </div>

              {filteredRecords.length === 0 && <div className="empty">No records found.</div>}
            </div>

            <div className="panel relation-panel">
              <h3>Record Relationship View</h3>

              {!selectedRecord ? (
                <p>Select a record from the table to see connected records.</p>
              ) : (
                <>
                  <div className="selected-card">
                    <h4>{getRecordLabel(selectedRecord)}</h4>
                    <p>ID: {selectedRecord.id}</p>
                  </div>

                  <div className="relation-list">
                    {getRelatedRecords(selectedRecord).length === 0 ? (
                      <p>No connected child records found.</p>
                    ) : (
                      getRelatedRecords(selectedRecord).map((group, index) => (
                        <div className="relation-group" key={index}>
                          <h4>{group.moduleTitle}</h4>
                          <small>Connected by {group.fieldLabel}</small>

                          {group.records.map((record) => (
                            <button key={record.id} onClick={() => setActiveModule(group.moduleKey)}>
                              {getRecordLabel(record)}
                            </button>
                          ))}
                        </div>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          </section>
        )}

        {activeModule === "relationships" && (
          <section className="panel">
            <h3>System Relationships</h3>
            <p>This shows how SQLite tables are connected to each other.</p>

            <div className="relationship-map">
              {meta.modules.map((mod) => {
                const links = mod.fields.filter((field) => field.type === "relation");

                return (
                  <div className="relationship-card" key={mod.key}>
                    <h4>{mod.title}</h4>

                    {links.length === 0 ? (
                      <p>No outgoing relationships.</p>
                    ) : (
                      links.map((field) => (
                        <div className="relationship-line" key={field.key}>
                          <span>{field.label}</span>
                          <strong>→</strong>
                          <b>{meta.modules.find((m) => m.key === field.relation.module)?.title || field.relation.module}</b>
                        </div>
                      ))
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {activeModule === "reports" && (
          <section className="panel printable">
            <div className="records-head">
              <div>
                <h3>Business Reports</h3>
                <p>Reports are generated from SQLite tables.</p>
              </div>

              <div className="actions">
                <button onClick={loadReports}><RefreshCcw size={17} /> Refresh</button>
                <button onClick={printReport}><Printer size={17} /> Print</button>
                <button onClick={exportDatabase}><Download size={17} /> Export DB</button>
              </div>
            </div>

            {!reports ? (
              <div className="empty">Loading reports...</div>
            ) : (
              <>
                <section className="stats report-stats">
                  <div>
                    <BarChart3 size={22} />
                    <span>Total Records</span>
                    <strong>{reports.totalRecords}</strong>
                  </div>
                  <div>
                    <Database size={22} />
                    <span>Total Modules</span>
                    <strong>{reports.totalModules}</strong>
                  </div>
                  <div>
                    <GitBranch size={22} />
                    <span>Total Relations</span>
                    <strong>{reports.totalRelations}</strong>
                  </div>
                  <div>
                    <Download size={22} />
                    <span>CSV Export</span>
                    <strong>Ready</strong>
                  </div>
                </section>

                <div className="report-grid">
                  {reports.modules.map((item) => (
                    <div className="report-card" key={item.key}>
                      <div className="report-head">
                        <h4>{item.title}</h4>
                        <button onClick={() => exportModuleCsv(item.key)}>
                          <Download size={15} />
                          CSV
                        </button>
                      </div>

                      <div className="mini-stats">
                        <span>Total</span>
                        <strong>{item.totalRecords}</strong>
                      </div>

                      <h5>Status Breakdown</h5>
                      {Object.keys(item.statusCounts).length === 0 ? (
                        <p>No status data.</p>
                      ) : (
                        Object.entries(item.statusCounts).map(([status, count]) => (
                          <div className="status-line" key={status}>
                            <span>{status}</span>
                            <b>{count}</b>
                          </div>
                        ))
                      )}

                      {Object.keys(item.numericTotals).length > 0 && (
                        <>
                          <h5>Numeric Totals</h5>
                          {Object.entries(item.numericTotals).map(([field, value]) => (
                            <div className="status-line" key={field}>
                              <span>{field}</span>
                              <b>{value}</b>
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {activeModule === "database" && (
          <section className="panel">
            <div className="records-head">
              <div>
                <h3>SQLite Database Manager</h3>
                <p>View current tables, export database snapshot, or reset SQLite data.</p>
              </div>

              <div className="actions">
                <button onClick={loadDatabase}><RefreshCcw size={17} /> Refresh</button>
                <button onClick={exportDatabase}><Download size={17} /> Export JSON</button>
                <button className="danger" onClick={resetDatabase}><Trash2 size={17} /> Reset</button>
              </div>
            </div>

            <pre className="db-view">{JSON.stringify(database, null, 2)}</pre>
          </section>
        )}

        {activeModule === "settings" && (
          <section className="panel">
            <h3>Settings</h3>
            <p>This generated app uses local authentication, SQLite database, relationship fields and reports.</p>

            <div className="settings-grid">
              <div>
                <span>App Name</span>
                <strong>{meta.appName}</strong>
              </div>
              <div>
                <span>Logged In User</span>
                <strong>{authUser.name}</strong>
              </div>
              <div>
                <span>Database Engine</span>
                <strong>SQLite</strong>
              </div>
              <div>
                <span>Database File</span>
                <strong>backend/data/database.sqlite</strong>
              </div>
            </div>
          </section>
        )}
      </main>

      {editing && currentModule && (
        <div className="modal-backdrop">
          <div className="modal">
            <div className="modal-head">
              <h3>{editing.mode === "edit" ? "Edit Record" : "Add Record"}</h3>
              <button onClick={() => setEditing(null)}><X size={18} /></button>
            </div>

            <form onSubmit={saveRecord}>
              {currentModule.fields.map((field) => (
                <div key={field.key}>
                  <label>{field.label}</label>

                  {field.type === "textarea" ? (
                    <textarea value={form[field.key] || ""} onChange={(e) => setForm({ ...form, [field.key]: e.target.value })} />
                  ) : field.type === "select" ? (
                    <select value={form[field.key] || ""} onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}>
                      {(field.options || ["Active", "Pending", "Completed", "Inactive"]).map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  ) : field.type === "relation" ? (
                    <select value={form[field.key] || ""} onChange={(e) => setForm({ ...form, [field.key]: e.target.value })}>
                      <option value="">Select {field.label}</option>
                      {getRelationList(field).map((record) => (
                        <option value={record.id} key={record.id}>
                          {getRecordLabel(record)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input type={field.type || "text"} value={form[field.key] || ""} onChange={(e) => setForm({ ...form, [field.key]: e.target.value })} />
                  )}
                </div>
              ))}

              <button className="submit-btn">
                <Save size={18} />
                Save Record
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;`;
}

function generateFrontendStyles() {
  return `* {
  box-sizing: border-box;
}

:root {
  --bg: #050914;
  --panel: rgba(8, 18, 38, 0.86);
  --line: rgba(92, 236, 255, 0.18);
  --line2: rgba(92, 236, 255, 0.34);
  --text: #effbff;
  --muted: #8db7d0;
  --cyan: #5cecff;
  --green: #54ffcb;
  --blue: #1f7aff;
  --danger: #ff7b9a;
}

body {
  margin: 0;
  min-height: 100vh;
  font-family: Inter, Segoe UI, Arial, sans-serif;
  background:
    radial-gradient(circle at 10% 0%, rgba(92, 236, 255, 0.18), transparent 28%),
    radial-gradient(circle at 90% 10%, rgba(31, 122, 255, 0.2), transparent 32%),
    radial-gradient(circle at 70% 95%, rgba(84, 255, 203, 0.1), transparent 28%),
    var(--bg);
  color: var(--text);
}

button, input, textarea, select {
  font-family: inherit;
}

.loading, .login-page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
}

.loading {
  text-align: center;
}

.login-card {
  width: 100%;
  max-width: 560px;
  padding: 38px;
  border-radius: 34px;
  border: 1px solid var(--line);
  background: rgba(5, 13, 30, 0.88);
  box-shadow: 0 30px 90px rgba(0,0,0,0.4);
}

.orb, .brand-orb {
  border-radius: 50%;
  background: radial-gradient(circle, white 0%, var(--cyan) 22%, var(--blue) 58%, #061020 100%);
  box-shadow: 0 0 36px rgba(92, 236, 255, 0.9);
  animation: pulse 2.5s infinite ease-in-out;
}

.orb {
  width: 96px;
  height: 96px;
  margin: 0 auto 22px;
}

.brand-orb {
  width: 56px;
  height: 56px;
  min-width: 56px;
}

.eyebrow {
  margin: 0 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--cyan);
  font-size: 12px;
  letter-spacing: 2px;
  font-weight: 900;
}

.login-card h1 {
  margin: 0;
  font-size: 36px;
  text-align: center;
}

.login-card p {
  color: var(--muted);
  line-height: 1.7;
  text-align: center;
}

.login-box {
  margin: 22px 0;
  padding: 18px;
  border-radius: 18px;
  background: rgba(92, 236, 255, 0.08);
  border: 1px solid var(--line);
  text-align: center;
}

.login-box span {
  display: block;
  color: var(--muted);
  font-size: 13px;
  margin-bottom: 6px;
}

.login-error {
  margin-top: 14px;
  color: var(--danger);
  border: 1px solid rgba(255, 123, 154, 0.25);
  background: rgba(255, 123, 154, 0.08);
  padding: 12px;
  border-radius: 14px;
}

.input-icon {
  display: grid;
  grid-template-columns: 24px 1fr 32px;
  align-items: center;
  gap: 10px;
  border: 1px solid var(--line);
  background: rgba(3, 10, 24, 0.82);
  border-radius: 15px;
  padding: 0 12px;
}

.input-icon input {
  border: 0;
  background: transparent;
  padding-left: 0;
}

.input-icon svg {
  color: var(--cyan);
}

.input-icon button {
  background: transparent;
  border: 0;
  color: white;
  cursor: pointer;
}

.login-btn, .submit-btn, .primary-btn {
  border: 0;
  color: #00111d;
  background: linear-gradient(135deg, var(--cyan), var(--green));
  padding: 14px 17px;
  border-radius: 15px;
  font-weight: 900;
  display: inline-flex;
  gap: 9px;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.login-btn {
  width: 100%;
  font-size: 16px;
}

.app {
  min-height: 100vh;
  display: grid;
  grid-template-columns: 315px 1fr;
}

.sidebar {
  padding: 26px;
  border-right: 1px solid var(--line);
  background: rgba(4, 10, 24, 0.92);
  height: 100vh;
  overflow: auto;
  position: sticky;
  top: 0;
}

.brand {
  display: flex;
  gap: 15px;
  align-items: center;
  margin-bottom: 20px;
}

.brand h1 {
  margin: 0;
  font-size: 18px;
}

.brand p {
  margin: 5px 0 0;
  color: var(--muted);
  font-size: 13px;
}

.user-card {
  display: flex;
  align-items: center;
  gap: 12px;
  border: 1px solid var(--line);
  background: rgba(92, 236, 255, 0.08);
  border-radius: 18px;
  padding: 14px;
  margin-bottom: 22px;
}

.user-card svg {
  color: var(--cyan);
}

.user-card strong {
  display: block;
}

.user-card span {
  display: block;
  color: var(--muted);
  font-size: 12px;
  margin-top: 3px;
}

nav {
  display: grid;
  gap: 9px;
}

nav button, .logout {
  color: #a8c8dc;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 15px;
  padding: 13px 14px;
  display: flex;
  align-items: center;
  gap: 11px;
  cursor: pointer;
  text-align: left;
}

nav button.active, nav button:hover {
  color: white;
  background: rgba(92, 236, 255, 0.1);
  border-color: var(--line2);
}

.logout {
  width: 100%;
  margin-top: 24px;
  color: #ff9db5;
  border-color: rgba(255, 157, 181, 0.16);
}

.main {
  padding: 30px;
}

.topbar {
  display: flex;
  justify-content: space-between;
  gap: 20px;
  align-items: center;
  padding: 28px;
  border-radius: 28px;
  border: 1px solid var(--line);
  background: linear-gradient(135deg, rgba(10, 28, 58, 0.88), rgba(6, 10, 24, 0.9));
}

.topbar h2 {
  margin: 0;
  font-size: 38px;
}

.backend-pill {
  color: var(--cyan);
  padding: 13px 16px;
  border-radius: 999px;
  border: 1px solid var(--line2);
  background: rgba(92, 236, 255, 0.08);
  display: flex;
  align-items: center;
  gap: 9px;
}

.stats {
  margin: 22px 0;
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 18px;
}

.stats div, .panel {
  border: 1px solid var(--line);
  background: var(--panel);
  border-radius: 24px;
  padding: 22px;
}

.stats svg {
  color: var(--cyan);
}

.stats span {
  display: block;
  color: var(--muted);
  margin: 12px 0 8px;
  font-size: 13px;
}

.stats strong {
  font-size: 23px;
}

.dashboard-grid, .content-layout {
  display: grid;
  grid-template-columns: 1.15fr 0.85fr;
  gap: 22px;
}

.panel.big {
  min-height: 360px;
}

.panel h3 {
  margin: 0 0 8px;
  font-size: 22px;
}

.panel p {
  color: var(--muted);
  line-height: 1.7;
}

.feature-grid {
  margin-top: 22px;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 12px;
}

.feature-grid div {
  color: var(--cyan);
  border: 1px solid rgba(92, 236, 255, 0.14);
  background: rgba(92, 236, 255, 0.07);
  border-radius: 16px;
  padding: 14px;
  font-weight: 800;
}

.module-list {
  display: grid;
  gap: 10px;
}

.module-list button {
  color: white;
  background: rgba(92, 236, 255, 0.08);
  border: 1px solid var(--line);
  padding: 13px;
  border-radius: 15px;
  cursor: pointer;
  text-align: left;
}

.records-head {
  display: flex;
  justify-content: space-between;
  gap: 14px;
  align-items: center;
  margin-bottom: 18px;
}

.actions {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}

.actions button, .row-actions button, .modal-head button {
  color: white;
  background: rgba(92, 236, 255, 0.08);
  border: 1px solid var(--line);
  padding: 11px 13px;
  border-radius: 13px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.actions .danger {
  color: var(--danger);
  border-color: rgba(255, 123, 154, 0.25);
}

.search-box {
  width: 260px;
  display: flex;
  align-items: center;
  gap: 8px;
  border: 1px solid var(--line);
  border-radius: 15px;
  padding: 0 12px;
  background: rgba(3, 10, 24, 0.82);
}

.search-box input {
  border: 0;
  background: transparent;
  padding-left: 0;
}

.search-box svg {
  color: var(--cyan);
}

input, textarea, select {
  width: 100%;
  color: white;
  background: rgba(3, 10, 24, 0.82);
  border: 1px solid var(--line);
  outline: none;
  border-radius: 15px;
  padding: 13px 14px;
  font-size: 15px;
}

textarea {
  min-height: 110px;
  resize: vertical;
}

select option {
  background: #071225;
  color: white;
}

label {
  display: block;
  color: #aed1e4;
  font-size: 13px;
  font-weight: 800;
  margin: 14px 0 8px;
}

.relation-strip {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 18px;
}

.relation-strip span {
  color: var(--cyan);
  border: 1px solid rgba(92, 236, 255, 0.2);
  background: rgba(92, 236, 255, 0.08);
  border-radius: 999px;
  padding: 8px 11px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
}

.table {
  display: grid;
  gap: 8px;
}

.table-row {
  display: grid;
  gap: 12px;
  align-items: center;
  padding: 14px;
  border-radius: 16px;
  background: rgba(3, 10, 24, 0.55);
  border: 1px solid rgba(92, 236, 255, 0.1);
}

.table-row.dynamic {
  grid-template-columns: repeat(4, 1fr) 190px;
}

.table-head {
  color: var(--cyan);
  font-weight: 900;
}

.table-row b {
  color: var(--green);
  font-size: 12px;
  border: 1px solid rgba(84, 255, 203, 0.18);
  background: rgba(84, 255, 203, 0.07);
  border-radius: 999px;
  padding: 5px 9px;
}

.relation-pill {
  color: var(--cyan) !important;
  border-color: rgba(92, 236, 255, 0.3) !important;
  background: rgba(92, 236, 255, 0.08) !important;
}

.row-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.empty {
  color: var(--muted);
  border: 1px dashed var(--line);
  padding: 30px;
  border-radius: 18px;
  text-align: center;
  margin-top: 14px;
}

.relation-panel {
  height: fit-content;
}

.selected-card {
  border: 1px solid var(--line);
  background: rgba(92, 236, 255, 0.08);
  border-radius: 18px;
  padding: 16px;
  margin: 16px 0;
}

.selected-card h4 {
  margin: 0 0 8px;
}

.selected-card p {
  margin: 0;
}

.relation-list {
  display: grid;
  gap: 14px;
}

.relation-group {
  border: 1px solid rgba(92, 236, 255, 0.14);
  border-radius: 18px;
  padding: 14px;
  background: rgba(3, 10, 24, 0.45);
}

.relation-group h4 {
  margin: 0 0 4px;
}

.relation-group small {
  display: block;
  color: var(--muted);
  margin-bottom: 10px;
}

.relation-group button {
  display: block;
  width: 100%;
  color: white;
  background: rgba(92, 236, 255, 0.08);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 10px;
  margin-top: 8px;
  cursor: pointer;
  text-align: left;
}

.relationship-map,
.report-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 18px;
  margin-top: 20px;
}

.relationship-card,
.report-card {
  border: 1px solid rgba(92, 236, 255, 0.14);
  background: rgba(3, 10, 24, 0.45);
  border-radius: 18px;
  padding: 18px;
}

.relationship-card h4,
.report-card h4 {
  margin: 0 0 12px;
}

.relationship-line {
  display: grid;
  grid-template-columns: 1fr 30px 1fr;
  gap: 10px;
  align-items: center;
  border-top: 1px solid rgba(92, 236, 255, 0.1);
  padding: 10px 0;
}

.relationship-line span {
  color: var(--muted);
}

.relationship-line strong {
  color: var(--cyan);
  text-align: center;
}

.relationship-line b {
  color: var(--green);
}

.report-stats {
  margin-top: 0;
}

.report-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}

.report-head button {
  color: white;
  background: rgba(92, 236, 255, 0.08);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 8px 10px;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.mini-stats {
  border: 1px solid rgba(92, 236, 255, 0.14);
  background: rgba(92, 236, 255, 0.07);
  border-radius: 16px;
  padding: 14px;
  margin: 12px 0;
}

.mini-stats span {
  display: block;
  color: var(--muted);
  margin-bottom: 6px;
}

.mini-stats strong {
  font-size: 28px;
}

.report-card h5 {
  color: var(--cyan);
  margin: 18px 0 8px;
}

.status-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-top: 1px solid rgba(92, 236, 255, 0.1);
  padding: 9px 0;
}

.status-line span {
  color: var(--muted);
}

.status-line b {
  color: var(--green);
}

.db-view {
  max-height: 580px;
  overflow: auto;
  color: #aee9ff;
  background: rgba(3, 10, 24, 0.72);
  border: 1px solid rgba(92, 236, 255, 0.13);
  border-radius: 18px;
  padding: 18px;
  line-height: 1.55;
}

.settings-grid {
  margin-top: 20px;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 14px;
}

.settings-grid div {
  padding: 18px;
  border-radius: 18px;
  border: 1px solid var(--line);
  background: rgba(3, 10, 24, 0.55);
}

.settings-grid span {
  display: block;
  color: var(--muted);
  margin-bottom: 8px;
}

.toast {
  position: fixed;
  right: 24px;
  top: 24px;
  z-index: 20;
  background: rgba(84, 255, 203, 0.15);
  border: 1px solid rgba(84, 255, 203, 0.35);
  color: white;
  padding: 14px 18px;
  border-radius: 16px;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.65);
  display: grid;
  place-items: center;
  z-index: 50;
  padding: 20px;
}

.modal {
  width: min(720px, 100%);
  max-height: 90vh;
  overflow: auto;
  border-radius: 26px;
  border: 1px solid var(--line);
  background: #071225;
  padding: 24px;
}

.modal-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.modal-head h3 {
  margin: 0;
}

.submit-btn {
  width: 100%;
  margin-top: 18px;
}

@keyframes pulse {
  0%, 100% {
    transform: scale(1);
    box-shadow: 0 0 28px rgba(92, 236, 255, 0.75);
  }

  50% {
    transform: scale(1.08);
    box-shadow: 0 0 55px rgba(92, 236, 255, 1);
  }
}

@media print {
  body {
    background: white;
    color: black;
  }

  .sidebar,
  .topbar,
  .actions,
  .toast {
    display: none !important;
  }

  .app {
    display: block;
  }

  .main {
    padding: 0;
  }

  .panel {
    background: white;
    color: black;
    border: 1px solid #ccc;
  }

  .report-card {
    background: white;
    color: black;
    border: 1px solid #ccc;
  }
}

@media (max-width: 1250px) {
  .app {
    grid-template-columns: 1fr;
  }

  .sidebar {
    position: relative;
    height: auto;
  }

  .stats,
  .dashboard-grid,
  .content-layout,
  .settings-grid,
  .relationship-map,
  .report-grid {
    grid-template-columns: 1fr;
  }

  .table-row.dynamic {
    grid-template-columns: 1fr;
  }

  .topbar,
  .records-head {
    flex-direction: column;
    align-items: flex-start;
  }

  .search-box {
    width: 100%;
  }
}`;
}

function generateBackendPackage() {
  return JSON.stringify(
    {
      scripts: {
        start: "node server.js",
        dev: "nodemon server.js"
      },
      dependencies: {
        cors: "latest",
        express: "latest",
        dotenv: "latest",
        "better-sqlite3": "latest"
      },
      devDependencies: {
        nodemon: "latest"
      }
    },
    null,
    2
  );
}

function sqliteType(type) {
  if (type === "number") return "REAL";
  if (type === "relation") return "INTEGER";
  return "TEXT";
}

function starterValue(fieldItem, moduleTitle, index) {
  if (fieldItem.type === "number") return (index + 1) * 100;
  if (fieldItem.type === "email") return "user" + (index + 1) + "@example.com";
  if (fieldItem.type === "date") return new Date().toISOString().slice(0, 10);
  if (fieldItem.type === "select") return fieldItem.options?.[index % fieldItem.options.length] || "Active";
  if (fieldItem.type === "relation") return "";
  if (fieldItem.key === "name") return moduleTitle + " Sample " + (index + 1);
  if (fieldItem.key === "description") return "Professional sample data for " + moduleTitle;
  return fieldItem.label + " " + (index + 1);
}

function generateGeneratedBackendServer(config) {
  return `const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const Database = require("better-sqlite3");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 5001;

const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "database.sqlite");

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const meta = ${JSON.stringify(
    {
      appName: config.appName,
      description: config.description,
      template: config.template,
      size: config.size,
      modules: config.modules
    },
    null,
    2
  )};

const db = new Database(DB_FILE);

app.use(
  cors({
    origin: process.env.FRONTEND_URL || "*",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "x-user-id"]
  })
);
app.use(express.json({ limit: "20mb" }));

function sqlType(type) {
  if (type === "number") return "REAL";
  if (type === "relation") return "INTEGER";
  return "TEXT";
}

function safeColumn(key) {
  return String(key).replace(/[^a-zA-Z0-9_]/g, "");
}

function csvEscape(value) {
  const text = String(value === undefined || value === null ? "" : value);
  return '"' + text.replace(/"/g, '""') + '"';
}

function recordsToCsv(records) {
  const keys = Array.from(new Set(records.flatMap((record) => Object.keys(record))));

  if (!keys.length) {
    return "";
  }

  const rows = [
    keys.map(csvEscape).join(","),
    ...records.map((record) => keys.map((key) => csvEscape(record[key])).join(","))
  ];

  return rows.join("\\n");
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    role: user.role,
    status: user.status
  };
}

function ensureDatabase() {
  db.exec(\`
    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'Admin',
      status TEXT DEFAULT 'Active',
      createdAt TEXT
    );
  \`);

  const existingMeta = db.prepare("SELECT value FROM app_meta WHERE key = ?").get("meta");

  if (!existingMeta) {
    db.prepare("INSERT INTO app_meta (key, value) VALUES (?, ?)").run("meta", JSON.stringify(meta));
  }

  const existingAdmin = db.prepare("SELECT * FROM users WHERE username = ?").get("admin");

  if (!existingAdmin) {
    db.prepare(
      "INSERT INTO users (name, username, password, role, status, createdAt) VALUES (?, ?, ?, ?, ?, ?)"
    ).run("Admin User", "admin", "admin123", "Admin", "Active", new Date().toISOString());
  }

  meta.modules.forEach((mod) => {
    const fieldColumns = mod.fields
      .map((field) => safeColumn(field.key) + " " + sqlType(field.type))
      .join(", ");

    db.exec(\`
      CREATE TABLE IF NOT EXISTS \${mod.key} (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        \${fieldColumns},
        createdBy TEXT,
        updatedBy TEXT,
        createdAt TEXT,
        updatedAt TEXT
      );
    \`);

    const count = db.prepare("SELECT COUNT(*) as count FROM " + mod.key).get().count;

    if (count === 0) {
      for (let i = 0; i < 3; i++) {
        const record = {};
        mod.fields.forEach((field) => {
          if (field.type === "number") record[field.key] = (i + 1) * 100;
          else if (field.type === "email") record[field.key] = "user" + (i + 1) + "@example.com";
          else if (field.type === "date") record[field.key] = new Date().toISOString().slice(0, 10);
          else if (field.type === "select") record[field.key] = field.options?.[i % field.options.length] || "Active";
          else if (field.type === "relation") record[field.key] = "";
          else if (field.key === "name") record[field.key] = mod.title + " Sample " + (i + 1);
          else if (field.key === "description") record[field.key] = "Professional sample data for " + mod.title;
          else record[field.key] = field.label + " " + (i + 1);
        });

        record.createdBy = "System";
        record.updatedBy = "System";
        record.createdAt = new Date().toISOString();
        record.updatedAt = new Date().toISOString();

        const keys = Object.keys(record);
        const placeholders = keys.map(() => "?").join(", ");
        const sql = "INSERT INTO " + mod.key + " (" + keys.join(", ") + ") VALUES (" + placeholders + ")";
        db.prepare(sql).run(...keys.map((key) => record[key]));
      }
    }
  });

  meta.modules.forEach((mod) => {
    const rows = db.prepare("SELECT * FROM " + mod.key).all();

    rows.forEach((row, index) => {
      const updates = {};
      mod.fields.forEach((field) => {
        if (field.type === "relation" && field.relation?.module && !row[field.key]) {
          const target = db.prepare("SELECT * FROM " + field.relation.module + " LIMIT 1 OFFSET ?").get(index % 3);
          if (target) {
            updates[field.key] = target.id;
          }
        }
      });

      const updateKeys = Object.keys(updates);

      if (updateKeys.length) {
        const setSql = updateKeys.map((key) => key + " = ?").join(", ");
        db.prepare("UPDATE " + mod.key + " SET " + setSql + " WHERE id = ?").run(...updateKeys.map((key) => updates[key]), row.id);
      }
    });
  });
}

function requireUser(req, res, next) {
  const userId = Number(req.headers["x-user-id"]);

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: "Unauthorized."
    });
  }

  const user = db.prepare("SELECT * FROM users WHERE id = ? AND status = ?").get(userId, "Active");

  if (!user) {
    return res.status(401).json({
      success: false,
      error: "Invalid user."
    });
  }

  req.user = user;
  next();
}

function getModule(moduleKey) {
  return meta.modules.find((item) => item.key === moduleKey);
}

function getAllTableData() {
  const modules = {};
  meta.modules.forEach((mod) => {
    modules[mod.key] = db.prepare("SELECT * FROM " + mod.key + " ORDER BY id DESC").all();
  });

  return {
    meta,
    users: db.prepare("SELECT id, name, username, role, status, createdAt FROM users").all(),
    modules,
    settings: {
      databaseEngine: "SQLite",
      databaseFile: "backend/data/database.sqlite",
      generatedBy: "AutoBuild AI Pro V12"
    }
  };
}

function buildReports() {
  const reportModules = meta.modules.map((mod) => {
    const records = db.prepare("SELECT * FROM " + mod.key).all();
    const statusCounts = {};
    const numericTotals = {};

    records.forEach((record) => {
      const status = record.status || "Unknown";
      statusCounts[status] = (statusCounts[status] || 0) + 1;

      mod.fields
        .filter((field) => field.type === "number")
        .forEach((field) => {
          const value = Number(record[field.key] || 0);
          if (!Number.isNaN(value)) {
            numericTotals[field.label || field.key] = (numericTotals[field.label || field.key] || 0) + value;
          }
        });
    });

    return {
      key: mod.key,
      title: mod.title,
      totalRecords: records.length,
      statusCounts,
      numericTotals
    };
  });

  return {
    appName: meta.appName,
    generatedAt: new Date().toISOString(),
    databaseEngine: "SQLite",
    totalModules: meta.modules.length,
    totalRecords: reportModules.reduce((sum, item) => sum + item.totalRecords, 0),
    totalRelations: meta.modules.reduce((sum, mod) => {
      return sum + (mod.fields || []).filter((field) => field.type === "relation").length;
    }, 0),
    modules: reportModules
  };
}

function resetDatabase() {
  meta.modules.forEach((mod) => {
    db.prepare("DELETE FROM " + mod.key).run();
    db.prepare("DELETE FROM sqlite_sequence WHERE name = ?").run(mod.key);
  });

  db.prepare("DELETE FROM users").run();
  db.prepare("DELETE FROM sqlite_sequence WHERE name = ?").run("users");

  db.prepare(
    "INSERT INTO users (name, username, password, role, status, createdAt) VALUES (?, ?, ?, ?, ?, ?)"
  ).run("Admin User", "admin", "admin123", "Admin", "Active", new Date().toISOString());

  meta.modules.forEach((mod) => {
    for (let i = 0; i < 3; i++) {
      const record = {};
      mod.fields.forEach((field) => {
        if (field.type === "number") record[field.key] = (i + 1) * 100;
        else if (field.type === "email") record[field.key] = "user" + (i + 1) + "@example.com";
        else if (field.type === "date") record[field.key] = new Date().toISOString().slice(0, 10);
        else if (field.type === "select") record[field.key] = field.options?.[i % field.options.length] || "Active";
        else if (field.type === "relation") record[field.key] = "";
        else if (field.key === "name") record[field.key] = mod.title + " Sample " + (i + 1);
        else if (field.key === "description") record[field.key] = "Professional sample data for " + mod.title;
        else record[field.key] = field.label + " " + (i + 1);
      });

      record.createdBy = "System";
      record.updatedBy = "System";
      record.createdAt = new Date().toISOString();
      record.updatedAt = new Date().toISOString();

      const keys = Object.keys(record);
      const placeholders = keys.map(() => "?").join(", ");
      db.prepare("INSERT INTO " + mod.key + " (" + keys.join(", ") + ") VALUES (" + placeholders + ")").run(...keys.map((key) => record[key]));
    }
  });
}

ensureDatabase();

app.get("/", function (req, res) {
  res.json({
    app: meta.appName,
    message: "Generated SQLite backend is running.",
    database: "backend/data/database.sqlite"
  });
});

app.get("/api/health", function (req, res) {
  res.json({
    success: true,
    message: meta.appName + " SQLite backend connected"
  });
});

app.post("/api/login", function (req, res) {
  const username = String(req.body.username || "").trim();
  const password = String(req.body.password || "").trim();

  const user = db.prepare("SELECT * FROM users WHERE username = ? AND password = ? AND status = ?").get(username, password, "Active");

  if (!user) {
    return res.status(401).json({
      success: false,
      error: "Invalid username or password."
    });
  }

  res.json({
    success: true,
    user: publicUser(user)
  });
});

app.get("/api/meta", function (req, res) {
  res.json({
    success: true,
    meta
  });
});

app.get("/api/database", function (req, res) {
  res.json({
    success: true,
    database: getAllTableData()
  });
});

app.get("/api/reports", function (req, res) {
  res.json({
    success: true,
    reports: buildReports()
  });
});

app.get("/api/database/export", function (req, res) {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", "attachment; filename=sqlite-database-export.json");
  res.send(JSON.stringify(getAllTableData(), null, 2));
});

app.post("/api/database/reset", requireUser, function (req, res) {
  resetDatabase();

  res.json({
    success: true,
    message: "SQLite database reset successfully."
  });
});

app.get("/api/modules/:moduleKey", function (req, res) {
  const moduleKey = req.params.moduleKey;
  const mod = getModule(moduleKey);

  if (!mod) {
    return res.status(404).json({
      success: false,
      error: "Module not found."
    });
  }

  const records = db.prepare("SELECT * FROM " + moduleKey + " ORDER BY id DESC").all();

  res.json({
    success: true,
    records
  });
});

app.get("/api/modules/:moduleKey/export.csv", function (req, res) {
  const moduleKey = req.params.moduleKey;
  const mod = getModule(moduleKey);

  if (!mod) {
    return res.status(404).send("Module not found.");
  }

  const records = db.prepare("SELECT * FROM " + moduleKey + " ORDER BY id DESC").all();
  const csv = recordsToCsv(records);

  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", "attachment; filename=" + moduleKey + "-export.csv");
  res.send(csv);
});

app.get("/api/modules/:moduleKey/:id/related", function (req, res) {
  const moduleKey = req.params.moduleKey;
  const id = Number(req.params.id);
  const related = [];

  meta.modules.forEach((mod) => {
    mod.fields
      .filter((field) => field.type === "relation" && field.relation && field.relation.module === moduleKey)
      .forEach((field) => {
        const records = db.prepare("SELECT * FROM " + mod.key + " WHERE " + field.key + " = ?").all(id);

        if (records.length) {
          related.push({
            moduleKey: mod.key,
            moduleTitle: mod.title,
            fieldKey: field.key,
            fieldLabel: field.label,
            records
          });
        }
      });
  });

  res.json({
    success: true,
    related
  });
});

app.post("/api/modules/:moduleKey", requireUser, function (req, res) {
  const moduleKey = req.params.moduleKey;
  const mod = getModule(moduleKey);

  if (!mod) {
    return res.status(404).json({
      success: false,
      error: "Module not found."
    });
  }

  const record = {};

  mod.fields.forEach((field) => {
    record[field.key] = req.body[field.key] ?? "";
  });

  record.createdBy = req.user.name;
  record.updatedBy = req.user.name;
  record.createdAt = new Date().toISOString();
  record.updatedAt = new Date().toISOString();

  const keys = Object.keys(record);
  const placeholders = keys.map(() => "?").join(", ");
  const result = db.prepare("INSERT INTO " + moduleKey + " (" + keys.join(", ") + ") VALUES (" + placeholders + ")").run(...keys.map((key) => record[key]));

  const saved = db.prepare("SELECT * FROM " + moduleKey + " WHERE id = ?").get(result.lastInsertRowid);

  res.json({
    success: true,
    record: saved
  });
});

app.put("/api/modules/:moduleKey/:id", requireUser, function (req, res) {
  const moduleKey = req.params.moduleKey;
  const id = Number(req.params.id);
  const mod = getModule(moduleKey);

  if (!mod) {
    return res.status(404).json({
      success: false,
      error: "Module not found."
    });
  }

  const existing = db.prepare("SELECT * FROM " + moduleKey + " WHERE id = ?").get(id);

  if (!existing) {
    return res.status(404).json({
      success: false,
      error: "Record not found."
    });
  }

  const updates = {};

  mod.fields.forEach((field) => {
    updates[field.key] = req.body[field.key] ?? "";
  });

  updates.updatedBy = req.user.name;
  updates.updatedAt = new Date().toISOString();

  const keys = Object.keys(updates);
  const setSql = keys.map((key) => key + " = ?").join(", ");

  db.prepare("UPDATE " + moduleKey + " SET " + setSql + " WHERE id = ?").run(...keys.map((key) => updates[key]), id);

  const saved = db.prepare("SELECT * FROM " + moduleKey + " WHERE id = ?").get(id);

  res.json({
    success: true,
    record: saved
  });
});

app.delete("/api/modules/:moduleKey/:id", requireUser, function (req, res) {
  const moduleKey = req.params.moduleKey;
  const id = Number(req.params.id);
  const mod = getModule(moduleKey);

  if (!mod) {
    return res.status(404).json({
      success: false,
      error: "Module not found."
    });
  }

  db.prepare("DELETE FROM " + moduleKey + " WHERE id = ?").run(id);

  res.json({
    success: true,
    message: "Record deleted."
  });
});

app.listen(PORT, function () {
  console.log(meta.appName + " SQLite backend running on http://localhost:" + PORT);
});`;
}

function generateSchema(config) {
  let sql = "-- Supabase/PostgreSQL schema generated by AutoBuild AI Pro V12\\n";
  sql += "-- Run this inside Supabase SQL Editor.\\n\\n";
  sql += "create extension if not exists pgcrypto;\\n\\n";

  sql += `create table if not exists app_users (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Admin User',
  username text unique not null,
  role text not null default 'admin',
  status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

`;

  config.modules.forEach((mod) => {
    sql += `create table if not exists ${mod.key} (
  id uuid primary key default gen_random_uuid(),
`;

    mod.fields.forEach((item) => {
      if (item.key === "id") return;
      sql += `  ${item.key} ${postgresType(item.type)},\\n`;
    });

    sql += `  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

`;
  });

  config.modules.forEach((mod) => {
    mod.fields
      .filter((item) => item.type === "relation" && item.relation && item.relation.module)
      .forEach((item) => {
        sql += `alter table ${mod.key}
  add constraint if not exists ${mod.key}_${item.key}_fk
  foreign key (${item.key}) references ${item.relation.module}(id)
  on delete set null;

`;
      });
  });

  return sql;
}

function postgresType(type) {
  if (type === "number") return "numeric default 0";
  if (type === "date") return "date";
  if (type === "relation") return "uuid";
  if (type === "email") return "text";
  if (type === "textarea") return "text";
  if (type === "select") return "text";
  return "text";
}

function sqlValue(value) {
  if (value === null || value === undefined || value === "") return "null";
  return "'" + String(value).replace(/'/g, "''") + "'";
}

function generateSupabaseSeed(config) {
  let sql = "-- Supabase/PostgreSQL seed data generated by AutoBuild AI Pro V12\\n\\n";
  sql += "insert into app_users (name, username, role, status) values ('Admin User', 'admin', 'admin', 'active') on conflict (username) do nothing;\\n\\n";

  config.modules.forEach((mod) => {
    const textFields = mod.fields.filter((field) => field.type !== "relation").slice(0, 5);
    if (!textFields.length) return;

    for (let i = 1; i <= 3; i++) {
      const keys = [];
      const values = [];

      textFields.forEach((fieldItem) => {
        keys.push(fieldItem.key);

        if (fieldItem.type === "number") values.push(String(i * 100));
        else if (fieldItem.type === "date") values.push(sqlValue(new Date().toISOString().slice(0, 10)));
        else if (fieldItem.type === "select") values.push(sqlValue(fieldItem.options?.[0] || "Active"));
        else if (fieldItem.key === "name") values.push(sqlValue(`${mod.title} Sample ${i}`));
        else values.push(sqlValue(`${fieldItem.label} ${i}`));
      });

      sql += `insert into ${mod.key} (${keys.join(", ")}) values (${values.join(", ")});\\n`;
    }

    sql += "\\n";
  });

  return sql;
}

function generateSupabaseSetup(config) {
  return `# Supabase Setup Guide

This project includes Supabase/PostgreSQL SQL files.

## Files

\`\`\`txt
database/schema.sql
database/seed.sql
docs/ENVIRONMENT.md
docs/DEPLOYMENT.md
\`\`\`

## Steps

1. Create a free Supabase project.
2. Open Supabase SQL Editor.
3. Run \`database/schema.sql\`.
4. Run \`database/seed.sql\`.
5. Copy your Supabase project URL and anon key.
6. Put them in backend and frontend environment variables.

## Suggested Environment Variables

Backend:

\`\`\`env
SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
PORT=5001
\`\`\`

Frontend:

\`\`\`env
VITE_API_URL=http://localhost:5001
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_anon_key
\`\`\`

## App

${config.appName}

${config.description}
`;
}

function generateEnvironmentGuide(config) {
  return `# Environment Variables

## Backend .env

\`\`\`env
PORT=5001
SUPABASE_URL=your_supabase_project_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
JWT_SECRET=change_this_secret
FRONTEND_URL=http://localhost:5174
\`\`\`

## Frontend .env

\`\`\`env
VITE_API_URL=http://localhost:5001
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
\`\`\`

## Notes

- Never commit real .env files to GitHub.
- Put production variables inside Render and Vercel dashboards.
- Use .env.example files for safe public examples.
`;
}

function generateDeploymentGuide(config) {
  return `# Deployment Guide: Vercel + Render + Supabase

## 1. Supabase

1. Create a Supabase project.
2. Open SQL Editor.
3. Run \`database/schema.sql\`.
4. Run \`database/seed.sql\`.

## 2. Render Backend

Create a Render Web Service:

\`\`\`txt
Root Directory: backend
Build Command: npm install
Start Command: npm start
\`\`\`

Environment variables:

\`\`\`env
PORT=10000
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
FRONTEND_URL=https://your-vercel-app.vercel.app
\`\`\`

## 3. Vercel Frontend

Create a Vercel project:

\`\`\`txt
Root Directory: frontend
Framework: Vite
Build Command: npm run build
Output Directory: dist
\`\`\`

Environment variables:

\`\`\`env
VITE_API_URL=https://your-render-backend.onrender.com
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_anon_key
\`\`\`

## 4. Final Test

- Open frontend URL.
- Login with demo admin if enabled.
- Add/edit/delete records.
- Test reports/export.
`;
}

function generateErrorFixGuide(config) {
  return `# Error Fix Guide

AutoBuild AI uses full-file replacement style.

## Common Errors

### Backend not connected

Check:

\`\`\`txt
backend is running
frontend VITE_API_URL is correct
CORS FRONTEND_URL is correct
\`\`\`

### Vite port already in use

Use the generated auto-port launcher:

\`\`\`txt
START_WEB_APP.bat
START_DESKTOP_APP.bat
\`\`\`

### Supabase connection error

Check:

\`\`\`txt
SUPABASE_URL
SUPABASE_SERVICE_ROLE_KEY
VITE_SUPABASE_URL
VITE_SUPABASE_ANON_KEY
\`\`\`

## Full File Replacement Rule

Do not patch tiny pieces if you are not sure. Replace the whole broken file with a stable version.
`;
}


function generateReadme(config) {
  return `# ${config.appName}

Generated by **AutoBuild AI Pro V12**.

## Description

${config.description}

## Fast Start

Double click:

\`\`\`txt
START_APP.bat
\`\`\`

or:

\`\`\`txt
START_WEB_APP.bat
START_DESKTOP_APP.bat
\`\`\`

The launcher automatically finds free ports, so multiple generated apps can run without fighting over 5174 or 5001.

## Login

\`\`\`txt
Username: admin
Password: admin123
\`\`\`

## Included Pro Features

- React + Vite frontend
- Node.js + Express backend
- Local SQLite runtime database
- Supabase/PostgreSQL schema.sql
- Supabase seed.sql
- Environment variable guide
- Vercel deployment guide
- Render deployment guide
- Supabase setup guide
- Connected modules
- Relationship fields
- CRUD
- Reports
- CSV export
- Desktop launcher
- Auto-port web launcher
- Error fix guide

## Modules

${config.modules.map((item) => "- " + item.title).join("\n")}

## Relationships

${config.modules
  .flatMap((mod) =>
    mod.fields
      .filter((item) => item.type === "relation")
      .map((item) => "- " + mod.title + " → " + item.label + " → " + item.relation.module)
  )
  .join("\n") || "- No relationships"}

## Important Files

\`\`\`txt
database/schema.sql
database/seed.sql
docs/SUPABASE_SETUP.md
docs/ENVIRONMENT.md
docs/DEPLOYMENT.md
docs/ERROR_FIX_GUIDE.md
\`\`\`
`;
}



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
  return `const { app, BrowserWindow } = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const http = require("http");

const envPath = path.join(__dirname, ".env");

let BACKEND_PORT = "5001";
let FRONTEND_PORT = "5174";

if (fs.existsSync(envPath)) {
  const envText = fs.readFileSync(envPath, "utf8");
  envText.split(/\\r?\\n/).forEach((line) => {
    const [key, value] = line.split("=");
    if (key === "BACKEND_PORT" && value) BACKEND_PORT = value.trim();
    if (key === "FRONTEND_PORT" && value) FRONTEND_PORT = value.trim();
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
  return (
    "<body style='margin:0;background:#050914;color:" +
    color +
    ";font-family:Arial;display:grid;place-items:center;height:100vh;'>" +
    "<div style='text-align:center;max-width:760px'>" +
    "<h1>" + title + "</h1>" +
    "<p>" + message + "</p>" +
    "<p style='color:#8db7d0'>Backend: " + BACKEND_URL + "</p>" +
    "<p style='color:#8db7d0'>Frontend: " + FRONTEND_URL + "</p>" +
    "</div></body>"
  );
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
  frontendProcess = startProcess(
    "Frontend",
    "npm",
    ["run", "dev", "--", "--host", "127.0.0.1", "--port", FRONTEND_PORT, "--strictPort"],
    frontendDir
  );

  createWindow();
});

app.on("window-all-closed", () => {
  if (backendProcess) backendProcess.kill();
  if (frontendProcess) frontendProcess.kill();
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  if (backendProcess) backendProcess.kill();
  if (frontendProcess) frontendProcess.kill();
});
`;
}


function generateWebStartBat(config) {
  const appName = config.appName.replace(/"/g, "");

  return `@echo off
title ${appName} - Web Mode Auto Ports
color 0B

echo =====================================================
echo        ${appName}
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

echo Finding free backend and frontend ports...

powershell -ExecutionPolicy Bypass -NoProfile -Command ^
"$backend=5001; while((Test-NetConnection 127.0.0.1 -Port $backend -InformationLevel Quiet)){ $backend++ }; ^
$frontend=5174; while((Test-NetConnection 127.0.0.1 -Port $frontend -InformationLevel Quiet)){ $frontend++ }; ^
Set-Content -Path '%APP_DIR%backend\\.env' -Value ('PORT=' + $backend); ^
Set-Content -Path '%APP_DIR%frontend\\.env' -Value ('VITE_API_URL=http://localhost:' + $backend); ^
Set-Content -Path '%APP_DIR%ports.txt' -Value ('BACKEND_PORT=' + $backend + [Environment]::NewLine + 'FRONTEND_PORT=' + $frontend + [Environment]::NewLine + 'BACKEND_URL=http://localhost:' + $backend + [Environment]::NewLine + 'FRONTEND_URL=http://localhost:' + $frontend)"

for /f "tokens=2 delims==" %%a in ('findstr BACKEND_PORT "%APP_DIR%ports.txt"') do set BACKEND_PORT=%%a
for /f "tokens=2 delims==" %%a in ('findstr FRONTEND_PORT "%APP_DIR%ports.txt"') do set FRONTEND_PORT=%%a
for /f "tokens=2 delims==" %%a in ('findstr FRONTEND_URL "%APP_DIR%ports.txt"') do set FRONTEND_URL=%%a

echo.
echo Backend Port: %BACKEND_PORT%
echo Frontend Port: %FRONTEND_PORT%
echo.

echo Installing backend packages...
cd /d "%APP_DIR%backend"
call npm install

echo Installing frontend packages...
cd /d "%APP_DIR%frontend"
call npm install

echo Starting backend...
start "Backend - ${appName} - Port %BACKEND_PORT%" cmd /k "cd /d "%APP_DIR%backend" && npm run dev"

timeout /t 8 /nobreak >nul

echo Starting frontend...
start "Frontend - ${appName} - Port %FRONTEND_PORT%" cmd /k "cd /d "%APP_DIR%frontend" && npm run dev -- --port %FRONTEND_PORT% --strictPort"

timeout /t 8 /nobreak >nul

echo Opening app...
start %FRONTEND_URL%

echo.
echo Web app started.
echo Backend:  http://localhost:%BACKEND_PORT%
echo Frontend: http://localhost:%FRONTEND_PORT%
echo Login: admin / admin123
echo.
pause
`;
}


function generateDesktopStartBat(config) {
  const appName = config.appName.replace(/"/g, "");

  return `@echo off
title ${appName} - Desktop Mode Auto Ports
color 0B

echo =====================================================
echo        ${appName}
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

echo Finding free backend and frontend ports...

powershell -ExecutionPolicy Bypass -NoProfile -Command ^
"$backend=5001; while((Test-NetConnection 127.0.0.1 -Port $backend -InformationLevel Quiet)){ $backend++ }; ^
$frontend=5174; while((Test-NetConnection 127.0.0.1 -Port $frontend -InformationLevel Quiet)){ $frontend++ }; ^
Set-Content -Path '%APP_DIR%backend\\.env' -Value ('PORT=' + $backend); ^
Set-Content -Path '%APP_DIR%frontend\\.env' -Value ('VITE_API_URL=http://localhost:' + $backend); ^
Set-Content -Path '%APP_DIR%desktop\\.env' -Value ('BACKEND_PORT=' + $backend + [Environment]::NewLine + 'FRONTEND_PORT=' + $frontend); ^
Set-Content -Path '%APP_DIR%ports.txt' -Value ('BACKEND_PORT=' + $backend + [Environment]::NewLine + 'FRONTEND_PORT=' + $frontend + [Environment]::NewLine + 'BACKEND_URL=http://localhost:' + $backend + [Environment]::NewLine + 'FRONTEND_URL=http://localhost:' + $frontend)"

for /f "tokens=2 delims==" %%a in ('findstr BACKEND_PORT "%APP_DIR%ports.txt"') do set BACKEND_PORT=%%a
for /f "tokens=2 delims==" %%a in ('findstr FRONTEND_PORT "%APP_DIR%ports.txt"') do set FRONTEND_PORT=%%a

echo.
echo Backend Port: %BACKEND_PORT%
echo Frontend Port: %FRONTEND_PORT%
echo.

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
`;
}


function generateInstallation(config) {
  return `# Installation Guide

## Fast Start

Double click:

\`\`\`txt
START_APP.bat
\`\`\`

## Login

\`\`\`txt
Username: admin
Password: admin123
\`\`\`

## Manual Backend

\`\`\`bash
cd backend
npm install
npm run dev
\`\`\`

## Manual Frontend

\`\`\`bash
cd frontend
npm install
npm run dev
\`\`\`

## SQLite Database

\`\`\`txt
backend/data/database.sqlite
\`\`\`
`;
}

async function createProjectFiles(config, projectPath) {
  const frontendPath = path.join(projectPath, "frontend");
  const backendPath = path.join(projectPath, "backend");
  const databasePath = path.join(projectPath, "database");
  const desktopPath = path.join(projectPath, "desktop");
  const docsPath = path.join(projectPath, "docs");
  const srcPath = path.join(frontendPath, "src");

  await fs.ensureDir(frontendPath);
  await fs.ensureDir(backendPath);
  await fs.ensureDir(databasePath);
  await fs.ensureDir(desktopPath);
  await fs.ensureDir(docsPath);
  await fs.ensureDir(srcPath);

  await fs.writeFile(path.join(frontendPath, "package.json"), generateFrontendPackage(), "utf8");
  await fs.writeFile(path.join(frontendPath, "index.html"), generateFrontendIndex(config), "utf8");
  await fs.writeFile(path.join(srcPath, "main.jsx"), generateMainJsx(), "utf8");
  await fs.writeFile(path.join(srcPath, "App.jsx"), generateFrontendApp(config), "utf8");
  await fs.writeFile(path.join(srcPath, "styles.css"), generateFrontendStyles(), "utf8");
  await fs.writeFile(path.join(frontendPath, ".env.example"), "VITE_API_URL=http://localhost:5001\\n", "utf8");

  await fs.writeFile(path.join(backendPath, "package.json"), generateBackendPackage(), "utf8");
  await fs.writeFile(path.join(backendPath, "server.js"), generateGeneratedBackendServer(config), "utf8");
  await fs.writeFile(path.join(backendPath, ".env"), "PORT=5001\\n", "utf8");
  await fs.writeFile(path.join(backendPath, ".env.example"), "PORT=5001\\nSUPABASE_URL=your_supabase_url\\nSUPABASE_SERVICE_ROLE_KEY=your_service_role_key\\nFRONTEND_URL=http://localhost:5174\\n", "utf8");

  await fs.writeFile(path.join(databasePath, "schema.sql"), generateSchema(config), "utf8");
  await fs.writeFile(path.join(databasePath, "seed.sql"), generateSupabaseSeed(config), "utf8");

  await fs.writeFile(path.join(docsPath, "SUPABASE_SETUP.md"), generateSupabaseSetup(config), "utf8");
  await fs.writeFile(path.join(docsPath, "ENVIRONMENT.md"), generateEnvironmentGuide(config), "utf8");
  await fs.writeFile(path.join(docsPath, "DEPLOYMENT.md"), generateDeploymentGuide(config), "utf8");
  await fs.writeFile(path.join(docsPath, "ERROR_FIX_GUIDE.md"), generateErrorFixGuide(config), "utf8");

  await fs.writeFile(path.join(projectPath, "README.md"), generateReadme(config), "utf8");
  await fs.writeFile(path.join(projectPath, "INSTALLATION.md"), generateInstallation(config), "utf8");
  await fs.writeFile(path.join(projectPath, "BLUEPRINT.md"), config.aiBlueprint || "No AI blueprint generated.", "utf8");

  await fs.writeFile(path.join(projectPath, "START_APP.bat"), generateWebStartBat(config), "utf8");
  await fs.writeFile(path.join(projectPath, "START_WEB_APP.bat"), generateWebStartBat(config), "utf8");
  await fs.writeFile(path.join(projectPath, "START_DESKTOP_APP.bat"), generateDesktopStartBat(config), "utf8");
  await fs.writeFile(path.join(desktopPath, "package.json"), generateDesktopPackage(config), "utf8");
  await fs.writeFile(path.join(desktopPath, "main.js"), generateDesktopMain(config), "utf8");

  await fs.writeJson(
    path.join(projectPath, "project-info.json"),
    {
      appName: config.appName,
      description: config.description,
      template: config.template,
      size: config.size,
      idea: config.idea,
      modules: config.modules,
      localFrontendUrl: "Auto-selected by launcher",
      localBackendUrl: "Auto-selected by launcher",
      database: "SQLite local runtime + Supabase/PostgreSQL SQL included",
      databaseFile: "backend/data/database.sqlite",
      supabaseSchema: "database/schema.sql",
      supabaseSeed: "database/seed.sql",
      docs: [
        "docs/SUPABASE_SETUP.md",
        "docs/ENVIRONMENT.md",
        "docs/DEPLOYMENT.md",
        "docs/ERROR_FIX_GUIDE.md"
      ],
      login: {
        username: "admin",
        password: "admin123"
      },
      generatedAt: nowIso()
    },
    { spaces: 2 }
  );
}


function createZip(projectPath, zipPath) {
  if (fs.existsSync(zipPath)) {
    fs.removeSync(zipPath);
  }

  const zip = new AdmZip();
  zip.addLocalFolder(projectPath);
  zip.writeZip(zipPath);
}

async function buildProject({ idea, template, size, projectName, source = "new" }) {
  const config = await generateUniversalConfig(idea, template, size, projectName);

  const folderName = safeName(config.appName + "_" + Date.now());
  const projectPath = path.join(GENERATED_DIR, folderName);

  await fs.ensureDir(projectPath);
  await createProjectFiles(config, projectPath);

  const zipPath = path.join(DOWNLOADS_DIR, folderName + ".zip");
  createZip(projectPath, zipPath);

  const historyEntry = {
    id: folderName,
    appName: config.appName,
    description: config.description,
    template: config.template,
    size: config.size,
    idea: config.idea,
    path: projectPath,
    zipPath,
    downloadUrl: "/api/projects/" + folderName + "/download",
    previewUrl: GENERATED_FRONTEND_URL,
    backendUrl: GENERATED_BACKEND_URL,
    database: "SQLite",
    login: "admin / admin123",
    source,
    status: "generated",
    generatedAt: nowIso()
  };

  await saveHistory(historyEntry);

  return historyEntry;
}

app.get("/", function (req, res) {
  res.json({
    name: "AutoBuild AI Pro Backend",
    version: "12.0.0",
    status: "running",
    message: "V12 Supabase Auto-Port Database Engine ready. Generated apps now use local SQLite database.",
    features: [
      "SQLite database",
      "database.sqlite file",
      "Universal connected module planner",
      "AI custom modules",
      "Auto relationship fallback",
      "Relation dropdowns",
      "Related record view",
      "Relationship map",
      "Reports page",
      "CSV export",
      "Print reports",
      "Dynamic CRUD",
      "Login API",
      "One-click launcher",
      "Desktop app export",
      "Electron desktop wrapper",
      "Auto-port generated app launchers",
      "Supabase/PostgreSQL schema generator",
      "Deployment docs generator",
      "Environment guide generator",
      "Error fix guide generator"
    ]
  });
});

app.get("/api/health", function (req, res) {
  res.json({
    success: true,
    message: "AutoBuild AI Pro V12 Supabase Auto-Port backend is active.",
    version: "12.0.0"
  });
});

app.get("/api/projects", async function (req, res) {
  const history = await readHistory();
  res.json({ success: true, projects: history });
});

app.post("/api/generate-project", async function (req, res) {
  try {
    if (!req.body.idea) {
      return res.status(400).json({
        success: false,
        error: "Project idea is required."
      });
    }

    const project = await buildProject({
      idea: req.body.idea,
      template: req.body.template || "auto",
      size: req.body.size || "medium",
      projectName: req.body.projectName,
      source: "new"
    });

    res.json({
      success: true,
      message: "V12 Supabase Auto-Port app generated successfully.",
      project
    });
  } catch (error) {
    console.error("Generate project error:", error);

    res.status(500).json({
      success: false,
      error: "Failed to generate project.",
      details: error.message
    });
  }
});

app.post("/api/projects/:id/regenerate", async function (req, res) {
  try {
    const history = await readHistory();
    const oldProject = history.find((item) => item.id === req.params.id);

    if (!oldProject) {
      return res.status(404).json({
        success: false,
        error: "Project not found."
      });
    }

    const project = await buildProject({
      idea: oldProject.idea,
      template: oldProject.template,
      size: oldProject.size,
      projectName: oldProject.appName,
      source: "regenerated_from_" + oldProject.id
    });

    res.json({
      success: true,
      message: "Project regenerated.",
      project
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: "Failed to regenerate project.",
      details: error.message
    });
  }
});

app.delete("/api/projects/:id", async function (req, res) {
  try {
    const projectId = req.params.id;
    const history = await readHistory();

    const projectPath = path.join(GENERATED_DIR, projectId);
    const zipPath = path.join(DOWNLOADS_DIR, projectId + ".zip");

    if (fs.existsSync(projectPath)) await fs.remove(projectPath);
    if (fs.existsSync(zipPath)) await fs.remove(zipPath);

    await writeHistory(history.filter((item) => item.id !== projectId));

    res.json({
      success: true,
      message: "Project deleted."
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: "Failed to delete project.",
      details: error.message
    });
  }
});

app.get("/api/projects/:id/download", function (req, res) {
  try {
    const projectId = req.params.id;
    const zipPath = path.join(DOWNLOADS_DIR, projectId + ".zip");
    const projectPath = path.join(GENERATED_DIR, projectId);

    if (!fs.existsSync(zipPath)) {
      if (!fs.existsSync(projectPath)) {
        return res.status(404).send("Project not found: " + projectId);
      }

      createZip(projectPath, zipPath);
    }

    return res.download(zipPath, projectId + ".zip");
  } catch (error) {
    console.error("Download error:", error);
    return res.status(500).send("Download failed: " + error.message);
  }
});

app.listen(PORT, function () {
  console.log("AutoBuild AI Pro V12 Supabase Auto-Port backend running on http://localhost:" + PORT);
});