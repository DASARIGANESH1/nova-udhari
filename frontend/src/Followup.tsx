import { useEffect, useRef, useState } from "react";
import type { Props } from "./workspace";
import {
  ArrowRight,
  ChevronRight,
  Copy,
  MessageCircle,
  Phone,
  Search,
  X,
  Undo2,
  Check,
} from "lucide-react";
import "./followup.css";

const money = (n: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: n % 100 ? 2 : 0,
  }).format(n / 100);
const nowIST = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );
const labels: Record<string, string> = {
  promised: "Promised",
  called: "Called",
  paid_as_reported: "Paid as reported",
  paid_reported: "Paid as reported",
  disputed: "Disputed",
  resolve: "Resolve dispute",
  no_reply: "No reply",
  stop_messaging: "Stop messaging",
  opened: "Opened",
  opened_undo: "Opening undone",
};
const label = (v: string) =>
  labels[v] || v?.replaceAll("_", " ") || "No activity yet";
export default function Followup({ data, call, refresh, tab }: Props) {
  const [id, choose] = useState(""),
    [query, search] = useState(""),
    [all, showAll] = useState(false);
  const [action, outcome] = useState(""),
    [message, preview] = useState(""),
    [busy, setBusy] = useState(false);
  const [error, fail] = useState(""),
    [notice, notify] = useState("");
  const sheet = useRef<HTMLDialogElement>(null),
    order = useRef<string[]>([]);
  const calls = tab === "Calls";
  const queue = data.today.filter((c) => (calls ? c.calls.length : c.today));
  const list = (all ? data.today : queue).filter((c) =>
    c.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const c = data.today.find((x) => x.id === id);
  const bills: any[] = (
    data.customers.find((x) => x.id === id)?.invoices || []
  ).filter((b: any) => b.status !== "paid_confirmed");
  const history = data.activities
    .filter((x) => x.customer_id === id)
    .sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at));
  const options = bills.filter(
    (b) =>
      b.pending_paise > 0 &&
      (action === "resolve"
        ? b.dispute_open
        : b.status === "open" && !b.dispute_open),
  );
  const rpc = (op: string, args = {}) =>
    call("nova_followup", { id, action: op, ...args });
  function start(next: string) {
    preview("");
    fail("");
    notify("");
    outcome("");
    choose(next);
    if (!next) sheet.current?.close();
    else {
      sheet.current?.showModal();
      sheet.current?.scrollTo(0, 0);
    }
  }
  useEffect(() => {
    start("");
    search("");
    showAll(false);
  }, [tab, data.org.id]);
  useEffect(() => {
    if (!id || !c || c.blocked) {
      preview("");
      return;
    }
    let live = true;
    preview("");
    rpc("preview")
      .then((r) => {
        if (live) preview(r.message);
      })
      .catch(() => {
        if (live) fail("Reminder unavailable. Recheck consent and bills.");
      });
    return () => {
      live = false;
    };
  }, [id, data.today]);
  const next = order.current
    .slice(order.current.indexOf(id) + 1)
    .find((k) => list.some((x) => x.id === k));
  async function save(op: string, args: Record<string, unknown> = {}) {
    if (busy) return;
    if (op === "opened" && !data.demo) {
      const target = c?.mobile;
      if (!target || !/^91[6-9][0-9]{9}$/.test(target)) {
        fail("Use a team-owned Indian WhatsApp mobile for this practice build.");
        return;
      }
      const confirmNumber = window.prompt(
        "Practice only. Enter the 10 digits of your own alternate team phone to confirm the recipient.",
      );
      if (confirmNumber === null) return;
      if ("91" + confirmNumber.trim() !== target) {
        fail("Number does not match. WhatsApp stayed closed.");
        return;
      }
    }
    setBusy(true);
    fail("");
    notify("");
    const popup =
      op === "opened" && !data.demo
        ? window.open("about:blank", "_blank")
        : null;
    try {
      if (op === "opened" && !data.demo && !popup)
        throw Error("Allow pop-ups to open WhatsApp.");
      if (popup) popup.opener = null;
      const result = await rpc(op, args);
      if (result.error) throw Error(result.error);
      if (op === "copy") {
        await navigator.clipboard.writeText(result.message);
        notify("Message copied.");
        return;
      }
      if (op === "opened") {
        if (popup && result.mobile !== c?.mobile)
          throw Error("Recipient changed. WhatsApp stayed closed. Refresh and use I did not send.");
        if (popup)
          popup.location.replace(
            "https://wa.me/" +
              result.mobile +
              "?text=" +
              encodeURIComponent(result.message),
          );
        preview("");
        notify(
          data.demo
            ? "Demo opening recorded. WhatsApp stayed closed."
            : "Opened. Press Send yourself in WhatsApp.",
        );
      } else
        notify(
          op === "opened_undo"
            ? "Opening corrected."
            : label(op) + " recorded.",
        );
      outcome("");
      await refresh();
    } catch (e) {
      if (popup && !popup.closed)
        try {
          if (popup.location.href === "about:blank") popup.close();
        } catch {
          /* already opened externally */
        }
      fail(e instanceof Error ? e.message : "Please try again.");
      if (op === "copy" || op === "opened") preview("");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="fu">
      <div className="fu-head">
        <div>
          <small>
            {new Date().toLocaleDateString("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
              timeZone: "Asia/Kolkata",
            })}
          </small>
          <h2>
            {calls ? "Call list" : "Today"} <span>{queue.length}</span>
          </h2>
          <p>
            {calls
              ? "Customers who need a phone follow-up."
              : "Broken promises first, then the oldest overdue bills."}
          </p>
        </div>
        {calls ? <Phone /> : <MessageCircle />}
      </div>
      <div className="fu-tools">
        <label>
          <Search />
          <input
            type="search"
            placeholder="Find a customer"
            aria-label="Find a customer"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <button aria-pressed={all} onClick={() => showAll(!all)}>
          {all ? "Back to queue" : "All customers"}
        </button>
      </div>
      <div className="fu-list">
        {list.map((x) => (
          <button
            className="fu-person"
            key={x.id}
            onClick={() => {
              order.current = list.map((y) => y.id);
              start(x.id);
            }}
          >
            <span className="fu-initial">
              {x.name
                .split(/\s+/)
                .slice(0, 2)
                .map((s: string) => s[0])
                .join("")}
            </span>
            <span>
              <strong>{x.name}</strong>
              {x.broken && <em>Broken promise</em>}
              <small>
                {calls ? x.calls.join(" · ") : label(x.last_action)}
                {!calls && x.blocked ? " · " + x.blocked : ""}
              </small>
            </span>
            <span>
              <strong>{money(x.net)}</strong>
              <small>
                {x.oldest ? x.oldest + " days overdue" : "No overdue"}
              </small>
            </span>
            <ChevronRight />
          </button>
        ))}
        {!list.length && (
          <p>
            {query
              ? "No matching customers."
              : "No customers waiting in this queue."}
          </p>
        )}
      </div>
      <dialog
        ref={sheet}
        aria-label="Customer follow-up"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) start("");
        }}
        className="fu-sheet"
      >
        {c && (
          <div aria-busy={busy}>
            <div className="fu-bar">
              <button aria-label="Close customer" onClick={() => start("")}>
                <X />
              </button>
              <strong>{c.name}</strong>
              <button onClick={() => start(next || "")}>
                {next ? "Next customer" : "Done"} <ArrowRight />
              </button>
            </div>
            <div className="fu-detail">
              <p>
                {c.mobile ? "+" + c.mobile : "No mobile"} ·{" "}
                {
                  (
                    { en: "English", hi: "Hindi", mr: "Marathi" } as Record<
                      string,
                      string
                    >
                  )[c.language]
                }{" "}
                ·{" "}
                {c.stopped
                  ? "STOP"
                  : c.consent
                    ? "Consent recorded"
                    : "No consent"}
              </p>
              <h2>{money(c.net)} overdue</h2>
              {c.broken && <em>Broken promise · {c.promise_date}</em>}
              {c.credit > 0 && (
                <p>
                  Credit applied {money(c.credit - c.residual)} · Unused{" "}
                  {money(c.residual)}
                </p>
              )}
              <details>
                <summary>Unpaid bills ({bills.length})</summary>
                {bills.map((b) => (
                  <div className="fu-item" key={b.id}>
                    <strong>
                      {b.number} · {money(b.pending_paise)}
                    </strong>
                    <small>
                      {b.invoice_date} · Due {b.due_date} ·{" "}
                      {b.pending_paise < 0 ? "Credit" : label(b.status)}
                    </small>
                    {b.dispute_open && <p>{b.dispute_note}</p>}
                  </div>
                ))}
              </details>
              {c.blocked ? (
                <p className="fu-note">{c.blocked}</p>
              ) : (
                message && (
                  <>
                    <h3>Message preview</h3>
                    <p className="fu-note" lang={c.language}>
                      {message}
                    </p>
                    <div className="fu-pair">
                      <button
                        className="primary"
                        onClick={() => save("opened")}
                      >
                        <MessageCircle />
                        {data.demo ? "Simulate WhatsApp" : "Open in WhatsApp"}
                      </button>
                      <button
                        aria-label="Copy message"
                        onClick={() => save("copy")}
                      >
                        <Copy />
                        Copy
                      </button>
                    </div>
                    <small>
                      {data.demo
                        ? "Demo only. No external chat will open."
                        : "Use only a team phone during testing. Press Send manually."}
                    </small>
                  </>
                )
              )}
              {c.opened_id && (
                <button
                  onClick={() =>
                    save("opened_undo", { related_activity_id: c.opened_id })
                  }
                >
                  <Undo2 />I did not send
                </button>
              )}
              <h3>Record outcome</h3>
              <div className="fu-outcomes">
                {[
                  "promised",
                  "called",
                  "paid_as_reported",
                  "disputed",
                  "no_reply",
                  "stop_messaging",
                  "resolve",
                ]
                  .filter((op) =>
                    op === "resolve"
                      ? bills.some((b) => b.dispute_open)
                      : op === "promised"
                        ? c.net > 0
                        : op === "stop_messaging"
                          ? c.mobile && !c.stopped
                          : true,
                  )
                  .map((op) => (
                    <button
                      key={op}
                      aria-pressed={action === op}
                      onClick={() => {
                        outcome(op);
                        notify("");
                        fail("");
                      }}
                    >
                      {label(op)}
                    </button>
                  ))}
              </div>
              {action && (
                <form
                  key={action}
                  onSubmit={(e) => {
                    e.preventDefault();
                    const input = new FormData(e.currentTarget);
                    const args: Record<string, unknown> =
                      Object.fromEntries(input);
                    if (action === "promised")
                      args.promised_paise = Math.round(
                        Number(input.get("amount")) * 100,
                      );
                    if (action === "stop_messaging") args.mobile = c.mobile;
                    void save(action, args);
                  }}
                >
                  {action === "promised" && (
                    <>
                      <label>
                        Promised date
                        <input
                          required
                          type="date"
                          name="promised_date"
                          min={nowIST()}
                        />
                      </label>
                      <label>
                        Amount (₹)
                        <input
                          name="amount"
                          required
                          type="number"
                          min=".01"
                          step=".01"
                          max={c.net / 100}
                          defaultValue={c.net / 100}
                        />
                      </label>
                    </>
                  )}
                  {["paid_as_reported", "disputed", "resolve"].includes(
                    action,
                  ) && (
                    <label>
                      Invoice
                      <select name="invoice_id" required>
                        <option value="">
                          {options.length
                            ? "Select a bill"
                            : "No eligible bills"}
                        </option>
                        {options.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.number} · {money(b.pending_paise)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {["called", "disputed"].includes(action) && (
                    <label>
                      {action === "called" ? "Call note" : "Dispute reason"}
                      <input name="note" maxLength={500} required />
                    </label>
                  )}
                  {action === "stop_messaging" && (
                    <p>
                      Permanently stop all reminders to +{c.mobile} across this
                      organisation, under every name?
                    </p>
                  )}
                  <button className="primary" disabled={busy}>
                    <Check />
                    {action === "stop_messaging"
                      ? "Confirm permanent STOP"
                      : "Save outcome"}
                  </button>
                </form>
              )}
              {notice && <p role="status">{notice}</p>}
              {error && <p role="alert">{error}</p>}
              <details>
                <summary>History ({history.length})</summary>
                {history.map((a) => (
                  <div key={a.id} className="fu-item">
                    <strong>
                      {label(a.type)}{" "}
                      {a.promised_paise
                        ? money(a.promised_paise) + " · " + a.promised_date
                        : ""}
                    </strong>
                    <small>
                      {new Date(a.created_at).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                      })}{" "}
                      IST
                    </small>
                    {a.note}
                  </div>
                ))}
              </details>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
