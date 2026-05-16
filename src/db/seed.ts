import { eq, sql as sqlOp } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import {
  directors,
  entities,
  memberships,
  officers,
  relationships,
  shareLedger,
  tenants,
} from "./schema";

const databaseUrl =
  process.env.DATABASE_URL ?? "postgres://quorum:quorum@localhost:5454/quorum";

const ENTITY_SEED: Array<{
  key: string;
  name: string;
  entityType: "corporation" | "llc" | "lp" | "llp" | "trust" | "foundation" | "branch";
  jurisdiction: string;
  formedAt: string;
}> = [
  {
    key: "topco",
    name: "Northwind Holdings, Inc.",
    entityType: "corporation",
    jurisdiction: "Delaware, USA",
    formedAt: "2014-04-12",
  },
  {
    key: "us-opco",
    name: "Northwind Software, Inc.",
    entityType: "corporation",
    jurisdiction: "Delaware, USA",
    formedAt: "2015-01-21",
  },
  {
    key: "us-ip",
    name: "Northwind IP Holdings LLC",
    entityType: "llc",
    jurisdiction: "Delaware, USA",
    formedAt: "2016-09-03",
  },
  {
    key: "ireland",
    name: "Northwind International Limited",
    entityType: "corporation",
    jurisdiction: "Ireland",
    formedAt: "2017-06-14",
  },
  {
    key: "uk",
    name: "Northwind UK Ltd.",
    entityType: "corporation",
    jurisdiction: "United Kingdom",
    formedAt: "2018-02-09",
  },
  {
    key: "singapore",
    name: "Northwind APAC Pte. Ltd.",
    entityType: "corporation",
    jurisdiction: "Singapore",
    formedAt: "2019-11-30",
  },
  {
    key: "canada",
    name: "Northwind Canada ULC",
    entityType: "corporation",
    jurisdiction: "British Columbia, Canada",
    formedAt: "2020-08-22",
  },
  {
    key: "australia",
    name: "Northwind Australia Pty Ltd",
    entityType: "corporation",
    jurisdiction: "Australia",
    formedAt: "2021-03-15",
  },
  {
    key: "trust",
    name: "Northwind Founder Trust",
    entityType: "trust",
    jurisdiction: "Delaware, USA",
    formedAt: "2014-04-12",
  },
];

const RELATIONSHIP_SEED: Array<{
  parent: string;
  child: string;
  pct: string;
  kind: "subsidiary" | "branch" | "affiliate";
}> = [
  { parent: "topco", child: "us-opco", pct: "100", kind: "subsidiary" },
  { parent: "topco", child: "us-ip", pct: "100", kind: "subsidiary" },
  { parent: "topco", child: "ireland", pct: "100", kind: "subsidiary" },
  { parent: "ireland", child: "uk", pct: "100", kind: "subsidiary" },
  { parent: "ireland", child: "singapore", pct: "100", kind: "subsidiary" },
  { parent: "singapore", child: "australia", pct: "100", kind: "subsidiary" },
  { parent: "us-opco", child: "canada", pct: "100", kind: "subsidiary" },
  { parent: "trust", child: "topco", pct: "62.4", kind: "affiliate" },
];

