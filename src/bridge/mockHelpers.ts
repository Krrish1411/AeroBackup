import { MB } from './mockData';
import type { JobProgressEvent, ProgressCallback } from './types';

export const cancelledJobs = new Set<string>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function simulateTicks(
  jobId: string,
  totalBytes: number,
  stage: JobProgressEvent['stage'],
  items: string[],
  onProgress?: ProgressCallback
): Promise<JobProgressEvent> {
  cancelledJobs.delete(jobId);
  const steps = items.length;
  let lastEvent: JobProgressEvent = {
    jobId,
    stage,
    currentItem: items[0] ?? 'Initializing...',
    processedBytes: 0,
    totalBytes,
    storedBytes: 0,
    speedBytesPerSec: Math.round(138 * MB),
    percent: 0,
    done: false,
  };

  for (let i = 0; i < steps; i += 1) {
    if (cancelledJobs.has(jobId)) {
      const cancelled: JobProgressEvent = {
        ...lastEvent,
        stage: 'cancelled',
        done: true,
      };
      onProgress?.(cancelled);
      return cancelled;
    }
    await sleep(180);
    const ratio = (i + 1) / steps;
    const processedBytes = Math.round(totalBytes * ratio);
    lastEvent = {
      jobId,
      stage: i === steps - 1 ? 'complete' : stage,
      currentItem: items[i],
      processedBytes,
      totalBytes,
      storedBytes: Math.round(processedBytes * 0.68),
      speedBytesPerSec: Math.round((118 + i * 11) * MB),
      percent: Math.round(ratio * 100),
      done: i === steps - 1,
    };
    onProgress?.(lastEvent);
  }

  return lastEvent;
}
