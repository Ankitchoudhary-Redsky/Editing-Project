import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || import.meta.env.SUPABASE_URL;
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.SUPABASE_PUBLIC_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let client: SupabaseClient | null = null;
const requestCounts = new Map<string, number>();
let totalRequestCount = 0;

type SupabaseDiagnosticWindow = Window & {
  __supabaseRequestCounts?: Record<string, number>;
  __supabaseTotalRequests?: number;
}; 

function safeEndpoint(input: RequestInfo | URL) {
  const rawUrl = input instanceof Request ? input.url : String(input);
  const url = new URL(rawUrl, window.location.origin);
  const storageObjectPath = url.pathname.match(
    /^(\/storage\/v1\/object\/(?:public\/|sign\/|authenticated\/)?[^/]+)\//,
  );
  if (storageObjectPath) return `${storageObjectPath[1]}/<object-path>`;
  return url.pathname;
}

function getCallerLocation() {
  return new Error().stack
    ?.split("\n")
    .map((line) => line.trim())
    .find((line) =>
      line.includes("/src/") &&
      !line.includes("supabaseClient") &&
      !line.includes("node_modules"),
    ) ?? "unknown";
}

const instrumentedFetch: typeof fetch = async (input, init) => {
  const endpoint = safeEndpoint(input);
  const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
  const key = `${method} ${endpoint}`;
  const endpointCount = (requestCounts.get(key) ?? 0) + 1;
  requestCounts.set(key, endpointCount);
  totalRequestCount += 1;
  const diagnosticWindow = window as SupabaseDiagnosticWindow;
  diagnosticWindow.__supabaseRequestCounts = Object.fromEntries(requestCounts);
  diagnosticWindow.__supabaseTotalRequests = totalRequestCount;
  const requestId = totalRequestCount;
  const caller = getCallerLocation();
  const startedAt = performance.now();

  console.info(`[Supabase #${requestId}] -> ${key}`, {
    endpointCount,
    totalRequestCount,
    caller,
  });

  try {
    const response = await globalThis.fetch(input, init);
    console.info(`[Supabase #${requestId}] <- ${key}`, {
      status: response.status,
      statusText: response.statusText,
      durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
      endpointCount,
      totalRequestCount,
    });
    return response;
  } catch (error) {
    console.error(`[Supabase #${requestId}] !! ${key}`, {
      durationMs: Math.round((performance.now() - startedAt) * 100) / 100,
      endpointCount,
      totalRequestCount,
      error: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
};

export function getSupabaseClient() {
  if (!isSupabaseConfigured) {
    throw new Error(
      "Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable shared documents.",
    );
  }
  if (!client) {
    console.info("Creating shared Supabase client instance...");
    client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { fetch: instrumentedFetch },
    });
  }

  return client;
}
