import { useState, type FormEvent } from "react";
import { Printer, Download, ShieldCheck } from "lucide-react";
import type { Props } from "./workspace";
import "./management.css";
const money = (x: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: x % 100 ? 2 : 0,
  }).format(x / 100);
const date = (x: string) =>
  new Date(x).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
export default function Management({ data, call, refresh, tab }: Props) {
  const { org, customers, today, activities } = data;
  const [id, select] = useState(""),
    [msg, notify] = useState(""),
    [busy, wait] = useState(false);
  const [confirm, ask] = useState("");
  const chosen = customers.find((c) => c.id === id);
  const invoices = customers.flatMap((c) => c.invoices);
  const sum = (key: string) =>
    today.reduce((a, r) => a + Number(r[key] || 0), 0);
  const total = sum("net"),
    baseline = org.baseline_overdue_paise;
  const paid = (status: string) =>
    invoices
      .filter((v) => v.status === status)
      .reduce((a, v) => a + Number(v.pending_paise), 0);
  const open = today.filter((c) => c.net > 0);
  const buckets = ["1–30 days", "31–60 days", "61–90 days", "Over 90 days"];
  const week = activities.filter(
    (a) => Date.now() - Date.parse(a.created_at) < 7 * 86400000,
  );
  const corrected = new Set(
    activities
      .filter((a) => a.type === "opened_undo")
      .map((a) => a.related_activity_id),
  );
  const count = (kind: string) =>
    week.filter((a) => a.type === kind && !corrected.has(a.id)).length;
  async function action(name: string, more: Record<string, unknown> = {}) {
    if (busy) return;
    wait(true);
    notify("");
    try {
      const result = await call(
        name === "resetBaseline" ? "nova_contact" : "nova_manage",
        { action: name, ...more },
      );
      if (result.error) throw Error(result.error);
      if (name === "export") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify(result, null, 2)], {
            type: "application/json",
          }),
        );
        a.download = "Nova-organisation.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }
      await refresh();
      ask("");
      notify(
        name === "export"
          ? "Organisation file created. Keep it private."
          : "Changes saved.",
      );
    } catch (e) {
      notify((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void action("settings", {
      name: f.get("name"),
      credit: f.get("credit"),
      opens: f.get("opens"),
      days: f.get("days"),
      templates: data.templates.map((t) => ({
        language: t.language,
        body: f.get(t.language),
      })),
    });
  }
  const metric = (name: string, value: string, caption?: string) => (
    <article key={name}>
      <small>{name}</small>
      <strong>{value}</strong>
      {caption && <p>{caption}</p>}
    </article>
  );
  const confirmation = (name: string, label: string) => (
    <div className="confirmBox">
      {confirm !== name ? (
        <button type="button" onClick={() => ask(name)}>
          {label}
        </button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void action(name, {
              ...(name === "delete_customer" ? { id } : {}),
              confirm: "DELETE",
            });
          }}
        >
          <label>
            {name === "resetBaseline"
              ? "Replace the baseline with the current net overdue amount?"
              : "Permanently delete " +
                (name === "delete_customer" ? chosen?.name : org.name) +
                " and associated records? Type DELETE to confirm."}
            {name !== "resetBaseline" && (
              <input pattern="DELETE" required autoComplete="off" />
            )}
          </label>
          <button type="submit">Confirm {label.toLowerCase()}</button>{" "}
          <button type="button" onClick={() => ask("")}>
            Cancel
          </button>
        </form>
      )}
    </div>
  );
  return (
    <section className="mg" aria-busy={busy}>
      {msg && <p role="status">{msg}</p>}
      {tab === "Dashboard" ? (
        <>
          <div className="mgTitle">
            <div>
              <h2>Collections</h2>
              <p>
                {org.business_name} ·{" "}
                {new Date().toLocaleDateString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  dateStyle: "long",
                })}
              </p>
            </div>
            <button onClick={() => window.print()}>
              <Printer />
              Print weekly summary
            </button>
          </div>
          <div className="metrics">
            {metric(
              "Net overdue",
              money(total),
              open.length + " overdue customers",
            )}
            {metric(
              "Promised",
              money(sum("promised")),
              today.filter((c) => c.broken).length + " broken promises",
            )}
            {metric(
              "Disputed",
              money(sum("disputed")),
              "Excluded from reminders",
            )}
            {metric("Confirmed paid", money(paid("paid_confirmed")))}
            {metric(
              "Reported paid",
              money(paid("paid_reported")),
              "Awaiting verification",
            )}
            {metric(
              "Change from baseline",
              baseline == null ? "—" : money(total - Number(baseline)),
              baseline == null
                ? "Set on first import"
                : "Baseline " + money(baseline),
            )}
          </div>
          <div className="mgPair">
            <article>
              <h3>Overdue by age</h3>
              {buckets.map((b, i) => {
                const v = today.reduce(
                  (a, c) => a + Number(c.ageing[i] || 0),
                  0,
                );
                return (
                  <div className="bucket" key={b}>
                    <span>{b}</span>
                    <b>{money(v)}</b>
                    <progress max={total || 1} value={v} />
                  </div>
                );
              })}
            </article>
            <article>
              <h3>Last seven days</h3>
              {[
                ["opened", "WhatsApp opened"],
                ["called", "Calls recorded"],
                ["promised", "Promises made"],
                ["disputed", "Disputes raised"],
                ["paid_confirmed", "Bills confirmed paid"],
              ].map(([k, t]) => (
                <div className="mgRow" key={k}>
                  {t}
                  <b>{count(k)}</b>
                </div>
              ))}
            </article>
          </div>
          <article>
            <h3>Promises and disputes</h3>
            {today
              .filter((c) => c.promised || c.disputed)
              .map((c) => (
                <div key={c.id} className="mgRow">
                  <b>{c.name}</b>
                  <span>
                    {c.promised
                      ? money(c.promised) +
                        " promised by " +
                        c.promise_date +
                        (c.broken ? " · Broken" : "")
                      : ""}{" "}
                    {c.disputed ? money(c.disputed) + " disputed" : ""}
                  </span>
                </div>
              ))}
            {!today.some((c) => c.promised || c.disputed) && (
              <p>No outstanding promises or disputes.</p>
            )}
          </article>
        </>
      ) : tab === "Settings" ? (
        <>
          <h2>Business settings</h2>
          <form onSubmit={save}>
            <article>
              <label>
                Business name
                <input
                  name="name"
                  defaultValue={org.business_name}
                  maxLength={100}
                  required
                />
              </label>
              <div className="metrics">
                {[
                  ["credit", "Default credit days", org.default_credit_days],
                  ["days", "Call after overdue days", org.call_overdue_days],
                  ["opens", "Call after unanswered opens", org.call_open_count],
                ].map(([key, label, val]) => (
                  <label key={key}>
                    {label}
                    <input
                      type="number"
                      min={key === "opens" ? 1 : 0}
                      max="3650"
                      name={key}
                      defaultValue={val}
                      required
                    />
                  </label>
                ))}
              </div>
            </article>
            <article>
              <h3>Reminder templates</h3>
              <p>
                Keep STOP and {"{total}"}. You can use{" "}
                {"{business}, {customer}, {bill_list} and {oldest_due_date}"}.
              </p>
              {data.templates.map((t) => (
                <label key={t.language}>
                  {t.language === "en"
                    ? "English"
                    : t.language === "mr"
                      ? "Marathi"
                      : "Hindi"}
                  <textarea
                    required
                    name={t.language}
                    maxLength={3000}
                    rows={4}
                    defaultValue={t.body}
                  />
                </label>
              ))}
              <button className="primary">Save settings</button>
            </article>
          </form>
        </>
      ) : (
        <>
          <h2>Administration</h2>
          <article>
            <h3>
              <ShieldCheck /> {org.name}
            </h3>
            <button onClick={() => action("export")}>
              <Download />
              Export organisation
            </button>
            {confirmation("resetBaseline", "Reset baseline")}
          </article>
          <article>
            <h3>Correct customer records</h3>
            <select
              aria-label="Choose customer"
              value={id}
              onChange={(e) => {
                select(e.target.value);
                ask("");
              }}
            >
              <option value="">Select customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {chosen && (
              <>
                <form
                  key={chosen.name}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void action("correct", {
                      id,
                      name: new FormData(e.currentTarget).get("name"),
                    });
                  }}
                >
                  <label>
                    Customer name
                    <input
                      required
                      name="name"
                      maxLength={200}
                      defaultValue={chosen.name}
                    />
                  </label>
                  <button>Save correction</button>
                </form>
                {confirmation("delete_customer", "Delete customer")}
              </>
            )}
          </article>
          <article>
            <h3>Audit log</h3>
            <div className="auditList">
              {data.audit_log.map((a) => (
                <div className="mgRow" key={a.id}>
                  <span>
                    {a.action_code.replaceAll("_", " ")}
                    <small>Actor …{a.actor_profile_id.slice(-6)}</small>
                  </span>
                  <time>{date(a.created_at)} IST</time>
                </div>
              ))}
              {!data.audit_log.length && "No events yet."}
            </div>
          </article>
          <article>
            <h3>Permanent deletion</h3>
            <p>
              Removes all records for this organisation and revokes its users’
              workspace access.
            </p>
            {confirmation("delete_organisation", "Delete organisation")}
          </article>
        </>
      )}
    </section>
  );
}
