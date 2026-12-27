export interface State {
  data?: import("./workspace").WorkspaceData;
  demo: boolean;
  screen: "login" | "mfa" | "reset" | "workspace";
  notice?: string;
  qr?: string;
  user?: { id: string; name: string; role: "staff" | "owner" | "admin" };
  org?: { id: string; name: string };
  orgs?: { id: string; name: string }[];
  staff?: { id: string; name: string; active: boolean }[];
  customers?: {
    id: string;
    name: string;
    invoices: {
      number: string;
      pending_paise: number;
      due_date: string;
      status: string;
    }[];
  }[];
}
export type RequestAction =
  | "init"
  | "demo"
  | "login"
  | "logout"
  | "forgot"
  | "reset"
  | "verify"
  | "switch"
  | "create"
  | "active"
  | "invite";
export type Payload = Record<string, string | boolean>;
export async function api(
  action: RequestAction,
  data: Payload = {},
): Promise<State> {
  if (import.meta.env.VITE_SUPABASE_URL)
    return (await import("./supabase")).request(action, data);
  const r = await fetch("/api/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.error);
  return result;
}

export async function operation(name: string, p: Record<string, unknown>) {
  if (import.meta.env.VITE_SUPABASE_URL)
    return (await import("./supabase")).operation(name, p);
  const r = await fetch("/api/rpc", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, p }),
  });
  const result = await r.json();
  if (!r.ok) throw Error(result.error);
  return result;
}
