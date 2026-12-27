// Repeatable review fixture. The phone numbers are synthetic identifiers. Never contact them.
import * as XLSX from "xlsx";
import { writeFileSync, mkdirSync } from "node:fs";
const rows = [
  [
    "Customer name",
    "Invoice number",
    "Invoice date",
    "Pending amount",
    "Due date",
    "Original amount",
    "Mobile",
  ],
];
for (let n = 0; n < 2000; n++) {
  const customer = (n % 200) + 1;
  const tag = String(customer).padStart(3, "0");
  const name =
    customer === 1
      ? "Demo Lotus Supply"
      : customer === 2
        ? "Demo Lotus Supplies"
        : "Demo " +
          ["Orbit", "Bluebird", "Lotus", "Iris", "Maple"][n % 5] +
          " Traders " +
          tag;
  const mobile =
    customer % 8 === 0 ? "" : "0000000" + (customer === 2 ? "001" : tag);
  const date = ["15-08-2026", "12/09/2026", "06-Oct-26", 46320, "10-12-2026"][
    Math.floor(n / 200) % 5
  ];
  const total = 1500 + n * 7;
  const pending =
    n % 37 === 0
      ? -150
      : n % 4 === 0
        ? total / 2
        : n % 11 === 0
          ? "₹" + total.toLocaleString("en-IN")
          : total;
  const record = [
    name,
    String(n + 1).padStart(6, "0"),
    date,
    pending,
    "",
    total,
    mobile,
  ];
  if (n === 680) record[2] = "31-02-2026";
  if (n === 911) record[3] = "unknown";
  if (n === 1333) record[6] = "1234";
  if (n === 1888) record[1] = "";
  if (n === 1999) record.splice(0, record.length, ...rows[1901]);
  rows.push(record);
}
const sheet = XLSX.utils.aoa_to_sheet(rows);
sheet["!cols"] = [30, 20, 18, 18, 18, 18, 18].map((wch) => ({ wch }));
const book = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(book, sheet, "Unpaid");
mkdirSync("samples", { recursive: true });
writeFileSync(
  "samples/Nova_Demo.xlsx",
  XLSX.write(book, { type: "buffer", bookType: "xlsx", compression: true }),
);

import { copyFileSync } from "node:fs";
copyFileSync("samples/Nova_Demo.xlsx", "frontend/public/Nova_Demo.xlsx");
