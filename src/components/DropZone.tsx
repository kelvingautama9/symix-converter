import React, { useRef, useState } from 'react';
import { UploadCloud, FileSpreadsheet, CheckCircle2, AlertCircle } from 'lucide-react';
import { haptic } from '../utils/haptics';

interface DropZoneProps {
  onFileLoaded: (buffer: ArrayBuffer, fileName: string) => void;
  isLoading: boolean;
  errorMessage: string | null;
  currentFileName: string | null;
  onSwitchToBatchMode?: () => void;
}

export const DropZone: React.FC<DropZoneProps> = ({
  onFileLoaded,
  isLoading,
  errorMessage,
  currentFileName,
  onSwitchToBatchMode,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
    haptic.selection();
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const processFile = (file: File) => {
    if (!file) return;
    haptic.medium();
    const reader = new FileReader();
    reader.onload = (e) => {
      const buffer = e.target?.result as ArrayBuffer;
      if (buffer) {
        onFileLoaded(buffer, file.name);
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      processFile(file);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  return (
    <div className="w-full h-full flex flex-col justify-between">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileInput}
        accept=".xlsx, .xls, .csv"
        className="hidden"
        id="erp-file-input"
      />

      <div
        id="erp-dropzone-container"
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => {
          haptic.light();
          fileInputRef.current?.click();
        }}
        className={`relative group cursor-pointer transition-colors duration-150 bg-white border border-slate-200 rounded-xl p-8 md:p-12 flex flex-col justify-center items-center text-center shadow-xs ${
          isDragOver
            ? 'bg-[#24612A]/5 border-[#24612A]'
            : 'hover:bg-slate-50/60 hover:border-slate-300'
        }`}
      >
        {/* Inner subtle dashed border */}
        <div className="absolute inset-0 border border-dashed border-slate-300 rounded-lg m-3 pointer-events-none" />

        <div className="text-center z-10 flex flex-col items-center">
          <div className="mb-4 text-[#334155] select-none flex items-center justify-center">
            {isLoading ? (
              <div className="w-12 h-12 border-4 border-[#334155] border-t-transparent rounded-full animate-spin inline-block" />
            ) : (
              <div className="w-14 h-14 bg-slate-100 border border-slate-200 rounded-xl flex items-center justify-center group-hover:bg-slate-200/70 transition-colors">
                <UploadCloud className="w-7 h-7 text-[#334155]" />
              </div>
            )}
          </div>

          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 mb-2">
            {isLoading ? 'Processing ERP Excel Data...' : 'Drop ERP Excel File'}
          </h2>

          <p className="text-xs sm:text-sm text-slate-500 max-w-md mb-6 leading-relaxed">
            Drag and drop <span className="font-semibold text-slate-800">.xls</span> or{' '}
            <span className="font-semibold text-slate-800">.xlsx</span> source files here to begin parsing
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              id="btn-browse-file"
              onClick={(e) => {
                e.stopPropagation();
                fileInputRef.current?.click();
              }}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#334155] hover:bg-[#1E293B] text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="w-4 h-4" />
              Browse Files
            </button>

            {onSwitchToBatchMode && (
              <button
                type="button"
                id="btn-switch-to-batch-dropzone"
                onClick={(e) => {
                  e.stopPropagation();
                  haptic.selection();
                  onSwitchToBatchMode();
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs rounded-lg transition-colors border border-slate-200 cursor-pointer"
                title="Buka konversi sekaligus banyak file tanpa batas"
              >
                <span>Konversi Banyak File (Batch)</span>
              </button>
            )}
          </div>

          {currentFileName && !isLoading && (
            <div className="mt-5 inline-flex items-center gap-2 px-3 py-1 bg-[#24612A]/10 border border-[#24612A]/25 rounded-md text-[#24612A] text-xs font-mono font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#24612A]" />
              <span>ACTIVE_SOURCE: {currentFileName}</span>
            </div>
          )}
        </div>

        {/* Clean technical metadata tags */}
        <div className="mt-6 sm:mt-0 sm:absolute sm:bottom-3 sm:left-4 flex flex-wrap gap-1.5 pointer-events-none">
          <span className="text-[10px] border border-slate-200 bg-slate-50 rounded px-2 py-0.5 font-medium font-mono text-slate-500">
            MAX: 50MB
          </span>
          <span className="text-[10px] border border-slate-200 bg-slate-50 rounded px-2 py-0.5 font-medium font-mono text-slate-500">
            FORMAT: XLSX / XLS
          </span>
          <span className="text-[10px] border border-slate-200 bg-slate-50 rounded px-2 py-0.5 font-medium font-mono text-slate-500 hidden sm:inline">
            CLIENT-SIDE PARSER
          </span>
        </div>
      </div>

      {errorMessage && (
        <div
          id="error-banner"
          className="mt-3 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-900 text-sm flex items-start gap-3"
        >
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-rose-800 text-xs">Extraction Failed</p>
            <p className="mt-0.5 text-xs font-mono text-rose-700">{errorMessage}</p>
          </div>
        </div>
      )}
    </div>
  );
};
