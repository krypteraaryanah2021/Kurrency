/**
 * Kurrency (Kakshagram Ecosystem) — Google Sheets + Google Drive Sync Backend
 * Deploy as Web App: Execute as "Me", Who has access "Anyone".
 * Paste the resulting /exec URL inside Kurrency -> Settings -> Webhook URL.
 */

const DRIVE_FOLDER_NAME = 'Kurrency_Receipts_Vault';

function doPost(e) {
  try {
    const payload = JSON.parse(e.postData.contents || '{}');
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    if (payload.transactions) {
      writeSheet_(ss, 'Transactions', [
        'id', 'date', 'merchant', 'amount', 'bank', 'utr', 'type',
        'category', 'hotspot', 'spaceId', 'paidBy', 'status', 'vaultTag', 'notes'
      ], payload.transactions);
    }

    if (payload.ious) {
      writeSheet_(ss, 'IOUs', [
        'id', 'from', 'to', 'amount', 'reason', 'txId', 'status', 'createdAt', 'lastNudge'
      ], payload.ious);
    }

    if (payload.spaces) {
      writeSheet_(ss, 'Spaces', ['id', 'name', 'emoji', 'coAdmin', 'monthlyCap'], payload.spaces);
    }

    if (payload.koshaSplit) {
      const splitRows = (payload.koshaSplit.buckets || []).map((b) => ({
        key: b.key,
        label: b.label,
        group: b.group,
        pct: b.pct,
        monthlyAmount: Math.round((payload.koshaSplit.monthlyIncome * b.pct) / 100)
      }));
      writeSheet_(ss, 'KoshaSplit', ['key', 'label', 'group', 'pct', 'monthlyAmount'], splitRows);
    }

    if (payload.auditLog) {
      writeSheet_(ss, 'AuditLog', ['ts', 'actor', 'role', 'action', 'detail'], payload.auditLog);
    }

    // Upload base64 receipt thumbnails to Google Drive if included
    let uploadedFiles = 0;
    if (payload.receiptFiles && payload.receiptFiles.length > 0) {
      const folder = getOrCreateFolder_(DRIVE_FOLDER_NAME);
      payload.receiptFiles.forEach((f) => {
        if (!f.dataUrl || !f.dataUrl.includes(',')) return;
        const parts = f.dataUrl.split(',');
        const mimeMatch = parts[0].match(/data:(.*?);base64/);
        const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        const blob = Utilities.newBlob(Utilities.base64Decode(parts[1]), mime, f.filename);
        folder.createFile(blob);
        uploadedFiles++;
      });
    }

    return ContentService.createTextOutput(JSON.stringify({
      ok: true,
      syncedAt: new Date().toISOString(),
      txCount: (payload.transactions || []).length,
      iouCount: (payload.ious || []).length,
      uploadedFiles: uploadedFiles
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({
      ok: false,
      error: String(err)
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    service: 'Kurrency Kakshagram Sync Webhook',
    status: 'ready'
  })).setMimeType(ContentService.MimeType.JSON);
}

function writeSheet_(ss, name, headers, rows) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) sheet = ss.insertSheet(name);
  sheet.clearContents();
  sheet.appendRow(headers);
  if (rows && rows.length > 0) {
    const values = rows.map((row) => headers.map((h) => {
      const v = row[h];
      return (v === undefined || v === null) ? '' : (typeof v === 'object' ? JSON.stringify(v) : v);
    }));
    sheet.getRange(2, 1, values.length, headers.length).setValues(values);
  }
}

function getOrCreateFolder_(name) {
  const it = DriveApp.getFoldersByName(name);
  return it.hasNext() ? it.next() : DriveApp.createFolder(name);
}
