import { queryOne } from '@/lib/db';
import { adminGuard, handle, HttpError, json } from '@/lib/server/api';
import { can, logActivity } from '@/lib/server/auth';
import { parseId } from '@/lib/server/admin-resource';
import { importSheet } from '@/lib/server/availability';
import { parseCsv, readAllTabs, sheetTitles, spreadsheetIdFrom, SheetsError } from '@/lib/server/google-sheets';
import { readXlsx } from '@/lib/xlsx-read';

/**
 * One-step import of a property's availability: a Google Sheet link (form field "link") or an uploaded
 * .xlsx / .csv file (form field "file"). Layout and rooms are found automatically.
 */
export function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await adminGuard(req, (r) => can.editBookings(r) || can.manageContent(r));
    const pid = parseId((await params).id);
    if (!(await queryOne('SELECT id FROM properties WHERE id = ?', [pid]))) throw new HttpError(404, 'Property not found');
    const form = await req.formData().catch(() => null);
    if (!form) throw new HttpError(422, 'Paste a Google Sheet link or choose an Excel file.');
    const file = form.get('file');
    const link = String(form.get('link') || '').trim();
    try {
      if (file instanceof File && file.size > 0) {
        if (file.size > 15 * 1048576) throw new HttpError(413, 'The file is larger than 15 MB.');
        const name = file.name.replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(0, 100) || 'sheet';
        const buf = new Uint8Array(await file.arrayBuffer());
        let tabs;
        if (buf[0] === 0x50 && buf[1] === 0x4b) {
          try { tabs = readXlsx(buf); } catch { throw new HttpError(415, 'This Excel file could not be read. In Google Sheets use File > Download > Microsoft Excel (.xlsx).'); }
        } else if (/\.csv$/i.test(name)) tabs = [{ title: name, values: parseCsv(new TextDecoder().decode(buf)) }];
        else throw new HttpError(415, 'Use an Excel file (.xlsx) or a CSV file. Old .xls files: open and save as .xlsx first.');
        const r = await importSheet(pid, tabs, { file: name });
        await logActivity(user.id, 'update', 'availability_import', `${pid} ${name}`);
        return json(r);
      }
      const sid = spreadsheetIdFrom(link);
      if (!sid) throw new HttpError(422, 'Paste a Google Sheet link (https://docs.google.com/spreadsheets/d/...) or choose an Excel file.');
      const tabs = await readAllTabs(sid);
      // Write-back is switched on only when our service account can open the sheet (shared with it).
      const api = await sheetTitles(sid).then((t) => t.length > 0, () => false);
      const r = await importSheet(pid, tabs, { link, spreadsheetId: sid, api });
      await logActivity(user.id, 'update', 'availability_import', `${pid} ${sid}`);
      return json(r);
    } catch (e) {
      if (e instanceof HttpError || (e as { code?: unknown }).code) throw e; // database errors stay generic
      if (e instanceof SheetsError) throw new HttpError(422, `${e.message} Or download the sheet as Excel (File > Download > Microsoft Excel) and upload it here.`);
      throw new HttpError(422, (e as Error).message || 'Import failed');
    }
  });
}
