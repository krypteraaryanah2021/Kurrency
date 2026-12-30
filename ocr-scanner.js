/* =====================================================================
   KURRENCY — Dedicated Real Client-Side Receipt OCR Scanner
   Uses Tesseract.js v5 + high-contrast grayscale canvas pre-processing.
   Accepts BOTH live <video> frames and File / Blob / Gallery uploads.
   Exposes window.KurrencyOCR = {
     scanFile, scanVideoFrame, preprocessToGrayscale, parseReceiptText
   }
   ===================================================================== */

(function (global) {
  'use strict';

  const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  const CONTRAST_FACTOR = 1.45;
  let loadPromise = null;

  function ensureTesseract() {
    if (global.Tesseract && typeof global.Tesseract.recognize === 'function') {
      return Promise.resolve(global.Tesseract);
    }
    if (loadPromise) return loadPromise;

    loadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = TESSERACT_CDN;
      script.async = true;
      script.onload = () => {
        if (global.Tesseract && typeof global.Tesseract.recognize === 'function') {
          resolve(global.Tesseract);
        } else {
          loadPromise = null;
          reject(new Error('Tesseract.js loaded but recognize() is unavailable.'));
        }
      };
      script.onerror = () => {
        loadPromise = null;
        reject(new Error('Failed to load Tesseract.js v5 from CDN. Check internet connection.'));
      };
      document.head.appendChild(script);
    });

    return loadPromise;
  }

  function dataUrlToBlob(dataUrl) {
    const parts = String(dataUrl).split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Could not read the selected image file.'));
      reader.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not decode receipt image. Try a JPG or PNG photo.'));
      img.src = src;
    });
  }

  /* High-contrast grayscale preprocessing:
     gray = 0.299*r + 0.587*g + 0.114*b
     output = clamp((gray - 128) * 1.45 + 128, 0, 255) */
  async function preprocessToGrayscale(dataUrl) {
    const img = await loadImage(dataUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('Receipt image has invalid dimensions (0x0).');
    }

    let targetW = srcW;
    if (srcW > 1600) targetW = 1600;
    else if (srcW < 900) targetW = Math.min(1200, Math.round(srcW * 2));
    const targetH = Math.round(srcH * (targetW / srcW));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const imageData = ctx.getImageData(0, 0, targetW, targetH);
    const d = imageData.data;

    for (let i = 0; i < d.length; i += 4) {
      const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const contrasted = Math.max(0, Math.min(255, Math.round((gray - 128) * CONTRAST_FACTOR + 128)));
      d[i] = contrasted;
      d[i + 1] = contrasted;
      d[i + 2] = contrasted;
      d[i + 3] = 255;
    }

    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL('image/png');
  }

  /* Extract real structured fields from raw Tesseract text */
  function parseReceiptText(text) {
    const raw = String(text || '').replace(/\r/g, '');
    const lines = raw
      .split('\n')
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter(Boolean);

    const parsed = {
      title: '',
      amount: '',
      expense_date: '',
      payment_mode: '',
      notes: ''
    };
    const foundFields = [];

    // 1. Title / Merchant: first clean non-numeric header line
    // Skip generic boilerplate lines containing tax, invoice, receipt, gst, bill, etc.
    const skipHeader = /\b(tax|invoice|receipt|gst|gstin|bill|cash\s*memo|original|duplicate|triplicate|welcome|thank\s*you|fssai|cin|pan\s*no|phone|tel|mob|email|www\.|http|date|time|table|token|order\s*no|sr\.?\s*no)\b/i;
    for (const line of lines) {
      if (line.length < 3 || line.length > 56) continue;
      if (skipHeader.test(line)) continue;
      if (/^[\d\s\-/:.,*#=+|₹$]+$/.test(line)) continue;
      if (/\b\d{2}[-/.]\d{2}[-/.]\d{2,4}\b/.test(line)) continue;
      const letters = (line.match(/[A-Za-z]/g) || []).length;
      if (letters >= 3) {
        parsed.title = line.replace(/^[^A-Za-z]+/, '').slice(0, 50).trim();
        if (parsed.title) foundFields.push('Title');
        break;
      }
    }

    // 2. Amount (₹): largest currency amount on keyword lines (fallback to largest reasonable number)
    const extractAmounts = (str) => {
      // Fix occasional OCR space before 2 decimal digits ("145 00" -> wait, only safe for explicit decimal or comma)
      const matches = [...String(str).matchAll(/(?:₹|rs\.?|inr)?\s*([0-9]{1,3}(?:,[0-9]{2,3})+(?:\.[0-9]{1,2})?|[0-9]{1,6}(?:\.[0-9]{1,2})?)/gi)];
      return matches
        .map((m) => parseFloat(m[1].replace(/,/g, '')))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 500000);
    };

    const totalKeywords = /(grand\s*total|net\s*amount|net\s*payable|amount\s*payable|total\s*payable|total\s*amount|amount\s*paid|final\s*total|\bpayable\b|\btotal\b|\bamt\b|\bamount\b|\brs\.?\b|\binr\b|₹)/i;
    const excludeLines = /(sub\s*total|subtotal|cgst|sgst|igst|discount|saved|change|tender|qty|quantity|gstin|phone|mobile|tel|pin|code|invoice\s*no|bill\s*no|order\s*no|ref\s*no|utr)/i;

    const keywordCandidates = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!totalKeywords.test(line)) continue;
      if (excludeLines.test(line) && !/(grand\s*total|net\s*amount|net\s*payable)/i.test(line)) continue;
      let nums = extractAmounts(line);
      if (!nums.length && lines[i + 1]) nums = extractAmounts(lines[i + 1]);
      // Filter out obvious years (2020..2035) if decimals aren't present on standalone lines
      nums = nums.filter((n) => !(Number.isInteger(n) && n >= 2020 && n <= 2035 && !/(total|net|payable|₹|rs\.?|inr)/i.test(line)));
      if (nums.length) keywordCandidates.push(...nums);
    }

    if (keywordCandidates.length) {
      parsed.amount = String(Math.max(...keywordCandidates));
      foundFields.push(`₹${parsed.amount}`);
    } else {
      // Fallback: largest reasonable number on the receipt (prefer decimals, ignore years/IDs/phones)
      const allDecimal = [...raw.matchAll(/\b([0-9]{1,3}(?:,[0-9]{2,3})*\.[0-9]{2}|[0-9]{1,6}\.[0-9]{2})\b/g)]
        .map((m) => parseFloat(m[1].replace(/,/g, '')))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 500000);
      if (allDecimal.length) {
        parsed.amount = String(Math.max(...allDecimal));
        foundFields.push(`₹${parsed.amount}`);
      } else {
        const allInts = [...raw.matchAll(/(?:^|\s)([0-9]{1,5})(?=\s|$)/g)]
          .map((m) => parseFloat(m[1]))
          .filter((n) => Number.isFinite(n) && n >= 10 && n <= 250000 && !(n >= 2020 && n <= 2035));
        if (allInts.length) {
          parsed.amount = String(Math.max(...allInts));
          foundFields.push(`₹${parsed.amount}`);
        }
      }
    }

    // 3. Date: YYYY-MM-DD, DD/MM/YYYY, DD-MM-YYYY, DD.MM.YY, or "30 Dec 2026"
    const MONTHS = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
    const mkIso = (y, m, d) => {
      const yr = Number(y), mo = Number(m), da = Number(d);
      if (yr < 2020 || yr > 2099 || mo < 1 || mo > 12 || da < 1 || da > 31) return '';
      return `${String(yr).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
    };

    const iso = raw.match(/\b(20\d{2})[-/.](0?[1-9]|1[0-2])[-/.](0?[1-9]|[12]\d|3[01])\b/);
    const dmy4 = raw.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](20\d{2})\b/);
    const dmy2 = raw.match(/\b(0?[1-9]|[12]\d|3[01])[-/.](0?[1-9]|1[0-2])[-/.](\d{2})\b/);
    const mdyText = raw.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-,.]*(0?[1-9]|[12]\d|3[01])[\s\-,.]*(20\d{2}|\d{2})\b/i);
    const dmyText = raw.match(/\b(0?[1-9]|[12]\d|3[01])[\s\-,.]*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[\s\-,.]*(20\d{2}|\d{2})\b/i);

    if (iso) parsed.expense_date = mkIso(iso[1], iso[2], iso[3]);
    else if (dmy4) parsed.expense_date = mkIso(dmy4[3], dmy4[2], dmy4[1]);
    else if (dmy2) parsed.expense_date = mkIso('20' + dmy2[3], dmy2[2], dmy2[1]);
    else if (dmyText) {
      const yr = dmyText[3].length === 2 ? '20' + dmyText[3] : dmyText[3];
      parsed.expense_date = mkIso(yr, MONTHS[dmyText[2].toLowerCase().slice(0, 3)], dmyText[1]);
    } else if (mdyText) {
      const yr = mdyText[3].length === 2 ? '20' + mdyText[3] : mdyText[3];
      parsed.expense_date = mkIso(yr, MONTHS[mdyText[1].toLowerCase().slice(0, 3)], mdyText[2]);
    }
    if (parsed.expense_date) foundFields.push('Date');

    // 4. Payment Mode heuristic
    if (/\b(upi|gpay|google\s*pay|phonepe|paytm|bhim|utr)\b/i.test(raw)) parsed.payment_mode = 'UPI';
    else if (/\b(credit\s*card|visa|mastercard|amex|rupay\s*credit)\b/i.test(raw)) parsed.payment_mode = 'Credit Card';
    else if (/\b(debit\s*card|atm\s*card)\b/i.test(raw)) parsed.payment_mode = 'Debit Card';
    else if (/\b(neft|imps|rtgs|net\s*bank|bank\s*transfer)\b/i.test(raw)) parsed.payment_mode = 'Bank Transfer';
    else if (/\bcash\b/i.test(raw)) parsed.payment_mode = 'Cash';
    if (parsed.payment_mode) foundFields.push(parsed.payment_mode);

    // 5. Notes / Description: short clean summary of extracted receipt lines + ref/UTR
    const refMatch = raw.match(/(?:utr|upi\s*ref|ref(?:\s*no\.?)?|rrn|inv(?:oice)?\s*(?:no\.?|#))[:\s#\-]*([A-Z0-9\-\/]{4,22})/i);
    const preview = lines
      .filter((l) => l !== parsed.title && l.length >= 4 && !/^[=\-*_~]+$/.test(l))
      .slice(0, 5)
      .join(' | ');
    const noteParts = [];
    if (refMatch) noteParts.push(`Ref: ${refMatch[1]}`);
    if (preview) noteParts.push(preview.slice(0, 200));
    if (noteParts.length) {
      parsed.notes = noteParts.join(' — ');
      foundFields.push('Notes');
    }

    return { parsed, foundFields };
  }

  async function runOcrOnDataUrl(file, originalDataUrl, onProgress) {
    const emit = (label, pct) => {
      if (typeof onProgress === 'function') onProgress(label, pct);
    };

    emit('Preparing image...', 10);
    const processedDataUrl = await preprocessToGrayscale(originalDataUrl);

    emit('Loading OCR engine...', 22);
    const Tesseract = await ensureTesseract();

    emit('Scanning receipt... 0%', 30);
    const result = await Tesseract.recognize(processedDataUrl, 'eng', {
      logger: (m) => {
        if (!m || !m.status) return;
        if (m.status === 'loading tesseract core') {
          emit('Loading OCR core...', 25);
        } else if (m.status === 'loading language traineddata') {
          const pct = Math.round((m.progress || 0) * 100);
          emit(`Loading language model... ${pct}%`, 26 + (m.progress || 0) * 14);
        } else if (m.status === 'initializing api') {
          emit('Initializing scanner...', 42);
        } else if (m.status === 'recognizing text') {
          const pct = Math.round((m.progress || 0) * 100);
          emit(`Scanning receipt... ${pct}%`, 45 + (m.progress || 0) * 53);
        }
      }
    });

    const rawText = result && result.data ? String(result.data.text || '').trim() : '';
    if (!rawText) {
      throw new Error('No readable text found in this receipt photo. Ensure bright lighting and sharp focus.');
    }

    const { parsed, foundFields } = parseReceiptText(rawText);
    emit('Done!', 100);

    return {
      file,
      dataUrl: originalDataUrl,
      processedDataUrl,
      rawText,
      parsed,
      foundFields
    };
  }

  async function scanFile(file, onProgress) {
    if (!file) throw new Error('No image file selected.');
    const dataUrl = await fileToDataUrl(file);
    return runOcrOnDataUrl(file, dataUrl, onProgress);
  }

  async function scanVideoFrame(videoEl, onProgress) {
    if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
      throw new Error('Camera video frame is not ready yet. Wait a moment and tap the shutter again.');
    }
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1600 / videoEl.videoWidth);
    canvas.width = Math.round(videoEl.videoWidth * scale);
    canvas.height = Math.round(videoEl.videoHeight * scale);
    canvas.getContext('2d').drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);

    const blob = await new Promise((resolve) => {
      if (!canvas.toBlob) return resolve(dataUrlToBlob(dataUrl));
      canvas.toBlob((b) => resolve(b || dataUrlToBlob(dataUrl)), 'image/jpeg', 0.9);
    });
    const file = new File([blob], `receipt-${Date.now()}.jpg`, { type: 'image/jpeg' });
    return runOcrOnDataUrl(file, dataUrl, onProgress);
  }

  global.KurrencyOCR = {
    scanFile,
    scanVideoFrame,
    preprocessToGrayscale,
    parseReceiptText,
    dataUrlToBlob
  };
})(window);
