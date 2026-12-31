import html2canvas from 'html2canvas';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Business, DispatchChallan, FullBackupSnapshot, Product, StockMovement, Supplier } from '../types';
import { formatDate, formatNumber, formatPKR } from './formatters';

export async function exportElementAsWhatsAppPNG(element: HTMLElement, filename: string): Promise<void> {
  const canvas = await html2canvas(element, {
    scale: 2.5,
    backgroundColor: '#FFFFFF',
    useCORS: true,
    logging: false,
    width: element.offsetWidth,
    windowWidth: element.offsetWidth,
  });

  const dataUrl = canvas.toDataURL('image/png', 1.0);
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportChallanA4PDF(business: Business, challan: DispatchChallan): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(15, 118, 110); // Studio Emerald
  doc.rect(0, 0, pageWidth, 28, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(business.name, 14, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`${business.address || business.city || ''}  |  ${business.phone}`, 14, 19);
  doc.text('Powered by StyleInn Stock (styleinn.co.uk)', 14, 24);

  // Document title on right
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  const docTitle =
    challan.movementType === 'in'
      ? 'PURCHASE RECEIPT'
      : challan.movementType === 'out'
      ? 'DELIVERY CHALLAN'
      : 'STOCK ADJUSTMENT';
  doc.text(docTitle, pageWidth - 14, 13, { align: 'right' });
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Ref: ${challan.referenceNo}`, pageWidth - 14, 20, { align: 'right' });

  // Meta info boxes
  doc.setTextColor(20, 22, 25);
  doc.setFillColor(250, 248, 245);
  doc.roundedRect(14, 34, pageWidth - 28, 22, 2, 2, 'F');

  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(challan.movementType === 'in' ? 'Supplier / Party:' : 'Customer / Party:', 18, 41);
  doc.setFont('helvetica', 'normal');
  doc.text(challan.partyName || 'Walk-in / Cash Counter', 52, 41);

  doc.setFont('helvetica', 'bold');
  doc.text('Date:', 18, 48);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDate(challan.date), 52, 48);

  if (challan.note) {
    doc.setFont('helvetica', 'bold');
    doc.text('Note:', 110, 41);
    doc.setFont('helvetica', 'normal');
    doc.text(challan.note.slice(0, 45), 122, 41);
  }

  doc.setFont('helvetica', 'bold');
  doc.text('Total Value:', 110, 48);
  doc.setTextColor(15, 118, 110);
  doc.text(formatPKR(challan.grandTotal), 134, 48);

  // Table
  autoTable(doc, {
    startY: 62,
    head: [['#', 'SKU', 'Item Description', 'Qty', 'Unit', 'Rate (PKR)', 'Total (PKR)']],
    body: challan.items.map((item, idx) => [
      String(idx + 1),
      item.sku,
      item.name,
      formatNumber(item.quantity),
      item.unit,
      formatPKR(item.unitPrice),
      formatPKR(item.totalValue),
    ]),
    styles: { fontSize: 9, cellPadding: 3, textColor: [20, 22, 25] },
    headStyles: { fillColor: [20, 22, 25], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 248, 245] },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      3: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right', fontStyle: 'bold' },
    },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 120;

  // Grand total box
  doc.setFillColor(240, 253, 250);
  doc.roundedRect(pageWidth - 84, finalY + 8, 70, 14, 2, 2, 'F');
  doc.setTextColor(15, 118, 110);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Grand Total: ${formatPKR(challan.grandTotal)}`, pageWidth - 18, finalY + 17, { align: 'right' });

  // Signatures
  doc.setTextColor(100, 100, 100);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const sigY = Math.min(finalY + 46, 270);
  doc.line(14, sigY, 64, sigY);
  doc.text('Prepared By / Storekeeper', 14, sigY + 5);
  doc.line(pageWidth - 64, sigY, pageWidth - 14, sigY);
  doc.text('Receiver Signature & Stamp', pageWidth - 64, sigY + 5);

  doc.save(`${challan.referenceNo}-challan.pdf`);
}

export interface ReportPDFConfig {
  title: string;
  subtitle: string;
  dateRange: string;
  kpis: { label: string; value: string }[];
  headers: string[];
  rows: (string | number)[][];
  filename: string;
}

export function exportReportA4PDF(business: Business, config: ReportPDFConfig): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Branded Header
  doc.setFillColor(15, 118, 110);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(business.name, 14, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`${business.address || business.city || ''} | ${business.phone}`, 14, 18);
  doc.text(`Generated: ${formatDate(new Date().toISOString())}`, 14, 23);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(config.title.toUpperCase(), pageWidth - 14, 11, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(config.dateRange, pageWidth - 14, 18, { align: 'right' });
  doc.text('StyleInn Stock • styleinn.co.uk', pageWidth - 14, 23, { align: 'right' });

  // KPI Boxes
  const kpiCount = Math.min(config.kpis.length, 4);
  if (kpiCount > 0) {
    const gap = 4;
    const totalW = pageWidth - 28;
    const boxW = (totalW - gap * (kpiCount - 1)) / kpiCount;
    config.kpis.slice(0, 4).forEach((kpi, i) => {
      const x = 14 + i * (boxW + gap);
      doc.setFillColor(250, 248, 245);
      doc.setDrawColor(231, 229, 228);
      doc.roundedRect(x, 32, boxW, 18, 2, 2, 'FD');
      doc.setTextColor(100, 100, 100);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text(kpi.label, x + 3, 38);
      doc.setTextColor(20, 22, 25);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text(kpi.value, x + 3, 46);
    });
  }

  autoTable(doc, {
    startY: kpiCount > 0 ? 56 : 34,
    head: [config.headers],
    body: config.rows.map((r) => r.map((c) => String(c))),
    styles: { fontSize: 8.5, cellPadding: 2.8, textColor: [20, 22, 25] },
    headStyles: { fillColor: [20, 22, 25], textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [250, 248, 245] },
  });

  doc.save(config.filename.endsWith('.pdf') ? config.filename : `${config.filename}.pdf`);
}

