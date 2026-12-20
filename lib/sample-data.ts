/**
 * SAMPLE data spread across 2027. Every record is flagged isSample=true and project
 * codes start with "SAMPLE-" so it can be told apart and removed in one click.
 */
import type { PrismaClient, Priority, ProjectStatus, TaskStatus, NoteType, RecurrenceFrequency } from "@prisma/client";
import { DEFAULT_CATEGORIES } from "./constants";
import { recalcProject, recalcTaskTree } from "./progress";

interface ST {
  key?: string;
  name: string;
  start: string;
  due: string;
  priority?: Priority;
  status?: TaskStatus;
  progress?: number;
  est?: number;
  act?: number;
  desc?: string;
  reminder?: number;
  tags?: string[];
  checklist?: [string, boolean][];
  subtasks?: ST[];
  recurrence?: { frequency: RecurrenceFrequency; interval?: number; daysOfWeek?: number[]; endDate?: string; count?: number };
}
interface SP {
  code: string;
  name: string;
  category: string;
  start: string;
  end: string;
  priority: Priority;
  status: ProjectStatus;
  description: string;
  outcome: string;
  budget?: number;
  tasks: ST[];
  milestones: { name: string; date: string; desc?: string }[];
  notes?: { title: string; type: NoteType; content: string; pinned?: boolean }[];
  deps?: [string, string][];
}

const SAMPLE_TAGS: { name: string; color: string }[] = [
  { name: "deep-work", color: "#4f46e5" },
  { name: "learning", color: "#7c3aed" },
  { name: "admin", color: "#d97706" },
  { name: "client", color: "#059669" },
  { name: "health", color: "#db2777" },
];

