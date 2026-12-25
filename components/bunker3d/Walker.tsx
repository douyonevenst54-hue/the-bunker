"use client";
// First-person movement: eye-level camera, joystick / keys to walk, drag to look, walls and furniture
// you can't walk through, and automatic moves that go through doorways (never through walls).
import { useEffect, useImperativeHandle, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { blocked, walkRoute, regionAt, EYE, type AABB, type Region } from "./nav";
import type { V3 } from "./World";

export type Interactable = { id: string; at: V3; range: number };
export type MoveInput = { fx: number; fz: number }; // joystick: fx = strafe right, fz = forward
export type WalkerApi = {
  walkTo: (x: number, z: number, look: V3, done?: () => void) => void;
  lookAt: (look: V3) => void;
  where: () => { x: number; z: number };
};

const SPEED = 2.4, AUTO_SPEED = 6;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export function Walker({ api, input, obstacles, start, interactables, onFocus, onRegion, onReady, paused, shift = 0.12 }: {
  api: React.Ref<WalkerApi>;
  input: React.RefObject<MoveInput>;
  obstacles: AABB[];
  start: { x: number; z: number; yaw: number };
  interactables: Interactable[];
  onFocus: (id: string | null) => void;
  onRegion: (r: Region) => void;
  onReady?: (ready: boolean) => void;
  paused: boolean;
  shift?: number;
}) {
  const { camera, gl, size } = useThree();
  const s = useRef({ x: start.x, z: start.z, yaw: start.yaw, pitch: -0.05, tYaw: start.yaw, tPitch: -0.05 });
  const path = useRef<{ pts: [number, number][]; look: V3; done?: () => void } | null>(null);
  // A walk that has no route yet. A door that was just opened reaches this component one render later,
  // and on a slow phone that render can come after the next walk is requested. Without this, such a
  // walk was dropped and its follow-up never ran, which left guided entry standing at the door.
  const pending = useRef<{ x: number; z: number; look: V3; done?: () => void; until: number; next: number } | null>(null);
  const keys = useRef(new Set<string>());
  const focus = useRef<string | null>(null);
  const region = useRef<Region>(regionAt(start.x, start.z));
  const obsRef = useRef(obstacles); obsRef.current = obstacles;
  const itRef = useRef(interactables); itRef.current = interactables;
  const pausedRef = useRef(paused); pausedRef.current = paused;

  // Lift the picture a little so what you look at sits above the controls.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    cam.setViewOffset(size.width, size.height, 0, size.height * shift, size.width, size.height);
    cam.updateProjectionMatrix();
  }, [camera, size.width, size.height, shift]);

  function face(look: V3) {
    const dx = look[0] - s.current.x, dz = look[2] - s.current.z;
    s.current.tYaw = Math.atan2(-dx, -dz);
    s.current.tPitch = Math.atan2(look[1] - EYE, Math.hypot(dx, dz) || 1);
  }
  useImperativeHandle(api, () => ({
    walkTo: (x, z, look, done) => {
      const pts = walkRoute([s.current.x,s.current.z], [x,z], obsRef.current);
      path.current = pts.length ? { pts, look, done } : null;
      pending.current = pts.length ? null : { x, z, look, done, until: performance.now() + 6000, next: 0 };
    },
    lookAt: (look) => face(look),
    where: () => ({ x: s.current.x, z: s.current.z }),
  }));

  // Expose readiness only after the imperative movement API is attached. On slow
  // hydration or a reload, never let an entry tap disappear into a null walker.
  useEffect(() => {
    onReady?.(true);
    return () => onReady?.(false);
  }, [onReady]);

  // drag to look (mouse or finger on the 3D view), keys to walk
  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = "none";
    let last: { x: number; y: number; id: number } | null = null;
    const down = (e: PointerEvent) => { last = { x: e.clientX, y: e.clientY, id: e.pointerId }; };
    const move = (e: PointerEvent) => {
      if (!last || e.pointerId !== last.id || pausedRef.current) return;
      // swipe right = look right, swipe up = look up
      s.current.tYaw -= (e.clientX - last.x) * 0.006;
      s.current.tPitch = Math.max(-1.1, Math.min(1.1, s.current.tPitch - (e.clientY - last.y) * 0.005));
      s.current.yaw = s.current.tYaw; s.current.pitch = s.current.tPitch;
      last = { x: e.clientX, y: e.clientY, id: e.pointerId };
    };
    const up = () => { last = null; };
    const kd = (e: KeyboardEvent) => { if (pausedRef.current || (e.target as HTMLElement)?.tagName === "INPUT") return; keys.current.add(e.key.toLowerCase()); };
    const ku = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const reset = () => { up(); keys.current.clear(); };
    window.addEventListener("blur", reset);
    window.addEventListener("pointercancel", up);
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    return () => {
      window.removeEventListener("blur", reset);
      window.removeEventListener("pointercancel", up);
      el.removeEventListener("pointerdown", down); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku);
    };
  }, [gl]);

  const fwd = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 0.05);
    const st = s.current;
    if (pausedRef.current) keys.current.clear();
    else {
      const k = keys.current, inp = input.current ?? { fx: 0, fz: 0 };
      let fz = inp.fz, fx = inp.fx;
      if (k.has("w") || k.has("arrowup")) fz += 1;
      if (k.has("s") || k.has("arrowdown")) fz -= 1;
      if (k.has("d")) fx += 1;
      if (k.has("a")) fx -= 1;
      if (k.has("arrowleft")) { st.tYaw += 1.8 * dt; st.yaw = st.tYaw; }
      if (k.has("arrowright")) { st.tYaw -= 1.8 * dt; st.yaw = st.tYaw; }
      const manual = Math.abs(fx) > 0.05 || Math.abs(fz) > 0.05;
      if (manual) {
        path.current = null; pending.current = null; // the player took over
        const len = Math.min(1, Math.hypot(fx, fz));
        const ang = Math.atan2(fx, fz);
        const dir = st.yaw - ang;
        const dx = -Math.sin(dir) * SPEED * len * dt, dz = -Math.cos(dir) * SPEED * len * dt;
        if (!blocked(st.x + dx, st.z, obsRef.current)) st.x += dx;
        if (!blocked(st.x, st.z + dz, obsRef.current)) st.z += dz;
      } else if (path.current) {
        const p = path.current, [tx, tz] = p.pts[0];
        // automatic moves keep real time even on slow phones (bigger steps when frames are slow)
        const dx = tx - st.x, dz = tz - st.z, d = Math.hypot(dx, dz), stepLen = AUTO_SPEED * Math.min(dtRaw, 0.25);
        if (d <= stepLen) {
          st.x = tx; st.z = tz; p.pts.shift();
          if (!p.pts.length) { path.current = null; face(p.look); p.done?.(); }
        } else {
          st.x += (dx / d) * stepLen; st.z += (dz / d) * stepLen;
          st.tYaw = Math.atan2(-dx, -dz); st.tPitch = -0.05;
        }
      } else if (pending.current) {
        // look for the route again a few times a second, for up to six seconds
        const q = pending.current, now = performance.now();
        if (now > q.until) pending.current = null;
        else if (now >= q.next) {
          q.next = now + 150;
          const pts = walkRoute([st.x, st.z], [q.x, q.z], obsRef.current);
          if (pts.length) { path.current = { pts, look: q.look, done: q.done }; pending.current = null; }
        }
      }
    }
    // smooth turning
    const easing = pausedRef.current ? 0 : 1 - Math.exp(-8 * Math.min(dtRaw,.15));
    st.yaw += wrap(st.tYaw - st.yaw) * easing;
    st.pitch += (st.tPitch - st.pitch) * easing;
    camera.position.set(st.x, EYE, st.z);
    camera.rotation.set(st.pitch, st.yaw, 0, "YXZ");

    // region changes (outside → corridor → room)
    const r = regionAt(st.x, st.z);
    if (r !== region.current) { region.current = r; onRegion(r); }

    // what's in front of you and close enough to use
    fwd.set(-Math.sin(st.yaw)*Math.cos(st.pitch), Math.sin(st.pitch), -Math.cos(st.yaw)*Math.cos(st.pitch));
    let best: string | null = null, bestAng = 0.75;
    for (const it of itRef.current) {
      const dx = it.at[0] - st.x, dz = it.at[2] - st.z, d = Math.hypot(dx, dz);
      if (d > it.range) continue;
      // Compare elevation too, so items in the same column can be selected independently.
      const dy = it.at[1] - EYE;
      const dot = (dx * fwd.x + dy * fwd.y + dz * fwd.z) / (Math.hypot(dx,dy,dz) || 1);
      const ang = Math.acos(Math.max(-1, Math.min(1, dot)));
      if (ang < bestAng) { bestAng = ang; best = it.id; }
    }
    if (best !== focus.current) { focus.current = best; onFocus(best); }
  });
  return null;
}
