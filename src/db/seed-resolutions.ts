import { and, eq, isNull, sql as sqlOp } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import {
  entities,
  memberships,
  resolutionChunks,
  resolutionTemplates,
  resolutions,
  tenants,
} from "./schema";
import { chunk } from "../lib/ai/chunker";
import { embedMany } from "../lib/ai/embeddings";

const databaseUrl =
  process.env.DATABASE_URL ?? "postgres://quorum:quorum@localhost:5454/quorum";

const TEMPLATES: Array<{
  kind:
    | "board"
    | "shareholder"
    | "written_consent"
    | "officer_consent"
    | "unanimous_written_consent";
  name: string;
  description: string;
  body: string;
  systemPrompt: string;
}> = [
  {
    kind: "board",
    name: "Board resolution",
    description:
      "Standard board of directors resolution for a single matter requiring board approval (financings, M&A, officer changes, major contracts).",
    body: `# Resolution of the Board of Directors

**{{Entity Name}}** (the "Company")

## Recitals
WHEREAS, the Company is a duly organised {{Entity Type}} under the laws of {{Jurisdiction}}.

WHEREAS, the Board of Directors of the Company has reviewed the matter described below and has determined that it is advisable and in the best interests of the Company.

## Resolved
{{Resolution items}}

## Authority
RESOLVED, that the appropriate officers of the Company are authorised to take all further actions necessary to give effect to the foregoing.`,
    systemPrompt:
      "You are a US-trained corporate paralegal drafting a board resolution. Use formal legal voice, RESOLVED-style numbered items, and reference only facts present in the entity context provided. Cite retrieved clauses inline as [1], [2] when you reuse their language. Do not invent officers, directors, or commercial terms not present in the input. Output Markdown only.",
  },
  {
    kind: "shareholder",
    name: "Shareholder resolution",
    description:
      "Resolution adopted by the shareholders for matters reserved to them under the charter and applicable law (charter amendments, capital actions, sale of company).",
    body: `# Resolution of the Shareholders

**{{Entity Name}}** (the "Company")

## Recitals
WHEREAS, the holders of the outstanding voting shares of the Company have considered the matter described below.

WHEREAS, such matter requires shareholder approval under the Company's organising documents and applicable law.

## Resolved
{{Resolution items}}

## Effective date
RESOLVED, that these resolutions shall be effective as of the date last signed below.`,
    systemPrompt:
      "You are drafting a shareholder resolution. Use formal voice, identify the class of shareholders acting where relevant, and tie each RESOLVED clause to the entity's authorising documents implicitly. Cite retrieved clauses inline as [1], [2]. Output Markdown only.",
  },
  {
    kind: "written_consent",
    name: "Action by written consent of the board",
    description:
      "Used when directors approve a matter without a meeting. Common for routine officer appointments, banking resolutions, and approvals between board meetings.",
    body: `# Action by Written Consent of the Board of Directors

**{{Entity Name}}** (the "Company")

The undersigned, being all of the directors of the Company, in lieu of a meeting and pursuant to the Company's bylaws and applicable law, hereby consent to and adopt the following resolutions.

## Resolved
{{Resolution items}}

## Effective date
This consent shall be effective as of the date last signed below and may be executed in counterparts.`,
    systemPrompt:
      "You are drafting an action-by-written-consent of the board. Open with the standard unanimous-consent recital, list resolutions, and close with counterparts/effective-date boilerplate. Cite retrieved clauses inline as [1], [2]. Output Markdown only.",
  },
  {
    kind: "unanimous_written_consent",
    name: "Unanimous written consent of stockholders",
    description:
      "Stockholders acting by unanimous written consent for matters where action without a meeting is permitted under the charter and applicable law.",
    body: `# Unanimous Written Consent of the Stockholders

**{{Entity Name}}** (the "Company")

The undersigned, being all of the stockholders entitled to vote on the matters set forth below, hereby consent to and adopt the following resolutions without a meeting and waive any notice that may be required.

## Resolved
{{Resolution items}}

This consent may be executed in counterparts, each of which shall be deemed an original.`,
    systemPrompt:
      "You are drafting a unanimous written consent of stockholders. Note the waiver of notice and the counterparts clause. Cite retrieved clauses inline as [1], [2]. Output Markdown only.",
  },
];

