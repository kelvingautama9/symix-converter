import React from 'react';
import { X } from 'lucide-react';
import { haptic } from '../utils/haptics';
import { useLanguage } from '../i18n/LanguageContext';

interface ParserRulesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ParserRulesModal: React.FC<ParserRulesModalProps> = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  if (!isOpen) return null;

  const handleClose = () => {
    haptic.light();
    onClose();
  };

  return (
    <div
      id="rules-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs"
      onClick={handleClose}
    >
      <div
        id="rules-modal-dialog"
        className="w-full max-w-3xl bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col max-h-[90vh] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center overflow-hidden p-0.5">
              <img
                src="/logo.jpg"
                alt="BlackEYE Logo"
                className="w-full h-full object-contain rounded-lg"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold tracking-tight text-slate-900">
                {t.rulesModalTitle}
              </h3>
              <p className="text-xs text-slate-500">
                {t.rulesModalSubtitle}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
            title={t.closeBtn}
            aria-label={t.closeBtn}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-sm bg-white">
          {/* 2 Pilihan Manual Mode Konversi Banner */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-2">
              <span className="w-5 h-5 rounded-md bg-[#334155] text-white flex items-center justify-center font-mono text-[11px]">
                0
              </span>
              <span>2 Pilihan Manual Mode Konversi ERP</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed mb-2.5">
              Aplikasi menyediakan <strong>2 pilihan mode manual</strong> yang dapat Anda pilih sebelum maupun sesudah upload file:
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
              <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                <strong className="block text-slate-900 mb-1 font-bold">1. File Sudah Terpotong (Multi-Kolom) - DEFAULT</strong>
                <p className="text-slate-600 leading-normal">
                  Pilihan utama untuk file Excel yang sudah memiliki banyak kolom terpisah (Kolom A=CO, B=Date &amp; PO, C=Harga, D=Substance, G=QTY PO, O=Sisa OS). Menjamin hasil 100% presisi sesuai format tabel standar.
                </p>
              </div>
              <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                <strong className="block text-amber-700 mb-1 font-bold">2. File Belum Terpotong (1 Kolom A1 Spool)</strong>
                <p className="text-slate-600 leading-normal">
                  Khusus untuk file mentah hasil download teks/spool ERP di mana seluruh data teks masih menumpuk di Kolom A1. Sistem menggunakan Boundary Split (&ge; 2 spasi) untuk memecah kolom secara otomatis ke susunan 15 kolom standar.
                </p>
              </div>
            </div>
          </div>

          {/* Stage 1: Parent Detection */}
          <div className="bg-slate-50/70 border border-slate-200 p-4 rounded-xl">
            <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-2">
              <span className="w-5 h-5 rounded-md bg-[#334155] text-white flex items-center justify-center font-mono text-[11px]">
                1
              </span>
              <span>Stage 1: Parent Detection (Article Item Record)</span>
            </div>
            <p className="text-xs text-[#5C6068] leading-relaxed mb-2 font-mono">
              Identified when cell A (<code className="bg-white/80 px-1 py-0.5 border border-zinc-200/80 rounded text-[#1E2024]">row[0]</code>) begins with ERP prefix identifiers: <code className="bg-white/80 px-1 py-0.5 border border-zinc-200/80 rounded font-semibold text-[#1E2024]">"SH-"</code>, <code className="bg-white/80 px-1 py-0.5 border border-zinc-200/80 rounded font-semibold text-[#1E2024]">"ST-"</code>, <code className="bg-white/80 px-1 py-0.5 border border-zinc-200/80 rounded font-semibold text-[#1E2024]">"BX-"</code>, or <code className="bg-white/80 px-1 py-0.5 border border-zinc-200/80 rounded font-semibold text-[#1E2024]">"DC-"</code>.
            </p>
            <ul className="text-xs text-[#1E2024]/90 space-y-1 list-disc pl-5">
              <li>Stores <code className="font-semibold text-[#1E2024]">row[0]</code> as <strong>Artikel</strong>, <code className="font-semibold text-[#1E2024]">row[1]</code> as <strong>Item Description</strong>, and <code className="font-semibold text-[#1E2024]">row[3]</code> as <strong>Substance</strong>.</li>
              <li><strong>Warehouse Stock Shift Check:</strong> Scans <code className="font-semibold text-[#1E2024]">row[4] & row[5]</code> for initial numeric stock values, falling back to <code className="font-semibold text-[#1E2024]">row[6] & row[7]</code> if columns shift.</li>
            </ul>
          </div>

          {/* Stage 2: Child Detection */}
          <div className="bg-slate-50/70 border border-slate-200 p-4 rounded-xl">
            <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-2">
              <span className="w-5 h-5 rounded-md bg-[#334155] text-white flex items-center justify-center font-mono text-[11px]">
                2
              </span>
              <span>Stage 2: Child Detection (Customer Order &amp; Purchase Order)</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-2 font-mono">
              Triggered when <code className="bg-white px-1 py-0.5 border border-slate-200 rounded text-slate-900">row[1]</code> contains order keywords: <code className="font-semibold text-slate-900">"DAP"</code> or <code className="font-semibold text-slate-900">"PO"</code>.
            </p>
            <ul className="text-xs text-slate-700 space-y-1 list-disc pl-5">
              <li><strong>Customer Order (CO) Extraction:</strong> Captures CO reference code (e.g. <code className="font-semibold text-slate-900">18H8559 1 O</code>) from <code className="font-semibold text-slate-900">row[0]</code> as Column A.</li>
              <li><strong>PO Input Date &amp; Clean PO:</strong> Extracts historical entry date (e.g. <code className="font-semibold text-slate-900">26/08/2026</code>) and strips it cleanly from PO number (e.g. <code className="font-semibold text-slate-900">PO/MB/2026/08/0236</code>) from <code className="font-semibold text-slate-900">row[1]</code>.</li>
              <li><strong>Unit Price Extraction:</strong> Splits <code className="font-semibold text-slate-900">row[2]</code> by whitespace to isolate floating point unit price values.</li>
              <li>Extracts <code className="font-semibold text-slate-900">QTY PO (pcs)</code> from <code className="font-semibold text-slate-900">row[6]</code> and <code className="font-semibold text-slate-900">Berat PO (KG)</code> from <code className="font-semibold text-slate-900">row[7]</code>.</li>
            </ul>
          </div>

          {/* Stage 3: Sub-Child Detection */}
          <div className="bg-slate-50/70 border border-slate-200 p-4 rounded-xl">
            <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-2">
              <span className="w-5 h-5 rounded-md bg-[#334155] text-white flex items-center justify-center font-mono text-[11px]">
                3
              </span>
              <span>Stage 3: Sub-Child Detection (Delivery Log P26)</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-2 font-mono">
              Triggered when <code className="font-semibold text-slate-900">row[0] &amp; row[1]</code> are empty and <code className="bg-white px-1 py-0.5 border border-slate-200 rounded font-semibold text-slate-900">row[9] / row[10]</code> contains delivery log identifier <code className="font-semibold text-slate-900">"P26"</code>.
            </p>
            <ul className="text-xs text-slate-700 space-y-1 list-disc pl-5">
              <li><strong>OVERWRITE Logic:</strong> Always captures the latest bottom-row balance from <code className="font-semibold text-slate-900">row[14]</code> (pieces) and <code className="font-semibold text-slate-900">row[15]</code> (kilograms).</li>
              <li>Flags record internal state as <code className="font-semibold text-[#24612A]">_has_delivery = true</code>.</li>
            </ul>
          </div>

          {/* Stage 4: Fallback */}
          <div className="bg-slate-50/70 border border-slate-200 p-4 rounded-xl">
            <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-2">
              <span className="w-5 h-5 rounded-md bg-[#334155] text-white flex items-center justify-center font-mono text-[11px]">
                4
              </span>
              <span>Stage 4: Fallback &amp; Delivered (Terkirim) Calculation</span>
            </div>
            <ul className="text-xs text-slate-700 space-y-1 list-disc pl-5">
              <li>When encountering "TOTAL" or the next Parent article, flushes the active PO into the finalized dataset.</li>
              <li><strong>Zero-Delivery Fallback:</strong> If no delivery logs exist (<code className="font-semibold text-slate-900">_has_delivery == false</code>), automatically defaults <code className="font-semibold text-slate-900">Sisa OS = QTY PO</code> and <code className="font-semibold text-slate-900">Sisa OS Kg = Berat PO</code>.</li>
              <li><strong>Delivered (Terkirim) Calculation:</strong> <code className="font-semibold text-slate-900">Terkirim (PCS) = QTY PO (pcs) - Sisa OS (pcs)</code> and <code className="font-semibold text-slate-900">Terkirim (KG) = Berat PO (KG) - Sisa OS (kg)</code>.</li>
            </ul>
          </div>

          {/* Stage 5: FIFO Sequential Stock Allocation */}
          <div className="bg-slate-50/70 border border-slate-200 p-4 rounded-xl">
            <div className="flex items-center gap-2 font-bold text-xs text-[#24612A] mb-2">
              <span className="w-5 h-5 rounded-md bg-[#24612A] text-white flex items-center justify-center font-mono text-[11px]">
                5
              </span>
              <span>Stage 5: FIFO Sequential Stock Allocation (&lt; 51 pcs Threshold)</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-2 font-mono">
              Prevents inventory duplication across multiple PO lines under the same article and enforces the minimum production tolerance threshold.
            </p>
            <ul className="text-xs text-slate-700 space-y-1 list-disc pl-5">
              <li><strong>Under 51 pcs Threshold:</strong> If a PO has remaining OS &lt; 51 pcs (e.g. 40 pcs), this PO line is <strong>excluded</strong> from FIFO stock allocation (<code className="font-semibold text-slate-900">Stock = 0</code>) even if its CO status is still Open.</li>
              <li><strong>Top-Down Allocation (FIFO):</strong> Available warehouse inventory is assigned to fulfill the <code className="font-semibold text-slate-900">Sisa OS</code> of the topmost eligible PO (Sisa OS &ge; 51 pcs): <code className="font-semibold text-slate-900">Stock Ready = min(Remaining Stock, Sisa OS)</code>.</li>
              <li><strong>Dynamic Scope Reallocation:</strong> When filtered or exported under <code className="font-semibold text-slate-900">CO Open Only</code>, Closed CO lines are bypassed so that 100% of warehouse stock is directed to active Open PO lines.</li>
              <li><strong>Remaining Balance Forwarding:</strong> Leftover warehouse inventory flows sequentially downward to subsequent active PO lines.</li>
              <li><strong>15 Standard Columns:</strong> CO, Artikel, Item Description, Tanggal Input PO, No PO, Substance, QTY PO, Berat PO, Stock (pcs/kg), Sisa OS (pcs/kg), Terkirim (PCS/KG), Harga.</li>
            </ul>
          </div>

          {/* Stage 6: CO Status Detection */}
          <div className="bg-slate-50/70 border border-slate-200 p-4 rounded-xl">
            <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-2">
              <span className="w-5 h-5 rounded-md bg-[#334155] text-white flex items-center justify-center font-mono text-[11px]">
                6
              </span>
              <span>Stage 6: CO Status Detection (C = Closed, O = Open) &amp; Export Scopes</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-2 font-mono">
              Detects status suffixes on Customer Order (CO) codes in Column A.
            </p>
            <ul className="text-xs text-slate-700 space-y-1 list-disc pl-5">
              <li><strong className="text-[#24612A]">Status O (Open):</strong> Indicates Customer Order is active / in-progress (e.g. <code className="font-semibold text-slate-900">18H8550 1 O</code>).</li>
              <li><strong className="text-slate-600">Status C (Closed):</strong> Indicates Customer Order has been fulfilled / closed (e.g. <code className="font-semibold text-slate-900">18H6941 5 C</code>).</li>
              <li><strong>Interactive Filters &amp; Export Options:</strong> Provides preview tabs and Excel export scopes for All CO, Open CO Only, Closed CO Only, and Stock Ready POs.</li>
              <li><strong>Direct Excel Share to WhatsApp:</strong> Supports direct dispatch of generated Excel (.xlsx) workbooks via WhatsApp with selected export filters.</li>
            </ul>
          </div>

          {/* Stage 7: SYMIX ERP Header & Pagination Auto-Skip */}
          <div className="bg-slate-50/70 border border-slate-200 p-4 rounded-xl">
            <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-2">
              <span className="w-5 h-5 rounded-md bg-[#334155] text-white flex items-center justify-center font-mono text-[11px]">
                7
              </span>
              <span>Stage 7: SYMIX ERP Header &amp; Pagination Auto-Skip (Anti-Splice Engine)</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-2 font-mono">
              Automatically filters out repeating ERP print headers (such as <code className="font-semibold text-slate-900">SYMIX 4.0R3.0</code>, <code className="font-semibold text-slate-900">CO40-R</code>, <code className="font-semibold text-slate-900">C/O No. L S</code>, divider lines <code className="font-semibold text-slate-900">---------</code>) appearing across printed page breaks.
            </p>
            <ul className="text-xs text-slate-700 space-y-1 list-disc pl-5">
              <li><strong>Auto-Ignore Headers:</strong> Page break lines are seamlessly skipped without interrupting or truncating active PO records.</li>
              <li><strong>Cross-Page Delivery Stitching:</strong> When delivery log sequences (<code className="font-semibold text-slate-900">P26xxx</code>) span across page headers, logs on subsequent pages remain correctly attached to their parent PO.</li>
              <li><strong>Anomaly Prevention:</strong> Prevents non-data header text such as <code className="font-semibold text-slate-900">C/O No. L S</code> from being mistakenly parsed as a new order.</li>
            </ul>
          </div>

          {/* Stage 8: Mode 2 — Rekap Detail Kiriman per Surat Jalan (SJ) & Fallback */}
          <div className="bg-slate-50/70 border border-slate-200 p-4 rounded-xl">
            <div className="flex items-center gap-2 font-bold text-xs text-slate-900 mb-2">
              <span className="w-5 h-5 rounded-md bg-[#334155] text-white flex items-center justify-center font-mono text-[11px]">
                8
              </span>
              <span>Stage 8: Mode 2 — Rekap Detail Kiriman per Surat Jalan (SJ) &amp; Fallback Berjalan</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed mb-2">
              Mode terpisah dari Konversi Normal yang mengekstrak seluruh riwayat pengiriman (<code className="font-semibold text-slate-900">Surat Jalan / SJ</code>) secara berurutan pada setiap PO dan setiap Artikel:
            </p>
            <ul className="text-xs text-slate-700 space-y-1.5 list-disc pl-5">
              <li>
                <strong>Ekstraksi SJ Baris Pertama &amp; Sub-Baris:</strong> Menangkap <code className="font-semibold text-slate-900">SJ #1</code> yang sejajar pada baris PO (<code className="font-semibold text-slate-900">Col 10=No SJ, Col 11=Tgl Kirim, Col 12=QTY Kirim PCS, Col 13=Berat Kirim KG, Col 14=Sisa OS PCS, Col 15=Sisa OS KG</code>) serta <code className="font-semibold text-slate-900">SJ #2, #3, dst.</code> pada baris sub-child di bawahnya.
              </li>
              <li>
                <strong>Contoh Presisi (SH-D009-00253-A — PO/BB/2026/10/0231, QTY PO 6.100):</strong>
                <span className="block font-mono text-[11px] bg-white p-2 rounded-lg border border-slate-200 mt-1 text-slate-800">
                  • SJ #1: P26102464 | Tgl: 19/10/2026 | Kirim: 3.600 PCS (956 KG) | Sisa Berjalan: 2.500 PCS<br />
                  • SJ #2: P26102595 | Tgl: 20/10/2026 | Kirim: 762 PCS (202 KG) | Sisa Berjalan: 1.738 PCS<br />
                  • SJ #3: P26102784 | Tgl: 21/10/2026 | Kirim: 1.190 PCS (316 KG) | Sisa Berjalan: 548 PCS<br />
                  &rarr; Total Terkirim: 5.552 PCS (1.474 KG) | Sisa OS Akhir: 548 PCS (145 KG)
                </span>
              </li>
              <li>
                <strong>Fallback Otomatis (0 Kiriman):</strong> Apabila suatu PO belum memiliki Surat Jalan (misal <code className="font-semibold text-slate-900">SH-D009-00100-A</code>, QTY PO <code className="font-semibold text-slate-900">4.400</code>), sistem otomatis membuat baris fallback <code className="font-semibold text-amber-700">BELUM KIRIM</code> dengan <code className="font-semibold text-slate-900">Sisa OS Akhir = 4.400 PCS (460 KG)</code>.
              </li>
              <li>
                <strong>Output Excel 4-Sheet Standar Data Entry Profesional:</strong> Menghasilkan file Excel berisi (1) <em>Detail Kiriman SJ</em>, (2) <em>Grup PO &amp; Sub-Total OS</em>, (3) <em>Database Flat SJ (Siap Pivot/VLOOKUP)</em>, dan (4) <em>Matriks Horizontal SJ 1..N</em>.
              </li>
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end">
          <button
            type="button"
            onClick={handleClose}
            className="bg-[#334155] hover:bg-[#1E293B] text-white font-semibold rounded-lg px-5 py-2 text-xs uppercase tracking-wider cursor-pointer transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

