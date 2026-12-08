export interface HealthResponse {
  status: "ok" | "degraded";
  api: string;
  database: "ok" | "unavailable";
  postgres_version: string | null;
  checked_at: string;
}
