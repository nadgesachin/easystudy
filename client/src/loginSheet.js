const COLUMNS = [['School', 48], ['Code', 16], ['Name', 26], ['Website', 46], ['Login ID', 38], ['First password', 20]];

export function loginRows(logins, site) {
  return [
    COLUMNS.map(([value]) => ({ value, fontWeight: 'bold' })),
    ...logins.map((l) => [l.school, l.code, l.name ?? 'School admin', site, l.email, l.password].map((value) => ({ value, type: String }))),
  ];
}

export async function saveLogins(logins, { file = 'easyStudy-school-logins.xlsx', page = '/admin' } = {}) {
  // Loaded here because only the main admin ever needs it.
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  await writeExcelFile(loginRows(logins, `${window.location.origin}${page}`), {
    sheet: 'Logins', columns: COLUMNS.map(([, width]) => ({ width })), stickyRowsCount: 1,
  }).toFile(file);
}
