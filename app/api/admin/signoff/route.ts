import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getAdmin } from "@/lib/admin";
import { CONTENT_IDS, baseContent, liveContent, reviewVersion, versionedNote } from "@/lib/content";

/** Record that an expert reviewed a room or scenario. Blocked while edits are still pending. */
export async function POST(req: Request) {
  const admin = await getAdmin();
  if (!admin) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { contentId, name, note, version } = await req.json().catch(() => ({}));
  if (typeof contentId !== "string" || !CONTENT_IDS.includes(contentId)) return NextResponse.json({ error: "Unknown content" }, { status: 400 });
  const pending = await prisma.contentRevision.count({ where: { contentId, status: "pending" } });
  if (pending) return NextResponse.json({ error: "Approve or reject pending edits first" }, { status: 409 });
  const base = baseContent(contentId);
  if (!base) return NextResponse.json({ error: "Unknown content" }, { status: 400 });
  const current = reviewVersion(await liveContent(base, true));
  if (version !== current) return NextResponse.json({ error: "Reload the editor and review the current lesson before signing." }, { status: 409 });
  const reviewerName = typeof name === "string" ? name.trim() : "";
  if (!reviewerName) return NextResponse.json({ error: "Enter the public reviewer name." }, { status: 400 });
  await prisma.contentSignoff.create({
    data: { contentId, reviewerId: admin.id, reviewerName: reviewerName.slice(0, 120), note: versionedNote(current, note) },
  });
  return NextResponse.json({ ok: true });
}
