import { useState, useEffect, useRef, type FormEvent } from "react";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/dm-sans/index.css";
import "./app.css";

function Brand() {
  return (
    <div className="brand">
      <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true">
        <rect width="36" height="36" rx="11" fill="#005d50" />
        <path d="M7 27V9h5l12 12V9h5v18h-5L12 15v12Z" fill="#fff" />
        <path d="M20 5v5h-5Z" fill="#ffc870" transform="translate(0,3)" />
      </svg>
      Nova Udhari
    </div>
  );
}

function Market() {
  return (
    <svg className="market" viewBox="0 0 510 202" aria-hidden="true">
      <defs>
        <pattern
          id="window"
          width="11"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <rect x="1" width="6" height="10" fill="#72ab96" opacity=".28" />
        </pattern>
        <g id="parcel">
          <path fill="#e39859" d="M0 0h26v23H0z" />
          <path fill="#ffc887" d="M0 0h17v23H0z" />
          <path fill="#fff0bb" d="M6 0h5v8H6z" />
          <path d="M2 19h5" stroke="#a8663a" strokeWidth="2" />
        </g>
      </defs>
      <circle cx="333" cy="103" r="74" fill="#ffce83" />
      <path
        fill="#ecf6dd"
        opacity=".58"
        d="M129 61h67q-8-9-17-6q-13-20-28-1q-8-3-22 7m250-15h81q-7-9-17-7q-17-18-32-1q-12-6-32 8"
      />
      <path
        d="M207 28q5-1 8 4q1-6 7-7m7 16q5-2 8 3q1-6 6-6m-52 6q5-2 8 3q1-6 6-6"
        stroke="#b2dace"
        strokeWidth="2"
        fill="none"
      />
      <path
        d="M12 200v-36h30v-7h39v-38h22V80h37v48h25V99h23v10h12V85h21v-8h15v46h13v-20h20v42h145V94h16V73h32v25h10V83h30v-8h8v125Z"
        fill="#418878"
      />
      <path
        fill="url(#window)"
        d="M110 85h25v69h-25zM210 98h18v41h-18zM439 80h18v44h-18zM479 90h21v66h-21z"
      />
      <g fill="#176256">
        <path d="M48 202v-17h14v-40h26v-7h17v35h39v-60h30v16h24v55h218v-54h19V98h20v39h30v-32h25v97Z" />
        <circle cx="78" cy="157" r="22" />
        <circle cx="63" cy="170" r="19" />
      </g>
      <path fill="#052f31" d="M449 202q-7-64 22-54q0-34 23-20q6-22 16-19v93" />
      <path fill="#c38a50" d="M241 75h167l40 10v108H241Z" />
      <path fill="#fee7b5" d="M241 75h168v118H241Z" />
      <path fill="#173e3e" d="M236 62h176v14H236zM262 96h128v97H262z" />
      <path fill="#102e2f" d="M412 62l42 13v11l-42-10Z" />
      <path
        d="M269 70h110"
        stroke="#81b8a5"
        strokeDasharray="14 3"
        strokeWidth="3"
      />
      <path fill="#2b6258" d="M275 106h98v79h-98z" />
      <path
        d="M305 115v70m32-70v70m-62-34h98"
        stroke="#173e3e"
        strokeWidth="5"
      />
      {[0, 1, 2, 3, 4, 5, 6].map((x) => (
        <use
          key={x}
          href="#parcel"
          x={278 + (x % 3) * 32}
          y={x < 3 ? 125 : x < 6 ? 162 : 139}
        />
      ))}
      <path d="M242 84h163l13 26H230Z" fill="#fff4d6" />
      {Array.from({ length: 11 }, (_, i) => (
        <g key={i}>
          {i % 2 === 0 && (
            <path
              fill="#eb8852"
              d={`M${242 + i * 14.82} 84h15L${247.1 + i * 17.1} 110h-17.2Z`}
            />
          )}
          <path
            fill={i % 2 ? "#f7d9a7" : "#cb6440"}
            d={`M${230 + i * 17.1} 110h17.1v5a8.55 8.55 0 0 1-17.1 0Z`}
          />
        </g>
      ))}
      <path d="M235 191h182" stroke="#edd199" strokeWidth="8" />
      <use href="#parcel" x="360" y="170" />
      <use href="#parcel" x="387" y="170" />
      <use href="#parcel" x="387" y="146" />
      <path
        fill="#12473d"
        d="M438 191q-30-18-25-47q11 1 20 25q-6-35 9-45q10 14-1 44q16-33 30-29q0 25-33 52"
      />
      <path fill="#f0915e" d="M423 173h29l-3 20h-22Z" />
      <path d="M32 194H487" stroke="#83ae97" strokeWidth="2" />
      <path fill="#153635" d="M104 171h169v10H104z" />
      <path d="M102 172v-21l23-26h47v47Z" fill="#76c7ac" />
      <path d="M113 150l16-20h12v20Zm34 0v-20h17v20Z" fill="#134746" />
      <path fill="#ffefcb" d="M175 111h95v61h-95zM102 158h11v7h-11z" />
      <path d="M175 166h95" stroke="#efba72" strokeWidth="5" />
      <path fill="#086558" d="M210 151v-22h6l14 14v-14h6v22h-6l-14-14v14Z" />
      {[132, 243].map((x) => (
        <g key={x}>
          <circle cx={x} cy="181" r="14" fill="#0b2b30" />
          <circle cx={x} cy="181" r="6" fill="#abcec1" />
        </g>
      ))}
    </svg>
  );
}
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Store,
  Users,
  UserRound,
  LogOut,
  X,
  Search,
  Building2,
  ShieldCheck,
  KeyRound,
  CircleCheck,
  ArrowDownAZ,
  ArrowUpZA,
  FlaskConical,
} from "lucide-react";
import Followup from "./Followup";
import Imports from "./Imports";
import Contacts from "./Contacts";
import Management from "./Management";
import {
  Sun,
  Phone,
  Sheet,
  NotebookTabs,
  ChartNoAxesCombined,
  Settings,
  Shield,
  ReceiptText,
} from "lucide-react";
import {
  api,
  operation,
  type State,
  type RequestAction,
  type Payload,
} from "./api";