const PRIOR_RESOLUTIONS: Array<{
  entityKey: "topco" | "us-opco";
  kind:
    | "board"
    | "shareholder"
    | "written_consent"
    | "officer_consent"
    | "unanimous_written_consent";
  title: string;
  prompt: string;
  body: string;
}> = [
  {
    entityKey: "topco",
    kind: "board",
    title:
      "Board Resolution: Appointment of Jonas Berg as Chief Financial Officer",
    prompt:
      "Appoint Jonas Berg as Chief Financial Officer effective November 15, 2020, with the customary CFO authorities and signing authority over the company's bank accounts.",
    body: `# Resolution of the Board of Directors

**Northwind Holdings, Inc.** (the "Company")
Delaware, USA · 2020-11-15

## Recitals
WHEREAS, the Board of Directors of the Company has determined that it is advisable and in the best interests of the Company to appoint a Chief Financial Officer.

WHEREAS, the Board has reviewed the qualifications of Jonas Berg and finds him qualified to serve in such capacity.

## Resolved
**I.** RESOLVED, that Jonas Berg is hereby appointed as the Chief Financial Officer of the Company, to serve at the pleasure of the Board, effective as of November 15, 2020.

**II.** RESOLVED, that Mr. Berg is authorised, in the name and on behalf of the Company, to execute and deliver such agreements, certificates, instruments, and documents, and to take such other actions, as may be necessary or advisable in connection with the financial management of the Company.

**III.** RESOLVED, that Mr. Berg shall have signing authority over the Company's bank accounts, subject to any dual-signature thresholds established by the Board from time to time, and the Secretary is directed to deliver evidence of this appointment to the Company's depository banks.

**IV.** RESOLVED, that the appropriate officers of the Company are authorised to take all further actions necessary to give effect to the foregoing.

## Effective date
These resolutions shall be effective as of November 15, 2020.`,
  },
  {
    entityKey: "topco",
    kind: "board",
    title:
      "Board Resolution: $20M Senior Secured Revolving Credit Facility with First Union Bank",
    prompt:
      "Authorise a $20M senior secured revolving credit facility with First Union Bank, secured by company assets, with CEO and CFO authorised to negotiate and execute the loan agreement and security documents.",
    body: `# Resolution of the Board of Directors

**Northwind Holdings, Inc.** (the "Company")
Delaware, USA · 2022-07-18

## Recitals
WHEREAS, the Company has identified working capital needs in connection with its ongoing operations and growth initiatives.

WHEREAS, the Board has reviewed the proposed terms of a senior secured revolving credit facility from First Union Bank, N.A. ("Bank") in the maximum aggregate amount of $20,000,000 (the "Facility").

WHEREAS, the Board has determined that the Facility on the terms presented is advisable and in the best interests of the Company.

## Resolved
**I.** RESOLVED, that the Company is hereby authorised to enter into the Facility with the Bank in the maximum aggregate principal amount of Twenty Million Dollars ($20,000,000), on substantially the terms presented to the Board.

**II.** RESOLVED, that the obligations of the Company under the Facility may be secured by a first-priority lien on substantially all of the Company's assets, including without limitation accounts receivable, inventory, equipment, deposit accounts, and general intangibles.

**III.** RESOLVED, that each of the Chief Executive Officer and the Chief Financial Officer of the Company (each, an "Authorised Officer") is hereby authorised, empowered, and directed, in the name and on behalf of the Company, to negotiate the final terms of the Facility and to execute and deliver a loan agreement, security agreement, control agreements, UCC-1 financing statements, and any other agreements, certificates, and instruments related thereto.

**IV.** RESOLVED, that the Authorised Officers are further authorised to draw upon the Facility, to repay and re-borrow advances thereunder, and to pay all customary fees, expenses, and costs in connection with the Facility.

**V.** RESOLVED, that the appropriate officers of the Company are authorised to take all further actions necessary to give effect to the foregoing.

## Effective date
These resolutions shall be effective as of the date hereof.`,
  },
  {
    entityKey: "topco",
    kind: "shareholder",
    title:
      "Shareholder Resolution: Approval of 2019 Equity Incentive Plan and Authorisation of 160,000 Common Shares",
    prompt:
      "Approve the 2019 Equity Incentive Plan, authorise 160,000 Common B shares for issuance under the plan, and authorise the board to administer the plan.",
    body: `# Resolution of the Shareholders

**Northwind Holdings, Inc.** (the "Company")
Delaware, USA · 2019-01-30

## Recitals
WHEREAS, the holders of the outstanding voting shares of the Company have reviewed the proposed Northwind Holdings, Inc. 2019 Equity Incentive Plan (the "Plan").

WHEREAS, the Plan provides for the issuance of equity awards to employees, directors, and consultants of the Company and its subsidiaries.

WHEREAS, the Plan is intended to attract, retain, and motivate persons providing services to the Company and to align their interests with those of the Company's shareholders.

## Resolved
**I.** RESOLVED, that the Northwind Holdings, Inc. 2019 Equity Incentive Plan, in the form presented to the shareholders, is hereby approved and adopted.

**II.** RESOLVED, that 160,000 shares of the Company's Class B Common Stock (the "Plan Shares") are hereby authorised and reserved for issuance under the Plan, subject to adjustment as provided in the Plan.

**III.** RESOLVED, that the Board of Directors of the Company is hereby authorised to administer the Plan, including without limitation the authority to grant awards, set vesting schedules and exercise prices, and adopt sub-plans for non-US jurisdictions, all as contemplated by the Plan.

**IV.** RESOLVED, that the appropriate officers of the Company are authorised, in the name and on behalf of the Company, to execute and file with appropriate authorities any documents necessary or advisable to give effect to the foregoing, including without limitation any required securities filings.

## Effective date
These resolutions shall be effective as of January 30, 2019.`,
  },
  {
    entityKey: "us-opco",
    kind: "written_consent",
    title:
      "Written Consent: Opening of Operating Account with Pacific Trust Bank",
    prompt:
      "Authorise opening a corporate operating account with Pacific Trust Bank with the President and CFO as authorised signers and dual-signature requirement for transfers over $250,000.",
    body: `# Action by Written Consent of the Board of Directors

**Northwind Software, Inc.** (the "Company")
Delaware, USA · 2022-05-04

The undersigned, being all of the directors of the Company, in lieu of a meeting and pursuant to the Company's bylaws and applicable Delaware law, hereby consent to and adopt the following resolutions.

## Resolved
**I.** RESOLVED, that the Company is hereby authorised to open one or more corporate operating accounts with Pacific Trust Bank, N.A. ("Bank") for the conduct of its ordinary business operations.

**II.** RESOLVED, that the President and the Chief Financial Officer of the Company (each, an "Authorised Signer") are each hereby authorised to execute account opening documents, signature cards, and any related agreements with the Bank.

**III.** RESOLVED, that the Authorised Signers are each individually authorised to issue payment instructions, sign cheques, and initiate wire transfers in the ordinary course of business, provided that any single transfer in excess of Two Hundred Fifty Thousand Dollars ($250,000) shall require the signature or electronic authorisation of both Authorised Signers.

**IV.** RESOLVED, that the Bank is hereby authorised and directed to honour, accept, and pay any instruments executed in accordance with the foregoing, and the Secretary of the Company is authorised to certify a copy of these resolutions to the Bank.

## Effective date
This consent shall be effective as of May 4, 2022 and may be executed in counterparts.`,
  },
];