const PROJECTS: SP[] = [
  {
    code: "SAMPLE-PD",
    name: "Professional Development",
    category: "Personal Development",
    start: "2027-01-04",
    end: "2027-12-17",
    priority: "HIGH",
    status: "IN_PROGRESS",
    description: "Grow technical and leadership skills through certification, workshops and mentoring.",
    outcome: "One cloud certification, completed leadership series and a documented portfolio.",
    tasks: [
      {
        name: "Skills gap assessment", start: "2027-01-04", due: "2027-01-15", priority: "HIGH", status: "COMPLETED",
        progress: 100, est: 6, act: 5, tags: ["deep-work"],
        checklist: [["Self-review", true], ["Manager feedback", true], ["Define focus areas", true]],
      },
      {
        key: "cert", name: "Cloud certification preparation", start: "2027-02-01", due: "2027-04-30", priority: "HIGH",
        est: 54, tags: ["learning"], desc: "Prepare and pass the associate-level cloud certification.",
        subtasks: [
          { name: "Complete online course", start: "2027-02-01", due: "2027-03-12", status: "IN_PROGRESS", progress: 40, est: 30, act: 12 },
          { name: "Practice exams", start: "2027-03-15", due: "2027-04-16", est: 20 },
          { name: "Sit certification exam", start: "2027-04-26", due: "2027-04-30", priority: "CRITICAL", est: 4, reminder: 7 },
        ],
      },
      { key: "lead", name: "Leadership workshop series", start: "2027-05-03", due: "2027-07-30", est: 24, priority: "MEDIUM" },
      { name: "Mid-year self evaluation", start: "2027-06-21", due: "2027-06-30", priority: "HIGH", est: 6, reminder: 5 },
      {
        name: "Mentoring session", start: "2027-01-13", due: "2027-01-13", priority: "MEDIUM", est: 1,
        recurrence: { frequency: "WEEKLY", interval: 2, daysOfWeek: [3], endDate: "2027-12-15" },
      },
      { name: "Year-end portfolio review", start: "2027-12-01", due: "2027-12-17", priority: "MEDIUM", est: 8 },
    ],
    milestones: [
      { name: "Development plan kickoff", date: "2027-01-04" },
      { name: "Certification achieved", date: "2027-04-30" },
      { name: "Mid-Year Evaluation", date: "2027-06-30" },
      { name: "Final review", date: "2027-12-17" },
    ],
    notes: [
      {
        title: "2027 development goals",
        type: "GENERAL",
        content:
          "<h2>Focus areas</h2><ul><li><p>Cloud architecture</p></li><li><p>Leading small teams</p></li><li><p>Public speaking</p></li></ul><p>Review this list every quarter.</p>",
      },
    ],
  },
  {
    code: "SAMPLE-PL",
    name: "Personal Learning",
    category: "Learning",
    start: "2027-01-01",
    end: "2027-12-31",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    description: "Continuous learning plan: languages, programming and reading.",
    outcome: "Spanish A2, stronger TypeScript skills and 12 books read.",
    tasks: [
      {
        name: "TypeScript deep dive", start: "2027-01-04", due: "2027-02-26", priority: "MEDIUM", est: 30, act: 14, tags: ["learning", "deep-work"],
        checklist: [["Generics", true], ["Type narrowing", true], ["Decorators", false], ["Build a side project", false]],
      },
      {
        name: "Monthly book review", start: "2027-01-30", due: "2027-01-31", priority: "LOW", est: 2, tags: ["learning"],
        recurrence: { frequency: "MONTHLY", interval: 1, count: 12 },
      },
      { key: "spanish", name: "Spanish A2 course", start: "2027-03-01", due: "2027-06-25", priority: "MEDIUM", est: 48, tags: ["learning"] },
      { name: "Data visualization course", start: "2027-07-05", due: "2027-09-24", priority: "LOW", est: 36 },
      { name: "Personal knowledge base setup", start: "2027-10-04", due: "2027-10-22", priority: "LOW", est: 8 },
    ],
    milestones: [
      { name: "Spanish A2 exam", date: "2027-06-28" },
      { name: "Learning year review", date: "2027-12-20" },
    ],
  },
  {
    code: "SAMPLE-WEB",
    name: "Business Project — Website Development",
    category: "Business",
    start: "2027-02-01",
    end: "2027-06-30",
    priority: "CRITICAL",
    status: "NOT_STARTED",
    description: "Design and launch the new company website with product pages and analytics.",
    outcome: "Live website with homepage, product pages, SEO and analytics.",
    budget: 25000,
    tasks: [
      {
        key: "req", name: "Requirements & sitemap", start: "2027-02-01", due: "2027-02-12", priority: "HIGH", est: 12, tags: ["client"],
        checklist: [["Stakeholder interview", false], ["Sitemap draft", false], ["Content inventory", false]],
      },
      {
        key: "home", name: "Build Homepage", start: "2027-02-15", due: "2027-04-09", priority: "CRITICAL", est: 80, tags: ["client", "deep-work"],
        checklist: [["Initial Review", false], ["Design Approval", false], ["Development Completed", false], ["QA Completed", false]],
        subtasks: [
          { key: "wf", name: "Create Wireframe", start: "2027-02-15", due: "2027-02-19", est: 8 },
          { key: "design", name: "Prepare Design", start: "2027-02-22", due: "2027-03-05", est: 16 },
          { key: "fe", name: "Develop Frontend", start: "2027-03-08", due: "2027-03-26", est: 32 },
          { key: "be", name: "Integrate Backend", start: "2027-03-22", due: "2027-04-02", est: 16 },
          { key: "test", name: "Testing", start: "2027-04-05", due: "2027-04-07", est: 6 },
          { key: "final", name: "Final Review", start: "2027-04-08", due: "2027-04-09", est: 2, priority: "HIGH" },
        ],
      },
      { key: "product", name: "Product pages", start: "2027-04-12", due: "2027-05-14", priority: "HIGH", est: 40, tags: ["client"] },
      { key: "seo", name: "SEO & analytics setup", start: "2027-05-17", due: "2027-05-28", priority: "MEDIUM", est: 10 },
      { key: "launch", name: "Launch & marketing campaign", start: "2027-06-01", due: "2027-06-25", priority: "HIGH", est: 20, reminder: 7 },
    ],
    deps: [
      ["req", "home"],
      ["wf", "design"],
      ["design", "fe"],
      ["fe", "test"],
      ["be", "test"],
      ["test", "final"],
      ["home", "product"],
      ["product", "seo"],
      ["seo", "launch"],
    ],
    milestones: [
      { name: "Project Kickoff", date: "2027-02-01" },
      { name: "First Review", date: "2027-03-05" },
      { name: "Project Launch", date: "2027-06-15" },
      { name: "Final Delivery", date: "2027-06-30" },
    ],
    notes: [
      {
        title: "Kickoff meeting notes",
        type: "MEETING",
        content:
          "<p><strong>Attendees:</strong> me, client team</p><ul><li><p>Launch target: mid June</p></li><li><p>Homepage first, product pages second</p></li></ul><p><strong>Follow-up:</strong> send sitemap draft by 12 Feb.</p>",
      },
      {
        title: "Tech stack decision",
        type: "DECISION",
        content: "<p>Decided on a headless CMS + static frontend for performance and easy editing.</p>",
      },
    ],
  },
  {
    code: "SAMPLE-ADM",
    name: "Personal Administration",
    category: "Administration",
    start: "2027-01-01",
    end: "2027-12-31",
    priority: "MEDIUM",
    status: "IN_PROGRESS",
    description: "Recurring personal admin: taxes, insurance, documents and finance reviews.",
    outcome: "All obligations completed on time with documents archived.",
    tasks: [
      {
        name: "Annual tax filing", start: "2027-02-15", due: "2027-03-31", priority: "CRITICAL", est: 8, reminder: 14, tags: ["admin"],
        checklist: [["Collect income documents", false], ["Prepare deductions", false], ["Submit tax return", false]],
      },
      {
        name: "Quarterly finance review", start: "2027-03-29", due: "2027-03-31", priority: "MEDIUM", est: 3, tags: ["admin"],
        recurrence: { frequency: "MONTHLY", interval: 3, count: 4 },
      },
      { name: "Insurance renewal", start: "2027-08-02", due: "2027-08-13", priority: "HIGH", est: 3, tags: ["admin"], reminder: 10 },
      { name: "Vehicle registration", start: "2027-10-11", due: "2027-10-15", priority: "MEDIUM", est: 2, tags: ["admin"] },
      { name: "Year-end document archive", start: "2027-12-13", due: "2027-12-23", priority: "LOW", est: 4, tags: ["admin"] },
    ],
    milestones: [{ name: "Tax return submitted", date: "2027-03-31" }],
  },
  {
    code: "SAMPLE-GOAL",
    name: "Annual Goals 2027",
    category: "Personal Goals",
    start: "2027-01-01",
    end: "2027-12-31",
    priority: "HIGH",
    status: "IN_PROGRESS",
    description: "The big personal goals for the year, one headline goal per quarter.",
    outcome: "Four quarterly goals achieved and a healthy weekly planning habit.",
    tasks: [
      {
        name: "Q1 goal: Run a 10K", start: "2027-01-04", due: "2027-03-28", priority: "HIGH", est: 40, tags: ["health"],
        subtasks: [
          { name: "Base training (4 weeks)", start: "2027-01-04", due: "2027-01-31", status: "IN_PROGRESS", progress: 30, est: 12 },
          { name: "Speed & endurance work", start: "2027-02-01", due: "2027-03-21", est: 24 },
          { name: "Race day", start: "2027-03-28", due: "2027-03-28", priority: "HIGH", est: 2, reminder: 7 },
        ],
      },
      { name: "Q2 goal: Save 20% of income", start: "2027-04-01", due: "2027-06-30", priority: "MEDIUM", est: 6 },
      { name: "Q3 goal: Family trip", start: "2027-07-01", due: "2027-09-30", priority: "MEDIUM", est: 12 },
      { name: "Q4 goal: Publish 4 blog articles", start: "2027-10-01", due: "2027-12-20", priority: "MEDIUM", est: 24, tags: ["deep-work"] },
      {
        name: "Weekly planning session", start: "2027-01-03", due: "2027-01-03", priority: "LOW", est: 1,
        recurrence: { frequency: "WEEKLY", interval: 1, daysOfWeek: [0], endDate: "2027-12-26" },
      },
    ],
    milestones: [
      { name: "Q1 Review", date: "2027-03-31" },
      { name: "Mid-Year Evaluation", date: "2027-06-30" },
      { name: "Q3 Review", date: "2027-09-30" },
      { name: "Year-End Celebration", date: "2027-12-31" },
    ],
  },
];

