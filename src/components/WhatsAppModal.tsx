import React, { useState, useMemo } from 'react';
import { ExtractedRecord, WhatsAppReportScope, ExcelExportScope } from '../types';
import { generateWhatsAppSummary, shareToWhatsApp, copyToClipboard, shareExcelFileToWhatsApp } from '../utils/whatsappHelper';
import { recalculateFIFOStock } from '../utils/parserEngine';
import { exportToExcel, getExportFileName } from '../utils/excelExporter';
import { haptic } from '../utils/haptics';
import {
  X,
  Send,
  Copy,
  Check,
  MessageSquare,
  Zap,
  Layers,
  FileSpreadsheet,
  Download,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';

interface WhatsAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: ExtractedRecord[];
  currentFileName?: string | null;
  initialScope?: WhatsAppReportScope;
  initialMode?: 'EXCEL_FILE' | 'TEXT_SUMMARY';
}

export const WhatsAppModal: React.FC<WhatsAppModalProps> = ({
  isOpen,
  onClose,
  data,
  currentFileName,
  initialScope = 'ALL',
  initialMode = 'EXCEL_FILE',
}) => {
  const { t } = useLanguage();
  const [activeScope, setActiveScope] = useState<WhatsAppReportScope>(initialScope);
  const [activeMode, setActiveMode] = useState<'EXCEL_FILE' | 'TEXT_SUMMARY'>(initialMode);
  const [isCopied, setIsCopied] = useState(false);
  const [isSharingExcel, setIsSharingExcel] = useState(false);
  const [shareNotice, setShareNotice] = useState<string | null>(null);

  // Calculate scoped datasets for item counts & preview
  const allScoped = useMemo(() => recalculateFIFOStock(data, 'ALL'), [data]);
  const openScoped = useMemo(() => recalculateFIFOStock(data, 'OPEN'), [data]);
  const closedScoped = useMemo(() => recalculateFIFOStock(data, 'CLOSED'), [data]);

  const countAll = allScoped.length;
  const countOpen = useMemo(() => openScoped.filter((d) => d.coStatus === 'OPEN').length, [openScoped]);
  const countClosed = useMemo(() => closedScoped.filter((d) => d.coStatus === 'CLOSED').length, [closedScoped]);
  const countStockReadyAll = useMemo(
    () => allScoped.filter((d) => (d['Stock (pcs)'] || 0) > 0).length,
    [allScoped]
  );
  const countStockReadyOpen = useMemo(
    () => openScoped.filter((d) => d.coStatus === 'OPEN' && (d['Stock (pcs)'] || 0) > 0).length,
    [openScoped]
  );
  const countOverStockGudang = useMemo(
    () =>
      allScoped.filter(
        (d) => (d['Over Stock Gudang (PCS)'] || d['Over Produksi (PCS)'] || 0) > 0 || (d['Over Stock Gudang (KG)'] || d['Over Produksi (KG)'] || 0) > 0
      ).length,
    [allScoped]
  );
  const countOverKiriman = useMemo(
    () =>
      allScoped.filter(
        (d) => (d['Over Kiriman (PCS)'] || 0) > 0 || (d['Over Kiriman (KG)'] || 0) > 0
      ).length,
    [allScoped]
  );

  const scopeFileName = useMemo(() => {
    return getExportFileName(currentFileName, activeScope as ExcelExportScope);
  }, [currentFileName, activeScope]);

  const activeCount = useMemo(() => {
    switch (activeScope) {
      case 'OPEN_ONLY':
        return countOpen;
      case 'CLOSED_ONLY':
        return countClosed;
      case 'STOCK_READY_ALL':
        return countStockReadyAll;
      case 'STOCK_READY_OPEN':
        return countStockReadyOpen;
      case 'OVER_STOCK_GUDANG':
      case 'OVER_PRODUCTION_ONLY':
        return countOverStockGudang;
      case 'OVER_KIRIMAN':
        return countOverKiriman;
      default:
        return countAll;
    }
  }, [activeScope, countAll, countOpen, countClosed, countStockReadyAll, countStockReadyOpen, countOverStockGudang, countOverKiriman]);

  const summaryText = useMemo(
    () => generateWhatsAppSummary(data, activeScope, currentFileName),
    [data, activeScope, currentFileName]
  );

  if (!isOpen) return null;

  const handleScopeChange = (scope: WhatsAppReportScope) => {
    haptic.selection();
    setActiveScope(scope);
    setShareNotice(null);
  };

  const handleModeChange = (mode: 'EXCEL_FILE' | 'TEXT_SUMMARY') => {
    haptic.selection();
    setActiveMode(mode);
    setShareNotice(null);
  };

  const handleCopy = async () => {
    haptic.selection();
    const success = await copyToClipboard(summaryText);
    if (success) {
      haptic.success();
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const handleSendText = () => {
    haptic.success();
    shareToWhatsApp(data, activeScope);
  };

  const handleDownloadExcelOnly = () => {
    haptic.success();
    exportToExcel(data, scopeFileName, activeScope as ExcelExportScope);
    setShareNotice(`File "${scopeFileName}" berhasil diunduh ke perangkat Anda.`);
  };

  const handleShareExcelFile = async () => {
    haptic.medium();
    setIsSharingExcel(true);
    setShareNotice(null);
    try {
      // Passes ONLY the .xlsx file without text / caption
      const result = await shareExcelFileToWhatsApp(data, activeScope as ExcelExportScope, scopeFileName);
      if (result.success) {
        haptic.success();
        setShareNotice(result.message);
      } else if (result.method !== 'cancelled') {
        setShareNotice(result.message);
      }
    } catch (err: any) {
      console.error('Error sharing Excel file:', err);
      setShareNotice(err?.message || 'Gagal membagikan file Excel.');
    } finally {
      setIsSharingExcel(false);
    }
  };

  const handleClose = () => {
    haptic.light();
    setShareNotice(null);
    onClose();
  };

  return (
    <div
      id="whatsapp-modal-backdrop"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/50 backdrop-blur-xs"
      onClick={handleClose}
    >
      <div
        id="whatsapp-modal-dialog"
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col max-h-[90vh] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#24612A]/10 border border-[#24612A]/25 flex items-center justify-center shrink-0 text-[#24612A]">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold tracking-tight text-slate-900">
                {t.waModalTitle}
              </h3>
              <p className="text-[11px] sm:text-xs text-slate-500">
                {t.waModalSubtitle}
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
            aria-label={t.closeBtn}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Primary Format Mode Switcher Tabs */}
        <div className="p-2.5 sm:px-4 bg-white border-b border-slate-200">
          <div className="grid grid-cols-2 p-1 bg-slate-100 border border-slate-200 rounded-xl text-xs font-semibold">
            <button
              type="button"
              id="wa-modal-mode-excel"
              onClick={() => handleModeChange('EXCEL_FILE')}
              className={`py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                activeMode === 'EXCEL_FILE'
                  ? 'bg-[#334155] text-white font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className={`w-4 h-4 ${activeMode === 'EXCEL_FILE' ? 'text-white' : 'text-[#24612A]'}`} />
              <span className="truncate">{t.waFormatFile}</span>
            </button>

            <button
              type="button"
              id="wa-modal-mode-text"
              onClick={() => handleModeChange('TEXT_SUMMARY')}
              className={`py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                activeMode === 'TEXT_SUMMARY'
                  ? 'bg-[#334155] text-white font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MessageSquare className={`w-4 h-4 ${activeMode === 'TEXT_SUMMARY' ? 'text-white' : 'text-slate-500'}`} />
              <span className="truncate">{t.waFormatText}</span>
            </button>
          </div>
        </div>

        {/* Filter Scope Selection Tabs */}
        <div className="p-3 sm:px-4 bg-slate-50/60 border-b border-slate-200 flex flex-wrap gap-1.5 sm:gap-2">
          {/* Tab 1: All CO */}
          <button
            type="button"
            id="wa-tab-all"
            onClick={() => handleScopeChange('ALL')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeScope === 'ALL'
                ? 'bg-[#334155] border-[#334155] text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>{t.scopeAllCo}</span>
            <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${activeScope === 'ALL' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
              {countAll}
            </span>
          </button>

          {/* Tab 2: CO Open Only */}
          <button
            type="button"
            id="wa-tab-open"
            onClick={() => handleScopeChange('OPEN_ONLY')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeScope === 'OPEN_ONLY'
                ? 'bg-[#24612A] border-[#24612A] text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>{t.scopeCoOpen}</span>
            <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono ${activeScope === 'OPEN_ONLY' ? 'bg-white/20 text-white' : 'bg-[#24612A]/10 text-[#24612A]'}`}>
              {countOpen}
            </span>
          </button>

          {/* Tab 3: Stock Ready (Semua CO) */}
          <button
            type="button"
            id="wa-tab-stock-ready-all"
            onClick={() => handleScopeChange('STOCK_READY_ALL')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeScope === 'STOCK_READY_ALL'
                ? 'bg-[#24612A] border-[#24612A] text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{t.scopeStockReady} ({t.filterAll})</span>
            <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${activeScope === 'STOCK_READY_ALL' ? 'bg-white/20 text-white' : 'bg-[#24612A]/10 text-[#24612A]'}`}>
              {countStockReadyAll}
            </span>
          </button>

          {/* Tab 4: Stock Ready (Khusus CO Open) */}
          <button
            type="button"
            id="wa-tab-stock-ready-open"
            onClick={() => handleScopeChange('STOCK_READY_OPEN')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeScope === 'STOCK_READY_OPEN'
                ? 'bg-[#24612A] border-[#24612A] text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>{t.scopeStockReady} ({t.statusOpenShort})</span>
            <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${activeScope === 'STOCK_READY_OPEN' ? 'bg-white/20 text-white' : 'bg-[#24612A]/10 text-[#24612A]'}`}>
              {countStockReadyOpen}
            </span>
          </button>

          {/* Tab 5: Over Stock Gudang (Surplus Fisik) */}
          <button
            type="button"
            id="wa-tab-over-stock-gudang"
            onClick={() => handleScopeChange('OVER_STOCK_GUDANG')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeScope === 'OVER_STOCK_GUDANG' || activeScope === 'OVER_PRODUCTION_ONLY'
                ? 'bg-amber-700 border-amber-700 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>{t.scopeOverStock}</span>
            <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${activeScope === 'OVER_STOCK_GUDANG' || activeScope === 'OVER_PRODUCTION_ONLY' ? 'bg-white/20 text-white' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
              {countOverStockGudang}
            </span>
          </button>

          {/* Tab 6: Over Kiriman (SJ di Atas PO) */}
          <button
            type="button"
            id="wa-tab-over-kiriman"
            onClick={() => handleScopeChange('OVER_KIRIMAN')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 ${
              activeScope === 'OVER_KIRIMAN'
                ? 'bg-amber-700 border-amber-700 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>{t.scopeOverDelivery}</span>
            <span className={`px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${activeScope === 'OVER_KIRIMAN' ? 'bg-white/20 text-white' : 'bg-amber-50 text-amber-700 border border-amber-200'}`}>
              {countOverKiriman}
            </span>
          </button>
        </div>

        {/* Modal Main Body: Excel File Mode vs Text Summary Mode */}
        <div className="p-3.5 sm:p-5 overflow-y-auto flex-1 bg-white">
          {activeMode === 'EXCEL_FILE' ? (
            <div className="space-y-4">
              {/* Excel File Document Card */}
              <div className="p-4 sm:p-5 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="w-14 h-14 rounded-xl bg-[#24612A]/10 border border-[#24612A]/25 flex flex-col items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-7 h-7 text-[#24612A]" />
                  <span className="text-[9px] font-black font-mono text-[#24612A] -mt-0.5">XLSX</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold font-mono text-slate-900 truncate">
                      {scopeFileName}
                    </h4>
                    <span className="px-2 py-0.5 bg-[#24612A]/10 text-[#24612A] border border-[#24612A]/25 text-[10px] font-bold rounded uppercase">
                      {t.waOnlyXlsxBadge}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2.5 text-xs text-slate-500">
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase">Format</span>
                      <strong className="text-slate-900">Excel Spreadsheet</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase">{t.columnsBtn}</span>
                      <strong className="text-slate-900">19 {t.columnsBtn}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase">{t.scopeAllData}</span>
                      <strong className="text-[#24612A] font-mono font-bold">{activeCount} {t.unitPoShort}</strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Clarification Notice: Only File, No Text */}
              <div className="p-3.5 rounded-xl bg-[#24612A]/5 border border-[#24612A]/20 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#24612A] shrink-0 mt-0.5" />
                <div className="text-xs text-slate-700 leading-relaxed">
                  <strong className="font-bold text-slate-900 block mb-0.5">
                    {t.waCleanSendTitle}
                  </strong>
                  {t.waCleanSendDesc}
                </div>
              </div>
            </div>
          ) : (
            /* Text Summary Mode */
            <div className="relative">
              <pre className="w-full p-4 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 font-mono text-xs leading-relaxed whitespace-pre-wrap select-all max-h-[40vh] overflow-y-auto">
                {summaryText}
              </pre>
            </div>
          )}
        </div>

        {/* Notification Banner for File Sharing Result */}
        {shareNotice && (
          <div className="px-4 py-2.5 bg-[#24612A]/10 border-t border-[#24612A]/20 text-xs font-mono text-[#24612A] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Check className="w-4 h-4 text-[#24612A] shrink-0" />
              <span>{shareNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setShareNotice(null)}
              className="p-1 hover:bg-[#24612A]/15 rounded text-[#24612A] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Actions Footer */}
        <div className="p-3.5 sm:p-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-xs text-slate-600 text-center sm:text-left">
            {t.waSelectedOption}{' '}
            <span className="font-bold text-slate-900">
              {activeScope === 'STOCK_READY_ALL'
                ? `${t.scopeStockReady} (${countStockReadyAll} ${t.unitPoShort})`
                : activeScope === 'STOCK_READY_OPEN'
                ? `${t.scopeStockReady} ${t.statusOpenShort} (${countStockReadyOpen} ${t.unitPoShort})`
                : activeScope === 'OPEN_ONLY'
                ? `${t.scopeCoOpen} (${countOpen} ${t.unitPoShort})`
                : `${t.scopeAllCo} (${countAll} ${t.unitPoShort})`}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-2 sm:gap-2.5 w-full sm:w-auto">
            {activeMode === 'EXCEL_FILE' ? (
              <>
                {/* Download Excel file locally */}
                <button
                  type="button"
                  id="btn-download-excel-modal"
                  onClick={handleDownloadExcelOnly}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer transition-colors"
                >
                  <Download className="w-4 h-4 text-slate-600" />
                  <span>{t.waDownloadXlsxBtn}</span>
                </button>

                {/* Send pure Excel file to WhatsApp without any text */}
                <button
                  type="button"
                  id="btn-share-excel-wa-modal"
                  onClick={handleShareExcelFile}
                  disabled={isSharingExcel || activeCount === 0}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider rounded-lg bg-[#24612A] hover:bg-[#1D4F22] text-white disabled:opacity-50 cursor-pointer transition-colors"
                >
                  {isSharingExcel ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>{t.waSharingMsg}</span>
                    </>
                  ) : (
                    <>
                      <FileSpreadsheet className="w-4 h-4 text-white" />
                      <span>{t.waSendXlsxBtn}</span>
                    </>
                  )}
                </button>
              </>
            ) : (
              <>
                {/* Copy Text */}
                <button
                  type="button"
                  id="btn-copy-wa-modal"
                  onClick={handleCopy}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold uppercase tracking-wider rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer transition-colors"
                >
                  {isCopied ? <Check className="w-4 h-4 text-[#24612A]" /> : <Copy className="w-4 h-4 text-slate-600" />}
                  <span>{isCopied ? t.copiedSuccess : t.copyTextBtn}</span>
                </button>

                {/* Send Text Only */}
                <button
                  type="button"
                  id="btn-open-wa-modal"
                  onClick={handleSendText}
                  className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-xs font-semibold uppercase tracking-wider rounded-lg bg-[#24612A] hover:bg-[#1D4F22] text-white cursor-pointer transition-colors"
                >
                  <Send className="w-4 h-4 text-white" />
                  <span>{t.waSendTextBtn}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
