#!/usr/bin/env node
/**
 * End-to-end smoke test against a running instance (Docker or `npm run dev`).
 *
 *   BASE_URL=http://localhost:3000 SMOKE_EMAIL=... SMOKE_PASSWORD=... npm run test:smoke
 *
 * Falls back to ADMIN_EMAIL / ADMIN_PASSWORD from ./.env when SMOKE_* are not set.
 * With the email sign-in code enabled, the code is read from a Mailpit-compatible test
 * inbox API (MAILPIT_URL, default http://127.0.0.1:8025) that the app's SMTP points at.
 * Everything it creates lives under one "SMOKE-…" project, which is deleted at the end.
 */
import { readFileSync, existsSync } from "node:fs";

function loadDotEnv() {
  if (!existsSync(".env")) return {};
  const out = {};
  for (const line of readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
  return out;
}
const dotenv = loadDotEnv();
const BASE = (process.env.BASE_URL || "http://localhost:3000").replace(/\/$/, "");
const EMAIL = process.env.SMOKE_EMAIL || dotenv.ADMIN_EMAIL;
const PASSWORD = process.env.SMOKE_PASSWORD || dotenv.ADMIN_PASSWORD;
const MAILPIT = (process.env.MAILPIT_URL || "http://127.0.0.1:8025").replace(/\/$/, "");

/** Minimal cookie jar (name → value); paths are ignored, which is fine for one host. */
const jar = new Map();
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
function storeCookies(res) {
  for (const sc of res.headers.getSetCookie?.() ?? []) {
    const [pair, ...attrs] = sc.split(";");
    const i = pair.indexOf("=");
    const name = pair.slice(0, i).trim();
    const value = pair.slice(i + 1).trim();
    const expired = attrs.some((a) => /^\s*max-age=0\s*$/i.test(a)) || value === "";
    if (expired) jar.delete(name);
    else jar.set(name, value);
  }
}

/** Waits for the newest sign-in email to `to` received after `since` and returns its 6-digit code. */
async function codeFromMailpit(to, since) {
  for (let i = 0; i < 40; i++) {
    const r = await fetch(`${MAILPIT}/api/v1/search?limit=5&query=${encodeURIComponent(`to:"${to}"`)}`);
    if (!r.ok) throw new Error(`Mailpit search failed (${r.status}) at ${MAILPIT}`);
    const { messages = [] } = await r.json();
    const msg = messages.find((m) => new Date(m.Created).getTime() >= since - 1000);
    if (msg) {
      const full = await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json();
      const m = `${msg.Subject} ${full.Text}`.match(/\b(\d{6})\b/);
      if (m) return m[1];
    }
    await new Promise((res) => setTimeout(res, 250));
  }
  throw new Error(`no sign-in email for ${to} in Mailpit (${MAILPIT})`);
}

let passed = 0;
const failures = [];

async function call(method, path, body, { raw = false, form } = {}) {
  const headers = { cookie: cookieHeader() };
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["content-type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + path, { method, headers, body: payload, redirect: "manual" });
  storeCookies(res);
  if (raw) return res;
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  return { status: res.status, data, headers: res.headers };
}

async function step(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  \u2713 ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  \u2717 ${name}\n      ${e instanceof Error ? e.message : e}`);
  }
}

function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}
function expectStatus(r, status) {
  expect(r.status === status, `expected HTTP ${status}, got ${r.status}: ${JSON.stringify(r.data).slice(0, 300)}`);
}

const stamp = Date.now().toString(36).toUpperCase();
const ids = {};

console.log(`Smoke test against ${BASE}\n`);
if (!EMAIL || !PASSWORD) {
  console.error("Set SMOKE_EMAIL and SMOKE_PASSWORD (or ADMIN_EMAIL/ADMIN_PASSWORD in .env).");
  process.exit(2);
}

// ── Public / auth ───────────────────────────────────────────
await step("health endpoint reports database up", async () => {
  const r = await call("GET", "/api/health");
  expectStatus(r, 200);
  expect(r.data.database === "up", "database not up");
});
await step("API rejects unauthenticated requests", async () => {
  const r = await call("GET", "/api/projects");
  expectStatus(r, 401);
});
await step("pages redirect to /login when signed out", async () => {
  const r = await call("GET", "/timeline", undefined, { raw: true });
  expect([302, 307, 308].includes(r.status), `status ${r.status}`);
  expect((r.headers.get("location") || "").includes("/login"), "no redirect to /login");
});
await step("wrong password is rejected", async () => {
  const r = await call("POST", "/api/auth/login", { email: EMAIL, password: PASSWORD + "-wrong" });
  expectStatus(r, 401);
});
let emailCode = false;
let loginStarted = 0;
await step("correct password starts sign-in (code emailed, or session when the code is disabled)", async () => {
  loginStarted = Date.now();
  const r = await call("POST", "/api/auth/login", { email: EMAIL, password: PASSWORD });
  expectStatus(r, 200);
  emailCode = r.data?.verify === true;
  if (emailCode) {
    expect(jar.has("pwt_challenge"), "challenge cookie missing");
    expect(!jar.has("pwt_session"), "session issued before the code was verified");
  } else expect(jar.has("pwt_session"), "session cookie missing");
});
if (emailCode) {
  await step("API stays locked until the code is verified", async () => {
    expectStatus(await call("GET", "/api/projects"), 401);
  });
  await step("wrong verification code is rejected", async () => {
    const r = await call("POST", "/api/auth/verify", { code: "000000" });
    // 000000 could be the real code (1 in a million): accept success in that case
    expect(r.status === 401 || r.status === 200, `expected 401, got ${r.status}`);
  });
  await step("malformed code is a validation error", async () => {
    expectStatus(await call("POST", "/api/auth/verify", { code: "12ab" }), 400);
  });
  await step("resend is throttled during the cooldown", async () => {
    expectStatus(await call("POST", "/api/auth/resend"), 429);
  });
  await step("emailed code signs in and sets the session cookie", async () => {
    const code = await codeFromMailpit(EMAIL.toLowerCase(), loginStarted);
    const r = await call("POST", "/api/auth/verify", { code });
    if (!jar.has("pwt_session")) expectStatus(r, 200);
    expect(jar.has("pwt_session"), "session cookie missing");
    expect(!jar.has("pwt_challenge"), "challenge cookie not cleared");
  });
  await step("a used challenge cannot be verified again", async () => {
    const r = await call("POST", "/api/auth/verify", { code: "123456" });
    expectStatus(r, 401);
  });
}

// ── Pages render ────────────────────────────────────────────
for (const p of ["/", "/timeline", "/projects", "/tasks", "/milestones", "/calendar", "/workload", "/reports", "/notes", "/settings"]) {
  await step(`page ${p} renders (200)`, async () => {
    const r = await call("GET", p, undefined, { raw: true });
    expect(r.status === 200, `status ${r.status}`);
  });
}

// ── Categories & tags ───────────────────────────────────────
await step("create category", async () => {
  const r = await call("POST", "/api/categories", { name: `Smoke ${stamp}`, color: "#0ea5e9" });
  expectStatus(r, 201);
  ids.category = r.data.id;
});
await step("create tag", async () => {
  const r = await call("POST", "/api/tags", { name: `smoke-${stamp}`.toLowerCase(), color: "#22c55e" });
  expectStatus(r, 201);
  ids.tag = r.data.id;
});

// ── Projects ────────────────────────────────────────────────
await step("validation rejects end date before start date", async () => {
  const r = await call("POST", "/api/projects", { name: "bad", startDate: "2027-05-10", endDate: "2027-05-01" });
  expectStatus(r, 400);
});
await step("create project", async () => {
  const r = await call("POST", "/api/projects", {
    name: `Smoke project ${stamp}`,
    code: `SMOKE-${stamp}`.slice(0, 32),
    categoryId: ids.category,
    startDate: "2027-03-01",
    endDate: "2027-04-30",
    priority: "HIGH",
    status: "IN_PROGRESS",
  });
  expectStatus(r, 201);
  ids.project = r.data.id;
  expect(r.data.categoryName === `Smoke ${stamp}`, "category not linked");
});
await step("update project", async () => {
  const r = await call("PATCH", `/api/projects/${ids.project}`, { description: "Updated by smoke test" });
  expectStatus(r, 200);
  expect(r.data.description === "Updated by smoke test", "description not saved");
});

// ── Tasks, subtasks, checklist, dependencies ────────────────
await step("create task with tag", async () => {
  const r = await call("POST", "/api/tasks", {
    projectId: ids.project,
    name: "Smoke task A",
    startDate: "2027-03-01",
    dueDate: "2027-03-10",
    estimatedHours: 8,
    tagIds: [ids.tag],
  });
  expectStatus(r, 201);
  ids.taskA = r.data.id;
  expect(r.data.tags?.length === 1, "tag not attached");
});
await step("create second task", async () => {
  const r = await call("POST", "/api/tasks", { projectId: ids.project, name: "Smoke task B", startDate: "2027-03-11", dueDate: "2027-03-20" });
  expectStatus(r, 201);
  ids.taskB = r.data.id;
});
await step("create subtask", async () => {
  const r = await call("POST", "/api/tasks", {
    projectId: ids.project,
    parentId: ids.taskA,
    name: "Smoke subtask",
    startDate: "2027-03-02",
    dueDate: "2027-03-05",
  });
  expectStatus(r, 201);
  ids.subtask = r.data.id;
});
await step("sub-subtasks are refused", async () => {
  const r = await call("POST", "/api/tasks", { projectId: ids.project, parentId: ids.subtask, name: "x", startDate: "2027-03-02", dueDate: "2027-03-03" });
  expectStatus(r, 400);
});
await step("add + toggle checklist item", async () => {
  const c = await call("POST", `/api/tasks/${ids.taskB}/checklist`, { text: "Check item" });
  expectStatus(c, 201);
  const u = await call("PATCH", `/api/checklist/${c.data.id}`, { done: true });
  expectStatus(u, 200);
});
await step("add dependency A → B", async () => {
  const r = await call("POST", `/api/tasks/${ids.taskB}/dependencies`, { predecessorId: ids.taskA });
  expectStatus(r, 201);
});
await step("circular dependency is refused", async () => {
  const r = await call("POST", `/api/tasks/${ids.taskA}/dependencies`, { predecessorId: ids.taskB });
  expect(r.status >= 400 && r.status < 500, `expected 4xx, got ${r.status}`);
});
await step("add comment", async () => {
  const r = await call("POST", `/api/tasks/${ids.taskA}/comments`, { body: "Smoke comment" });
  expectStatus(r, 201);
});
await step("completing subtask rolls progress up to parent + project", async () => {
  const r = await call("PATCH", `/api/tasks/${ids.subtask}`, { status: "COMPLETED" });
  expectStatus(r, 200);
  const parent = await call("GET", `/api/tasks/${ids.taskA}`);
  expect(parent.data.progress === 100, `parent progress ${parent.data.progress}`);
  const project = await call("GET", `/api/projects/${ids.project}`);
  expect(project.data.progress > 0, `project progress ${project.data.progress}`);
});
await step("shift task by 7 days (timeline drag)", async () => {
  const r = await call("POST", `/api/tasks/${ids.taskB}/shift`, { days: 7 });
  expectStatus(r, 200);
  const t = await call("GET", `/api/tasks/${ids.taskB}`);
  expect(t.data.startDate === "2027-03-18" && t.data.dueDate === "2027-03-27", `dates ${t.data.startDate}..${t.data.dueDate}`);
});
await step("resize task (timeline edge drag)", async () => {
  const r = await call("PATCH", `/api/tasks/${ids.taskB}`, { dueDate: "2027-03-31" });
  expectStatus(r, 200);
  expect(r.data.dueDate === "2027-03-31", "due date not saved");
});
await step("recurring task: completing creates next occurrence", async () => {
  const t = await call("POST", "/api/tasks", { projectId: ids.project, name: "Weekly review", startDate: "2027-03-01", dueDate: "2027-03-01" });
  expectStatus(t, 201);
  const rec = await call("PUT", `/api/tasks/${t.data.id}/recurrence`, { frequency: "WEEKLY", interval: 1, daysOfWeek: [] });
  expect(rec.status === 200 || rec.status === 201, `recurrence status ${rec.status}`);
  const done = await call("PATCH", `/api/tasks/${t.data.id}`, { status: "COMPLETED" });
  expectStatus(done, 200);
  expect(done.data.nextOccurrenceId, "no next occurrence created");
  const next = await call("GET", `/api/tasks/${done.data.nextOccurrenceId}`);
  expect(next.data.startDate === "2027-03-08", `next occurrence on ${next.data.startDate}`);
});
await step("duplicate task", async () => {
  const r = await call("POST", `/api/tasks/${ids.taskA}/duplicate`);
  expectStatus(r, 201);
});

// ── Milestones, notes, attachments ──────────────────────────
await step("create + achieve milestone", async () => {
  const r = await call("POST", "/api/milestones", { projectId: ids.project, name: "Smoke milestone", targetDate: "2027-04-15" });
  expectStatus(r, 201);
  const u = await call("PATCH", `/api/milestones/${r.data.id}`, { status: "ACHIEVED", completionDate: "2027-04-14" });
  expectStatus(u, 200);
});
await step("create note linked to project", async () => {
  const r = await call("POST", "/api/notes", { title: "Smoke note", content: "<p>Hello <strong>world</strong></p>", type: "MEETING", projectId: ids.project });
  expectStatus(r, 201);
  ids.note = r.data.id;
});
await step("link attachment", async () => {
  const r = await call("POST", "/api/attachments", { name: "Spec", url: "https://example.com/spec", projectId: ids.project });
  expectStatus(r, 201);
});
await step("file upload + download round-trip", async () => {
  const form = new FormData();
  const content = `smoke ${stamp}`;
  form.append("file", new Blob([content], { type: "text/plain" }), "smoke.txt");
  form.append("taskId", ids.taskA);
  const r = await call("POST", "/api/attachments", undefined, { form });
  expectStatus(r, 201);
  const dl = await call("GET", `/api/attachments/${r.data.id}`, undefined, { raw: true });
  expect(dl.status === 200, `download status ${dl.status}`);
  expect((await dl.text()) === content, "downloaded content differs");
});
await step("rejects javascript: URLs as link attachments", async () => {
  const r = await call("POST", "/api/attachments", { name: "x", url: "javascript:alert(1)", projectId: ids.project });
  expectStatus(r, 400);
});

// ── Search, reports, export ─────────────────────────────────
await step("global search finds the project", async () => {
  const r = await call("GET", `/api/search?q=${encodeURIComponent(stamp)}`);
  expectStatus(r, 200);
  expect(r.data.projects.some((p) => p.id === ids.project), "project not found by search");
});
await step("XLSX report export", async () => {
  const r = await call("GET", "/api/reports/export?format=xlsx&year=2027", undefined, { raw: true });
  expect(r.status === 200, `status ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  expect(buf.subarray(0, 2).toString() === "PK", "not a zip/xlsx file");
});
await step("CSV report export contains smoke task", async () => {
  const r = await call("GET", "/api/reports/export?format=csv&dataset=tasks&year=2027", undefined, { raw: true });
  expect(r.status === 200, `status ${r.status}`);
  expect((await r.text()).includes("Smoke task A"), "task missing from CSV");
});
await step("JSON data export", async () => {
  const r = await call("GET", "/api/data/export");
  expectStatus(r, 200);
  expect(Array.isArray(r.data.projects) && r.data.projects.length > 0, "no projects in export");
});
await step("project duplicate + archive", async () => {
  const d = await call("POST", `/api/projects/${ids.project}/duplicate`);
  expectStatus(d, 201);
  ids.projectCopy = d.data.id;
  const a = await call("POST", `/api/projects/${ids.projectCopy}/archive`, { archived: true });
  expectStatus(a, 200);
});

// ── Cleanup ─────────────────────────────────────────────────
await step("cleanup: delete smoke projects, category and tag", async () => {
  for (const id of [ids.projectCopy, ids.project].filter(Boolean)) {
    const r = await call("DELETE", `/api/projects/${id}`);
    expectStatus(r, 200);
  }
  if (ids.note) await call("DELETE", `/api/notes/${ids.note}`);
  if (ids.tag) expectStatus(await call("DELETE", `/api/tags/${ids.tag}`), 200);
  if (ids.category) expectStatus(await call("DELETE", `/api/categories/${ids.category}`), 200);
  const gone = await call("GET", `/api/projects/${ids.project}`);
  expectStatus(gone, 404);
});
await step("logout clears the session", async () => {
  const r = await call("POST", "/api/auth/logout");
  expect(r.status === 200 || r.status === 204, `status ${r.status}`);
  jar.clear();
  expectStatus(await call("GET", "/api/projects"), 401);
});

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log("Failed:\n - " + failures.join("\n - "));
  process.exit(1);
}
