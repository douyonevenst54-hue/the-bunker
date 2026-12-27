import { MEMORY_KEY, parseMemory, type Memory } from "./learningMemory";
export function readMemory(): Memory | null {
  try { return parseMemory(localStorage.getItem(MEMORY_KEY)); } catch { return null; }
}
export function writeMemory(m: Memory): boolean {
  try { localStorage.setItem(MEMORY_KEY,JSON.stringify(m)); return true; } catch { return false; }
}
export function clearMemory(): boolean {
  try { localStorage.removeItem(MEMORY_KEY); return true; } catch { return false; }
}
