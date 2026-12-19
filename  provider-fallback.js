// provider-fallback.js
export async function withFallback(providers, callFn) {
  let lastError;
  for (const provider of providers) {
    try {
      return await callFn(provider);
    } catch (err) {
      console.error(`Provider failed: ${provider?.name || provider}`, err.message);
      lastError = err;
    }
  }
  throw lastError || new Error("All providers failed");
}

export const runWithFallback = withFallback;
export const providerFallback = withFallback;
export default withFallback;