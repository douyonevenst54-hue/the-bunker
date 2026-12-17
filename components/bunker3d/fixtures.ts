import type { V3 } from "./World";

// The standing area, collision outline and visible cabinet use the same dimensions.
export const bench = { x0:5.8, x1:8.2, z0:-9.1, z1:-5.9 };
export function crateSpot(i: number): V3 {
  const tier = Math.floor(i/4);
  return [6.2 + tier*.8, .68 + tier*.26, -8.64 + (i%4)*.76];
}

export type Part = { at: V3; size: V3; color: string };
export function fixtures(accent: string, surface: string, cabinet: boolean) {
  const parts: Part[] = [];
  const box = (at: V3, size: V3, color: string) => parts.push({at,size,color});
  const steel = "#344253", edge = "#94a5af", inset = "#192733";
  // Wall protection, overhead lamp housings, trim and service rails.
  for (const z of [-11.94,-3.06]) {
    box([6,.15,z],[8.96,.2,.08],steel);
    box([6,2.75,z],[8.96,.045,.06],accent);
  }
  box([10.45,.15,-7.5],[.08,.2,8.9],steel);
  box([10.45,2.75,-7.5],[.06,.045,8.9],accent);
  for (const x of [4.15,7.45]) {
    box([x,2.89,-7.5],[.61,.095,3.48],steel);
    for (const side of [-1,1]) box([x+.265*side,2.83,-7.5],[.035,.04,3.43],edge);
  }
  // Recessed monitor surround, keyboard and vent on the survival console.
  for (const z of [-11.18,-10.02]) box([1.7,1.55,z],[.13,.88,.065],steel);
  for (const y of [1.14,1.96]) box([1.7,y,-10.6],[.13,.07,1.1],steel);
  box([1.96,1.1,-10.6],[.36,.065,.95],edge);
  box([1.97,1.14,-10.6],[.23,.025,.78],inset);
  for (let i=0;i<4;i++) box([1.9+i*.045,1.157,-10.6],[.03,.01,.69],edge);
  for (let i=0;i<5;i++) box([1.93,.34+.055*i,-10.6],[.025,.026,.64],inset);
  if (cabinet) {
    box([7,.12,-7.5],[2.26,.14,3.04],inset);
    for (let tier=0;tier<3;tier++) {
      const [x,y] = crateSpot(tier*4);
      box([x,(y+.12)/2,-7.5],[.79,y-.24,3.14],steel);
      box([x,y-.035,-7.5],[.8,.07,3.2],surface);
      box([x-.402,y-.057,-7.5],[.012,.032,3.19],accent);
      for (let col=0;col<4;col++) {
        const z=crateSpot(tier*4+col)[2];
        box([x,y+.008,z],[.67,.016,.68],inset);
        if (tier===0) {
          box([x-.401,.39,z],[.026,.37,.704],surface);
          box([x-.432,.48,z],[.055,.038,.3],edge);
        }
      }
    }
  }
  return parts;
}

/** Station spots for the placement zones, around the room walls. */
export const SLOTS: { at: V3; view: { pos: V3; look: V3 }; kind: string }[] = [
  { at: [3.6, 0, -11.55], view: { pos: [3.8, 1.7, -8.5], look: [3.6, 1.0, -11.5] }, kind: "shelf" },
  { at: [6.6, 0, -11.55], view: { pos: [6.6, 1.7, -8.5], look: [6.6, 1.9, -11.5] }, kind: "high" },
  { at: [10.05, 0, -10.2], view: { pos: [7.2, 1.7, -9.6], look: [10.0, 1.0, -10.2] }, kind: "counter" },
  { at: [10.05, 0, -5.4], view: { pos: [7.2, 1.7, -6.0], look: [10.0, 1.4, -5.4] }, kind: "window" },
  { at: [8.6, 0, -3.45], view: { pos: [7.8, 1.7, -6.4], look: [8.6, 0.7, -3.5] }, kind: "hazard" },
  { at: [4.4, 0, -3.45], view: { pos: [4.6, 1.7, -6.4], look: [4.4, 0.4, -3.5] }, kind: "kids" },
  { at: [9.0, 0, -11.55], view: { pos: [8.4, 1.7, -8.6], look: [9.0, 1.0, -11.5] }, kind: "shelf" },
  { at: [6.4, 0, -3.45], view: { pos: [6.4, 1.7, -6.6], look: [6.4, 0.7, -3.5] }, kind: "counter" },
];


export type ItemPlace = { at: V3; rotY?: number; model: string };

/** Rooms whose supplies sit where they belong. Index = the room's item order. */
export const LAYOUTS: Record<string, { items: ItemPlace[]; table?: V3; removeBoxesFromBackdoor?: boolean }> = {
  security: {
    table: [6.2, 0, -7.1],
    removeBoxesFromBackdoor: true,
    items: [
      { at: [5.0, 2.95, -7.6], model: "smokeAlarm" },             // working smoke alarm, on the ceiling
      { at: [10.44, 0.85, -8.5], rotY: -Math.PI / 2, model: "extinguisher" }, // wall-mounted, by the kitchen exit
      { at: [5.85, 0.78, -7.25], model: "flashlight" },           // on the table
      { at: [3.3, 0, -3.75], rotY: Math.PI, model: "ladder" },     // under the upstairs window
      { at: [1.66, 1.45, -5.6], rotY: Math.PI / 2, model: "whistle" }, // on a hook by the door
      { at: [10.47, 1.4, -11.05], rotY: -Math.PI / 2, model: "keys" }, // key hook next to the exit door
      { at: [6.5, 0.78, -6.95], model: "candles" },               // on the table
      { at: [8.4, 2.95, -9.0], model: "smokeAlarmOff" },          // alarm with the battery taken out
      { at: [8.6, 0, -4.2], model: "boxes" },                      // blocking the back door
      { at: [8.6, 1.75, -3.6], rotY: Math.PI, model: "wreath" },   // on the back door
    ],
  },
};

