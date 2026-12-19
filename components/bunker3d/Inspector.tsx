"use client";
// Small 3D viewer in the inspect panel: the object turns slowly; drag to rotate, pinch or scroll to zoom.
import { useState, useSyncExternalStore } from "react";
import { useLang } from "../LangProvider";
import { productFor } from "@/lib/waterModels";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { ItemModel, VIEW_SCALE, VIEW_CENTER } from "./Props";

const motion = () => window.matchMedia("(prefers-reduced-motion: reduce)");
function subscribe(update: () => void) {
  const query = motion();
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}

export default function Inspector({ model }: { model: string }) {
  const { lang } = useLang();
  const reduced = useSyncExternalStore(subscribe, () => motion().matches, () => true);
  const [override, setOverride] = useState<boolean>();
  const spinning = override ?? !reduced;
  const product = productFor(model);
  const filter = product === "paper-filter";
  const overhead = filter || product === "gauze" || product === "kettle-grill";
  const k = product ? 1.06 : VIEW_SCALE[model] ?? 1.5;
  const c = product === "gauze" ? .28 : product === "bandage" || product === "whistle" ? .37 : filter ? 0.24 : product === "pot" ? 0.3 : product === "paint-pail" ? 0.31 : product ? 0.45 : VIEW_CENTER[model] ?? 0.1;
  const ceiling = model === "smokeAlarm" || model === "smokeAlarmOff";
  return (
    <div className="b3-inspect">
      <Canvas aria-hidden camera={{ fov: 35, position: [0, overhead ? 1.32 : 0.35, overhead ? 2 : 2.4] }} dpr={[1, 2]}>
        <color attach="background" args={["#0d1218"]} />
        <hemisphereLight args={["#ffffff", "#334", 1.3]} />
        <directionalLight position={[2, 3, 2]} intensity={1.6} />
        <group scale={k} rotation={[ceiling ? Math.PI * 0.75 : 0, 0, 0]} position={[0, -c * k * (ceiling ? -1 : 1), 0]}>
          <ItemModel kind={model} />
        </group>
        <OrbitControls autoRotate={spinning} autoRotateSpeed={product ? 1.3 : 2.5} enablePan={false} minDistance={1.2} maxDistance={4} />
      </Canvas>
      <button className="b3-min b3-spin" onClick={() => setOverride(!spinning)}
        aria-label={lang === "ht" ? (spinning ? "Sispann vire" : "Fè l vire") : (spinning ? "Pause rotation" : "Start rotation")}>
        {spinning ? "Ⅱ" : "▶"}
      </button>
    </div>
  );
}