async function run() {
  const sql = postgres(databaseUrl, { max: 1, prepare: false });
  const baseDb = drizzle(sql);

  await baseDb.transaction(async (db) => {
    // The seed runs outside any user request, so it must bypass RLS to write
    // tenant-scoped tables.
    await db.execute(sqlOp`SELECT set_config('app.bypass_rls', 'on', true)`);

    console.log("Looking up a tenant to seed into...");
    const [memberRow] = await db
      .select({
        tenantId: tenants.id,
        tenantName: tenants.name,
      })
      .from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .limit(1);

    if (!memberRow) {
      throw new Error(
        "No tenant found. Sign in once so a workspace is auto-provisioned, then re-run.",
      );
    }
    const tenantId = memberRow.tenantId;
    console.log(`Seeding into "${memberRow.tenantName}" (${tenantId})`);

    console.log("Clearing existing governance data for this tenant...");
    await db.delete(shareLedger).where(eq(shareLedger.tenantId, tenantId));
    await db.delete(officers).where(eq(officers.tenantId, tenantId));
    await db.delete(directors).where(eq(directors.tenantId, tenantId));
    await db.delete(relationships).where(eq(relationships.tenantId, tenantId));
    await db.delete(entities).where(eq(entities.tenantId, tenantId));

    console.log(`Inserting ${ENTITY_SEED.length} entities...`);
    const inserted = await db
      .insert(entities)
      .values(
        ENTITY_SEED.map((e) => ({
          tenantId,
          name: e.name,
          entityType: e.entityType,
          jurisdiction: e.jurisdiction,
          formedAt: e.formedAt,
          status: "active" as const,
        })),
      )
      .returning({ id: entities.id, name: entities.name });

    const idByKey = new Map<string, string>();
    ENTITY_SEED.forEach((seed, i) => {
      const row = inserted[i];
      if (row) idByKey.set(seed.key, row.id);
    });

    console.log(`Inserting ${RELATIONSHIP_SEED.length} relationships...`);
    await db.insert(relationships).values(
      RELATIONSHIP_SEED.map((r) => ({
        tenantId,
        parentId: idByKey.get(r.parent)!,
        childId: idByKey.get(r.child)!,
        kind: r.kind,
        ownershipPct: r.pct,
      })),
    );

    console.log("Inserting officers and directors on Northwind Holdings...");
    const topco = idByKey.get("topco")!;
    const usOpco = idByKey.get("us-opco")!;
    const ireland = idByKey.get("ireland")!;

    await db.insert(officers).values([
      {
        tenantId,
        entityId: topco,
        name: "Priya Raman",
        title: "Chief Executive Officer",
        email: "priya@northwind.example",
        appointedAt: "2019-03-01",
      },
      {
        tenantId,
        entityId: topco,
        name: "Jonas Berg",
        title: "Chief Financial Officer",
        email: "jonas@northwind.example",
        appointedAt: "2020-11-15",
      },
      {
        tenantId,
        entityId: topco,
        name: "Mei Lin",
        title: "General Counsel & Secretary",
        email: "mei@northwind.example",
        appointedAt: "2021-06-20",
      },
      {
        tenantId,
        entityId: usOpco,
        name: "Aron Marsh",
        title: "President",
        email: "aron@northwind.example",
        appointedAt: "2022-04-10",
      },
      {
        tenantId,
        entityId: ireland,
        name: "Síle O'Connor",
        title: "Managing Director",
        email: "sile@northwind.example",
        appointedAt: "2020-01-14",
      },
    ]);

    await db.insert(directors).values([
      {
        tenantId,
        entityId: topco,
        name: "Eleanor Vance",
        isChair: true,
        appointedAt: "2018-02-01",
      },
      {
        tenantId,
        entityId: topco,
        name: "Priya Raman",
        isChair: false,
        appointedAt: "2019-03-01",
      },
      {
        tenantId,
        entityId: topco,
        name: "Marcus Hadley",
        isChair: false,
        appointedAt: "2020-09-30",
        notes: "Independent",
      },
      {
        tenantId,
        entityId: topco,
        name: "Anya Petrova",
        isChair: false,
        appointedAt: "2022-01-15",
        notes: "Independent",
      },
    ]);

    console.log("Inserting share ledger entries on Northwind Holdings...");
    await db.insert(shareLedger).values([
      {
        tenantId,
        entityId: topco,
        holderName: "Northwind Founder Trust",
        shareClass: "Common A",
        shares: "6240000",
        issuedAt: "2014-04-12",
      },
      {
        tenantId,
        entityId: topco,
        holderName: "Series Seed Pool",
        shareClass: "Preferred Seed",
        shares: "1200000",
        issuedAt: "2015-09-01",
      },
      {
        tenantId,
        entityId: topco,
        holderName: "Series A Pool",
        shareClass: "Preferred A",
        shares: "2400000",
        issuedAt: "2017-05-22",
      },
      {
        tenantId,
        entityId: topco,
        holderName: "Employee Option Pool",
        shareClass: "Common B",
        shares: "160000",
        issuedAt: "2019-01-30",
      },
    ]);
  });

  await sql.end();
  console.log("Seed complete.");
}

run().catch(async (err) => {
  console.error(err);
  process.exit(1);
});