export function exportCSV(headers: string[], rows: (string | number)[][], filename: string): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadJSONBackup(snapshot: FullBackupSnapshot): void {
  const json = JSON.stringify(snapshot, null, 2);
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const slug = snapshot.business.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24);
  const dateStr = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `styleinn-backup-${slug}-${dateStr}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportFullCSVBundle(
  business: Business,
  products: Product[],
  suppliers: Supplier[],
  movements: StockMovement[]
): void {
  const dateStr = new Date().toISOString().slice(0, 10);
  const supplierMap = new Map(suppliers.map((s) => [s.id, s.name]));
  const productMap = new Map(products.map((p) => [p.id, p]));

  exportCSV(
    ['SKU', 'Name', 'Category', 'Unit', 'Purchase Price (PKR)', 'Sale Price (PKR)', 'Current Stock', 'Min Alert', 'Stock Value (PKR)', 'Supplier'],
    products.map((p) => [
      p.sku,
      p.name,
      p.category,
      p.unit,
      p.purchase_price,
      p.sale_price,
      p.current_stock,
      p.min_stock_alert,
      p.current_stock * p.purchase_price,
      (p.supplier_id && supplierMap.get(p.supplier_id)) || '',
    ]),
    `${business.name.slice(0, 16)}-products-${dateStr}.csv`
  );

  exportCSV(
    ['Date', 'Ref No', 'Type', 'SKU', 'Product', 'Qty', 'Unit Price (PKR)', 'Total Value (PKR)', 'Party', 'Note'],
    movements.map((m) => {
      const prod = productMap.get(m.product_id);
      return [
        formatDate(m.movement_date),
        m.reference_no,
        m.movement_type.toUpperCase(),
        prod?.sku || '',
        prod?.name || 'Deleted Item',
        m.quantity,
        m.unit_price,
        m.total_value,
        m.party_name,
        m.note,
      ];
    }),
    `${business.name.slice(0, 16)}-movements-${dateStr}.csv`
  );
}

export function printThermalSlip(business: Business, challan: DispatchChallan): void {
  const win = window.open('', '_blank', 'width=340,height=600');
  if (!win) {
    window.print();
    return;
  }

  const rowsHtml = challan.items
    .map(
      (i) => `
      <tr>
        <td style="padding:4px 0;border-bottom:1px dashed #ccc;">
          <div style="font-weight:600;">${i.name}</div>
          <div style="font-size:10px;color:#555;">${i.sku} • ${formatNumber(i.quantity)} ${i.unit} x ${formatPKR(i.unitPrice)}</div>
        </td>
        <td style="text-align:right;vertical-align:top;padding:4px 0;border-bottom:1px dashed #ccc;font-family:monospace;font-weight:600;">
          ${formatPKR(i.totalValue)}
        </td>
      </tr>`
    )
    .join('');

  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <title>${challan.referenceNo} — 80mm Dispatch Slip</title>
        <style>
          @page { size: 80mm auto; margin: 2mm; }
          body { font-family: 'Courier New', monospace; width: 74mm; margin: 0 auto; color: #111; font-size: 11px; }
          .center { text-align: center; }
          .divider { border-top: 1px dashed #000; margin: 6px 0; }
          table { width: 100%; border-collapse: collapse; }
        </style>
      </head>
      <body>
        <div class="center">
          <div style="font-size:14px;font-weight:700;">${business.name}</div>
          <div style="font-size:10px;">${business.address || business.city || ''}</div>
          <div style="font-size:10px;">${business.phone}</div>
        </div>
        <div class="divider"></div>
        <div><strong>REF:</strong> ${challan.referenceNo}</div>
        <div><strong>DATE:</strong> ${formatDate(challan.date)}</div>
        <div><strong>PARTY:</strong> ${challan.partyName || 'Cash Counter'}</div>
        ${challan.note ? `<div><strong>NOTE:</strong> ${challan.note}</div>` : ''}
        <div class="divider"></div>
        <table>${rowsHtml}</table>
        <div class="divider"></div>
        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;">
          <span>GRAND TOTAL</span>
          <span>${formatPKR(challan.grandTotal)}</span>
        </div>
        <div class="divider"></div>
        <div class="center" style="font-size:9px;margin-top:8px;">
          StyleInn Stock • styleinn.co.uk<br/>
          Thank you for your business!
        </div>
        <script>window.onload = function() { window.print(); setTimeout(() => window.close(), 400); };</script>
      </body>
    </html>
  `);
  win.document.close();
}
