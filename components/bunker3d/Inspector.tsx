"use client";
// Small 3D viewer in the inspect panel: the object turns slowly; drag to rotate, pinch or scroll to zoom.
import { productFor } from "@/lib/waterModels";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import { ItemModel, VIEW_SCALE, VIEW_CENTER } from "./Props";

export default function Inspector({ model }: { model: string }) {
  const product = productFor(model);
  const filter = product === "paper-filter";
  const k = product ? 1.06 : VIEW_SCALE[model] ?? 1.5;
  const c = filter ? 0.24 : product === "pot" ? 0.3 : product === "paint-pail" ? 0.31 : product ? 0.45 : VIEW_CENTER[model] ?? 0.1;
  const ceiling = model === "smokeAlarm" || model === "smokeAlarmOff";
  return (
    <div className="b3-inspect" aria-hidden>
      <Canvas camera={{ fov: 35, position: [0, filter ? 1.32 : 0.35, filter ? 2 : 2.4] }} dpr={[1, 2]}>
        <color attach="background" args={["#0d1218"]} />
        <hemisphereLight args={["#ffffff", "#334", 1.3]} />
        <directionalLight position={[2, 3, 2]} intensity={1.6} />
        <group scale={k} rotation={[ceiling ? Math.PI * 0.75 : 0, 0, 0]} position={[0, -c * k * (ceiling ? -1 : 1), 0]}>
          <ItemModel kind={model} />
        </group>
        <OrbitControls autoRotate autoRotateSpeed={product ? 1.3 : 2.5} enablePan={false} minDistance={1.2} maxDistance={4} />
      </Canvas>
    </div>
  );
}
