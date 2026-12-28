import { useState } from "react";
import * as XLSX from "./vendor/sheetjs/xlsx.mjs";
import { FileSpreadsheet, Download } from "lucide-react";
import type { Props } from "./workspace";
import "./imports.css";

type Row = Record<string, string>;
type FileData = {
  headers: string[];
  rows: { row: number; cells: string[]; display: string[] }[];
};
type Result = {
  accepted: number;
  rejected: number;
  errors: { row: number; reason: string }[];
  missing?: number;
  reconciled?: boolean;
  duplicate?: boolean;
  needsCorrection?: boolean;
};
const fields: Row = {
  name: "Customer name",
  number: "Invoice number",
  date: "Invoice date",
  pending: "Pending amount",
  due: "Due date",
  original: "Original amount",
  mobile: "Mobile",
  language: "Language",
};
const synonyms: Row = {
  name: "party|party name|customer|name",
  number: "bill no|invoice no|bill number|invoice",
  date: "bill date|date",
  pending: "balance|outstanding|pending",
  due: "due",
  original: "amount|original",
  mobile: "phone|mobile number",
  language: "lang",
};
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(
    new Date(),
  );

export async function readReport(file: File): Promise<FileData> {
  if (
    !/\.(xlsx?|csv)$/i.test(file.name) ||
    file.size > 5 * 1024 * 1024 ||
    file.size === 0
  )
    throw Error("Select a non-empty XLSX, XLS or CSV file up to 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const signature = bytes[0] * 256 + bytes[1];
  const csv = /\.csv$/i.test(file.name);
  if (
    csv
      ? bytes.slice(0, 1000).includes(0)
      : /\.xlsx$/i.test(file.name)
        ? signature !== 0x504b
        : signature !== 0xd0cf && signature !== 0x0908
  )
    throw Error(
      "File content does not match the extension. Export the report again.",
    );
  let book: XLSX.WorkBook;
  try {
    book = XLSX.read(bytes, {
      type: "array",
      raw: true,
      cellFormula: true,
      sheets: 0,
      codepage: csv ? 65001 : undefined,
    });
  } catch {
    throw Error("Unable to read this file. Try exporting it again.");
  }
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet?.["!ref"]) throw Error("No data on the first sheet.");
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  if (range.e.r > 25000 || range.e.c > 200)
    throw Error(
      "Use at most 25,000 rows and 201 columns. Split larger files into partial reports.",
    );
  const width = range.e.c - range.s.c + 1;
  const cells = (r: number) =>
    Array.from(
      { length: width },
      (_, c) =>
        sheet[XLSX.utils.encode_cell({ r, c: c + range.s.c })] as
          XLSX.CellObject | undefined,
    );
  const headers = cells(range.s.r).map(
    (v, i) => String(v?.v ?? "").trim() || "Column " + (i + 1),
  );
  if (new Set(headers.map((v) => v.toLowerCase())).size !== headers.length)
    throw Error("Duplicate headers found. Give every column a different name.");
  const rows: FileData["rows"] = [];
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    const row = cells(r);
    if (row.some((v) => v?.f !== undefined))
      throw Error("Formulas found. Export values only before importing.");
    const raw = row.map((v) => String(v?.v ?? ""));
    if (raw.some((v) => v.trim()))
      rows.push({
        row: r + 1,
        cells: raw,
        display: row.map((v, i) => v?.w ?? raw[i]),
      });
  }
  if (!rows.length) throw Error("Include a header and at least one data row.");
  return { headers, rows };
}

