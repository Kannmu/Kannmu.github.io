import { generateSteps } from './district-mesh.js';

let active;

self.onmessage = ({ data }) => {
  if ('cancel' in data) {
    if (active?.id === data.cancel) active.cancelled = true;
    return;
  }
  active = { id: data.id, cancelled: false };
  void run(data, active);
};

async function run(data, task) {
  const { id } = task;
  try {
    const steps = generateSteps(data);
    let deadline = performance.now() + 8;
    while (!task.cancelled) {
      const step = steps.next();
      if (step.done) {
        const result = step.value;
        const { geometry, chunk } = result;
        const arrays = [...Object.values(geometry), chunk.floors, chunk.boxes];
        const transfer = [...new Set(arrays.filter(ArrayBuffer.isView).map(value => value.buffer))];
        self.postMessage({ id, result }, transfer);
        return;
      }
      if (performance.now() >= deadline) {
        // Let incoming cancellation messages overtake generation on the worker.
        await new Promise(resolve => setTimeout(resolve, 0));
        deadline = performance.now() + 8;
      }
    }
    self.postMessage({ id, cancelled: true });
  } catch (error) {
    self.postMessage({ id, error: String(error) });
  } finally {
    if (active === task) active = undefined;
  }
}
