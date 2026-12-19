import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAdmin } from "@/lib/admin";
import { baseContent, reviewCandidate } from "@/lib/content";

/** Record an explicit human attestation for the exact bilingual candidate displayed. */
export async function POST(req: Request) {
  const admin = await getAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { contentId, name, note, version, attested } = await req.json().catch(() => ({}));
  const base = typeof contentId === "string" ? baseContent(contentId) : undefined;
  if (!base) return NextResponse.json({ error: "Unknown content" }, { status: 400 });
  if (attested !== true || typeof name !== "string" || !name.trim() || name.length > 120 ||
      typeof note !== "string" || !note.trim() || note.length > 500 || typeof version !== "string")
    return NextResponse.json({ error: "Reviewer name, qualification/scope note and explicit attestation required" }, { status: 400 });
  const candidate = await reviewCandidate(base);
  if (version !== candidate.version)
    return NextResponse.json({ error: "Content changed. Refresh and review the new version." }, { status: 409 });
  const pending = await prisma.contentRevision.count({ where: { contentId, status: "pending" } });
  if (pending) return NextResponse.json({ error: "Approve or reject pending edits first" }, { status: 409 });
  await prisma.contentSignoff.create({
    data: { contentId, reviewerId: admin.id, reviewerName: name.trim(), note: note.trim(), contentVersion: candidate.version },
  });
  return NextResponse.json({ ok: true });
}
