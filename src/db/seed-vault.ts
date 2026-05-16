import { eq, sql as sqlOp } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import {
  documentChunks,
  documents,
  entities,
  memberships,
  tenants,
} from "./schema";
import { embedMany } from "../lib/ai/embeddings";
import { getStorage } from "../lib/storage/local";
import { chunkDocument } from "../lib/vault/chunker";

const databaseUrl =
  process.env.DATABASE_URL ?? "postgres://quorum:quorum@localhost:5454/quorum";

type Fixture = {
  title: string;
  filename: string;
  kind:
    | "charter"
    | "bylaws"
    | "board_minutes"
    | "stockholder_agreement"
    | "shareholder_agreement"
    | "operating_agreement"
    | "resolution"
    | "policy"
    | "other";
  entityName: string;
  body: string;
};

const FIXTURES: Fixture[] = [
  {
    title:
      "Northwind Holdings, Inc. - Amended and Restated Bylaws (effective 2018-02-01)",
    filename: "northwind-holdings-bylaws-2018.md",
    kind: "bylaws",
    entityName: "Northwind Holdings, Inc.",
    body: `# Amended and Restated Bylaws of Northwind Holdings, Inc.

A Delaware corporation. Adopted and effective as of February 1, 2018.

## ARTICLE I - OFFICES

### Section 1.1 Registered Office
The address of the registered office of Northwind Holdings, Inc. (the "Corporation") in the State of Delaware is set forth in the Certificate of Incorporation. The name of the registered agent at such address is identified in the Corporation's most recent filing with the Delaware Secretary of State.

### Section 1.2 Other Offices
The Corporation may also have offices at such other places, both within and without the State of Delaware, as the Board of Directors may from time to time determine or the business of the Corporation may require.

## ARTICLE II - MEETINGS OF STOCKHOLDERS

### Section 2.1 Annual Meetings
The annual meeting of stockholders for the election of directors and the transaction of such other business as may properly come before the meeting shall be held at such date and time as may be designated from time to time by the Board of Directors.

### Section 2.2 Special Meetings
Special meetings of the stockholders may be called only by the Chair of the Board, the Chief Executive Officer, or by resolution of the Board of Directors, and may not be called by the stockholders.

### Section 2.3 Quorum at Stockholder Meetings
The holders of a majority of the voting power of the issued and outstanding shares of capital stock of the Corporation entitled to vote, present in person or represented by proxy, shall constitute a quorum at all meetings of the stockholders for the transaction of business, except as otherwise required by law or by the Certificate of Incorporation.

### Section 2.4 Voting
Except as otherwise required by law, the Certificate of Incorporation, or these Bylaws, all matters submitted to a vote of the stockholders shall be decided by the affirmative vote of a majority of the voting power of the shares present in person or represented by proxy and entitled to vote on the matter.

## ARTICLE III - DIRECTORS

### Section 3.1 Number of Directors
The Board of Directors shall consist of not fewer than three (3) and not more than nine (9) directors. The exact number shall be fixed from time to time by resolution of the Board.

### Section 3.2 Term of Office
Each director shall hold office until such director's successor is duly elected and qualified or until such director's earlier death, resignation, or removal.

### Section 3.3 Quorum and Action of the Board
A majority of the total number of directors then in office shall constitute a quorum for the transaction of business by the Board of Directors. The act of a majority of the directors present at any meeting at which a quorum is present shall be the act of the Board of Directors, except as otherwise provided by law or by these Bylaws.

### Section 3.4 Action Without a Meeting
Any action required or permitted to be taken at any meeting of the Board of Directors or any committee thereof may be taken without a meeting if all members of the Board or such committee, as the case may be, consent thereto in writing or by electronic transmission and the writing or electronic transmission is filed with the minutes of proceedings of the Board or committee.

### Section 3.5 Compensation
Directors may receive such compensation for their services as the Board of Directors shall determine. Reasonable expenses incurred in connection with attendance at meetings of the Board or any committee thereof shall be reimbursed by the Corporation.

## ARTICLE IV - OFFICERS

### Section 4.1 Officers
The officers of the Corporation shall consist of a Chief Executive Officer, a Chief Financial Officer, and a Secretary, and may consist of such additional officers as the Board of Directors may from time to time appoint.

### Section 4.2 Election; Term
Each officer shall be elected by the Board of Directors, shall hold office until such officer's successor is elected and qualified or until such officer's earlier death, resignation, or removal, and may be removed at any time, with or without cause, by the Board.

### Section 4.3 Signing Authority
Subject to such limitations as the Board of Directors may from time to time impose, the Chief Executive Officer and the Chief Financial Officer shall each have authority to execute and deliver, in the name and on behalf of the Corporation, any contract, certificate, instrument, or other document arising in the ordinary course of the Corporation's business.

## ARTICLE V - STOCK

### Section 5.1 Certificates
Shares of the capital stock of the Corporation may be evidenced by certificates or may be uncertificated, in each case as determined by the Board of Directors.

### Section 5.2 Transfer
Shares of the Corporation's stock shall be transferable on the books of the Corporation only upon presentation of the certificate or other evidence of ownership, properly endorsed, or in the case of uncertificated shares, upon such procedures as the Board of Directors may establish.

## ARTICLE VI - INDEMNIFICATION

### Section 6.1 Right to Indemnification
The Corporation shall indemnify, to the fullest extent permitted by the Delaware General Corporation Law, any person who was or is a party or is threatened to be made a party to any threatened, pending, or completed action, suit, or proceeding by reason of the fact that such person is or was a director or officer of the Corporation, or is or was serving at the request of the Corporation as a director, officer, employee, or agent of another corporation, partnership, joint venture, trust, or other enterprise.

### Section 6.2 Advancement of Expenses
The Corporation shall pay the expenses incurred by a director or officer in defending any such proceeding in advance of its final disposition, subject to receipt of an undertaking by or on behalf of such person to repay all amounts so advanced if it shall ultimately be determined that such person is not entitled to be indemnified.

## ARTICLE VII - AMENDMENTS

### Section 7.1 Amendment by the Board
These Bylaws may be altered, amended, or repealed, or new Bylaws adopted, by resolution of the Board of Directors, subject to any limitations imposed by the Certificate of Incorporation or by law.

### Section 7.2 Amendment by Stockholders
These Bylaws may also be altered, amended, or repealed, or new Bylaws adopted, by the affirmative vote of the holders of at least two-thirds of the voting power of the outstanding shares of capital stock entitled to vote.`,
  },
  {
    title:
      "Northwind Holdings, Inc. - Minutes of Regular Board Meeting (2022-07-18)",
    filename: "northwind-holdings-board-minutes-2022-07-18.md",
    kind: "board_minutes",
    entityName: "Northwind Holdings, Inc.",
    body: `# Minutes of the Regular Meeting of the Board of Directors

**Northwind Holdings, Inc.** (the "Corporation")
Date: July 18, 2022 | Location: Wilmington, Delaware and by video conference

## 1. Call to Order and Quorum

The regular meeting of the Board of Directors of the Corporation was called to order at 10:00 a.m. Eastern Time by Eleanor Vance, Chair of the Board. The Chair noted that a quorum was present pursuant to Section 3.3 of the Corporation's Bylaws. Directors Eleanor Vance, Priya Raman, Marcus Hadley, and Anya Petrova were present. Mei Lin, General Counsel and Secretary, recorded these minutes.

## 2. Approval of Minutes

Upon motion duly made and seconded, the Board unanimously approved the minutes of the prior regular meeting of the Board held on April 11, 2022.

## 3. Chief Financial Officer Report

Jonas Berg, Chief Financial Officer, presented a review of the Corporation's results for the second quarter ended June 30, 2022. The Board reviewed revenue trends across the Delaware, Ireland, and APAC operating subsidiaries and discussed working capital expectations through year-end.

## 4. Proposed $20M Senior Secured Revolving Credit Facility

The CFO presented the proposed terms of a senior secured revolving credit facility with First Union Bank, N.A. in the maximum aggregate principal amount of Twenty Million Dollars ($20,000,000), to be secured by a first-priority lien on substantially all of the Corporation's assets, including without limitation accounts receivable, inventory, equipment, deposit accounts, and general intangibles.

After discussion, upon motion duly made and seconded, the Board unanimously adopted the resolution attached hereto as Annex A authorising the facility, the related security arrangements, and the execution and delivery by each of the Chief Executive Officer and the Chief Financial Officer of the loan and security documents and any related instruments necessary to give effect to the facility.

## 5. Equity Compensation Grants

Mei Lin presented the proposed grants under the Corporation's 2019 Equity Incentive Plan covering employees promoted during the second quarter. The Board reviewed the proposed grants and, upon motion duly made and seconded, unanimously approved the grants on the terms presented.

## 6. Other Business

There being no further business properly brought before the meeting, the meeting was adjourned at 12:05 p.m. Eastern Time.

Respectfully submitted,

Mei Lin
General Counsel and Secretary`,
  },
  {
    title:
      "Northwind Software, Inc. - Charter (Amended and Restated Certificate of Incorporation, 2017)",
    filename: "northwind-software-charter-2017.md",
    kind: "charter",
    entityName: "Northwind Software, Inc.",
    body: `# Amended and Restated Certificate of Incorporation of Northwind Software, Inc.

A Delaware corporation. Filed with the Secretary of State of the State of Delaware on May 22, 2017.

## ARTICLE I - NAME
The name of the corporation is Northwind Software, Inc. (the "Corporation").

## ARTICLE II - REGISTERED OFFICE
The address of the Corporation's registered office in the State of Delaware is 251 Little Falls Drive, Wilmington, New Castle County, Delaware 19808. The name of the Corporation's registered agent at such address is Corporation Service Company.

## ARTICLE III - PURPOSE
The purpose of the Corporation is to engage in any lawful act or activity for which corporations may be organised under the General Corporation Law of the State of Delaware.

## ARTICLE IV - CAPITAL STOCK
The total number of shares of all classes of stock which the Corporation shall have authority to issue is Twenty Million (20,000,000) shares, consisting of Eighteen Million (18,000,000) shares of Common Stock having a par value of $0.0001 per share and Two Million (2,000,000) shares of Preferred Stock having a par value of $0.0001 per share.

### Section A. Common Stock
Each holder of record of Common Stock shall be entitled to one vote for each share of Common Stock held by such holder of record on all matters on which stockholders are generally entitled to vote. Subject to the rights of any holders of Preferred Stock then outstanding, the holders of Common Stock shall be entitled to receive dividends as and when declared by the Board of Directors out of funds legally available therefor.

### Section B. Preferred Stock
The Preferred Stock may be issued from time to time in one or more series. The Board of Directors of the Corporation is hereby expressly authorised, by resolution or resolutions, to provide, out of the unissued shares of Preferred Stock, for series of Preferred Stock, and, with respect to each such series, to fix the number of shares constituting such series and the designation of such series, the voting powers (if any) of the shares of such series, the powers, preferences, and relative, participating, optional, or other special rights of the shares of each such series and the qualifications, limitations, or restrictions thereof.

## ARTICLE V - BOARD OF DIRECTORS

### Section A. Number; Election
The number of directors which shall constitute the whole Board of Directors of the Corporation shall be fixed from time to time exclusively by resolution of the Board of Directors. The directors of the Corporation shall be elected at each annual meeting of stockholders to hold office until the next annual meeting.

### Section B. Bylaws
In furtherance and not in limitation of the powers conferred by statute, the Board of Directors is expressly authorised to make, alter, amend, or repeal the Bylaws of the Corporation, subject to the power of the stockholders of the Corporation to alter or repeal any bylaws made or altered by the Board.

## ARTICLE VI - LIMITATION OF LIABILITY
To the fullest extent permitted by the General Corporation Law of the State of Delaware, as it now exists or may hereafter be amended, no director of the Corporation shall be personally liable to the Corporation or its stockholders for monetary damages for breach of fiduciary duty as a director.

## ARTICLE VII - INDEMNIFICATION
The Corporation shall indemnify, to the fullest extent permitted by applicable law, any person who is or was a party or is threatened to be made a party to any action, suit, or proceeding by reason of the fact that such person is or was a director or officer of the Corporation. The right to indemnification under this Article shall include the right to be paid by the Corporation the expenses incurred in defending any such proceeding in advance of its final disposition.

## ARTICLE VIII - AMENDMENT
The Corporation reserves the right to amend, alter, change, or repeal any provision contained in this Certificate of Incorporation, in the manner now or hereafter prescribed by the laws of the State of Delaware, and all rights conferred upon stockholders herein are granted subject to this reservation.`,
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
      throw new Error("No tenant found. Sign in first.");
    }
    const tenantId = memberRow.tenantId;
    console.log(`Seeding vault into "${memberRow.tenantName}"`);

    const entityRows = await db
      .select({ id: entities.id, name: entities.name })
      .from(entities)
      .where(eq(entities.tenantId, tenantId));
    const idByName = new Map(entityRows.map((e) => [e.name, e.id]));

    console.log("Clearing existing vault data...");
    await db.delete(documents).where(eq(documents.tenantId, tenantId));

    const storage = getStorage();
    for (const f of FIXTURES) {
      const bytes = new TextEncoder().encode(f.body);
      const stored = await storage.put({
        tenantId,
        filename: f.filename,
        mimeType: "text/markdown",
        bytes,
      });

      const pieces = chunkDocument(f.body, null);
      const embs =
        pieces.length > 0 ? await embedMany(pieces.map((p) => p.content)) : [];

      const [doc] = await db
        .insert(documents)
        .values({
          tenantId,
          entityId: idByName.get(f.entityName) ?? null,
          title: f.title,
          filename: stored.filename,
          mimeType: stored.mimeType,
          sizeBytes: stored.sizeBytes,
          storagePath: stored.key,
          kind: f.kind,
          status: "ready",
          pageCount: null,
          extractedText: f.body,
        })
        .returning({ id: documents.id });
      if (!doc) continue;

      if (pieces.length > 0) {
        await db.insert(documentChunks).values(
          pieces.map((p, i) => ({
            tenantId,
            documentId: doc.id,
            chunkIndex: p.chunkIndex,
            content: p.content,
            heading: p.heading,
            charStart: p.charStart,
            charEnd: p.charEnd,
            pageNumber: p.pageNumber,
            embedding: embs[i]!.vector,
          })),
        );
      }
      console.log(`  ${f.title} (${pieces.length} clauses)`);
    }
  });

  await sql.end();
  console.log("Vault seed complete.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
