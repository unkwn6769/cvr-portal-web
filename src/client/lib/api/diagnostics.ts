export interface DiagnosticEntry {
  id: string;
  ts: string;
  method: string;
  endpointTemplate: string;
  status: number;
  latencyMs: number;
  topLevelKeys?: string[];
}

const MAX_ENTRIES = 60;
let entries: DiagnosticEntry[] = [];
const listeners = new Set<() => void>();

export function recordDiagnostic(entry: Omit<DiagnosticEntry, 'id' | 'ts'>): void {
  const next: DiagnosticEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    ts: new Date().toISOString(),
  };
  entries = [next, ...entries].slice(0, MAX_ENTRIES);
  listeners.forEach((fn) => fn());
}

export function getDiagnostics(): DiagnosticEntry[] {
  return entries;
}

export function clearDiagnostics(): void {
  entries = [];
  listeners.forEach((fn) => fn());
}

export function subscribeDiagnostics(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
