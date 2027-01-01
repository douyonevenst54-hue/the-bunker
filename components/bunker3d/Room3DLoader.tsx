"use client";
import { Component, useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Room } from "@/lib/rooms/types";
import { useLang } from "../LangProvider";

function Loading() {
  const { t } = useLang();
  const path = usePathname();
  return <div className="b3-loading"><div className="b3-spin" role="status" aria-label={t("loading3d")} />{t("loading3d")}<Link className="btn" href={path.replace(/\/3d\/?$/, "")}>{t("lite")}</Link></div>;
}

// three.js only runs in the browser and is loaded only on this page
const Room3D = dynamic(() => import("./Room3D"), { ssr: false, loading: () => <Loading /> });

class RenderBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export default function Room3DLoader({ room, otherRooms, reviewedPractice, learningVersion }: { room: Room; otherRooms: string[]; reviewedPractice?: boolean; learningVersion?: string }) {
  const { t } = useLang();
  const [webgl, setWebgl] = useState<boolean | null>(null);
  useEffect(() => {
    try {
      const c = document.createElement("canvas");
      setWebgl(!!(c.getContext("webgl2") || c.getContext("webgl")));
    } catch { setWebgl(false); }
  }, []);
  if (webgl === null) return <Loading />;
  const fallback = (
    <div className="card">
      <p>{t("no3d")}</p>
      <Link className="btn" href={`/room/${room.id}`}>{t("lite")}</Link>
    </div>
  );
  if (!webgl) return fallback;
  return <RenderBoundary fallback={fallback}><Room3D room={room} otherRooms={otherRooms} reviewedPractice={reviewedPractice} learningVersion={learningVersion} /></RenderBoundary>;
}
