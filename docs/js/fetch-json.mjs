// Bound both the response and its body, including on browsers without AbortSignal.timeout.
export async function fetchJson(url, { credentials = 'same-origin', headers, timeout = 8000 } = {}) {
  let signal;
  let timer;
  if (typeof AbortSignal.timeout === 'function') {
    signal = AbortSignal.timeout(timeout);
  } else {
    const controller = new AbortController();
    signal = controller.signal;
    timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeout);
  }

  try {
    const response = await fetch(url, { credentials, headers, signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
