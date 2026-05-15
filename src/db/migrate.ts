import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const databaseUrl =
  process.env.DATABASE_URL ?? "postgres://quorum:quorum@localhost:5454/quorum";

async function run() {
  const sql = postgres(databaseUrl, { max: 1, prepare: false });
  const db = drizzle(sql);

  console.log("Running drizzle migrations...");
  await migrate(db, { migrationsFolder: "src/db/migrations" });

  console.log("Applying post-migration SQL...");
  const postDir = path.resolve("src/db/post-migrations");
  const files = (await readdir(postDir))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    const full = path.join(postDir, file);
    const body = await readFile(full, "utf8");
    console.log(`  ${file}`);
    await sql.unsafe(body);
  }

  await sql.end();
  console.log("Done.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