function download(file: FileData, errors: Result["errors"]) {
  const records = new Map(file.rows.map((r) => [r.row, r]));
  const sheet = XLSX.utils.aoa_to_sheet([
    ["Row", ...file.headers, "Rejection reason"],
    ...errors.map((e) => [
      e.row,
      ...(records.get(e.row)?.display ?? []),
      e.reason,
    ]),
  ]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Rejected");
  XLSX.writeFile(book, "Nova_rejected.xlsx");
}

export function ImportForm({
  data,
  call,
  refresh,
  contacts = false,
}: Props & { contacts?: boolean }) {
  const [file, setFile] = useState<FileData>(),
    [mapping, map] = useState<Row>({}),
    [date, setDate] = useState(today);
  const [full, setFull] = useState(false),
    [correct, correcting] = useState(false);
  const [result, setResult] = useState<Result>(),
    [done, setDone] = useState(false);
  const [error, fail] = useState(""),
    [busy, loading] = useState(""),
    [page, setPage] = useState(0),
    [rejects, filter] = useState(false);
  const keys = contacts
    ? ["name", "mobile", "language"]
    : Object.keys(fields).filter((k) => k !== "language");
  const required = contacts ? ["name"] : ["name", "number", "date", "pending"];
  const invalidate = () => {
    setResult(undefined);
    correcting(false);
    fail("");
    setPage(0);
    filter(false);
  };
  const history = [...data.imports].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  async function choose(f: File) {
    setFile(undefined);
    invalidate();
    setDone(false);
    setFull(false);
    loading("Reading the first sheet…");
    try {
      const report = await readReport(f),
        m: Row = {};
      for (const k of keys) {
        const remembered = contacts
          ? undefined
          : history.find((i) => report.headers.includes(i.column_map?.[k]))
              ?.column_map[k];
        m[k] =
          remembered ??
          report.headers.find((h) =>
            [fields[k].toLowerCase(), ...synonyms[k].split("|")].includes(
              h.toLowerCase().replaceAll("_", " "),
            ),
          ) ??
          "";
      }
      setFile(report);
      map(m);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      loading("");
    }
  }
  const rows =
    file?.rows.map((r) => {
      const record: Row = {};
      for (const k of keys) {
        const i = file.headers.indexOf(mapping[k]);
        if (i === -1) continue;
        record[k] = (k === "number" ? r.display : r.cells)[i].trim();
        if (k === "language")
          record[k] =
            ({ english: "en", marathi: "mr", hindi: "hi" } as Row)[
              record[k].toLowerCase()
            ] ?? record[k].toLowerCase();
      }
      return { ...record, row: r.row } as Row & { row: number };
    }) ?? [];
  async function validate(preview: boolean) {
    if (!file || busy || done) return;
    fail("");
    const assigned = Object.values(mapping).filter(Boolean);
    if (required.some((k) => !mapping[k]))
      return fail("Match all required columns.");
    if (assigned.length !== new Set(assigned).size)
      return fail("Choose a different column for each field.");
    if (!contacts && !date) return fail("Select the report date.");
    loading(preview ? "Checking every row…" : "Saving accepted rows…");
    try {
      const response = contacts
        ? await call("nova_contact", { action: "bulk", rows, preview })
        : await call("nova_import", {
            reportDate: date,
            full,
            correction: correct,
            mapping,
            preview,
            rows,
          });
      if (response.error) throw Error(response.error);
      if (response.needsCorrection) {
        setResult(undefined);
        correcting(true);
        return;
      }
      setResult({ ...response, errors: response.errors ?? [] });
      setPage(0);
      filter(!!response.rejected);
      if (!preview || response.duplicate) {
        setDone(true);
        if (!preview) await refresh();
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      loading("");
    }
  }
  const reasons = new Map(result?.errors.map((e) => [e.row, e.reason]));
  const visible = result
    ? rows.filter((r) => reasons.has(r.row) === rejects)
    : rows;
  return (
    <div className="nu-load">
      <label className="nu-file">
        <FileSpreadsheet />
        {contacts ? "Choose a contacts file" : "Choose a report"}
        <input
          disabled={!!busy}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            if (f) void choose(f);
            e.currentTarget.value = "";
          }}
        />
      </label>
      <p>
        Excel or CSV · 5 MB maximum. Only mapped rows leave your device. Use
        invented data.
      </p>
      {!contacts && data.demo && !file && (
        <button
          type="button"
          disabled={!!busy}
          onClick={async () => {
            try {
              const embedded = (window as Window & { sample?: string }).sample;
              const bytes = embedded
                ? Uint8Array.from(atob(embedded), (c) => c.charCodeAt(0))
                : await (await fetch("/Nova_Demo.xlsx")).arrayBuffer();
              await choose(new File([bytes], "Nova_Demo.xlsx"));
            } catch {
              fail("Choose the supplied sample workbook from your device.");
            }
          }}
        >
          Load sample · 2,000 rows
        </button>
      )}
      {file && (
        <>
          {!done && (
            <fieldset disabled={!!busy}>
              <legend>Match columns · {rows.length} rows</legend>
              <div className="nu-grid">
                {keys.map((k) => (
                  <label key={k}>
                    {fields[k]}
                    {required.includes(k) ? " *" : ""}
                    <select
                      value={mapping[k]}
                      onChange={(e) => {
                        invalidate();
                        map({ ...mapping, [k]: e.target.value });
                      }}
                    >
                      <option value="">Skip column</option>
                      {file.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              {!contacts && (
                <>
                  <label>
                    Report date
                    <input
                      type="date"
                      value={date}
                      onChange={(e) => {
                        invalidate();
                        setDate(e.target.value);
                      }}
                    />
                  </label>
                  <label className="nu-check">
                    <input
                      type="checkbox"
                      checked={full}
                      onChange={(e) => {
                        invalidate();
                        setFull(e.target.checked);
                      }}
                    />
                    This is the full unpaid list.
                  </label>
                  <p>
                    {full
                      ? "Missing bills may move to To verify. No payment will be assumed."
                      : "Partial report. Missing bills stay unchanged."}
                  </p>
                </>
              )}
            </fieldset>
          )}
          {correct && !result && (
            <p role="alert">
              A different report already exists for this date. Confirm that this
              file corrects the previous report.
            </p>
          )}
          {result && (
            <>
              <p role="status">
                {result.duplicate
                  ? "Already imported. No changes made."
                  : done
                    ? "Import complete."
                    : "Preview only."}{" "}
                {result.accepted} accepted · {result.rejected} rejected
                {full &&
                  (result.reconciled
                    ? " · " + result.missing + " missing bills"
                    : " · Missing-bill check skipped")}
              </p>
              <div className="nu-buttons">
                <button
                  aria-pressed={!rejects}
                  onClick={() => {
                    filter(false);
                    setPage(0);
                  }}
                >
                  Accepted ({result.accepted})
                </button>
                <button
                  aria-pressed={rejects}
                  onClick={() => {
                    filter(true);
                    setPage(0);
                  }}
                >
                  Rejected ({result.rejected})
                </button>
                {!!result.errors.length && (
                  <button onClick={() => download(file, result.errors)}>
                    <Download size={17} />
                    Download rejected rows
                  </button>
                )}
              </div>
            </>
          )}
          <div className="nu-scroll">
            <table>
              <thead>
                <tr>
                  <th>Row</th>
                  {rejects && <th>Reason</th>}
                  {keys
                    .filter((k) => mapping[k])
                    .map((k) => (
                      <th key={k}>{fields[k]}</th>
                    ))}
                </tr>
              </thead>
              <tbody>
                {visible.slice(page * 10, page * 10 + 10).map((r) => (
                  <tr key={r.row}>
                    <td>{r.row}</td>
                    {rejects && <td>{reasons.get(r.row)}</td>}
                    {keys
                      .filter((k) => mapping[k])
                      .map((k) => (
                        <td key={k}>{r[k]}</td>
                      ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visible.length > 10 && (
            <div className="nu-buttons">
              <button disabled={!page} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              {page + 1} / {Math.ceil(visible.length / 10)}
              <button
                disabled={page * 10 + 10 >= visible.length}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          )}
          {!done && (
            <button
              className="primary"
              disabled={!!busy || result?.accepted === 0}
              onClick={() => validate(!result)}
            >
              {result
                ? "Confirm import"
                : correct
                  ? "Preview as correction"
                  : "Validate and preview"}
            </button>
          )}
        </>
      )}
      {busy && <p role="status">{busy}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export default function Imports(props: Props) {
  const { data } = props;
  const history = [...data.imports].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
  return (
    <section className="nu-section">
      <h2>Import unpaid bills</h2>
      <ImportForm {...props} />
      <h3>Import history</h3>
      {!history.length && <p>No reports imported yet.</p>}
      {history.map((i) => (
        <details key={i.id}>
          <summary>
            {i.report_date} · {i.is_full_report ? "Full" : "Partial"} ·{" "}
            {i.rows_ok} accepted · {i.rows_rejected} rejected
          </summary>
          <p>
            Imported{" "}
            {new Date(i.created_at).toLocaleString("en-IN", {
              timeZone: "Asia/Kolkata",
            })}{" "}
            IST
          </p>
          {i.errors?.map((e: any) => (
            <p key={e.row}>
              Row {e.row} · {e.reason}
            </p>
          ))}
        </details>
      ))}
    </section>
  );
}
