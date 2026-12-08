import ExcelJS from "exceljs";

type Cell = string | number | null | undefined;

const MIN_COLUMN_WIDTH = 10;
const MAX_COLUMN_WIDTH = 50;

// exceljs stores strings as plain text, never formulas, so LINE names starting with "=" are safe
export async function xlsxResponse(filename: string, header: string[], rows: Cell[][]) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Sheet1", { views: [{ state: "frozen", ySplit: 1 }] });
  sheet.addRow(header).font = { bold: true };
  sheet.addRows(rows.map((row) => row.map((cell) => cell ?? "")));
  sheet.columns.forEach((column, i) => {
    const longest = Math.max(...[header, ...rows].map((row) => String(row[i] ?? "").length));
    column.width = Math.min(Math.max(longest + 2, MIN_COLUMN_WIDTH), MAX_COLUMN_WIDTH);
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;

const ADMIN_CHECK_FAILURES = {
  unauthenticated: { status: HTTP_UNAUTHORIZED, body: "Unauthorized" },
  forbidden: { status: HTTP_FORBIDDEN, body: "Forbidden" },
} as const;

export function adminCheckFailure(reason: keyof typeof ADMIN_CHECK_FAILURES) {
  const { status, body } = ADMIN_CHECK_FAILURES[reason];
  return new Response(body, { status });
}