const WELCOME_NOTE = `<h2>Welcome to your 2027 tracker</h2>
<p>Everything marked <strong>SAMPLE</strong> is demo data. Remove it any time from <em>Settings → Sample data</em>.</p>
<ul>
<li><p><strong>Master Timeline</strong>: drag bars to reschedule, drag the edges to change duration, Ctrl + scroll to zoom.</p></li>
<li><p><strong>Tasks</strong>: click any task to open its detail panel with subtasks, checklist, dependencies and comments.</p></li>
<li><p><strong>Progress</strong> rolls up automatically from checklists → subtasks → tasks → projects.</p></li>
</ul>`;

const date = (s: string) => new Date(`${s}T00:00:00.000Z`);

export async function ensureDefaultCategories(db: PrismaClient, ownerId: string) {
  const count = await db.category.count({ where: { ownerId } });
  if (count > 0) return;
  await db.category.createMany({
    data: DEFAULT_CATEGORIES.map((c, i) => ({ ownerId, name: c.name, color: c.color, sortOrder: i })),
    skipDuplicates: true,
  });
}

export async function loadSampleData(db: PrismaClient, ownerId: string) {
  await ensureDefaultCategories(db, ownerId);

  // categories (create any missing)
  const categories = new Map<string, string>();
  for (const [i, c] of DEFAULT_CATEGORIES.entries()) {
    const row = await db.category.upsert({
      where: { ownerId_name: { ownerId, name: c.name } },
      update: {},
      create: { ownerId, name: c.name, color: c.color, sortOrder: i },
    });
    categories.set(c.name, row.id);
  }
  const tags = new Map<string, string>();
  for (const t of SAMPLE_TAGS) {
    const row = await db.tag.upsert({
      where: { ownerId_name: { ownerId, name: t.name } },
      update: {},
      create: { ownerId, name: t.name, color: t.color },
    });
    tags.set(t.name, row.id);
  }

  let created = 0;
  for (const [pi, sp] of PROJECTS.entries()) {
    const existing = await db.project.findUnique({ where: { ownerId_code: { ownerId, code: sp.code } } });
    if (existing) continue;
    const project = await db.project.create({
      data: {
        ownerId,
        code: sp.code,
        name: sp.name,
        description: sp.description,
        expectedOutcome: sp.outcome,
        categoryId: categories.get(sp.category) ?? null,
        startDate: date(sp.start),
        endDate: date(sp.end),
        priority: sp.priority,
        status: sp.status,
        budget: sp.budget ?? null,
        isSample: true,
        sortOrder: pi,
      },
    });
    created++;
    const keys = new Map<string, string>();
    const derived: string[] = [];

    const createTask = async (t: ST, parentId: string | null, order: number) => {
      const status = t.status ?? "NOT_STARTED";
      const row = await db.task.create({
        data: {
          projectId: project.id,
          parentId,
          name: t.name,
          description: t.desc ?? null,
          startDate: date(t.start),
          dueDate: date(t.due),
          priority: t.priority ?? "MEDIUM",
          status,
          progress: t.progress ?? (status === "COMPLETED" ? 100 : 0),
          estimatedHours: t.est ?? null,
          actualHours: t.act ?? null,
          reminderDaysBefore: t.reminder ?? null,
          isSample: true,
          sortOrder: order,
          completedAt: status === "COMPLETED" ? date(t.due) : null,
          tags: t.tags ? { connect: t.tags.filter((n) => tags.has(n)).map((n) => ({ id: tags.get(n)! })) } : undefined,
          checklist: t.checklist
            ? { create: t.checklist.map(([text, done], i) => ({ text, done, sortOrder: i })) }
            : undefined,
          recurrence: t.recurrence
            ? {
                create: {
                  frequency: t.recurrence.frequency,
                  interval: t.recurrence.interval ?? 1,
                  daysOfWeek: t.recurrence.daysOfWeek ?? [],
                  endDate: t.recurrence.endDate ? date(t.recurrence.endDate) : null,
                  count: t.recurrence.count ?? null,
                },
              }
            : undefined,
        },
      });
      if (t.key) keys.set(t.key, row.id);
      if (t.subtasks?.length) {
        for (const [i, s] of t.subtasks.entries()) await createTask(s, row.id, i);
      }
      if (t.subtasks?.length || t.checklist?.length) derived.push(row.id);
      else if (parentId) derived.push(row.id);
    };
    for (const [i, t] of sp.tasks.entries()) await createTask(t, null, i);

    for (const [a, b] of sp.deps ?? []) {
      const pre = keys.get(a);
      const suc = keys.get(b);
      if (pre && suc) await db.taskDependency.create({ data: { predecessorId: pre, successorId: suc } });
    }
    for (const m of sp.milestones) {
      await db.milestone.create({
        data: { projectId: project.id, name: m.name, description: m.desc ?? null, targetDate: date(m.date), isSample: true },
      });
    }
    for (const n of sp.notes ?? []) {
      await db.note.create({
        data: { ownerId, projectId: project.id, title: n.title, type: n.type, content: n.content, pinned: !!n.pinned, isSample: true },
      });
    }
    for (const id of derived) await recalcTaskTree(db, id);
    await recalcProject(db, project.id);
  }

  const welcome = await db.note.findFirst({ where: { ownerId, isSample: true, projectId: null, title: "Welcome — how to use this tracker" } });
  if (!welcome) {
    await db.note.create({
      data: { ownerId, title: "Welcome — how to use this tracker", type: "IMPORTANT", content: WELCOME_NOTE, pinned: true, isSample: true },
    });
  }
  return { projectsCreated: created };
}

export async function removeSampleData(db: PrismaClient, ownerId: string) {
  const projects = await db.project.deleteMany({ where: { ownerId, isSample: true } });
  const notes = await db.note.deleteMany({ where: { ownerId, isSample: true } });
  // remove sample tags that are no longer used
  for (const t of SAMPLE_TAGS) {
    const tag = await db.tag.findUnique({ where: { ownerId_name: { ownerId, name: t.name } }, include: { _count: { select: { tasks: true } } } });
    if (tag && tag._count.tasks === 0) await db.tag.delete({ where: { id: tag.id } });
  }
  return { projectsDeleted: projects.count, notesDeleted: notes.count };
}

export async function countSampleData(db: PrismaClient, ownerId: string) {
  const [projects, tasks, milestones, notes] = await Promise.all([
    db.project.count({ where: { ownerId, isSample: true } }),
    db.task.count({ where: { isSample: true, project: { ownerId } } }),
    db.milestone.count({ where: { isSample: true, project: { ownerId } } }),
    db.note.count({ where: { ownerId, isSample: true } }),
  ]);
  return { projects, tasks, milestones, notes };
}
