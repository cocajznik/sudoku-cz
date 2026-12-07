/// <reference lib="webworker" />
import { handleGenerate, handleHint } from './handlers';
import type { WorkerRequest, WorkerResponse } from './protocol';

const ctx = self as unknown as DedicatedWorkerGlobalScope;
const send = (msg: WorkerResponse): void => ctx.postMessage(msg);

ctx.onmessage = async (e: MessageEvent<WorkerRequest>) => {
  const req = e.data;
  try {
    if (req.type === 'generate') {
      const puzzle = await handleGenerate(req.kind, req.difficulty, {
        seed: req.seed,
        budgetMs: req.budgetMs,
        onAttempt: (attempt) => send({ id: req.id, type: 'progress', attempt }),
      });
      send({ id: req.id, type: 'result', payload: puzzle });
    } else if (req.type === 'hint') {
      send({ id: req.id, type: 'result', payload: handleHint(req.puzzle, req.values, req.selected) });
    }
  } catch (err) {
    send({ id: req.id, type: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
