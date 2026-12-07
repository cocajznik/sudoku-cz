import type { Hint } from '../engine/hint';
import type { Difficulty, GameKind, GridString, Puzzle } from '../engine/types';
import type { WorkerRequest, WorkerResponse } from './protocol';

type Pending = {
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
  onProgress?: (attempt: number) => void;
};

// Rozložený typ unie, aby šlo vynechat `id` u každé varianty zvlášť.
type RequestBody = WorkerRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;

/** Promise API nad Web Workerem. Bez podpory workerů běží engine v hlavním vlákně. */
class EngineClient {
  private worker?: Worker;
  private nextId = 1;
  private pending = new Map<number, Pending>();

  private getWorker(): Worker | null {
    if (this.worker) return this.worker;
    if (typeof Worker === 'undefined') return null;
    try {
      this.worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => this.onMessage(e.data);
      this.worker.onerror = (e) => {
        for (const p of this.pending.values()) p.reject(new Error(e.message || 'Chyba workeru'));
        this.pending.clear();
        this.worker?.terminate();
        this.worker = undefined;
      };
      return this.worker;
    } catch {
      return null;
    }
  }

  private onMessage(msg: WorkerResponse): void {
    const p = this.pending.get(msg.id);
    if (!p) return;
    if (msg.type === 'progress') p.onProgress?.(msg.attempt);
    else {
      this.pending.delete(msg.id);
      if (msg.type === 'result') p.resolve(msg.payload);
      else p.reject(new Error(msg.message));
    }
  }

  private request<T>(body: RequestBody, onProgress?: (n: number) => void): Promise<T> {
    const w = this.getWorker();
    if (!w) return this.inline<T>(body, onProgress);
    const id = this.nextId++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject, onProgress });
      w.postMessage({ ...body, id } as WorkerRequest);
    });
  }

  private async inline<T>(body: RequestBody, onProgress?: (n: number) => void): Promise<T> {
    const h = await import('./handlers');
    if (body.type === 'generate')
      return (await h.handleGenerate(body.kind, body.difficulty, { ...body, onAttempt: onProgress })) as T;
    return h.handleHint(body.puzzle, body.values, body.selected) as T;
  }

  generate(kind: GameKind, difficulty: Difficulty, onProgress?: (attempt: number) => void): Promise<Puzzle> {
    return this.request<Puzzle>({ type: 'generate', kind, difficulty }, onProgress);
  }

  hint(puzzle: Puzzle, values: GridString, selected?: number): Promise<Hint> {
    return this.request<Hint>({ type: 'hint', puzzle, values, selected });
  }
}

export const engine = new EngineClient();
