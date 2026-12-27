import { useState } from "react";
import { ChevronRight, ChevronLeft } from "lucide-react";
import type { Props } from "./workspace";
import { ImportForm, today } from "./Imports";
import "./imports.css";

const langs: Record<string, string> = {
  en: "English",
  hi: "Hindi",
  mr: "Marathi",
};
const pretty = (n: string) =>
  n ? "+91 " + n.slice(-10, -5) + " " + n.slice(-5) : "No mobile";
const options = Object.entries(langs).map(([k, v]) => (
  <option key={k} value={k}>
    {v}
  </option>
));
const compact = (name: string) =>
  name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
export function similar(a: string, b: string) {
  const x = compact(a),
    y = compact(b);
  if (x === y) return true;
  if (x.length < 3 || y.length < 3) return false;
  if (x.includes(y) || y.includes(x)) return true;
  const pairs = (s: string) =>
    Array.from({ length: s.length - 1 }, (_, i) => s.slice(i, i + 2));
  const set = new Set(pairs(x));
  return (
    (pairs(y).filter((p) => set.has(p)).length * 2) /
      (x.length + y.length - 2) >
    0.78
  );
}
export default function Contacts(props: Props) {
  const { data, call, refresh } = props;
  const [query, search] = useState(""),
    [selected, select] = useState(""),
    [mode, view] = useState("list");
  const [error, fail] = useState(""),
    [notice, notify] = useState(""),
    [busy, wait] = useState(false);
  const [other, choose] = useState(""),
    [mobile, setMobile] = useState("");
  const [decisions, review] = useState<Record<string, string>>({});
  const customers = [...data.customers].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const c = customers.find((i) => i.id === selected);
  const aliases = (id: string) =>
    data.customer_aliases
      .filter((a) => a.customer_id === id)
      .map((a) => a.alias_name);
  const stopped = (n: string) =>
    n && data.stopped_numbers.some((s) => s.mobile === n);
  const consent = (v: any) =>
    data.mobile_consents.find(
      (a) => a.mobile === v.mobile && a.customer_id === v.id,
    );
  const status = (v: any) =>
    stopped(v.mobile) ? "STOP" : consent(v) ? "Consent recorded" : "No consent";
  const candidates = customers.filter((v) => v.id !== selected);
  const matches = c ? candidates.filter((v) => similar(c.name, v.name)) : [];
  const merged = candidates.find((v) => v.id === other);
  const conflicts =
    merged && c
      ? merged.invoices.filter((bill: any) =>
          c.invoices.some(
            (i: any) =>
              i.invoice_date === bill.invoice_date &&
              i.number.toLowerCase() === bill.number.toLowerCase(),
          ),
        )
      : [];
  const bills = customers.flatMap((v) =>
    v.invoices
      .filter((i: any) => i.status === "to_verify")
      .map((i: any) => ({ ...i, customer: v.name })),
  );
  const reviewed = bills.filter((i) => decisions[i.id]);
  const pending = customers.filter((v) => v.pending_mobile);
  const filtered = customers.filter((v) =>
    [v.name, v.mobile, ...aliases(v.id)].some((s) =>
      s?.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  function go(next: string, id = "") {
    select(id);
    view(next);
    fail("");
    notify("");
    choose("");
    setMobile("");
  }
  async function act(
    action: string,
    params: Record<string, any>,
    message: string,
    confirmText?: string,
  ) {
    if (busy || (confirmText && !window.confirm(confirmText))) return;
    wait(true);
    fail("");
    notify("");
    try {
      const r = await call("nova_contact", {
        action,
        ...(selected ? { id: selected } : {}),
        ...params,
      });
      if (r?.error) throw Error([r.error, ...(r.collisions ?? [])].join(" · "));
      if (action === "verify") {
        const submitted = new Set(
          params.decisions.map((i: { id: string }) => i.id),
        );
        review((old) =>
          Object.fromEntries(
            Object.entries(old).filter(([id]) => !submitted.has(id)),
          ),
        );
      }
      if (action === "create") go("list");
      choose("");
      setMobile("");
      await refresh();
      notify(message);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function verify(records: any[]) {
    const choices = records.map((i) => ({
      id: i.id,
      paid: decisions[i.id] === "paid",
    }));
    const paid = choices.filter((i) => i.paid).length;
    void act(
      "verify",
      { decisions: choices },
      "Reviewed decisions saved.",
      "Confirm " +
        paid +
        " paid and keep " +
        (records.length - paid) +
        " open? Check these decisions against your accounts first.",
    );
  }
  return (
    <section className="nu-section">
      {mode !== "list" && (
        <button className="nu-back" onClick={() => go("list")}>
          <ChevronLeft />
          Contacts
        </button>
      )}
      <h2>
        {mode === "list"
          ? "Contacts"
          : mode === "new"
            ? "Add contact"
            : mode === "bulk"
              ? "Import contacts"
              : mode === "verify"
                ? "To verify"
                : c?.name}
      </h2>
      {busy && <p role="status">Saving…</p>}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {mode === "bulk" && <ImportForm {...props} contacts />}
      {mode === "list" && (
        <>
          <div className="nu-buttons">
            <button onClick={() => go("new")}>Add contact</button>
            <button onClick={() => go("bulk")}>Import contacts</button>
            <button onClick={() => go("verify")}>
              To verify ({bills.length})
            </button>
          </div>
          {pending.length > 0 && (
            <details>
              <summary>Mobile changes ({pending.length})</summary>
              {pending.map((p) => (
                <button
                  className="nu-line"
                  key={p.id}
                  onClick={() => go("detail", p.id)}
                >
                  {p.name}
                  <ChevronRight />
                </button>
              ))}
            </details>
          )}
          <input
            type="search"
            aria-label="Search contacts"
            placeholder="Search name, alias or mobile"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          {!filtered.length && <p>No matching contacts.</p>}
          {filtered.map((v) => (
            <button
              key={v.id}
              className="nu-line"
              onClick={() => go("detail", v.id)}
            >
              <span>
                {v.name}
                <small>
                  {pretty(v.mobile)} · {langs[v.language]}
                </small>
              </span>
              <small>{v.pending_mobile ? "Review mobile" : status(v)}</small>
              <ChevronRight />
            </button>
          ))}
        </>
      )}
      {mode === "verify" && (
        <>
          <p>
            A missing bill does not prove payment. Check your accounts before
            choosing a decision.
          </p>
          {!bills.length ? (
            <p>No bills to verify.</p>
          ) : (
            <button
              disabled={!reviewed.length || busy}
              className="primary"
              onClick={() => verify(reviewed)}
            >
              Confirm reviewed decisions ({reviewed.length})
            </button>
          )}
          {bills.map((i) => (
            <div key={i.id} className="nu-bill">
              <strong>
                {i.customer} · {i.number}
              </strong>
              <p>
                {i.invoice_date} · ₹
                {(i.pending_paise / 100).toLocaleString("en-IN", {
                  minimumFractionDigits: 2,
                })}{" "}
                {i.dispute_note && " · " + i.dispute_note}
              </p>
              <div className="nu-buttons">
                <select
                  aria-label={"Decision for " + i.number}
                  value={decisions[i.id] ?? ""}
                  onChange={(e) =>
                    review({ ...decisions, [i.id]: e.target.value })
                  }
                >
                  <option value="">Choose a decision</option>
                  <option value="open">Keep open</option>
                  <option value="paid">Verified paid</option>
                </select>
                <button
                  disabled={!decisions[i.id] || busy}
                  onClick={() => verify([i])}
                >
                  Confirm this bill
                </button>
              </div>
            </div>
          ))}
        </>
      )}
      {mode === "new" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(
              "create",
              Object.fromEntries(new FormData(e.currentTarget)),
              "Contact added.",
            );
          }}
        >
          <label>
            Customer name
            <input name="name" required maxLength={200} />
          </label>
          <label>
            Mobile (optional)
            <input type="tel" name="mobile" />
          </label>
          <label>
            Language<select name="language">{options}</select>
          </label>
          <button className="primary" disabled={busy}>
            Save contact
          </button>
        </form>
      )}
      {mode === "detail" && c && (
        <fieldset disabled={busy}>
          <p>
            {pretty(c.mobile)} · {status(c)}
          </p>
          {aliases(c.id).length > 0 && (
            <p>Also known as {aliases(c.id).join(", ")}</p>
          )}
          {c.pending_mobile && (
            <div className="nu-buttons">
              <span>Suggested mobile {pretty(c.pending_mobile)}</span>
              <button
                onClick={() =>
                  act(
                    "mobile",
                    { mobile: c.pending_mobile },
                    "Mobile updated.",
                    "Approve this number? Consent will not transfer.",
                  )
                }
              >
                Approve change
              </button>
              <button
                onClick={() =>
                  act("rejectMobile", {}, "Existing mobile retained.")
                }
              >
                Keep current number
              </button>
            </div>
          )}
          <label>
            Language
            <select
              value={c.language}
              onChange={(e) =>
                act("language", { language: e.target.value }, "Language saved.")
              }
            >
              {options}
            </select>
          </label>
          <details>
            <summary>Change mobile</summary>
            <label>
              New mobile
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
              />
            </label>
            <button
              className="secondary"
              disabled={!mobile.trim()}
              onClick={() =>
                act(
                  "mobile",
                  { mobile },
                  "Mobile saved.",
                  "Replace the mobile with " +
                    mobile +
                    "? Existing consent will not transfer.",
                )
              }
            >
              Update mobile
            </button>
          </details>
          {c.mobile && !stopped(c.mobile) && (
            <>
              {consent(c) ? (
                <>
                  <p>
                    Recorded {consent(c).consent_date} ·{" "}
                    {consent(c).consent_source}
                  </p>
                  <button
                    className="secondary"
                    onClick={() =>
                      act(
                        "revoke",
                        { mobile: c.mobile },
                        "Consent withdrawn.",
                        "Withdraw recorded consent?",
                      )
                    }
                  >
                    Withdraw consent
                  </button>
                </>
              ) : (
                <details>
                  <summary>Record consent</summary>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void act(
                        "consent",
                        {
                          mobile: c.mobile,
                          ...Object.fromEntries(new FormData(e.currentTarget)),
                        },
                        "Consent recorded.",
                        "Confirm consent was given for " +
                          pretty(c.mobile) +
                          "?",
                      );
                    }}
                  >
                    <label>
                      Consent date
                      <input type="date" required name="date" max={today()} />
                    </label>
                    <label>
                      Consent source
                      <input
                        name="source"
                        required
                        maxLength={100}
                        placeholder="How was consent given?"
                      />
                    </label>
                    <button className="primary">Save consent</button>
                  </form>
                </details>
              )}
              <button
                className="secondary nu-red"
                onClick={() =>
                  act(
                    "stop",
                    { mobile: c.mobile },
                    "STOP recorded permanently.",
                    "Permanently stop reminders to " +
                      pretty(c.mobile) +
                      " for every contact at this organisation? This cannot be undone.",
                  )
                }
              >
                Record permanent STOP
              </button>
            </>
          )}
          {stopped(c.mobile) && (
            <p role="alert">
              Messaging permanently stopped for this number across the
              organisation.
            </p>
          )}
          <details>
            <summary>Merge contacts · {matches.length} similar</summary>
            <p>
              Keep {c.name}. The other name becomes an alias. STOP always
              applies and consent stays with its number.
            </p>
            <label>
              Contact to merge into {c.name}
              <select value={other} onChange={(e) => choose(e.target.value)}>
                <option value="">Select contact</option>
                {matches.length > 0 && (
                  <optgroup label="Similar names">
                    {matches.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Other contacts">
                  {candidates
                    .filter((v) => !matches.includes(v))
                    .map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                </optgroup>
              </select>
            </label>
            {merged && (
              <p>
                {merged.name} · {pretty(merged.mobile)} · {status(merged)}
              </p>
            )}
            {!!conflicts.length && (
              <p role="alert">
                Resolve conflicting invoices first.{" "}
                {conflicts
                  .map((i: any) => i.number + " (" + i.invoice_date + ")")
                  .join(", ")}
              </p>
            )}
            <button
              className="primary"
              disabled={!merged || !!conflicts.length}
              onClick={() =>
                act(
                  "merge",
                  { other, approved: true },
                  "Contacts merged.",
                  "Merge " +
                    merged.name +
                    " into " +
                    c.name +
                    " and move the invoice history?",
                )
              }
            >
              Approve merge
            </button>
          </details>
        </fieldset>
      )}
    </section>
  );
}
