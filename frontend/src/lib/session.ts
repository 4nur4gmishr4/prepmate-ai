/** In-memory request credentials. Resetting the account invalidates all old requests. */
type TokenProvider = (forceRefresh?: boolean) => Promise<string | null>;
let provider: TokenProvider | null = null;
let identity: string | null = null;
let generation = 0;
let controller = new AbortController();
let unauthorized: (() => void) | undefined;
let unauthorizedGeneration: number | undefined;
let refresh: { generation: number; promise: Promise<string | null> } | null = null;

export function getSessionIdentity() {
  return identity;
}

export function getSessionGeneration() {
  return generation;
}

export function getSessionSignal() {
  return controller.signal;
}

export function setUnauthorizedHandler(handler: () => void) {
  unauthorized = handler;
}

export function openRequestSession(userId: string, tokenProvider: TokenProvider) {
  if (identity !== userId) {
    closeRequestSession();
    identity = userId;
  }
  provider = tokenProvider;
}

export function closeRequestSession() {
  generation += 1;
  controller.abort();
  controller = new AbortController();
  identity = null;
  provider = null;
  refresh = null;
  unauthorizedGeneration = undefined;
}

export async function getSessionToken(forceRefresh = false): Promise<string | null> {
  const captured = generation;
  if (!provider) return null;
  const currentProvider = provider;
  if (!forceRefresh) {
    const token = await currentProvider(false);
    return captured === generation ? token : null;
  }
  if (refresh?.generation === captured) return refresh.promise;
  const promise = currentProvider(true).then((token) => captured === generation ? token : null);
  refresh = { generation: captured, promise };
  try {
    return await promise;
  } finally {
    if (refresh?.promise === promise) refresh = null;
  }
}

export function invalidateSession(expectedGeneration: number) {
  if (generation !== expectedGeneration || !identity || unauthorizedGeneration === generation) return;
  unauthorizedGeneration = generation;
  if (unauthorized) unauthorized();
  else closeRequestSession();
}
