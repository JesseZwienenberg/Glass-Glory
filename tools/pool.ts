import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

/**
 * Runs `jobs` calls of a function spread over all cores. The file that calls this is also the
 * worker: in a worker thread `serve` answers the jobs and never returns to the main program.
 */
export async function parallel<J, R>(file: string, jobs: J[], onDone?: (done: number, total: number) => void): Promise<R[]> {
  const results = new Array<R>(jobs.length);
  let next = 0;
  let done = 0;
  const size = Math.min(jobs.length, availableParallelism());
  await Promise.all(
    Array.from({ length: size }, async () => {
      const worker = new Worker(file, { workerData: { pool: true } });
      try {
        while (next < jobs.length) {
          const i = next++;
          results[i] = await new Promise<R>((resolve, reject) => {
            worker.once('message', resolve);
            worker.once('error', reject);
            worker.postMessage(jobs[i]);
          });
          worker.removeAllListeners('error');
          onDone?.(++done, jobs.length);
        }
      } finally {
        await worker.terminate();
      }
    }),
  );
  return results;
}

/** In a worker: answers jobs with `run` and returns true. In the main thread: returns false. */
export function serve<J, R>(run: (job: J) => R): boolean {
  if (isMainThread || !(workerData as { pool?: boolean } | null)?.pool) return false;
  parentPort!.on('message', (job: J) => parentPort!.postMessage(run(job)));
  return true;
}
