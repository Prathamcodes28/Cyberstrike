import { jsPDF } from 'jspdf';
import type { HandoverCertificate } from '../types/ewaste';
import { formatTimestamp } from './deviceGraphics';

function formatPdfInr(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return 'Pending';
  return `INR ${amount.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function downloadHandoverCertificatePdf(certificate: HandoverCertificate): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // Top Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, 210, 38, 'F');

  doc.setTextColor(16, 185, 129);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('ECOTRACE · CPCB FORM-6 CUSTODY & DISPATCH INVOICE', 18, 15);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(17);
  doc.text('Digital Handover Certificate & Tax Invoice', 18, 26);

  // Verification Badge Strip
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(167, 243, 208);
  doc.roundedRect(18, 45, 174, 13, 2, 2, 'FD');
  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    certificate.otp_verified
      ? 'STATUS: OTP CUSTODY TRANSFER VERIFIED & INVOICE LOGGED'
      : 'STATUS: PENDING OTP VERIFICATION',
    24,
    53
  );

  // Metadata Section
  let y = 69;
  const drawRow = (label: string, value: string) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(label, 18, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(value, 74, y);
    y += 8;
  };

  drawRow('Certificate / Invoice ID', certificate.certificate_id);
  drawRow('Collection Lot Code', `${certificate.lot_code}${certificate.total_units ? ` (${certificate.total_units} units)` : ''}`);
  drawRow('Issued Timestamp', formatTimestamp(certificate.issued_at));
  drawRow('Collector / Dispatch Hub', `${certificate.collector_name} (${certificate.collector_location})`);
  drawRow('Authorised Buyer / Recycler', certificate.recycler_name);
  drawRow('Authorization License', `${certificate.recycler_license} (${certificate.issuing_authority})`);

  // Mass Reconciliation Box
  y += 3;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(18, y, 174, 26, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Weighbridge Mass Reconciliation', 24, y + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Estimated: ${certificate.estimated_weight_kg.toFixed(1)} kg`, 24, y + 18);
  doc.text(`Actual Scale: ${certificate.actual_weight_kg.toFixed(1)} kg`, 82, y + 18);
  const sign = certificate.variance_kg >= 0 ? '+' : '';
  doc.text(
    `Variance: ${sign}${certificate.variance_kg.toFixed(1)} kg (${sign}${certificate.variance_pct.toFixed(1)}%)`,
    138,
    y + 18
  );

  // Invoice & Pricing Breakdown Box
  y += 33;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(18, y, 174, 52, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Dispatch Invoice & Dual-Offer Pricing Breakdown', 24, y + 9);

  const drawPriceRow = (label: string, val: string, rowY: number, emphasize = false) => {
    doc.setFont('helvetica', emphasize ? 'bold' : 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(emphasize ? 6 : 71, emphasize ? 95 : 85, emphasize ? 70 : 105);
    doc.text(label, 24, rowY);
    doc.text(val, 186, rowY, { align: 'right' });
  };

  drawPriceRow(
    'Seller Indicative Estimate (Locked: Benchmark x Qty x Grade)',
    formatPdfInr(certificate.indicative_price_inr),
    y + 19
  );
  drawPriceRow(
    `Post-Inspection Confirmed Price${
      certificate.deduction_reason && certificate.deduction_reason !== 'NONE'
        ? ` (${certificate.deduction_reason})`
        : ''
    }`,
    formatPdfInr(certificate.confirmed_price_inr),
    y + 27
  );
  drawPriceRow(
    'Company Logistics, QC Testing & Compliance Handling Cost',
    formatPdfInr(certificate.company_cost_inr),
    y + 35
  );
  doc.setDrawColor(203, 213, 225);
  doc.line(24, y + 39, 186, y + 39);
  drawPriceRow(
    'Buyer Lot Invoice Total (Payable at Dispatch)',
    formatPdfInr(certificate.buyer_invoice_inr ?? certificate.confirmed_price_inr),
    y + 46,
    true
  );

  // Device Passports Included
  y += 62;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`Verified Device Passports (${certificate.devices_count})`, 18, y);

  y += 7;
  doc.setFont('courier', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  const wrappedCodes = doc.splitTextToSize(certificate.tracking_codes.join(', '), 174);
  doc.text(wrappedCodes, 18, y);

  // Footer
  doc.setDrawColor(226, 232, 240);
  doc.line(18, 270, 192, 270);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Generated by EcoTrace Circularity Compliance Terminal · Formula: Benchmark_Rate x Declared_Qty x Condition_Grade_Multiplier',
    18,
    277
  );

  doc.save(`${certificate.certificate_id}.pdf`);
}