const money = (paise: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
const demos = ["Staff A", "Staff B", "Owner A", "Owner B", "Admin"];
type Panel =
  | "Account"
  | "Demo accounts"
  | "Team"
  | "Organisations"
  | "Customer"
  | "Invite"
  | "Create organisation";

export default function App() {
  const [tab, go] = useState("Today");
  const [state, setState] = useState<State>();
  const [panel, open] = useState<Panel>();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [query, search] = useState(""),
    [reverse, sort] = useState(false);
  const [selected, select] = useState(""),
    [forgot, recover] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const {
    demo,
    screen,
    user,
    org,
    orgs,
    customers = [],
    staff,
    notice,
    qr,
  } = state ?? {};
  const customer = customers.find((c) => c.id === selected);
  const admin = user?.role === "admin";
  const workspace = screen === "workspace";
  const team = user?.role === "owner" || admin;
  const mfa = screen === "mfa",
    reset = screen === "reset";
  const close = () => {
    open(undefined);
    setError("");
  };
  async function run(action: RequestAction, data: Payload = {}) {
    if (busy) return;
    setBusy(true);
    setLogoutFailed(false);
    setError("");
    if (["demo", "switch", "logout", "create"].includes(action)) {
      // Never leave the previous workspace visible during an identity or scope change.
      go("Today");
      setState(undefined);
      close();
      select("");
      search("");
    }
    try {
      const next = await api(action, data);
      setState(next);
      if (
        action === "init" &&
        workspace &&
        next.screen === "workspace" &&
        user?.id === next.user?.id &&
        user?.role === next.user?.role &&
        org?.id === next.org?.id
      ) {
        // Retain list position only for the same active identity and organisation.
        if (selected && !next.customers?.some((c) => c.id === selected))
          close();
        return;
      }
      recover(false);
      if (action === "active" && next.screen === "workspace") open("Team");
      else {
        close();
        search("");
        select("");
        sort(false);
      }
    } catch (e) {
      if (action === "logout") setLogoutFailed(true);
      if (action === "init" && workspace) {
        close();
        setState(demo ? { demo: true, screen: "login" } : undefined);
        search("");
        select("");
      }
      if (action === "demo") setState({ demo: true, screen: "login" });
      setError(
        e instanceof Error ? e.message : "Unable to connect. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run("init");
  }, []);
  useEffect(() => {
    // Recheck the active profile after returning to a backgrounded app.
    if (
      !workspace ||
      busy ||
      demo ||
      panel === "Invite" ||
      panel === "Create organisation"
    )
      return;
    const refresh = () => {
      if (document.visibilityState === "visible") void run("init");
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [workspace, demo, busy, panel, selected, user?.id, user?.role, org?.id]);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  function submit(action: RequestAction) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      if (action === "reset" && form.get("password") !== form.get("repeat")) {
        setError("Passwords do not match. Enter the new password again.");
        event.currentTarget
          .querySelector<HTMLInputElement>('[name="repeat"]')
          ?.focus();
        return;
      }
      form.delete("repeat");
      const data: Payload = {};
      form.forEach((v, k) => (data[k] = String(v)));
      if (action === "invite" && !admin) data.role = "staff";
      void run(action, data);
    };
  }
  const tabs = [
    ["Today", Sun],
    ["Calls", Phone],
    ["Import", Sheet],
    ["Contacts", NotebookTabs],
    ["Bills", ReceiptText],
    ...(team
      ? [
          ["Dashboard", ChartNoAxesCombined],
          ["Settings", Settings],
        ]
      : []),
    ...(admin ? [["Admin", Shield]] : []),
  ] as [string, typeof Sun][];
  const props = {
    tab,
    data: state?.data!,
    refresh: () => run("init"),
    call: async (name: string, payload: Record<string, any>) =>
      operation(name, { ...payload, org: org?.id }),
  };
  const filtered = customers
    .filter((c) => c.name.toLowerCase().includes(query.toLowerCase().trim()))
    .sort((a, b) => a.name.localeCompare(b.name) * (reverse ? -1 : 1));
  const alert = error ? <p role="alert">{error}</p> : null;
  const orgList = (
    <>
      <div className="choices">
        {orgs?.map((o) => (
          <button key={o.id} onClick={() => run("switch", { id: o.id })}>
            <Building2 />
            {o.name}
            {org?.id === o.id ? <CircleCheck /> : <ChevronRight />}
          </button>
        ))}
      </div>
      <button className="primary" onClick={() => open("Create organisation")}>
        Create organisation
      </button>
    </>
  );
  const signout = (
    <button className="secondary" onClick={() => run("logout")}>
      <LogOut />
      Sign out
    </button>
  );
  const info = notice && <p role="status">{notice}</p>;
  return (
    <div aria-busy={busy}>
      <header>
        <div className="wrap top">
          <Brand />
          {demo && (
            <button
              aria-label="Demo accounts"
              className="demo"
              onClick={() => open("Demo accounts")}
            >
              <FlaskConical />
              Demo<span> accounts</span>
              <ChevronDown />
            </button>
          )}
          {workspace && user && (
            <button
              aria-label="Account"
              className="profile"
              onClick={() => open("Account")}
            >
              <span className="avatar">{initials(user.name)}</span>
              <span className="identity">
                {user.name}
                <small>{user.role}</small>
              </span>
              <ChevronDown />
            </button>
          )}
        </div>
      </header>
      {!state ? (
        <main className="auth">
          {alert || <span role="status">Opening workspace…</span>}
          {error && (
            <button
              className="primary"
              onClick={() => run(logoutFailed ? "logout" : "init")}
            >
              {logoutFailed ? "Retry sign out" : "Try again"}
            </button>
          )}
        </main>
      ) : !workspace ? (
        <main className="auth">
          <KeyRound />
          <h1>
            {mfa
              ? "Two-step verification"
              : reset
                ? "Choose a new password"
                : forgot
                  ? "Reset password"
                  : "Sign in"}
          </h1>
          {mfa && (
            <p>
              {demo
                ? "Enter the sample code below to preview the Admin workspace."
                : qr
                  ? "Scan this QR code with your authenticator app, then enter the six-digit code it generates."
                  : "Enter the current six-digit code from your authenticator app."}
            </p>
          )}
          {reset && <p>Use at least 12 characters for your new password.</p>}
          {forgot && (
            <p>Enter your account email to request a password reset link.</p>
          )}
          {qr && (
            <img
              className="qr"
              src={qr}
              alt="Scan this QR code with your authenticator"
            />
          )}
          {info}
          {!panel && alert}
          {demo && screen === "login" ? (
            <>
              <p>
                Choose a sample account to continue. Password sign-in and
                recovery are available in the Supabase build.
              </p>
              <button className="primary" onClick={() => open("Demo accounts")}>
                Choose demo account
                <ArrowRight />
              </button>
            </>
          ) : (
            <>
              <form
                key={screen + String(forgot) + (demo && mfa ? notice : "")}
                onSubmit={submit(
                  mfa
                    ? "verify"
                    : reset
                      ? "reset"
                      : forgot
                        ? "forgot"
                        : "login",
                )}
              >
                {mfa ? (
                  <label>
                    Verification code
                    <input
                      required
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      title="Enter six digits"
                      pattern="[0-9]{6}"
                      name="code"
                    />
                  </label>
                ) : (
                  <>
                    {!reset && (
                      <label>
                        Email
                        <input
                          required
                          type="email"
                          name="email"
                          autoComplete="username"
                        />
                      </label>
                    )}
                    {!forgot && (
                      <label>
                        {reset ? "New password" : "Password"}
                        <input
                          required
                          type="password"
                          minLength={reset ? 12 : undefined}
                          autoComplete={
                            reset ? "new-password" : "current-password"
                          }
                          name="password"
                        />
                      </label>
                    )}
                    {reset && (
                      <label>
                        Confirm new password
                        <input
                          required
                          type="password"
                          minLength={12}
                          name="repeat"
                          autoComplete="new-password"
                        />
                      </label>
                    )}
                  </>
                )}
                <button disabled={busy} className="primary">
                  {mfa
                    ? "Verify"
                    : reset
                      ? "Update password"
                      : forgot
                        ? "Send reset link"
                        : "Sign in"}
                  <ArrowRight />
                </button>
              </form>
              {mfa && demo && (
                <button
                  className="secondary"
                  onClick={() => run("demo", { id: "15" })}
                >
                  Refresh demo code
                </button>
              )}
              {mfa || reset ? (
                signout
              ) : (
                <button
                  className="secondary"
                  onClick={() => {
                    recover(!forgot);
                    setError("");
                  }}
                >
                  {forgot ? "Back to sign in" : "Forgot password?"}
                </button>
              )}
            </>
          )}
        </main>
      ) : !org ? (
        <main className="auth">
          <Building2 />
          <h1>Select an organisation</h1>
          <p>{user?.name} · Admin</p>
          {info}
          {!panel && alert}
          {admin && orgList}
        </main>
      ) : (
        <main className="wrap content">
          <section className="hero">
            <Market />
            <div className="heroCopy">
              <div className="kicker">
                <Store />
                Organisation
              </div>
              <h1>{org.name}</h1>
              <div className="actions">
                <span className="badge">
                  <UserRound />
                  {user?.role}
                </span>
                {team && (
                  <button onClick={() => open("Team")}>
                    <Users />
                    Team
                  </button>
                )}
                {admin && (
                  <button onClick={() => open("Organisations")}>
                    Organisations
                    <ChevronDown />
                  </button>
                )}
              </div>
            </div>
          </section>
          {info}
          {!panel && alert}
          <nav className="workspaceNav" aria-label="Workspace">
            {tabs.map(([name, Icon]) => (
              <button
                key={name}
                aria-current={tab === name ? "page" : undefined}
                onClick={() => {
                  go(name);
                  search("");
                }}
              >
                <Icon />
                {name}
              </button>
            ))}
          </nav>
          {tab === "Bills" ? (
            <>
              <div className="tools">
                <h2>
                  Customers <span>{filtered.length}</span>
                </h2>
                <div className="filters">
                  <div className="search">
                    <Search />
                    <input
                      type="search"
                      placeholder="Search customers"
                      aria-label="Search customers"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                  </div>
                  <button
                    className="sort"
                    aria-label={reverse ? "Sort A to Z" : "Sort Z to A"}
                    onClick={() => sort(!reverse)}
                  >
                    {reverse ? <ArrowUpZA /> : <ArrowDownAZ />}
                  </button>
                </div>
              </div>
              <section className="records" aria-label="Customers">
                <div className="row labels">
                  <span>Customer name</span>
                  <span>Invoices</span>
                  <span>Pending amount</span>
                </div>
                {filtered.map((c) => {
                  const count = c.invoices.length;
                  return (
                    <button
                      className="row"
                      key={c.id}
                      onClick={() => {
                        select(c.id);
                        open("Customer");
                      }}
                    >
                      <span className="person">
                        <span
                          aria-hidden="true"
                          className={"avatar hue" + (customers.indexOf(c) % 6)}
                        >
                          {initials(c.name)}
                        </span>
                        <span>
                          {c.name}
                          <small>
                            {count} invoice{count !== 1 ? "s" : ""}
                          </small>
                        </span>
                      </span>
                      <span className="count">
                        {count}
                        <span className="visually-hidden"> invoices</span>
                      </span>
                      <strong>
                        <span className="visually-hidden">Pending amount </span>
                        {money(
                          c.invoices.reduce(
                            (sum, i) => sum + Number(i.pending_paise),
                            0,
                          ),
                        )}
                      </strong>
                      <ChevronRight />
                    </button>
                  );
                })}
                {!filtered.length && (
                  <p className="empty">
                    {query ? "No matching customers." : "No customers yet."}
                  </p>
                )}
              </section>
            </>
          ) : !props.data ? (
            <p>Reload workspace to continue.</p>
          ) : tab === "Import" ? (
            <Imports {...props} />
          ) : tab === "Contacts" ? (
            <Contacts {...props} />
          ) : tab === "Today" || tab === "Calls" ? (
            <Followup {...props} />
          ) : team ? (
            <Management key={tab} {...props} />
          ) : null}
        </main>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="dialogTitle"
        onCancel={close}
        onClick={(e) => {
          if (e.target === dialog.current) close();
        }}
      >
        <div className="sheet">
          <div className="sheetTitle">
            <h2 id="dialogTitle">
              {panel === "Customer"
                ? customer?.name
                : panel === "Invite"
                  ? "Invite a team member"
                  : panel}
            </h2>
            <button aria-label="Close" onClick={close}>
              <X />
            </button>
          </div>
          {panel && alert}
          {panel === "Demo accounts" && demo && (
            <>
              <p>Switch between sample accounts using invented data.</p>
              <div className="choices">
                {demos.map((label, i) => (
                  <button
                    key={label}
                    onClick={() => run("demo", { id: String(i + 11) })}
                  >
                    <UserRound />
                    {label}
                    <ChevronRight />
                  </button>
                ))}
              </div>
            </>
          )}
          {panel === "Account" && (
            <>
              <p>
                {user?.name} · {user?.role}
              </p>
              <p>{org?.name}</p>
              {admin && (
                <p className="inline">
                  <ShieldCheck />
                  Two-step verification complete
                </p>
              )}
              {signout}
            </>
          )}
          {panel === "Organisations" && admin && orgList}
          {panel === "Create organisation" && admin && (
            <form onSubmit={submit("create")}>
              <label>
                Organisation name
                <input name="name" maxLength={100} required />
              </label>
              <button className="primary">Create</button>
            </form>
          )}
          {panel === "Team" && team && (
            <>
              {!staff?.length && <p>No staff members yet.</p>}
              {staff?.map((s) => (
                <div className="member" key={s.id}>
                  <span>
                    {s.name}
                    <small>{s.active ? "Active" : "Inactive"}</small>
                  </span>
                  <button
                    onClick={() =>
                      run("active", { id: s.id, active: !s.active })
                    }
                  >
                    {s.active ? "Deactivate" : "Activate"}
                  </button>
                </div>
              ))}
              <button className="primary" onClick={() => open("Invite")}>
                Invite member
              </button>
            </>
          )}
          {panel === "Invite" && team && (
            <form onSubmit={submit("invite")}>
              <label>
                Name
                <input name="name" maxLength={100} required />
              </label>
              <label>
                Email
                <input type="email" name="email" required />
              </label>
              {admin && (
                <label>
                  Role
                  <select name="role">
                    <option value="staff">Staff</option>
                    <option value="owner">Owner</option>
                  </select>
                </label>
              )}
              <button className="primary">Invite</button>
            </form>
          )}
          {panel === "Customer" && customer && (
            <>
              <p>{org?.name} · Invoices</p>
              {customer.invoices.map((i, index) => (
                <div className="member" key={index}>
                  <span>
                    {i.number}
                    <small>
                      Due {i.due_date} · {i.status.replaceAll("_", " ")}
                    </small>
                  </span>
                  <strong>{money(Number(i.pending_paise))}</strong>
                </div>
              ))}
              {!customer.invoices.length && "No invoices"}
            </>
          )}
        </div>
      </dialog>
    </div>
  );
}
