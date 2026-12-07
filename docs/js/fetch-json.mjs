// Bound both the response and its body, including on browsers without AbortSignal.timeout.
// Opt out with timeout: null when a caller must keep the browser's default deadline.
export async function fetchJson(url, { credentials = 'same-origin', headers, cache, timeout = 8000 } = {}) {
  let signal;
  let timer;
  if (timeout !== null) {
    if (typeof AbortSignal.timeout === 'function') {
      signal = AbortSignal.timeout(timeout);
    } else {
      const controller = new AbortController();
      signal = controller.signal;
      timer = setTimeout(() => controller.abort(new DOMException('Request timed out', 'TimeoutError')), timeout);
    }
  }

  try {
    const response = await fetch(url, { credentials, headers, cache, signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
