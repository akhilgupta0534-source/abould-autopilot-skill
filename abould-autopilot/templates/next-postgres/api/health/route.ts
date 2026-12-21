export interface HealthResponse {
  ok: boolean;
  env: "E0";
  timestamp: string;
}

export async function getHealth(): Promise<HealthResponse> {
  return {
    ok: true,
    env: "E0",
    timestamp: new Date().toISOString(),
  };
}
