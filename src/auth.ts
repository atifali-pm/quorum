import { DrizzleAdapter } from "@auth/drizzle-adapter";
import NextAuth, { type DefaultSession } from "next-auth";
import Nodemailer from "next-auth/providers/nodemailer";
import { db } from "./db/client";
import { accounts, sessions, users, verificationTokens } from "./db/schema/auth";
import { memberships, tenants } from "./db/schema/tenancy";
import { withSystem } from "./db/tenant";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
    } & DefaultSession["user"];
  }
}

function slugify(email: string): string {
  const local = email.split("@")[0] ?? "tenant";
  const base = local
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base || "tenant"}-${suffix}`;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  session: { strategy: "database" },
  pages: {
    signIn: "/signin",
    verifyRequest: "/signin/check-email",
  },
  providers: [
    Nodemailer({
      // Dev-friendly transport: log the magic link to stdout instead of
      // sending real email. Production wiring lands when we deploy.
      server: { jsonTransport: true },
      from: "Quorum <no-reply@quorum.local>",
      async sendVerificationRequest({ identifier, url }) {
        const banner = "=".repeat(72);
        console.log(`\n${banner}`);
        console.log(`Quorum sign-in link for ${identifier}`);
        console.log(url);
        console.log(`${banner}\n`);
      },
    }),
  ],
  events: {
    async createUser({ user }) {
      if (!user.id || !user.email) return;
      // Auto-provision a personal workspace on first sign-in so the user
      // lands on a usable shell instead of a tenant-selection wall.
      await withSystem(async (tx) => {
        const [tenant] = await tx
          .insert(tenants)
          .values({
            name: `${user.email!.split("@")[0]}'s workspace`,
            slug: slugify(user.email!),
          })
          .returning();
        if (tenant) {
          await tx.insert(memberships).values({
            tenantId: tenant.id,
            userId: user.id!,
            role: "admin",
          });
        }
      });
    },
  },
  callbacks: {
    async session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
      }
      return session;
    },
  },
});
