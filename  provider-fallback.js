const DEFAULTS = {
  timeoutMs: 30000,
  retries: 1,
  backoffMs: 500,
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function withTimeout(promiseFactory, ms) {
  const controller = new AbortController();
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`Timeout after ${ms}ms`));
    }, ms);
  });
  return Promise.race([promiseFactory(controller.signal), timeout]).finally(() =>
    clearTimeout(timer)
  );
}

// 4xx errors (bad key, bad request) retry karne se theek nahi hote
function isRetryable(err) {
  const status = err?.status || err?.response?.status;
  if (!status) return true;
  return status === 408 || status === 429 || status >= 500;
}

export async function withFallback(providers, callFn, options = {}) {
  const { timeoutMs, retries, backoffMs } = { ...DEFAULTS, ...options };

  if (!Array.isArray(providers) || providers.length === 0) {
    throw new Error("No providers given");
  }

  const failures = [];

  for (const provider of providers) {
    const name = provider?.name || String(provider);

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await withTimeout((signal) => callFn(provider, signal), timeoutMs);
      } catch (err) {
        console.error(
          `Provider failed: ${name} (try ${attempt + 1}/${retries + 1}):`,
          err.message
        );
        failures.push({ provider: name, attempt: attempt + 1, error: err.message });

        if (!isRetryable(err) || attempt === retries) break;
        await sleep(backoffMs * 2 ** attempt);
      }
    }
  }

  const error = new Error(
    `All providers failed: ${failures.map((f) => `${f.provider}: ${f.error}`).join(" | ")}`
  );
  error.failures = failures;
  throw error;
}

export const runWithFallback = withFallback;
export const providerFallback = withFallback;
export default withFallback;