async function run() {
  const sql = postgres(databaseUrl, { max: 1, prepare: false });
  const baseDb = drizzle(sql);

  await baseDb.transaction(async (db) => {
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
        "No tenant found. Sign in first so a workspace is auto-provisioned.",
      );
    }
    const tenantId = memberRow.tenantId;
    console.log(`Seeding Phase 2 data into "${memberRow.tenantName}"`);

    console.log("Clearing existing resolution data...");
    await db.delete(resolutionChunks).where(eq(resolutionChunks.tenantId, tenantId));
    await db.delete(resolutions).where(eq(resolutions.tenantId, tenantId));
    // Wipe global templates so re-running the seed stays idempotent.
    await db
      .delete(resolutionTemplates)
      .where(isNull(resolutionTemplates.tenantId));

    console.log(`Inserting ${TEMPLATES.length} shared templates...`);
    await db
      .insert(resolutionTemplates)
      .values(TEMPLATES.map((t) => ({ ...t, tenantId: null })));

    console.log("Looking up entities for past resolutions...");
    const entityRows = await db
      .select({ id: entities.id, name: entities.name })
      .from(entities)
      .where(eq(entities.tenantId, tenantId));
    const idByName = new Map(entityRows.map((e) => [e.name, e.id]));
    const idByKey: Record<string, string | undefined> = {
      topco: idByName.get("Northwind Holdings, Inc."),
      "us-opco": idByName.get("Northwind Software, Inc."),
    };

    console.log(`Inserting ${PRIOR_RESOLUTIONS.length} past resolutions...`);
    for (const pr of PRIOR_RESOLUTIONS) {
      const entityId = idByKey[pr.entityKey];
      if (!entityId) {
        console.warn(
          `  Skipping ${pr.title}: entity key ${pr.entityKey} not in tenant`,
        );
        continue;
      }

      const tplRow = (
        await db
          .select({ id: resolutionTemplates.id })
          .from(resolutionTemplates)
          .where(
            and(
              isNull(resolutionTemplates.tenantId),
              eq(resolutionTemplates.kind, pr.kind),
            ),
          )
          .limit(1)
      )[0];

      const [inserted] = await db
        .insert(resolutions)
        .values({
          tenantId,
          entityId,
          templateId: tplRow?.id ?? null,
          kind: pr.kind,
          title: pr.title,
          prompt: pr.prompt,
          body: pr.body,
          status: "finalized",
          modelUsed: "manual-seed",
        })
        .returning({ id: resolutions.id });
      if (!inserted) continue;

      const pieces = chunk(pr.body);
      const embs = await embedMany(pieces);
      if (pieces.length > 0) {
        await db.insert(resolutionChunks).values(
          pieces.map((c, i) => ({
            tenantId,
            resolutionId: inserted.id,
            chunkIndex: i,
            content: c,
            embedding: embs[i]!.vector,
          })),
        );
      }
      console.log(`  ${pr.title} (${pieces.length} chunks)`);
    }
  });

  await sql.end();
  console.log("Phase 2 seed complete.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
