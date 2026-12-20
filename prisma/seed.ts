/**
 * Bootstrap / seed script. Safe to run on every container start (idempotent):
 *  1. Ensures the owner account exists (ADMIN_EMAIL / ADMIN_PASSWORD).
 *  2. Optionally resets its password (ADMIN_RESET_PASSWORD=true).
 *  3. Ensures default categories exist.
 *  4. Loads SAMPLE data once (SEED_SAMPLE_DATA=true) — never re-adds it after you delete it.
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { ensureDefaultCategories, loadSampleData } from "../lib/sample-data";

const prisma = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  const name = process.env.ADMIN_NAME?.trim() || "Me";
  const timezone = process.env.DEFAULT_TIMEZONE?.trim() || "Asia/Jakarta";

  let user = await prisma.user.findFirst({ orderBy: { createdAt: "asc" } });

  if (!user) {
    if (!email || !password) {
      throw new Error("ADMIN_EMAIL and ADMIN_PASSWORD must be set to create the initial account.");
    }
    if (password.length < 12) throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
    user = await prisma.user.create({
      data: { email, name, timezone, passwordHash: await bcrypt.hash(password, 12) },
    });
    console.log(`[seed] Created account ${email}`);
  } else if (process.env.ADMIN_RESET_PASSWORD === "true") {
    if (password.length < 12) throw new Error("ADMIN_PASSWORD must be at least 12 characters.");
    await prisma.user.update({
      where: { id: user.id },
      // Bumping sessionVersion signs out every existing session.
      data: { passwordHash: await bcrypt.hash(password, 12), sessionVersion: { increment: 1 }, ...(email ? { email } : {}) },
    });
    console.log(`[seed] Password reset for ${email || user.email}. Set ADMIN_RESET_PASSWORD=false again.`);
  } else {
    console.log(`[seed] Account exists (${user.email}); leaving credentials unchanged.`);
  }

  await ensureDefaultCategories(prisma, user.id);

  if (process.env.SEED_SAMPLE_DATA !== "false" && !user.sampleSeededAt) {
    const res = await loadSampleData(prisma, user.id);
    await prisma.user.update({ where: { id: user.id }, data: { sampleSeededAt: new Date() } });
    console.log(`[seed] Sample data loaded (${res.projectsCreated} projects).`);
  }
}

main()
  .catch((e) => {
    console.error("[seed] Failed:", e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
