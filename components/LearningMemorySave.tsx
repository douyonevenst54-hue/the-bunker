"use client";
import { useState } from "react";
import Link from "next/link";
import type { Room } from "@/lib/rooms/types";
import type { RoomResult } from "@/lib/scoring";
import { emptyMemory, recordMisses } from "@/lib/learningMemory";
import { readMemory, writeMemory } from "@/lib/learningStorage";
import { useLang } from "./LangProvider";

export default function LearningMemorySave({ room, version, attempt, result, hardNav }: {
  room: Room; version: string; attempt: string; result: RoomResult; hardNav?: boolean;
}) {
  const { lang } = useLang(), ht = lang === "ht";
  const [status,setStatus] = useState<"idle"|"saved"|"error">("idle");
  const A = hardNav ? "a" : Link;
  if (!(result.practice?.length || result.review?.length)) return null;
  return <section style={{marginTop:16}}>
    <h3>{ht ? "Memwa aprantisaj" : "Learning memory"}</h3>
    <p>{ht ? "Si w vle, sove erè sa yo nan navigatè sa a pou revize yo apre 1, 3 ak 7 jou. Pa gen done kont ni bous ki sove. Pa itilize sa sou yon aparèy pataje." :
      "Optionally save these missed decisions in this browser for review after 1, 3 and 7 days. No account or wallet data is saved. Avoid using this on a shared device."}</p>
    <button className="btn ghost" type="button" disabled={status === "saved"} onClick={()=>{
      const old = readMemory() ?? emptyMemory();
      const next = recordMisses(old,{room,version},attempt,result,Date.now());
      setStatus(writeMemory(next) ? "saved" : "error");
    }}>{status === "saved" ? (ht ? "Sove" : "Saved") : (ht ? "Sove pou revize pita" : "Save for later review")}</button>
    {status === "error" && <p role="alert">{ht ? "Navigatè a pa ka sove memwa a." : "This browser could not save learning memory."}</p>}
    <A className="btn ghost" href="/learning">{ht ? "Gade plan revizyon mwen" : "My review plan"}</A>
  </section>;
}
