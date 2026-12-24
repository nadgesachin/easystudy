const COLUMNS = [['School', 48], ['Code', 16], ['Website', 46], ['Login ID', 34], ['First password', 20]];

export function loginRows(logins, site) {
  return [
    COLUMNS.map(([value]) => ({ value, fontWeight: 'bold' })),
    ...logins.map((l) => [l.school, l.code, site, l.email, l.password].map((value) => ({ value, type: String }))),
  ];
}

export async function saveLogins(logins) {
  // Loaded here because only the main admin ever needs it.
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  await writeExcelFile(loginRows(logins, `${window.location.origin}/staff`), {
    sheet: 'School logins', columns: COLUMNS.map(([, width]) => ({ width })), stickyRowsCount: 1,
  }).toFile('easyStudy-school-logins.xlsx');
}
