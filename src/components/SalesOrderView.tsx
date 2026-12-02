import React, { useState, useMemo } from 'react';
import {
  ExtractedRecord,
  SalesOrderRow,
  SalesOrderExportScope,
  SalesDeliveryMode,
  CoStatus,
} from '../types';
import {
  flattenSalesOrderRows,
  computeSalesOrderMonthlyRecap,
  resolveMonthBucketInfo,
  isK200Substance,
  isK275Substance,
} from '../utils/parserEngine';
import {
  exportSalesOrderToExcel,
  shareSalesOrderExcelFileToWhatsApp,
  getSalesOrderExportFileName,
} from '../utils/excelExporter';
import { haptic } from '../utils/haptics';
import { useLanguage } from '../i18n/LanguageContext';
import {
  Download,
  Share2,
  Search,
  Layers,
  FileSpreadsheet,
  Building2,
  ChevronDown,
  ChevronUp,
  ArrowUpDown,
  ArrowDownAZ,
  Users,
  SlidersHorizontal,
  RotateCcw,
} from 'lucide-react';
import { CustomerDataModal } from './CustomerDataModal';
import {
  getCustomerMappings,
  resolveCustomerInfo,
} from '../utils/customerManager';

interface SalesOrderViewProps {
  data: ExtractedRecord[];
  fileName?: string | null;
  onShareStatus?: (msg: string) => void;
  deliveryMode?: SalesDeliveryMode;
  onDeliveryModeChange?: (mode: SalesDeliveryMode) => void;
  includeMonthlyRecap?: boolean;
  onIncludeMonthlyRecapChange?: (enabled: boolean) => void;
  onDownloadMasterCombined?: (scope?: SalesOrderExportScope) => void;
  totalFilesCount?: number;
}

export const SalesOrderView: React.FC<SalesOrderViewProps> = ({
  data,
  fileName,
  onShareStatus,
  deliveryMode: propDeliveryMode,
  onDeliveryModeChange,
  includeMonthlyRecap: propIncludeMonthlyRecap,
  onIncludeMonthlyRecapChange,
  onDownloadMasterCombined,
  totalFilesCount = 1,
}) => {
  const { t } = useLanguage();
  const [searchTerm, setSearchTerm] = useState('');
  const [coFilter, setCoFilter] = useState<'ALL' | 'OPEN' | 'CLOSED'>('ALL');
  const [fluteFilter, setFluteFilter] = useState<string>('ALL');
  const [customerFilter, setCustomerFilter] = useState<string>('ALL');
  const [substanceK200Filter, setSubstanceK200Filter] = useState<
    | 'ALL'
    | 'K200_ALL'
    | 'K200_SW'
    | 'K200_DW'
    | 'NON_K200'
    | 'K275_ALL'
    | 'K275_SW'
    | 'K275_DW'
  >('ALL');
  const [highlightK200, setHighlightK200] = useState<boolean>(false);
  const [sortByPoAsc, setSortByPoAsc] = useState<boolean>(true);
  const [internalDeliveryMode, setInternalDeliveryMode] = useState<SalesDeliveryMode>('FALLBACK_DETAIL_SJ');
  const deliveryMode = propDeliveryMode !== undefined ? propDeliveryMode : internalDeliveryMode;
  const setDeliveryMode = (mode: SalesDeliveryMode) => {
    setInternalDeliveryMode(mode);
    onDeliveryModeChange?.(mode);
  };
  const [internalIncludeMonthlyRecap, setInternalIncludeMonthlyRecap] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('blackeye_sales_monthly_recap');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const includeMonthlyRecap =
    propIncludeMonthlyRecap !== undefined
      ? propIncludeMonthlyRecap
      : internalIncludeMonthlyRecap;
  const setIncludeMonthlyRecap = (enabled: boolean) => {
    setInternalIncludeMonthlyRecap(enabled);
    onIncludeMonthlyRecapChange?.(enabled);
    try {
      localStorage.setItem('blackeye_sales_monthly_recap', String(enabled));
    } catch {
      // ignore
    }
  };
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isDisplayMenuOpen, setIsDisplayMenuOpen] = useState(false);
  const [showSummarySection, setShowSummarySection] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('blackeye_sales_summary_visible');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [summaryTab, setSummaryTab] = useState<'SUMMARY' | 'MONTHLY' | 'ALL'>(() => {
    try {
      const saved = localStorage.getItem('blackeye_sales_summary_tab');
      if (saved === 'SUMMARY' || saved === 'MONTHLY' || saved === 'ALL') {
        return saved;
      }
      if (saved === 'FLUTE' || saved === 'K200' || saved === 'K275') {
        return 'SUMMARY';
      }
    } catch {
      // ignore
    }
    return 'SUMMARY';
  });
  const [monthlyViewMode, setMonthlyViewMode] = useState<'BOTH' | 'ORDER' | 'DELIVERY'>('BOTH');
  const [isCustomerModalOpen, setIsCustomerModalOpen] = useState(false);
  const [customerDataVersion, setCustomerDataVersion] = useState(0);
  const [showMonthlyDrilldown, setShowMonthlyDrilldown] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('blackeye_sales_monthly_drilldown');
      return saved === 'true';
    } catch {
      return false;
    }
  });
  const [expandedOrderMonthKey, setExpandedOrderMonthKey] = useState<string | null>(null);
  const [expandedDeliveryMonthKey, setExpandedDeliveryMonthKey] = useState<string | null>(null);

  const exportMenuRef = React.useRef<HTMLDivElement>(null);
  const displayMenuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    try {
      localStorage.setItem('blackeye_sales_monthly_drilldown', String(showMonthlyDrilldown));
    } catch {
      // ignore
    }
  }, [showMonthlyDrilldown]);

  React.useEffect(() => {
    try {
      localStorage.setItem('blackeye_sales_summary_visible', String(showSummarySection));
    } catch {
      // ignore
    }
  }, [showSummarySection]);

  React.useEffect(() => {
    try {
      localStorage.setItem('blackeye_sales_summary_tab', summaryTab);
    } catch {
      // ignore
    }
  }, [summaryTab]);

  React.useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setIsExportMenuOpen(false);
      }
      if (displayMenuRef.current && !displayMenuRef.current.contains(e.target as Node)) {
        setIsDisplayMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Listen to customer data updates from modal / localStorage
  React.useEffect(() => {
    const handleUpdate = () => {
      setCustomerDataVersion((v) => v + 1);
    };
    window.addEventListener('customer-data-updated', handleUpdate);
    return () => window.removeEventListener('customer-data-updated', handleUpdate);
  }, []);

  // Customer Name extracted from data
  const customerName = useMemo(() => {
    if (!data || data.length === 0) return 'PURBAYASA';
    const found = data.find((d) => d.customerName && d.customerName.trim());
    return found?.customerName ? found.customerName.toUpperCase() : 'PURBAYASA';
  }, [data]);

  // Flattened Sales Rows from parser engine (with natural alphanumeric sorting, delivery mode, and customer version support)
  const allSalesRows = useMemo(() => {
    // Note: customerDataVersion is used in deps to re-flatten with newest customer names
    return flattenSalesOrderRows(data, 'ALL', sortByPoAsc, deliveryMode);
  }, [data, sortByPoAsc, deliveryMode, customerDataVersion]);

  // List of unique Customers found in current dataset
  const availableCustomers = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number }>();
    allSalesRows.forEach((r) => {
      const name = r.customerName || 'CUSTOMER';
      const code = r.customerCode || '-';
      if (!map.has(name)) {
        map.set(name, { code, name, count: 0 });
      }
      map.get(name)!.count += 1;
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
  }, [allSalesRows, customerDataVersion]);

  // Detected customer codes from articles that are not yet in Data Customer
  const unregisteredCustomerCodes = useMemo(() => {
    const mappings = getCustomerMappings();
    const knownCodes = new Set(mappings.map((m) => m.code.toUpperCase()));
    const unknown = new Set<string>();
    allSalesRows.forEach((r) => {
      if (r.customerCode && r.customerCode !== '-' && !knownCodes.has(r.customerCode.toUpperCase())) {
        unknown.add(r.customerCode.toUpperCase());
      }
    });
    return Array.from(unknown);
  }, [allSalesRows, customerDataVersion]);

  // Available Flute types present in this dataset
  const availableFlutes = useMemo(() => {
    const set = new Set<string>();
    allSalesRows.forEach((r) => {
      if (r.flute && r.flute !== '-') {
        set.add(r.flute.toUpperCase());
      }
    });
    return Array.from(set).sort();
  }, [allSalesRows]);

  // Filtered rows based on Search, Customer, CO Status, Flute, and Substance K200
  const filteredRows = useMemo(() => {
    return allSalesRows.filter((r) => {
      // Customer filter
      if (customerFilter !== 'ALL') {
        const rowCustName = (r.customerName || '').toUpperCase();
        const rowCustCode = (r.customerCode || '').toUpperCase();
        if (rowCustName !== customerFilter.toUpperCase() && rowCustCode !== customerFilter.toUpperCase()) {
          return false;
        }
      }

      // CO filter
      if (coFilter === 'OPEN' && r.coStatus !== 'OPEN') return false;
      if (coFilter === 'CLOSED' && r.coStatus !== 'CLOSED') return false;

      // Flute filter
      if (fluteFilter !== 'ALL') {
        const rowFlute = (r.flute || '').toUpperCase();
        if (rowFlute !== fluteFilter.toUpperCase()) return false;
      }

      // Substance K200 & K275 Filter
      if (substanceK200Filter === 'K200_ALL' && !r.isK200) return false;
      if (substanceK200Filter === 'K200_SW' && r.k200Type !== 'K200_SW') return false;
      if (substanceK200Filter === 'K200_DW' && r.k200Type !== 'K200_DW') return false;
      if (substanceK200Filter === 'NON_K200' && r.isK200) return false;
      if (substanceK200Filter === 'K275_ALL' && !r.isK275) return false;
      if (substanceK200Filter === 'K275_SW' && r.k275Type !== 'K275_SW') return false;
      if (substanceK200Filter === 'K275_DW' && r.k275Type !== 'K275_DW') return false;

      // Search term
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const match =
          (r.customerName && r.customerName.toLowerCase().includes(query)) ||
          (r.customerCode && r.customerCode.toLowerCase().includes(query)) ||
          (r.dateReceivePO && r.dateReceivePO.toLowerCase().includes(query)) ||
          r.noPO.toLowerCase().includes(query) ||
          r.artikel.toLowerCase().includes(query) ||
          r.itemName.toLowerCase().includes(query) ||
          r.substance.toLowerCase().includes(query) ||
          r.flute.toLowerCase().includes(query) ||
          r.coNumber.toLowerCase().includes(query) ||
          r.deliveryDate.toLowerCase().includes(query) ||
          (r.noSJ && r.noSJ.toLowerCase().includes(query)) ||
          (r.actualDeliveryDate && r.actualDeliveryDate.toLowerCase().includes(query));
        if (!match) return false;
      }

      return true;
    });
  }, [allSalesRows, customerFilter, coFilter, fluteFilter, substanceK200Filter, searchTerm]);

  // Totals computed from the filtered set
  const totals = useMemo(() => {
    let sumQtyPcs = 0;
    let sumQtyKg = 0;
    let sumQtyDelivery = 0;
    let sumKgDelivery = 0;
    let sumActualQtyDelivery = 0;
    let sumActualKgDelivery = 0;
    let sumSisaOsPcs = 0;
    let sumSisaOsKg = 0;
    const uniquePos = new Set<string>();
    const uniqueArtikels = new Set<string>();
    const uniqueSJs = new Set<string>();

    // Singlewall (B, C, E) & Doublewall (BC) breakdown
    const swUniquePos = new Set<string>();
    const swUniqueArtikels = new Set<string>();
    const swUniqueSJs = new Set<string>();
    let swQtyPcs = 0;
    let swQtyKg = 0;
    let swQtyDelivery = 0;
    let swKgDelivery = 0;
    let swActualQtyDelivery = 0;
    let swActualKgDelivery = 0;

    const dwUniquePos = new Set<string>();
    const dwUniqueArtikels = new Set<string>();
    const dwUniqueSJs = new Set<string>();
    let dwQtyPcs = 0;
    let dwQtyKg = 0;
    let dwQtyDelivery = 0;
    let dwKgDelivery = 0;
    let dwActualQtyDelivery = 0;
    let dwActualKgDelivery = 0;

    // K200 specific breakdown: K200 SW (Kuning) & K200 DW (Biru)
    const k200SwUniquePos = new Set<string>();
    const k200SwUniqueArtikels = new Set<string>();
    const k200SwUniqueSJs = new Set<string>();
    let k200SwQtyPcs = 0;
    let k200SwQtyKg = 0;
    let k200SwQtyDelivery = 0;
    let k200SwKgDelivery = 0;
    let k200SwActualQtyDelivery = 0;
    let k200SwActualKgDelivery = 0;

    const k200DwUniquePos = new Set<string>();
    const k200DwUniqueArtikels = new Set<string>();
    const k200DwUniqueSJs = new Set<string>();
    let k200DwQtyPcs = 0;
    let k200DwQtyKg = 0;
    let k200DwQtyDelivery = 0;
    let k200DwKgDelivery = 0;
    let k200DwActualQtyDelivery = 0;
    let k200DwActualKgDelivery = 0;

    const nonK200UniquePos = new Set<string>();
    const nonK200UniqueArtikels = new Set<string>();
    const nonK200UniqueSJs = new Set<string>();
    let nonK200QtyPcs = 0;
    let nonK200QtyKg = 0;
    let nonK200QtyDelivery = 0;
    let nonK200KgDelivery = 0;
    let nonK200ActualQtyDelivery = 0;
    let nonK200ActualKgDelivery = 0;

    // K275 specific breakdown: K275 SW & K275 DW
    const k275SwUniquePos = new Set<string>();
    const k275SwUniqueArtikels = new Set<string>();
    const k275SwUniqueSJs = new Set<string>();
    let k275SwQtyPcs = 0;
    let k275SwQtyKg = 0;
    let k275SwQtyDelivery = 0;
    let k275SwKgDelivery = 0;
    let k275SwActualQtyDelivery = 0;
    let k275SwActualKgDelivery = 0;

    const k275DwUniquePos = new Set<string>();
    const k275DwUniqueArtikels = new Set<string>();
    const k275DwUniqueSJs = new Set<string>();
    let k275DwQtyPcs = 0;
    let k275DwQtyKg = 0;
    let k275DwQtyDelivery = 0;
    let k275DwKgDelivery = 0;
    let k275DwActualQtyDelivery = 0;
    let k275DwActualKgDelivery = 0;

    const nonK275UniquePos = new Set<string>();
    const nonK275UniqueArtikels = new Set<string>();
    const nonK275UniqueSJs = new Set<string>();
    let nonK275QtyPcs = 0;
    let nonK275QtyKg = 0;
    let nonK275QtyDelivery = 0;
    let nonK275KgDelivery = 0;
    let nonK275ActualQtyDelivery = 0;
    let nonK275ActualKgDelivery = 0;

    // Dedicated E Flute tracking
    const eFluteUniquePos = new Set<string>();
    const eFluteUniqueArtikels = new Set<string>();
    const eFluteUniqueSJs = new Set<string>();
    let eFluteQtyPcs = 0;
    let eFluteQtyKg = 0;
    let eFluteQtyDelivery = 0;
    let eFluteKgDelivery = 0;
    let eFluteActualQtyDelivery = 0;
    let eFluteActualKgDelivery = 0;

    filteredRows.forEach((r) => {
      const cleanFlute = String(r.flute || '').trim().toUpperCase();
      const isDW = cleanFlute === 'BC';
      const isE = cleanFlute === 'E';
      const isK = Boolean(r.isK200);
      const isK275 = Boolean(r.isK275);

      if (r.noPO && r.noPO !== '-') {
        uniquePos.add(r.noPO);
        if (isDW) dwUniquePos.add(r.noPO);
        else swUniquePos.add(r.noPO);
        if (isE) eFluteUniquePos.add(r.noPO);

        if (isK) {
          if (isDW) k200DwUniquePos.add(r.noPO);
          else k200SwUniquePos.add(r.noPO);
        } else {
          nonK200UniquePos.add(r.noPO);
        }

        if (isK275) {
          if (isDW) k275DwUniquePos.add(r.noPO);
          else k275SwUniquePos.add(r.noPO);
        } else {
          nonK275UniquePos.add(r.noPO);
        }
      }

      if (r.artikel && r.artikel !== '-') {
        uniqueArtikels.add(r.artikel);
        if (isDW) dwUniqueArtikels.add(r.artikel);
        else swUniqueArtikels.add(r.artikel);
        if (isE) eFluteUniqueArtikels.add(r.artikel);

        if (isK) {
          if (isDW) k200DwUniqueArtikels.add(r.artikel);
          else k200SwUniqueArtikels.add(r.artikel);
        } else {
          nonK200UniqueArtikels.add(r.artikel);
        }

        if (isK275) {
          if (isDW) k275DwUniqueArtikels.add(r.artikel);
          else k275SwUniqueArtikels.add(r.artikel);
        } else {
          nonK275UniqueArtikels.add(r.artikel);
        }
      }

      if (r.noSJ && r.noSJ !== '-') {
        uniqueSJs.add(r.noSJ);
        if (isDW) dwUniqueSJs.add(r.noSJ);
        else swUniqueSJs.add(r.noSJ);
        if (isE) eFluteUniqueSJs.add(r.noSJ);

        if (isK) {
          if (isDW) k200DwUniqueSJs.add(r.noSJ);
          else k200SwUniqueSJs.add(r.noSJ);
        } else {
          nonK200UniqueSJs.add(r.noSJ);
        }

        if (isK275) {
          if (isDW) k275DwUniqueSJs.add(r.noSJ);
          else k275SwUniqueSJs.add(r.noSJ);
        } else {
          nonK275UniqueSJs.add(r.noSJ);
        }
      }

      if (typeof r.qtyPcs === 'number') {
        sumQtyPcs += r.qtyPcs;
        if (isDW) dwQtyPcs += r.qtyPcs;
        else swQtyPcs += r.qtyPcs;
        if (isE) eFluteQtyPcs += r.qtyPcs;

        if (isK) {
          if (isDW) k200DwQtyPcs += r.qtyPcs;
          else k200SwQtyPcs += r.qtyPcs;
        } else {
          nonK200QtyPcs += r.qtyPcs;
        }

        if (isK275) {
          if (isDW) k275DwQtyPcs += r.qtyPcs;
          else k275SwQtyPcs += r.qtyPcs;
        } else {
          nonK275QtyPcs += r.qtyPcs;
        }
      }

      if (typeof r.qtyKg === 'number') {
        sumQtyKg += r.qtyKg;
        if (isDW) dwQtyKg += r.qtyKg;
        else swQtyKg += r.qtyKg;
        if (isE) eFluteQtyKg += r.qtyKg;

        if (isK) {
          if (isDW) k200DwQtyKg += r.qtyKg;
          else k200SwQtyKg += r.qtyKg;
        } else {
          nonK200QtyKg += r.qtyKg;
        }

        if (isK275) {
          if (isDW) k275DwQtyKg += r.qtyKg;
          else k275SwQtyKg += r.qtyKg;
        } else {
          nonK275QtyKg += r.qtyKg;
        }
      }

      if (typeof r.qtyDelivery === 'number') {
        sumQtyDelivery += r.qtyDelivery;
        if (isDW) dwQtyDelivery += r.qtyDelivery;
        else swQtyDelivery += r.qtyDelivery;
        if (isE) eFluteQtyDelivery += r.qtyDelivery;

        if (isK) {
          if (isDW) k200DwQtyDelivery += r.qtyDelivery;
          else k200SwQtyDelivery += r.qtyDelivery;
        } else {
          nonK200QtyDelivery += r.qtyDelivery;
        }

        if (isK275) {
          if (isDW) k275DwQtyDelivery += r.qtyDelivery;
          else k275SwQtyDelivery += r.qtyDelivery;
        } else {
          nonK275QtyDelivery += r.qtyDelivery;
        }
      }

      if (typeof r.kgDelivery === 'number') {
        sumKgDelivery += r.kgDelivery;
        if (isDW) dwKgDelivery += r.kgDelivery;
        else swKgDelivery += r.kgDelivery;
        if (isE) eFluteKgDelivery += r.kgDelivery;

        if (isK) {
          if (isDW) k200DwKgDelivery += r.kgDelivery;
          else k200SwKgDelivery += r.kgDelivery;
        } else {
          nonK200KgDelivery += r.kgDelivery;
        }

        if (isK275) {
          if (isDW) k275DwKgDelivery += r.kgDelivery;
          else k275SwKgDelivery += r.kgDelivery;
        } else {
          nonK275KgDelivery += r.kgDelivery;
        }
      }

      if (typeof r.actualQtyDelivery === 'number') {
        sumActualQtyDelivery += r.actualQtyDelivery;
        if (isDW) dwActualQtyDelivery += r.actualQtyDelivery;
        else swActualQtyDelivery += r.actualQtyDelivery;
        if (isE) eFluteActualQtyDelivery += r.actualQtyDelivery;

        if (isK) {
          if (isDW) k200DwActualQtyDelivery += r.actualQtyDelivery;
          else k200SwActualQtyDelivery += r.actualQtyDelivery;
        } else {
          nonK200ActualQtyDelivery += r.actualQtyDelivery;
        }

        if (isK275) {
          if (isDW) k275DwActualQtyDelivery += r.actualQtyDelivery;
          else k275SwActualQtyDelivery += r.actualQtyDelivery;
        } else {
          nonK275ActualQtyDelivery += r.actualQtyDelivery;
        }
      }

      if (typeof r.actualKgDelivery === 'number') {
        sumActualKgDelivery += r.actualKgDelivery;
        if (isDW) dwActualKgDelivery += r.actualKgDelivery;
        else swActualKgDelivery += r.actualKgDelivery;
        if (isE) eFluteActualKgDelivery += r.actualKgDelivery;

        if (isK) {
          if (isDW) k200DwActualKgDelivery += r.actualKgDelivery;
          else k200SwActualKgDelivery += r.actualKgDelivery;
        } else {
          nonK200ActualKgDelivery += r.actualKgDelivery;
        }

        if (isK275) {
          if (isDW) k275DwActualKgDelivery += r.actualKgDelivery;
          else k275SwActualKgDelivery += r.actualKgDelivery;
        } else {
          nonK275ActualKgDelivery += r.actualKgDelivery;
        }
      }

      if (typeof r.sisaOsPcs === 'number') {
        sumSisaOsPcs += r.sisaOsPcs;
      }

      if (typeof r.sisaOsKg === 'number') {
        sumSisaOsKg += r.sisaOsKg;
      }
    });

    const k200TotalQtyPcs = k200SwQtyPcs + k200DwQtyPcs;
    const k200TotalQtyKg = k200SwQtyKg + k200DwQtyKg;
    const k200TotalQtyDelivery = k200SwQtyDelivery + k200DwQtyDelivery;
    const k200TotalKgDelivery = k200SwKgDelivery + k200DwKgDelivery;
    const k200TotalActualQtyDelivery = k200SwActualQtyDelivery + k200DwActualQtyDelivery;
    const k200TotalActualKgDelivery = k200SwActualKgDelivery + k200DwActualKgDelivery;

    const k275TotalQtyPcs = k275SwQtyPcs + k275DwQtyPcs;
    const k275TotalQtyKg = k275SwQtyKg + k275DwQtyKg;
    const k275TotalQtyDelivery = k275SwQtyDelivery + k275DwQtyDelivery;
    const k275TotalKgDelivery = k275SwKgDelivery + k275DwKgDelivery;
    const k275TotalActualQtyDelivery = k275SwActualQtyDelivery + k275DwActualQtyDelivery;
    const k275TotalActualKgDelivery = k275SwActualKgDelivery + k275DwActualKgDelivery;

    return {
      totalPos: uniquePos.size,
      totalArtikels: uniqueArtikels.size,
      totalSJs: uniqueSJs.size,
      totalRows: filteredRows.length,
      sumQtyPcs,
      sumQtyKg,
      sumQtyDelivery,
      sumKgDelivery,
      sumActualQtyDelivery,
      sumActualKgDelivery,
      sumSisaOsPcs,
      sumSisaOsKg,
      sw: {
        totalPos: swUniquePos.size,
        totalArtikels: swUniqueArtikels.size,
        totalSJs: swUniqueSJs.size,
        sumQtyPcs: swQtyPcs,
        sumQtyKg: swQtyKg,
        sumQtyDelivery: swQtyDelivery,
        sumKgDelivery: swKgDelivery,
        sumActualQtyDelivery: swActualQtyDelivery,
        sumActualKgDelivery: swActualKgDelivery,
      },
      dw: {
        totalPos: dwUniquePos.size,
        totalArtikels: dwUniqueArtikels.size,
        totalSJs: dwUniqueSJs.size,
        sumQtyPcs: dwQtyPcs,
        sumQtyKg: dwQtyKg,
        sumQtyDelivery: dwQtyDelivery,
        sumKgDelivery: dwKgDelivery,
        sumActualQtyDelivery: dwActualQtyDelivery,
        sumActualKgDelivery: dwActualKgDelivery,
      },
      eFlute: {
        totalPos: eFluteUniquePos.size,
        totalArtikels: eFluteUniqueArtikels.size,
        totalSJs: eFluteUniqueSJs.size,
        sumQtyPcs: eFluteQtyPcs,
        sumQtyKg: eFluteQtyKg,
        sumQtyDelivery: eFluteQtyDelivery,
        sumKgDelivery: eFluteKgDelivery,
        sumActualQtyDelivery: eFluteActualQtyDelivery,
        sumActualKgDelivery: eFluteActualKgDelivery,
        percentQtyPcs: sumQtyPcs > 0 ? (eFluteQtyPcs / sumQtyPcs) * 100 : 0,
        percentQtyKg: sumQtyKg > 0 ? (eFluteQtyKg / sumQtyKg) * 100 : 0,
      },
      k200Sw: {
        totalPos: k200SwUniquePos.size,
        totalArtikels: k200SwUniqueArtikels.size,
        totalSJs: k200SwUniqueSJs.size,
        sumQtyPcs: k200SwQtyPcs,
        sumQtyKg: k200SwQtyKg,
        sumQtyDelivery: k200SwQtyDelivery,
        sumKgDelivery: k200SwKgDelivery,
        sumActualQtyDelivery: k200SwActualQtyDelivery,
        sumActualKgDelivery: k200SwActualKgDelivery,
        percentQtyPcs: sumQtyPcs > 0 ? (k200SwQtyPcs / sumQtyPcs) * 100 : 0,
        percentQtyKg: sumQtyKg > 0 ? (k200SwQtyKg / sumQtyKg) * 100 : 0,
      },
      k200Dw: {
        totalPos: k200DwUniquePos.size,
        totalArtikels: k200DwUniqueArtikels.size,
        totalSJs: k200DwUniqueSJs.size,
        sumQtyPcs: k200DwQtyPcs,
        sumQtyKg: k200DwQtyKg,
        sumQtyDelivery: k200DwQtyDelivery,
        sumKgDelivery: k200DwKgDelivery,
        sumActualQtyDelivery: k200DwActualQtyDelivery,
        sumActualKgDelivery: k200DwActualKgDelivery,
        percentQtyPcs: sumQtyPcs > 0 ? (k200DwQtyPcs / sumQtyPcs) * 100 : 0,
        percentQtyKg: sumQtyKg > 0 ? (k200DwQtyKg / sumQtyKg) * 100 : 0,
      },
      k200Total: {
        totalPos: new Set([...k200SwUniquePos, ...k200DwUniquePos]).size,
        totalArtikels: new Set([...k200SwUniqueArtikels, ...k200DwUniqueArtikels]).size,
        totalSJs: new Set([...k200SwUniqueSJs, ...k200DwUniqueSJs]).size,
        sumQtyPcs: k200TotalQtyPcs,
        sumQtyKg: k200TotalQtyKg,
        sumQtyDelivery: k200TotalQtyDelivery,
        sumKgDelivery: k200TotalKgDelivery,
        sumActualQtyDelivery: k200TotalActualQtyDelivery,
        sumActualKgDelivery: k200TotalActualKgDelivery,
        percentQtyPcs: sumQtyPcs > 0 ? (k200TotalQtyPcs / sumQtyPcs) * 100 : 0,
        percentQtyKg: sumQtyKg > 0 ? (k200TotalQtyKg / sumQtyKg) * 100 : 0,
      },
      nonK200: {
        totalPos: nonK200UniquePos.size,
        totalArtikels: nonK200UniqueArtikels.size,
        totalSJs: nonK200UniqueSJs.size,
        sumQtyPcs: nonK200QtyPcs,
        sumQtyKg: nonK200QtyKg,
        sumQtyDelivery: nonK200QtyDelivery,
        sumKgDelivery: nonK200KgDelivery,
        sumActualQtyDelivery: nonK200ActualQtyDelivery,
        sumActualKgDelivery: nonK200ActualKgDelivery,
        percentQtyPcs: sumQtyPcs > 0 ? (nonK200QtyPcs / sumQtyPcs) * 100 : 0,
        percentQtyKg: sumQtyKg > 0 ? (nonK200QtyKg / sumQtyKg) * 100 : 0,
      },
      k275Sw: {
        totalPos: k275SwUniquePos.size,
        totalArtikels: k275SwUniqueArtikels.size,
        totalSJs: k275SwUniqueSJs.size,
        sumQtyPcs: k275SwQtyPcs,
        sumQtyKg: k275SwQtyKg,
        sumQtyDelivery: k275SwQtyDelivery,
        sumKgDelivery: k275SwKgDelivery,
        sumActualQtyDelivery: k275SwActualQtyDelivery,
        sumActualKgDelivery: k275SwActualKgDelivery,
        percentQtyPcs: sumQtyPcs > 0 ? (k275SwQtyPcs / sumQtyPcs) * 100 : 0,
        percentQtyKg: sumQtyKg > 0 ? (k275SwQtyKg / sumQtyKg) * 100 : 0,
      },
      k275Dw: {
        totalPos: k275DwUniquePos.size,
        totalArtikels: k275DwUniqueArtikels.size,
        totalSJs: k275DwUniqueSJs.size,
        sumQtyPcs: k275DwQtyPcs,
        sumQtyKg: k275DwQtyKg,
        sumQtyDelivery: k275DwQtyDelivery,
        sumKgDelivery: k275DwKgDelivery,
        sumActualQtyDelivery: k275DwActualQtyDelivery,
        sumActualKgDelivery: k275DwActualKgDelivery,
        percentQtyPcs: sumQtyPcs > 0 ? (k275DwQtyPcs / sumQtyPcs) * 100 : 0,
        percentQtyKg: sumQtyKg > 0 ? (k275DwQtyKg / sumQtyKg) * 100 : 0,
      },
      k275Total: {
        totalPos: new Set([...k275SwUniquePos, ...k275DwUniquePos]).size,
        totalArtikels: new Set([...k275SwUniqueArtikels, ...k275DwUniqueArtikels]).size,
        totalSJs: new Set([...k275SwUniqueSJs, ...k275DwUniqueSJs]).size,
        sumQtyPcs: k275TotalQtyPcs,
        sumQtyKg: k275TotalQtyKg,
        sumQtyDelivery: k275TotalQtyDelivery,
        sumKgDelivery: k275TotalKgDelivery,
        sumActualQtyDelivery: k275TotalActualQtyDelivery,
        sumActualKgDelivery: k275TotalActualKgDelivery,
        percentQtyPcs: sumQtyPcs > 0 ? (k275TotalQtyPcs / sumQtyPcs) * 100 : 0,
        percentQtyKg: sumQtyKg > 0 ? (k275TotalQtyKg / sumQtyKg) * 100 : 0,
      },
      nonK275: {
        totalPos: nonK275UniquePos.size,
        totalArtikels: nonK275UniqueArtikels.size,
        totalSJs: nonK275UniqueSJs.size,
        sumQtyPcs: nonK275QtyPcs,
        sumQtyKg: nonK275QtyKg,
        sumQtyDelivery: nonK275QtyDelivery,
        sumKgDelivery: nonK275KgDelivery,
        sumActualQtyDelivery: nonK275ActualQtyDelivery,
        sumActualKgDelivery: nonK275ActualKgDelivery,
        percentQtyPcs: sumQtyPcs > 0 ? (nonK275QtyPcs / sumQtyPcs) * 100 : 0,
        percentQtyKg: sumQtyKg > 0 ? (nonK275QtyKg / sumQtyKg) * 100 : 0,
      },
    };
  }, [filteredRows]);

  // Monthly recap computed from raw PO records matching the active filtered rows
  const matchingPoRecords = useMemo(() => {
    if (filteredRows.length === 0) return [];
    const activePoIds = new Set(filteredRows.map((r) => r.poRecordId));
    return data.filter((po, idx) => activePoIds.has(po.id || `po_rec_${idx + 1}`));
  }, [data, filteredRows]);

  const monthlyRecap = useMemo(() => {
    if (matchingPoRecords.length === 0) {
      return { ordersByMonth: [], deliveriesByMonth: [] };
    }
    return computeSalesOrderMonthlyRecap(matchingPoRecords, 'ALL');
  }, [matchingPoRecords]);

  const monthlyTotals = useMemo(() => {
    const sumBuckets = (buckets: typeof monthlyRecap.ordersByMonth) =>
      buckets.reduce(
        (acc, b) => ({
          poCount: acc.poCount + b.poCount,
          totalPcs: acc.totalPcs + b.totalPcs,
          totalKg: acc.totalKg + b.totalKg,
          k200Pcs: acc.k200Pcs + b.k200Pcs,
          k200Kg: acc.k200Kg + b.k200Kg,
          k275Pcs: acc.k275Pcs + b.k275Pcs,
          k275Kg: acc.k275Kg + b.k275Kg,
          comboPcs: acc.comboPcs + b.comboPcs,
          comboKg: acc.comboKg + b.comboKg,
          otherPcs: acc.otherPcs + b.otherPcs,
          otherKg: acc.otherKg + b.otherKg,
        }),
        {
          poCount: 0,
          totalPcs: 0,
          totalKg: 0,
          k200Pcs: 0,
          k200Kg: 0,
          k275Pcs: 0,
          k275Kg: 0,
          comboPcs: 0,
          comboKg: 0,
          otherPcs: 0,
          otherKg: 0,
        }
      );
    return {
      orders: sumBuckets(monthlyRecap.ordersByMonth),
      deliveries: sumBuckets(monthlyRecap.deliveriesByMonth),
    };
  }, [monthlyRecap]);

  // Lazy per-month drilldown details (computed only when user enables Rincian SJ/PO toggle)
  const monthlyDrilldownDetails = useMemo(() => {
    if (!showMonthlyDrilldown || matchingPoRecords.length === 0) {
      return {
        ordersByKey: new Map<
          string,
          {
            id: string;
            customerName: string;
            noPO: string;
            tanggal: string;
            artikel: string;
            itemDesc: string;
            substance: string;
            category: string;
            qtyPcs: number;
            qtyKg: number;
          }[]
        >(),
        deliveriesByKey: new Map<
          string,
          {
            id: string;
            customerName: string;
            noPO: string;
            noSJ: string;
            tanggal: string;
            artikel: string;
            itemDesc: string;
            substance: string;
            category: string;
            qtyPcs: number;
            qtyKg: number;
          }[]
        >(),
      };
    }

    const ordersByKey = new Map<string, any[]>();
    const deliveriesByKey = new Map<string, any[]>();

    matchingPoRecords.forEach((po, idx) => {
      const sub = po.PureSubstance || po.Substance || '';
      const isK200 = isK200Substance(sub) || isK200Substance(po.Substance);
      const isK275 = isK275Substance(sub) || isK275Substance(po.Substance);
      const category =
        isK200 && isK275
          ? 'Kombinasi K200+K275'
          : isK200
          ? 'K200 Only'
          : isK275
          ? 'K275 Only'
          : 'Lainnya';
      const custName = resolveCustomerInfo(po.Artikel || '', po.customerName).customerName || '-';
      const poId = po.id || `po_rec_${idx + 1}`;

      const poMonth = resolveMonthBucketInfo(po['Tanggal Input PO']);
      if (!ordersByKey.has(poMonth.sortKey)) ordersByKey.set(poMonth.sortKey, []);
      ordersByKey.get(poMonth.sortKey)!.push({
        id: `${poId}_ord`,
        customerName: custName,
        noPO: po['No PO'] || '-',
        tanggal: po['Tanggal Input PO'] || '-',
        artikel: po.Artikel || '-',
        itemDesc: po['Item Description'] || '-',
        substance: sub || '-',
        category,
        qtyPcs: Number(po['QTY PO (pcs)']) || 0,
        qtyKg: Number(po['Berat PO (KG)']) || 0,
      });

      const realDeliveries = (po.deliveries || []).filter(
        (d) => !d.isFallbackNoDelivery && d.noSJ && d.noSJ !== '-'
      );
      realDeliveries.forEach((d, sjIdx) => {
        const sjMonth = resolveMonthBucketInfo(d.tanggalKirim);
        if (!deliveriesByKey.has(sjMonth.sortKey)) deliveriesByKey.set(sjMonth.sortKey, []);
        deliveriesByKey.get(sjMonth.sortKey)!.push({
          id: `${poId}_sj_${sjIdx}`,
          customerName: custName,
          noPO: po['No PO'] || '-',
          noSJ: d.noSJ || '-',
          tanggal: d.tanggalKirim || '-',
          artikel: po.Artikel || '-',
          itemDesc: po['Item Description'] || '-',
          substance: sub || '-',
          category,
          qtyPcs: Number(d.qtyKirimPcs) || 0,
          qtyKg: Number(d.beratKirimKg) || 0,
        });
      });
    });

    return { ordersByKey, deliveriesByKey };
  }, [showMonthlyDrilldown, matchingPoRecords]);

  // Resolve active UI filter into Excel export scope
  const resolveActiveExportScope = (): SalesOrderExportScope => {
    if (fluteFilter.toUpperCase() === 'E') return 'E_FLUTE_ONLY';
    if (substanceK200Filter === 'K200_ALL') return 'K200_ONLY';
    if (substanceK200Filter === 'K200_SW') return 'K200_SW_ONLY';
    if (substanceK200Filter === 'K200_DW') return 'K200_DW_ONLY';
    if (substanceK200Filter === 'K275_ALL') return 'K275_ONLY';
    if (substanceK200Filter === 'K275_SW') return 'K275_SW_ONLY';
    if (substanceK200Filter === 'K275_DW') return 'K275_DW_ONLY';
    if (coFilter === 'OPEN') return 'OPEN_ONLY';
    if (coFilter === 'CLOSED') return 'CLOSED_ONLY';
    return 'ALL';
  };

  // Handle Export Excel
  const handleExport = (
    scope: SalesOrderExportScope = 'ALL',
    explicitSort?: boolean,
    explicitDeliveryMode?: SalesDeliveryMode
  ) => {
    setIsExportMenuOpen(false);
    const shouldSort = explicitSort !== undefined ? explicitSort : sortByPoAsc;
    const modeToUse = explicitDeliveryMode !== undefined ? explicitDeliveryMode : deliveryMode;

    const matchedRows = flattenSalesOrderRows(data, scope, shouldSort, modeToUse);
    if (matchedRows.length === 0) {
      haptic.error();
      if (onShareStatus) {
        onShareStatus(
          scope === 'E_FLUTE_ONLY'
            ? 'Tidak ada data E-Flute pada file aktif untuk diexport.'
            : 'Tidak ada data sesuai filter export pada file aktif.'
        );
      }
      return;
    }

    haptic.success();

    const outName = getSalesOrderExportFileName(fileName, scope, shouldSort, modeToUse);
    exportSalesOrderToExcel(data, scope, outName, shouldSort, modeToUse, includeMonthlyRecap);
    if (onShareStatus) {
      onShareStatus(`Export: ${outName}`);
    }
  };

  // Handle WhatsApp Share
  const handleShareWA = async (
    scope: SalesOrderExportScope = 'ALL',
    explicitSort?: boolean,
    explicitDeliveryMode?: SalesDeliveryMode
  ) => {
    setIsExportMenuOpen(false);
    const shouldSort = explicitSort !== undefined ? explicitSort : sortByPoAsc;
    const modeToUse = explicitDeliveryMode !== undefined ? explicitDeliveryMode : deliveryMode;

    const matchedRows = flattenSalesOrderRows(data, scope, shouldSort, modeToUse);
    if (matchedRows.length === 0) {
      haptic.error();
      if (onShareStatus) {
        onShareStatus(
          scope === 'E_FLUTE_ONLY'
            ? 'Tidak ada data E-Flute pada file aktif untuk dibagikan.'
            : 'Tidak ada data sesuai filter export untuk dibagikan.'
        );
      }
      return;
    }

    haptic.medium();
    const outName = getSalesOrderExportFileName(fileName, scope, shouldSort, modeToUse);
    const res = await shareSalesOrderExcelFileToWhatsApp(
      data,
      scope,
      outName,
      shouldSort,
      modeToUse,
      includeMonthlyRecap
    );
    if (onShareStatus) {
      onShareStatus(res.message);
    }
  };

  // Badge helper for Flute (Clean monochrome token, no rainbow pills)
  const getFluteBadge = (flute: string, isFallback: boolean = false) => {
    const clean = flute.trim().toUpperCase();
    const fallbackClass = isFallback ? 'opacity-60 font-medium' : 'font-semibold';
    return (
      <span
        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] bg-slate-100 text-slate-800 border border-slate-200 ${fallbackClass}`}
        title={
          clean === 'BC'
            ? 'Doublewall (5-Ply BC Flute)'
            : clean
            ? `Singlewall (3-Ply ${clean} Flute)`
            : undefined
        }
      >
        {clean || '-'}
      </span>
    );
  };

  const hasActiveFilter =
    searchTerm.trim() !== '' ||
    coFilter !== 'ALL' ||
    substanceK200Filter !== 'ALL' ||
    fluteFilter !== 'ALL' ||
    customerFilter !== 'ALL';

  const handleResetFilters = () => {
    haptic.selection();
    setSearchTerm('');
    setCoFilter('ALL');
    setSubstanceK200Filter('ALL');
    setFluteFilter('ALL');
    setCustomerFilter('ALL');
  };

  return (
    <div className="space-y-3">
      {/* Compact Header & Controls */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left: Compact Title & Inline Metadata */}
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-slate-500 shrink-0" />
              <h2 className="text-sm sm:text-[15px] font-semibold text-slate-900 truncate">
                {t.salesRecapTitle} — {customerName}
              </h2>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-mono tabular-nums whitespace-nowrap overflow-x-auto mt-0.5">
              <span>{filteredRows.length} {t.salesRowsUnit}</span>
              <span className="text-slate-300">·</span>
              <span>{totals.totalPos} {t.unitPoShort}</span>
              <span className="text-slate-300">·</span>
              <span>{totals.totalArtikels} {t.salesThArtikel}</span>
              <span className="text-slate-300">·</span>
              <span>{totals.totalSJs} {t.unitSJ}</span>
            </div>
          </div>

          {/* Right: Clean Minimalist Controls */}
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {/* Mode Switch */}
            <div className="bg-slate-100 p-0.5 rounded-lg border border-slate-200 inline-flex items-center">
              <button
                type="button"
                onClick={() => {
                  haptic.selection();
                  setDeliveryMode('FALLBACK_DETAIL_SJ');
                }}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  deliveryMode === 'FALLBACK_DETAIL_SJ'
                    ? 'bg-[#334155] text-white font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title={t.salesDetailPerSjTitle}
              >
                {t.salesDetailPerSj}
              </button>
              <button
                type="button"
                onClick={() => {
                  haptic.selection();
                  setDeliveryMode('TOTAL_ACCUMULATION');
                }}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  deliveryMode === 'TOTAL_ACCUMULATION'
                    ? 'bg-[#334155] text-white font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title={t.salesTotalAccumulationTitle}
              >
                {t.salesTotalAccumulation}
              </button>
            </div>

            {/* Data Customer */}
            <button
              type="button"
              onClick={() => {
                haptic.selection();
                setIsCustomerModalOpen(true);
              }}
              className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
              title={t.salesCustomerDataTitle}
            >
              <Users className="w-3.5 h-3.5 text-slate-500" />
              <span>{t.salesCustomerDataBtn}</span>
              {unregisteredCustomerCodes.length > 0 && (
                <span className="text-[10px] font-mono font-semibold text-amber-700">
                  (+{unregisteredCustomerCodes.length})
                </span>
              )}
            </button>

            {/* Tampilan & Opsi Slider Dropdown */}
            <div className="relative" ref={displayMenuRef}>
              <button
                type="button"
                onClick={() => setIsDisplayMenuOpen(!isDisplayMenuOpen)}
                className={`px-2.5 py-1.5 text-[11px] font-medium rounded-lg border inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  isDisplayMenuOpen
                    ? 'bg-slate-100 border-slate-300 text-slate-900'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
                title={t.salesDisplayOptionsHeader}
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                <span>{t.salesDisplayBtn}</span>
                <ChevronDown className={`w-3 h-3 text-slate-400 transition-transform ${isDisplayMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isDisplayMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-64 bg-white rounded-xl shadow-lg border border-slate-200 z-50 p-2 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                    {t.salesDisplayOptionsHeader}
                  </div>

                  {/* Slider Toggle: Urut No. PO */}
                  <button
                    type="button"
                    onClick={() => {
                      haptic.selection();
                      setSortByPoAsc(!sortByPoAsc);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <span className="text-[11px] font-medium text-slate-700">{t.salesSortPoAsc}</span>
                    <span
                      className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center ${
                        sortByPoAsc ? 'bg-[#334155] justify-end' : 'bg-slate-200 justify-start'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>

                  {/* Slider Toggle: Highlight K200 */}
                  <button
                    type="button"
                    onClick={() => {
                      haptic.selection();
                      setHighlightK200(!highlightK200);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <span className="text-[11px] font-medium text-slate-700">{t.salesHighlightK200}</span>
                    <span
                      className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center ${
                        highlightK200 ? 'bg-[#334155] justify-end' : 'bg-slate-200 justify-start'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>

                  {/* Slider Toggle: Ringkasan Flute & Substance */}
                  <button
                    type="button"
                    onClick={() => {
                      haptic.selection();
                      setShowSummarySection(!showSummarySection);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <span className="text-[11px] font-medium text-slate-700">{t.salesSummaryToggleLabel}</span>
                    <span
                      className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center ${
                        showSummarySection ? 'bg-[#334155] justify-end' : 'bg-slate-200 justify-start'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>

                  {/* Slider Toggle: Rekap Bulanan (1 Set Order + SJ) */}
                  <button
                    type="button"
                    onClick={() => {
                      haptic.selection();
                      setIncludeMonthlyRecap(!includeMonthlyRecap);
                    }}
                    className="w-full px-2 py-1.5 rounded-lg hover:bg-slate-50 flex items-center justify-between gap-2 text-left cursor-pointer"
                    title={t.salesMonthlyToggleSub}
                  >
                    <div>
                      <div className="text-[11px] font-medium text-slate-700">{t.salesMonthlyToggleLabel}</div>
                      <div className="text-[9px] text-slate-400">{t.salesMonthlyToggleSub}</div>
                    </div>
                    <span
                      className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                        includeMonthlyRecap ? 'bg-[#24612A] justify-end' : 'bg-slate-200 justify-start'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Share WA */}
            <button
              type="button"
              onClick={() => handleShareWA(resolveActiveExportScope())}
              className="px-2.5 py-1.5 text-[11px] font-medium rounded-lg bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              title={t.salesShareWaTitle}
            >
              <Share2 className="w-3.5 h-3.5 text-[#24612A]" />
              <span>{t.salesShareWaBtn}</span>
            </button>

            {/* Compact Export Split Button */}
            <div className="relative inline-flex rounded-lg" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => handleExport(resolveActiveExportScope())}
                className="px-2.5 py-1.5 text-[11px] font-semibold rounded-l-lg bg-[#334155] hover:bg-[#1E293B] text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-white/90" />
                <span>
                  {fluteFilter.toUpperCase() === 'E'
                    ? t.salesExportEFluteBtn
                    : substanceK200Filter === 'K275_ALL'
                    ? t.salesExportK275Btn
                    : t.salesExportBtn}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setIsExportMenuOpen(!isExportMenuOpen)}
                className="px-1.5 py-1.5 rounded-r-lg bg-[#334155] hover:bg-[#1E293B] text-white/90 border-l border-white/20 cursor-pointer transition-colors"
                title={t.salesExportBtn}
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {isExportMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-72 bg-white rounded-xl shadow-xl border border-slate-200 z-50 py-1.5 text-[11px] text-slate-800 max-h-[85vh] overflow-y-auto">
                  {/* Toggle 1 Set: Rekap Bulanan Order & SJ */}
                  <button
                    type="button"
                    onClick={() => {
                      haptic.selection();
                      setIncludeMonthlyRecap(!includeMonthlyRecap);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <div className="font-semibold text-slate-800">{t.salesMonthlyToggleLabel}</div>
                      <div className="text-[10px] text-slate-400">{t.salesMonthlyToggleSub}</div>
                    </div>
                    <span
                      className={`w-8 h-4.5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                        includeMonthlyRecap ? 'bg-[#24612A] justify-end' : 'bg-slate-200 justify-start'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
                    </span>
                  </button>

                  <div className="border-t border-slate-100 my-1" />
                  <div className="px-3 py-1 font-semibold text-slate-400 uppercase tracking-wider text-[10px]">
                    {t.salesSumModeHeader}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDeliveryMode('FALLBACK_DETAIL_SJ');
                      handleExport(resolveActiveExportScope(), undefined, 'FALLBACK_DETAIL_SJ');
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                      deliveryMode === 'FALLBACK_DETAIL_SJ' ? 'bg-slate-50 font-semibold text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    <span>{t.salesDetailPerSj}</span>
                    {deliveryMode === 'FALLBACK_DETAIL_SJ' && (
                      <span className="text-[10px] font-mono text-[#24612A] font-semibold">{t.salesActiveTag}</span>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDeliveryMode('TOTAL_ACCUMULATION');
                      handleExport(resolveActiveExportScope(), undefined, 'TOTAL_ACCUMULATION');
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                      deliveryMode === 'TOTAL_ACCUMULATION' ? 'bg-slate-50 font-semibold text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    <span>{t.salesTotalAccumulation}</span>
                    {deliveryMode === 'TOTAL_ACCUMULATION' && (
                      <span className="text-[10px] font-mono text-[#24612A] font-semibold">{t.salesActiveTag}</span>
                    )}
                  </button>

                  <div className="border-t border-slate-100 my-1" />
                  <div className="px-3 py-1 font-semibold text-slate-400 uppercase tracking-wider text-[10px]">
                    {t.salesPoOrderHeader}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSortByPoAsc(true);
                      handleExport(resolveActiveExportScope(), true);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                      sortByPoAsc ? 'bg-slate-50 font-semibold text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    <span className="flex items-center gap-1.5">
                      <ArrowDownAZ className="w-3.5 h-3.5 text-slate-500" />
                      <span>{t.salesSortPoAsc}</span>
                    </span>
                    {sortByPoAsc && <span className="text-[10px] font-mono text-[#24612A] font-semibold">A–Z</span>}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSortByPoAsc(false);
                      handleExport(resolveActiveExportScope(), false);
                    }}
                    className={`w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer ${
                      !sortByPoAsc ? 'bg-slate-50 font-semibold text-slate-900' : 'text-slate-600'
                    }`}
                  >
                    <span>{t.salesOriginalOrder}</span>
                    {!sortByPoAsc && <span className="text-[10px] font-mono text-slate-500">{t.salesOrigTag}</span>}
                  </button>

                  <div className="border-t border-slate-100 my-1" />
                  <div className="px-3 py-1 font-semibold text-slate-400 uppercase tracking-wider text-[10px]">
                    {t.salesFilterScopeHeader}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleExport('E_FLUTE_ONLY')}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer text-slate-800 font-medium"
                  >
                    <span>{t.salesEFluteOnlyOption}</span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {totals.eFlute.totalPos} {t.unitPoShort} · {totals.eFlute.sumQtyPcs.toLocaleString('id-ID')}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('K200_ONLY')}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer text-slate-700"
                  >
                    <span>{t.salesK200AllOption}</span>
                    <span className="text-[10px] font-mono text-slate-500">{totals.k200Total.totalPos} {t.unitPoShort}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('K200_SW_ONLY')}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer text-slate-700"
                  >
                    <span>{t.salesK200SwOption}</span>
                    <span className="text-[10px] font-mono text-slate-500">{totals.k200Sw.sumQtyPcs.toLocaleString('id-ID')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('K200_DW_ONLY')}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer text-slate-700"
                  >
                    <span>{t.salesK200DwOption}</span>
                    <span className="text-[10px] font-mono text-slate-500">{totals.k200Dw.sumQtyPcs.toLocaleString('id-ID')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('K275_ONLY')}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer text-slate-800 font-medium"
                  >
                    <span>{t.salesK275AllOption}</span>
                    <span className="text-[10px] font-mono text-slate-500">{totals.k275Total.sumQtyPcs.toLocaleString('id-ID')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('K275_SW_ONLY')}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer text-slate-700"
                  >
                    <span>{t.salesK275SwOption}</span>
                    <span className="text-[10px] font-mono text-slate-500">{totals.k275Sw.sumQtyPcs.toLocaleString('id-ID')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('K275_DW_ONLY')}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer text-slate-700"
                  >
                    <span>{t.salesK275DwOption}</span>
                    <span className="text-[10px] font-mono text-slate-500">{totals.k275Dw.sumQtyPcs.toLocaleString('id-ID')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('ALL')}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer text-slate-700"
                  >
                    <span>{t.salesAllRowsOption}</span>
                    <span className="text-[10px] font-mono text-slate-400">ALL</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('OPEN_ONLY')}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer text-slate-700"
                  >
                    <span>{t.salesOpenOnlyOption}</span>
                    <span className="text-[10px] font-mono text-[#24612A] font-semibold">OPEN</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport('CLOSED_ONLY')}
                    className="w-full text-left px-3 py-1.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer text-slate-700"
                  >
                    <span>{t.salesClosedOnlyOption}</span>
                    <span className="text-[10px] font-mono text-slate-500">CLOSED</span>
                  </button>

                  {onDownloadMasterCombined && totalFilesCount > 1 && (
                    <>
                      <div className="border-t border-slate-100 my-1" />
                      <button
                        type="button"
                        onClick={() => {
                          setIsExportMenuOpen(false);
                          onDownloadMasterCombined('ALL');
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-900 flex items-center justify-between cursor-pointer font-medium"
                      >
                        <span className="flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-[#24612A]" />
                          <span>{t.salesMergeMasterOption} ({totalFilesCount})</span>
                        </span>
                        <span className="text-[10px] font-mono text-[#24612A] font-semibold">MASTER</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIsExportMenuOpen(false);
                          onDownloadMasterCombined('E_FLUTE_ONLY');
                        }}
                        className="w-full text-left px-3 py-1.5 hover:bg-slate-50 text-slate-900 flex items-center justify-between cursor-pointer font-medium"
                      >
                        <span className="flex items-center gap-1.5">
                          <Layers className="w-3.5 h-3.5 text-[#24612A]" />
                          <span>{t.salesMergeMasterEFluteOption}</span>
                        </span>
                        <span className="text-[10px] font-mono text-[#24612A] font-semibold">E-FLUTE</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Unified Minimalist Key Metric Strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
        <div className="px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">{t.salesMetricTotalPo}</div>
          <div className="mt-0.5 flex items-baseline gap-1 font-mono tabular-nums">
            <span className="text-base sm:text-lg font-semibold text-slate-900">{totals.totalPos}</span>
            <span className="text-[10px] text-slate-400">{t.unitPoShort}</span>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-slate-400 mt-0.5">
            {totals.totalRows} {t.salesScheduleRowsUnit}
          </div>
        </div>

        <div className="px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">{t.salesMetricTotalArtikel}</div>
          <div className="mt-0.5 flex items-baseline gap-1 font-mono tabular-nums">
            <span className="text-base sm:text-lg font-semibold text-slate-900">{totals.totalArtikels}</span>
            <span className="text-[10px] text-slate-400">{t.unitItem}</span>
          </div>
          <div className="text-[10px] font-mono text-slate-400 mt-0.5 truncate">
            {t.salesDimensionSubtitle}
          </div>
        </div>

        <div className="px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">{t.salesMetricTotalQtyPo}</div>
          <div className="mt-0.5 flex items-baseline gap-1 font-mono tabular-nums">
            <span className="text-base sm:text-lg font-semibold text-slate-900">
              {totals.sumQtyPcs.toLocaleString('id-ID')}
            </span>
            <span className="text-[10px] text-slate-400">{t.unitPcs}</span>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-slate-400 mt-0.5">
            {totals.sumQtyKg.toLocaleString('id-ID')} {t.unitKg}
          </div>
        </div>

        <div className="px-3.5 py-2.5">
          <div className="text-[11px] font-medium text-slate-500">{t.salesMetricPlanning}</div>
          <div className="mt-0.5 flex items-baseline gap-1 font-mono tabular-nums">
            <span className="text-base sm:text-lg font-semibold text-slate-900">
              {totals.sumQtyDelivery.toLocaleString('id-ID')}
            </span>
            <span className="text-[10px] text-slate-400">{t.unitPcs}</span>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-slate-400 mt-0.5">
            {totals.sumKgDelivery.toLocaleString('id-ID')} {t.unitKg}
          </div>
        </div>

        <div className="px-3.5 py-2.5 col-span-2 sm:col-span-1">
          <div className="text-[11px] font-medium text-slate-500">{t.salesMetricRealization}</div>
          <div className="mt-0.5 flex items-baseline gap-1 font-mono tabular-nums">
            <span className="text-base sm:text-lg font-semibold text-[#24612A]">
              {totals.sumActualQtyDelivery.toLocaleString('id-ID')}
            </span>
            <span className="text-[10px] text-slate-400">{t.unitPcs}</span>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-slate-400 mt-0.5 flex items-center justify-between">
            <span>{totals.sumActualKgDelivery.toLocaleString('id-ID')} {t.unitKg}</span>
            <span>{totals.totalSJs} {t.unitSJ}</span>
          </div>
        </div>
      </div>

      {/* Ringkasan Flute, Substance & Rekap Bulanan */}
      <section className="space-y-4">
        {/* Clean Single-Row Section Header & Controls */}
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <h3 className="text-xs sm:text-[13px] font-semibold text-slate-900 whitespace-nowrap">
              {t.salesSummarySectionTitle}
            </h3>
            {showSummarySection ? (
              <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                {(
                  [
                    { key: 'SUMMARY', label: t.salesTabSummary },
                    { key: 'MONTHLY', label: `${t.salesTabMonthly}${includeMonthlyRecap ? '' : ' (OFF)'}` },
                    { key: 'ALL', label: t.salesTabAll },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setSummaryTab(tab.key)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      summaryTab === tab.key
                        ? 'bg-[#334155] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-500 flex-wrap">
                <span>SW {totals.sw.sumQtyPcs.toLocaleString('id-ID')}</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span>DW {totals.dw.sumQtyPcs.toLocaleString('id-ID')}</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span>K200 {totals.k200Total.sumQtyPcs.toLocaleString('id-ID')}</span>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span>K275 {totals.k275Total.sumQtyPcs.toLocaleString('id-ID')} {t.unitPcs}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {showSummarySection &&
              includeMonthlyRecap &&
              (summaryTab === 'ALL' || summaryTab === 'MONTHLY') && (
                <button
                  type="button"
                  onClick={() => {
                    haptic.selection();
                    const next = !showMonthlyDrilldown;
                    setShowMonthlyDrilldown(next);
                    if (!next) {
                      setExpandedOrderMonthKey(null);
                      setExpandedDeliveryMonthKey(null);
                    }
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    showMonthlyDrilldown
                      ? 'bg-[#24612A] text-white border-[#24612A]'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {t.salesDrilldownLabel}: {showMonthlyDrilldown ? 'ON' : 'OFF'}
                </button>
              )}

            <button
              type="button"
              onClick={() => {
                haptic.selection();
                setShowSummarySection(!showSummarySection);
              }}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 px-2.5 py-1 rounded-md hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{showSummarySection ? t.salesHideBtn : t.salesShowBtn}</span>
              {showSummarySection ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {showSummarySection && (
          <div className="space-y-5">
            {/* Band 1: Tipe Flute — Clean Unified Table with Dark Slate Header */}
            {(summaryTab === 'SUMMARY' || summaryTab === 'ALL') && (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between px-1">
                  <h4 className="text-xs font-semibold text-slate-900">{t.salesFluteSectionTitle}</h4>
                  <span className="text-[11px] text-slate-500">{t.salesFluteSectionSub}</span>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse table-fixed min-w-[640px]">
                      <colgroup>
                        <col className="w-[32%]" />
                        <col className="w-[14%]" />
                        <col className="w-[18%]" />
                        <col className="w-[18%]" />
                        <col className="w-[18%]" />
                      </colgroup>
                      <thead>
                        <tr className="bg-[#334155] text-white text-[11px]">
                          <th className="py-2.5 pl-4 pr-3 font-semibold">{t.salesFluteCatCol}</th>
                          <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">{t.salesColPoItem}</th>
                          <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">{t.salesColPoQty}</th>
                          <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">{t.salesColPlanning}</th>
                          <th className="py-2.5 pl-3 pr-4 text-right font-semibold whitespace-nowrap">{t.salesColDeliverySj}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/75 text-[13px]">
                        {[
                          {
                            title: t.salesSwLabel,
                            sub: 'Flute B, C, E · 3-Ply',
                            stats: totals.sw,
                          },
                          {
                            title: t.salesDwLabel,
                            sub: 'Flute BC · 5-Ply',
                            stats: totals.dw,
                          },
                          {
                            title: t.salesEFluteLabel,
                            sub: 'Flute E · 3-Ply',
                            stats: totals.eFlute,
                          },
                        ].map((row) => (
                          <tr key={row.title} className="even:bg-slate-50/45 hover:bg-slate-50 transition-colors">
                            <td className="py-2.5 pl-4 pr-3">
                              <div className="font-medium text-slate-900">{row.title}</div>
                              <div className="text-[11px] text-slate-500">{row.sub}</div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                              {row.stats.totalPos} · {row.stats.totalArtikels}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              <div className={`font-semibold ${row.stats.sumQtyPcs > 0 ? 'text-slate-900' : 'text-slate-300'}`}>
                                {row.stats.sumQtyPcs.toLocaleString('id-ID')}
                              </div>
                              <div className={`text-[11px] ${row.stats.sumQtyKg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                {row.stats.sumQtyKg.toLocaleString('id-ID')} {t.unitKg}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              <div className={`font-semibold ${row.stats.sumQtyDelivery > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                                {row.stats.sumQtyDelivery.toLocaleString('id-ID')}
                              </div>
                              <div className={`text-[11px] ${row.stats.sumKgDelivery > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                {row.stats.sumKgDelivery.toLocaleString('id-ID')} {t.unitKg}
                              </div>
                            </td>
                            <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums">
                              <div className={`font-semibold ${row.stats.sumActualQtyDelivery > 0 ? 'text-[#24612A]' : 'text-slate-300'}`}>
                                {row.stats.sumActualQtyDelivery.toLocaleString('id-ID')}
                              </div>
                              <div className={`text-[11px] ${row.stats.sumActualKgDelivery > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                {row.stats.sumActualKgDelivery.toLocaleString('id-ID')} {t.unitKg}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Band 2: Substance K200 & K275 — Unified 5-Column Table with Dark Slate Header */}
            {(summaryTab === 'SUMMARY' || summaryTab === 'ALL') && (
              <div className="space-y-2">
                <div className="flex items-baseline justify-between px-1">
                  <h4 className="text-xs font-semibold text-slate-900">{t.salesSubstanceSectionTitle}</h4>
                  <span className="text-[11px] text-slate-500">{t.salesSubstanceSectionSub}</span>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse table-fixed min-w-[640px]">
                      <colgroup>
                        <col className="w-[32%]" />
                        <col className="w-[14%]" />
                        <col className="w-[18%]" />
                        <col className="w-[18%]" />
                        <col className="w-[18%]" />
                      </colgroup>
                      <thead>
                        <tr className="bg-[#334155] text-white text-[11px]">
                          <th className="py-2.5 pl-4 pr-3 font-semibold">{t.salesSubstanceCatCol}</th>
                          <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">{t.salesColPoItem}</th>
                          <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">{t.salesColPoQty}</th>
                          <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">{t.salesColPlanning}</th>
                          <th className="py-2.5 pl-3 pr-4 text-right font-semibold whitespace-nowrap">{t.salesColDeliverySj}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/75 text-[13px]">
                        {[
                          { label: 'K200 Singlewall', sub: 'Flute B, C, E', stats: totals.k200Sw },
                          { label: 'K200 Doublewall', sub: 'Flute BC', stats: totals.k200Dw },
                        ].map((row) => (
                          <tr key={row.label} className="even:bg-slate-50/45 hover:bg-slate-50 transition-colors">
                            <td className="py-2.5 pl-4 pr-3">
                              <div className="font-medium text-slate-900">{row.label}</div>
                              <div className="text-[11px] text-slate-500">{row.sub}</div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                              {row.stats.totalPos} · {row.stats.totalArtikels}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              <div className={`font-semibold ${row.stats.sumQtyPcs > 0 ? 'text-slate-900' : 'text-slate-300'}`}>
                                {row.stats.sumQtyPcs.toLocaleString('id-ID')}
                              </div>
                              <div className={`text-[11px] ${row.stats.sumQtyKg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                {row.stats.sumQtyKg.toLocaleString('id-ID')} {t.unitKg}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              <div className={`font-semibold ${row.stats.sumQtyDelivery > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                                {row.stats.sumQtyDelivery.toLocaleString('id-ID')}
                              </div>
                              <div className={`text-[11px] ${row.stats.sumKgDelivery > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                {row.stats.sumKgDelivery.toLocaleString('id-ID')} {t.unitKg}
                              </div>
                            </td>
                            <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums">
                              <div className={`font-semibold ${row.stats.sumActualQtyDelivery > 0 ? 'text-[#24612A]' : 'text-slate-300'}`}>
                                {row.stats.sumActualQtyDelivery.toLocaleString('id-ID')}
                              </div>
                              <div className={`text-[11px] ${row.stats.sumActualKgDelivery > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                {row.stats.sumActualKgDelivery.toLocaleString('id-ID')} {t.unitKg}
                              </div>
                            </td>
                          </tr>
                        ))}

                        <tr className="bg-slate-100/90 border-y border-slate-300/80">
                          <td className="py-2.5 pl-4 pr-3">
                            <div className="font-semibold text-slate-900">Subtotal K200</div>
                            <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                              {totals.k200Total.percentQtyPcs.toFixed(1)}% {t.salesPercentOfTotalPo}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-medium text-slate-700 whitespace-nowrap">
                            {totals.k200Total.totalPos} {t.unitPoShort}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className={`font-semibold ${totals.k200Total.sumQtyPcs > 0 ? 'text-slate-900' : 'text-slate-300'}`}>
                              {totals.k200Total.sumQtyPcs.toLocaleString('id-ID')}
                            </div>
                            <div className={`text-[11px] ${totals.k200Total.sumQtyKg > 0 ? 'text-slate-600' : 'text-slate-300'}`}>
                              {totals.k200Total.sumQtyKg.toLocaleString('id-ID')} {t.unitKg}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className={`font-semibold ${totals.k200Total.sumQtyDelivery > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                              {totals.k200Total.sumQtyDelivery.toLocaleString('id-ID')}
                            </div>
                            <div className={`text-[11px] ${totals.k200Total.sumKgDelivery > 0 ? 'text-slate-600' : 'text-slate-300'}`}>
                              {totals.k200Total.sumKgDelivery.toLocaleString('id-ID')} {t.unitKg}
                            </div>
                          </td>
                          <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums">
                            <div className={`font-semibold ${totals.k200Total.sumActualQtyDelivery > 0 ? 'text-[#24612A]' : 'text-slate-300'}`}>
                              {totals.k200Total.sumActualQtyDelivery.toLocaleString('id-ID')}
                            </div>
                            <div className={`text-[11px] ${totals.k200Total.sumActualKgDelivery > 0 ? 'text-slate-600' : 'text-slate-300'}`}>
                              {totals.k200Total.sumActualKgDelivery.toLocaleString('id-ID')} {t.unitKg}
                            </div>
                          </td>
                        </tr>

                        {[
                          { label: 'K275 Singlewall', sub: 'Flute B, C, E', stats: totals.k275Sw },
                          { label: 'K275 Doublewall', sub: 'Flute BC', stats: totals.k275Dw },
                        ].map((row) => (
                          <tr key={row.label} className="even:bg-slate-50/45 hover:bg-slate-50 transition-colors">
                            <td className="py-2.5 pl-4 pr-3">
                              <div className="font-medium text-slate-900">{row.label}</div>
                              <div className="text-[11px] text-slate-500">{row.sub}</div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                              {row.stats.totalPos} · {row.stats.totalArtikels}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              <div className={`font-semibold ${row.stats.sumQtyPcs > 0 ? 'text-slate-900' : 'text-slate-300'}`}>
                                {row.stats.sumQtyPcs.toLocaleString('id-ID')}
                              </div>
                              <div className={`text-[11px] ${row.stats.sumQtyKg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                {row.stats.sumQtyKg.toLocaleString('id-ID')} {t.unitKg}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                              <div className={`font-semibold ${row.stats.sumQtyDelivery > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                                {row.stats.sumQtyDelivery.toLocaleString('id-ID')}
                              </div>
                              <div className={`text-[11px] ${row.stats.sumKgDelivery > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                {row.stats.sumKgDelivery.toLocaleString('id-ID')} {t.unitKg}
                              </div>
                            </td>
                            <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums">
                              <div className={`font-semibold ${row.stats.sumActualQtyDelivery > 0 ? 'text-[#24612A]' : 'text-slate-300'}`}>
                                {row.stats.sumActualQtyDelivery.toLocaleString('id-ID')}
                              </div>
                              <div className={`text-[11px] ${row.stats.sumActualKgDelivery > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                {row.stats.sumActualKgDelivery.toLocaleString('id-ID')} {t.unitKg}
                              </div>
                            </td>
                          </tr>
                        ))}

                        <tr className="bg-slate-100/90 border-t border-slate-300/80">
                          <td className="py-2.5 pl-4 pr-3">
                            <div className="font-semibold text-slate-900">Subtotal K275</div>
                            <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                              {totals.k275Total.percentQtyPcs.toFixed(1)}% {t.salesPercentOfTotalPo}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-xs font-medium text-slate-700 whitespace-nowrap">
                            {totals.k275Total.totalPos} {t.unitPoShort}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className={`font-semibold ${totals.k275Total.sumQtyPcs > 0 ? 'text-slate-900' : 'text-slate-300'}`}>
                              {totals.k275Total.sumQtyPcs.toLocaleString('id-ID')}
                            </div>
                            <div className={`text-[11px] ${totals.k275Total.sumQtyKg > 0 ? 'text-slate-600' : 'text-slate-300'}`}>
                              {totals.k275Total.sumQtyKg.toLocaleString('id-ID')} {t.unitKg}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                            <div className={`font-semibold ${totals.k275Total.sumQtyDelivery > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                              {totals.k275Total.sumQtyDelivery.toLocaleString('id-ID')}
                            </div>
                            <div className={`text-[11px] ${totals.k275Total.sumKgDelivery > 0 ? 'text-slate-600' : 'text-slate-300'}`}>
                              {totals.k275Total.sumKgDelivery.toLocaleString('id-ID')} {t.unitKg}
                            </div>
                          </td>
                          <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums">
                            <div className={`font-semibold ${totals.k275Total.sumActualQtyDelivery > 0 ? 'text-[#24612A]' : 'text-slate-300'}`}>
                              {totals.k275Total.sumActualQtyDelivery.toLocaleString('id-ID')}
                            </div>
                            <div className={`text-[11px] ${totals.k275Total.sumActualKgDelivery > 0 ? 'text-slate-600' : 'text-slate-300'}`}>
                              {totals.k275Total.sumActualKgDelivery.toLocaleString('id-ID')} {t.unitKg}
                            </div>
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}

            {/* Band 3: Rekap Bulanan 1 Set (Order Tgl Input PO + Realisasi Kiriman Base on SJ) */}
            {(summaryTab === 'MONTHLY' || summaryTab === 'ALL') && (
              <div className="space-y-4">
                {!includeMonthlyRecap ? (
                  <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-slate-600">
                    <span>{t.salesMonthlyDisabledMsg}</span>
                    <button
                      type="button"
                      onClick={() => {
                        haptic.selection();
                        setIncludeMonthlyRecap(true);
                      }}
                      className="px-3 py-1.5 rounded-md bg-[#334155] text-white font-medium hover:bg-[#1E293B] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      {t.salesEnableMonthlyBtn}
                    </button>
                  </div>
                ) : (
                  <>
                    {/* Monthly Filter Strip: Order / Kirim / Keduanya */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                      <div className="flex items-baseline gap-2">
                        <h4 className="text-xs font-semibold text-slate-900">{t.salesMonthlyTitle}</h4>
                        <span className="text-[11px] text-slate-500">{t.salesMonthlySub}</span>
                      </div>
                      <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
                        {(
                          [
                            { key: 'BOTH', label: t.salesMonthlyModeBoth },
                            { key: 'ORDER', label: t.salesMonthlyModeOrder },
                            { key: 'DELIVERY', label: t.salesMonthlyModeDelivery },
                          ] as const
                        ).map((mode) => (
                          <button
                            key={mode.key}
                            type="button"
                            onClick={() => setMonthlyViewMode(mode.key)}
                            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              monthlyViewMode === mode.key
                                ? 'bg-[#334155] text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {mode.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Table A: Akumulasi Order Tiap Bulan (Dark Slate #334155 Header) */}
                    {(monthlyViewMode === 'BOTH' || monthlyViewMode === 'ORDER') && (
                      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-800">
                            {t.salesMonthlyOrderTitle}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {monthlyRecap.ordersByMonth.length} {t.salesPeriodUnit}
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse table-fixed min-w-[780px]">
                            <colgroup>
                              <col className="w-[26%]" />
                              <col className="w-[15%]" />
                              <col className="w-[14.5%]" />
                              <col className="w-[14.5%]" />
                              <col className="w-[16%]" />
                              <col className="w-[14%]" />
                            </colgroup>
                            <thead>
                              <tr className="bg-[#334155] text-white text-[11px]">
                                <th className="py-2.5 pl-4 pr-3 font-semibold">{t.salesColMonthPeriod}</th>
                                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">{t.salesColTotalOrder}</th>
                                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">K200 Only</th>
                                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">K275 Only</th>
                                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">{t.salesColCombo}</th>
                                <th className="py-2.5 pl-3 pr-4 text-right font-semibold whitespace-nowrap">{t.salesColOther}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/75 text-[13px]">
                              {monthlyRecap.ordersByMonth.length === 0 ? (
                                <tr>
                                  <td colSpan={6} className="py-5 px-4 text-center text-xs text-slate-400">
                                    {t.salesNoMonthlyOrder}
                                  </td>
                                </tr>
                              ) : (
                                <>
                                  {monthlyRecap.ordersByMonth.map((b) => {
                                    const isExpanded =
                                      showMonthlyDrilldown && expandedOrderMonthKey === b.sortKey;
                                    const detailItems = isExpanded
                                      ? monthlyDrilldownDetails.ordersByKey.get(b.sortKey) || []
                                      : [];
                                    return (
                                      <React.Fragment key={b.sortKey}>
                                        <tr
                                          onClick={
                                            showMonthlyDrilldown
                                              ? () => {
                                                  haptic.selection();
                                                  setExpandedOrderMonthKey(isExpanded ? null : b.sortKey);
                                                }
                                              : undefined
                                          }
                                          className={`transition-colors even:bg-slate-50/45 ${
                                            showMonthlyDrilldown
                                              ? 'cursor-pointer hover:bg-slate-100/70'
                                              : 'hover:bg-slate-50'
                                          } ${isExpanded ? 'bg-slate-100/70' : ''}`}
                                        >
                                          <td className="py-2.5 pl-4 pr-3">
                                            <div className="flex items-center gap-1.5 font-medium text-slate-900">
                                              {showMonthlyDrilldown &&
                                                (isExpanded ? (
                                                  <ChevronUp className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                                ) : (
                                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                ))}
                                              <span className="truncate">{b.label}</span>
                                            </div>
                                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                              {b.poCount} {t.salesPoRowsUnit}
                                            </div>
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                            <div className={`font-semibold ${b.totalPcs > 0 ? 'text-slate-900' : 'text-slate-300'}`}>
                                              {b.totalPcs.toLocaleString('id-ID')}
                                            </div>
                                            <div className={`text-[11px] ${b.totalKg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                              {b.totalKg.toLocaleString('id-ID')} {t.unitKg}
                                            </div>
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                            <div className={`font-medium ${b.k200Pcs > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                                              {b.k200Pcs.toLocaleString('id-ID')}
                                            </div>
                                            <div className={`text-[11px] ${b.k200Kg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                              {b.k200Kg.toLocaleString('id-ID')} {t.unitKg}
                                            </div>
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                            <div className={`font-medium ${b.k275Pcs > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                                              {b.k275Pcs.toLocaleString('id-ID')}
                                            </div>
                                            <div className={`text-[11px] ${b.k275Kg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                              {b.k275Kg.toLocaleString('id-ID')} {t.unitKg}
                                            </div>
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                            <div className={`font-medium ${b.comboPcs > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                                              {b.comboPcs.toLocaleString('id-ID')}
                                            </div>
                                            <div className={`text-[11px] ${b.comboKg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                              {b.comboKg.toLocaleString('id-ID')} {t.unitKg}
                                            </div>
                                          </td>
                                          <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums">
                                            <div className={`font-medium ${b.otherPcs > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                                              {b.otherPcs.toLocaleString('id-ID')}
                                            </div>
                                            <div className={`text-[11px] ${b.otherKg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                              {b.otherKg.toLocaleString('id-ID')} {t.unitKg}
                                            </div>
                                          </td>
                                        </tr>
                                        {isExpanded && (
                                          <tr className="bg-slate-50">
                                            <td colSpan={6} className="px-4 py-3">
                                              <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
                                                <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs font-medium text-slate-700">
                                                  <span>
                                                    {b.label} ({detailItems.length} {t.salesPoRowsUnit})
                                                  </span>
                                                  <button
                                                    type="button"
                                                    onClick={() => setExpandedOrderMonthKey(null)}
                                                    className="text-slate-600 hover:text-slate-900 cursor-pointer"
                                                  >
                                                    {t.closeBtn}
                                                  </button>
                                                </div>
                                                <div className="max-h-60 overflow-y-auto overflow-x-auto">
                                                  <table className="w-full text-left border-collapse text-xs">
                                                    <thead className="sticky top-0 bg-[#334155] text-white text-[11px]">
                                                      <tr>
                                                        <th className="py-2 px-3 font-medium">{t.salesThDatePo}</th>
                                                        <th className="py-2 px-2.5 font-medium">{t.salesThNoPo}</th>
                                                        <th className="py-2 px-2.5 font-medium">{t.salesThCustomers}</th>
                                                        <th className="py-2 px-2.5 font-medium">{t.salesThArtikel}</th>
                                                        <th className="py-2 px-2.5 font-medium">{t.salesSubstanceCatCol}</th>
                                                        <th className="py-2 px-2.5 text-right font-medium">{t.salesThPoQty}</th>
                                                        <th className="py-2 px-3 text-right font-medium">{t.salesThPoWeight}</th>
                                                      </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100">
                                                      {detailItems.map((item) => (
                                                        <tr key={item.id} className="hover:bg-slate-50/70">
                                                          <td className="py-1.5 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                                            {item.tanggal}
                                                          </td>
                                                          <td className="py-1.5 px-2.5 font-mono font-medium text-slate-900 whitespace-nowrap">
                                                            {item.noPO}
                                                          </td>
                                                          <td className="py-1.5 px-2.5 text-slate-700 truncate max-w-[160px]">
                                                            {item.customerName}
                                                          </td>
                                                          <td className="py-1.5 px-2.5 text-slate-600 truncate max-w-[200px]">
                                                            <span className="font-mono text-[11px] text-slate-500 mr-1">
                                                              {item.artikel}
                                                            </span>
                                                            {item.itemDesc}
                                                          </td>
                                                          <td className="py-1.5 px-2.5 text-[11px] text-slate-600 whitespace-nowrap">
                                                            {item.category}
                                                          </td>
                                                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-slate-900">
                                                            {item.qtyPcs.toLocaleString('id-ID')}
                                                          </td>
                                                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-600">
                                                            {item.qtyKg.toLocaleString('id-ID')}
                                                          </td>
                                                        </tr>
                                                      ))}
                                                    </tbody>
                                                  </table>
                                                </div>
                                              </div>
                                            </td>
                                          </tr>
                                        )}
                                      </React.Fragment>
                                    );
                                  })}
                                  {/* Grand Total Row Order */}
                                  <tr className="bg-slate-100 border-t-2 border-slate-300">
                                    <td className="py-2.5 pl-4 pr-3">
                                      <div className="font-semibold text-slate-900">{t.salesTotalMonthlyOrder}</div>
                                      <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                                        {monthlyTotals.orders.poCount} {t.salesPoRowsUnit}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                      <div className="font-semibold text-slate-900">
                                        {monthlyTotals.orders.totalPcs.toLocaleString('id-ID')}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {monthlyTotals.orders.totalKg.toLocaleString('id-ID')} {t.unitKg}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                      <div className="font-semibold text-slate-900">
                                        {monthlyTotals.orders.k200Pcs.toLocaleString('id-ID')}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {monthlyTotals.orders.k200Kg.toLocaleString('id-ID')} {t.unitKg}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                      <div className="font-semibold text-slate-900">
                                        {monthlyTotals.orders.k275Pcs.toLocaleString('id-ID')}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {monthlyTotals.orders.k275Kg.toLocaleString('id-ID')} {t.unitKg}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                      <div className="font-semibold text-slate-900">
                                        {monthlyTotals.orders.comboPcs.toLocaleString('id-ID')}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {monthlyTotals.orders.comboKg.toLocaleString('id-ID')} {t.unitKg}
                                      </div>
                                    </td>
                                    <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums">
                                      <div className="font-semibold text-slate-900">
                                        {monthlyTotals.orders.otherPcs.toLocaleString('id-ID')}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {monthlyTotals.orders.otherKg.toLocaleString('id-ID')} {t.unitKg}
                                      </div>
                                    </td>
                                  </tr>
                                </>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    {/* Table B: Akumulasi Realisasi Kiriman Tiap Bulan (Secondary Dark Slate #475569 Header) */}
                    {(monthlyViewMode === 'BOTH' || monthlyViewMode === 'DELIVERY') && (
                      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-800">
                            {t.salesMonthlyDeliveryTitle}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums text-slate-500">
                            {monthlyRecap.deliveriesByMonth.length} {t.salesPeriodUnit}
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-left border-collapse table-fixed min-w-[780px]">
                            <colgroup>
                              <col className="w-[26%]" />
                              <col className="w-[15%]" />
                              <col className="w-[14.5%]" />
                              <col className="w-[14.5%]" />
                              <col className="w-[16%]" />
                              <col className="w-[14%]" />
                            </colgroup>
                            <thead>
                              <tr className="bg-[#475569] text-white text-[11px]">
                                <th className="py-2.5 pl-4 pr-3 font-semibold">{t.salesColMonthPeriod}</th>
                                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">{t.salesColTotalDeliverySj}</th>
                                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">K200 Only</th>
                                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">K275 Only</th>
                                <th className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">{t.salesColCombo}</th>
                                <th className="py-2.5 pl-3 pr-4 text-right font-semibold whitespace-nowrap">{t.salesColOther}</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200/75 text-[13px]">
                              {monthlyRecap.deliveriesByMonth.length === 0 ? (
                                <tr>
                                  <td colSpan={6} className="py-5 px-4 text-center text-xs text-slate-400">
                                    {t.salesNoMonthlyDelivery}
                                  </td>
                                </tr>
                              ) : (
                                <>
                                  {monthlyRecap.deliveriesByMonth.map((b) => {
                                    const isExpanded =
                                      showMonthlyDrilldown && expandedDeliveryMonthKey === b.sortKey;
                                    const detailItems = isExpanded
                                      ? monthlyDrilldownDetails.deliveriesByKey.get(b.sortKey) || []
                                      : [];
                                    return (
                                      <React.Fragment key={b.sortKey}>
                                        <tr
                                          onClick={
                                            showMonthlyDrilldown
                                              ? () => {
                                                  haptic.selection();
                                                  setExpandedDeliveryMonthKey(
                                                    isExpanded ? null : b.sortKey
                                                  );
                                                }
                                              : undefined
                                          }
                                          className={`transition-colors even:bg-slate-50/45 ${
                                            showMonthlyDrilldown
                                              ? 'cursor-pointer hover:bg-slate-100/70'
                                              : 'hover:bg-slate-50'
                                          } ${isExpanded ? 'bg-slate-100/70' : ''}`}
                                        >
                                          <td className="py-2.5 pl-4 pr-3">
                                            <div className="flex items-center gap-1.5 font-medium text-slate-900">
                                              {showMonthlyDrilldown &&
                                                (isExpanded ? (
                                                  <ChevronUp className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                                ) : (
                                                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                                ))}
                                              <span className="truncate">{b.label}</span>
                                            </div>
                                            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                              {b.poCount} {t.salesSjDeliveredUnit}
                                            </div>
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                            <div className={`font-semibold ${b.totalPcs > 0 ? 'text-[#24612A]' : 'text-slate-300'}`}>
                                              {b.totalPcs.toLocaleString('id-ID')}
                                            </div>
                                            <div className={`text-[11px] ${b.totalKg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                              {b.totalKg.toLocaleString('id-ID')} {t.unitKg}
                                            </div>
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                            <div className={`font-medium ${b.k200Pcs > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                                              {b.k200Pcs.toLocaleString('id-ID')}
                                            </div>
                                            <div className={`text-[11px] ${b.k200Kg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                              {b.k200Kg.toLocaleString('id-ID')} {t.unitKg}
                                            </div>
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                            <div className={`font-medium ${b.k275Pcs > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                                              {b.k275Pcs.toLocaleString('id-ID')}
                                            </div>
                                            <div className={`text-[11px] ${b.k275Kg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                              {b.k275Kg.toLocaleString('id-ID')} {t.unitKg}
                                            </div>
                                          </td>
                                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                            <div className={`font-medium ${b.comboPcs > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                                              {b.comboPcs.toLocaleString('id-ID')}
                                            </div>
                                            <div className={`text-[11px] ${b.comboKg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                              {b.comboKg.toLocaleString('id-ID')} {t.unitKg}
                                            </div>
                                          </td>
                                          <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums">
                                            <div className={`font-medium ${b.otherPcs > 0 ? 'text-slate-800' : 'text-slate-300'}`}>
                                              {b.otherPcs.toLocaleString('id-ID')}
                                            </div>
                                            <div className={`text-[11px] ${b.otherKg > 0 ? 'text-slate-500' : 'text-slate-300'}`}>
                                              {b.otherKg.toLocaleString('id-ID')} {t.unitKg}
                                            </div>
                                          </td>
                                        </tr>
                                        {isExpanded && (
                                          <tr className="bg-slate-50">
                                            <td colSpan={6} className="px-4 py-3">
                                              <div className="border border-slate-200 rounded-lg bg-white overflow-hidden">
                                                <div className="px-3 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between text-xs font-medium text-slate-700">
                                                  <span>
                                                    {b.label} ({detailItems.length} {t.unitSJ})
                                                  </span>
                                                  <button
                                                    type="button"
                                                    onClick={() => setExpandedDeliveryMonthKey(null)}
                                                    className="text-slate-600 hover:text-slate-900 cursor-pointer"
                                                  >
                                                    {t.closeBtn}
                                                  </button>
                                                </div>
                                                <div className="max-h-60 overflow-y-auto overflow-x-auto">
                                                  <table className="w-full text-left border-collapse text-xs">
                                                    <thead className="sticky top-0 bg-[#334155] text-white text-[11px]">
                                                      <tr>
                                                        <th className="py-2 px-3 font-medium">{t.salesThActualDate}</th>
                                                        <th className="py-2 px-2.5 font-medium">{t.salesThNoSj}</th>
                                                        <th className="py-2 px-2.5 font-medium">{t.salesThNoPo}</th>
                                                        <th className="py-2 px-2.5 font-medium">{t.salesThCustomers}</th>
                                                        <th className="py-2 px-2.5 font-medium">{t.salesThArtikel}</th>
                                                        <th className="py-2 px-2.5 font-medium">{t.salesSubstanceCatCol}</th>
                                                        <th className="py-2 px-2.5 text-right font-medium">{t.salesThDelivPcs}</th>
                                                        <th className="py-2 px-3 text-right font-medium">{t.salesThDelivKg}</th>
                                                      </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-slate-100">
                                                      {detailItems.map((item) => (
                                                        <tr key={item.id} className="hover:bg-slate-50/70">
                                                          <td className="py-1.5 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                                            {item.tanggal}
                                                          </td>
                                                          <td className="py-1.5 px-2.5 font-mono font-semibold text-[#24612A] whitespace-nowrap">
                                                            {item.noSJ}
                                                          </td>
                                                          <td className="py-1.5 px-2.5 font-mono text-slate-800 whitespace-nowrap">
                                                            {item.noPO}
                                                          </td>
                                                          <td className="py-1.5 px-2.5 text-slate-700 truncate max-w-[150px]">
                                                            {item.customerName}
                                                          </td>
                                                          <td className="py-1.5 px-2.5 text-slate-600 truncate max-w-[180px]">
                                                            <span className="font-mono text-[11px] text-slate-500 mr-1">
                                                              {item.artikel}
                                                            </span>
                                                            {item.itemDesc}
                                                          </td>
                                                          <td className="py-1.5 px-2.5 text-[11px] text-slate-600 whitespace-nowrap">
                                                            {item.category}
                                                          </td>
                                                          <td className="py-1.5 px-2.5 text-right font-mono tabular-nums text-[#24612A] font-semibold">
                                                            {item.qtyPcs.toLocaleString('id-ID')}
                                                          </td>
                                                          <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-600">
                                                            {item.qtyKg.toLocaleString('id-ID')}
                                                          </td>
                                                        </tr>
                                                      ))}
                                                    </tbody>
                                                  </table>
                                                </div>
                                              </div>
                                            </td>
                                          </tr>
                                        )}
                                      </React.Fragment>
                                    );
                                  })}
                                  {/* Grand Total Row Delivery */}
                                  <tr className="bg-slate-100 border-t-2 border-slate-300">
                                    <td className="py-2.5 pl-4 pr-3">
                                      <div className="font-semibold text-slate-900">{t.salesTotalMonthlyDelivery}</div>
                                      <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                                        {monthlyTotals.deliveries.poCount} {t.salesSjDeliveredUnit}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                      <div className="font-semibold text-[#24612A]">
                                        {monthlyTotals.deliveries.totalPcs.toLocaleString('id-ID')}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {monthlyTotals.deliveries.totalKg.toLocaleString('id-ID')} {t.unitKg}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                      <div className="font-semibold text-slate-900">
                                        {monthlyTotals.deliveries.k200Pcs.toLocaleString('id-ID')}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {monthlyTotals.deliveries.k200Kg.toLocaleString('id-ID')} {t.unitKg}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                      <div className="font-semibold text-slate-900">
                                        {monthlyTotals.deliveries.k275Pcs.toLocaleString('id-ID')}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {monthlyTotals.deliveries.k275Kg.toLocaleString('id-ID')} {t.unitKg}
                                      </div>
                                    </td>
                                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                                      <div className="font-semibold text-slate-900">
                                        {monthlyTotals.deliveries.comboPcs.toLocaleString('id-ID')}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {monthlyTotals.deliveries.comboKg.toLocaleString('id-ID')} {t.unitKg}
                                      </div>
                                    </td>
                                    <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums">
                                      <div className="font-semibold text-slate-900">
                                        {monthlyTotals.deliveries.otherPcs.toLocaleString('id-ID')}
                                      </div>
                                      <div className="text-[11px] text-slate-600">
                                        {monthlyTotals.deliveries.otherKg.toLocaleString('id-ID')} {t.unitKg}
                                      </div>
                                    </td>
                                  </tr>
                                </>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 1-Row Compact Filter Toolbar: [Kotak Cari] + [Dropdown CO] + [Dropdown Substance] + [Dropdown Flute] + [Dropdown Customer] */}
      <div className="bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 flex flex-wrap lg:flex-nowrap items-center gap-2">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={t.salesSearchPlaceholder}
            className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-hidden focus:ring-2 focus:ring-[#334155]/20 focus:border-[#334155] focus:bg-white text-slate-800 placeholder-slate-400 transition-colors"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-700 font-semibold cursor-pointer"
              aria-label={t.salesResetFilters}
            >
              ×
            </button>
          )}
        </div>

        {/* Dropdown CO Status */}
        <select
          aria-label={t.salesDropdownAllCo}
          value={coFilter}
          onChange={(e) => setCoFilter(e.target.value as 'ALL' | 'OPEN' | 'CLOSED')}
          className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-[#334155]/20 focus:border-[#334155] cursor-pointer shrink-0"
        >
          <option value="ALL">{t.salesDropdownAllCo}</option>
          <option value="OPEN">CO Open</option>
          <option value="CLOSED">CO Closed</option>
        </select>

        {/* Dropdown Substance */}
        <select
          aria-label={t.salesDropdownAllSub}
          value={substanceK200Filter}
          onChange={(e) => setSubstanceK200Filter(e.target.value as typeof substanceK200Filter)}
          className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-[#334155]/20 focus:border-[#334155] cursor-pointer shrink-0"
        >
          <option value="ALL">{t.salesDropdownAllSub}</option>
          <option value="K200_ALL">{t.salesK200AllOption}</option>
          <option value="K200_SW">{t.salesK200SwOption}</option>
          <option value="K200_DW">{t.salesK200DwOption}</option>
          <option value="NON_K200">Non-K200</option>
          <option value="K275_ALL">{t.salesK275AllOption}</option>
          <option value="K275_SW">{t.salesK275SwOption}</option>
          <option value="K275_DW">{t.salesK275DwOption}</option>
        </select>

        {/* Dropdown Flute */}
        {availableFlutes.length > 0 && (
          <select
            aria-label={t.salesDropdownAllFlute}
            value={fluteFilter}
            onChange={(e) => setFluteFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-[#334155]/20 focus:border-[#334155] cursor-pointer shrink-0"
          >
            <option value="ALL">{t.salesDropdownAllFlute}</option>
            {availableFlutes.map((f) => (
              <option key={f} value={f}>
                Flute {f}
              </option>
            ))}
          </select>
        )}

        {/* Dropdown Customer */}
        {availableCustomers.length > 1 && (
          <select
            aria-label={t.salesDropdownAllCust}
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-hidden focus:ring-2 focus:ring-[#334155]/20 focus:border-[#334155] cursor-pointer max-w-[200px] shrink-0"
          >
            <option value="ALL">
              {t.salesDropdownAllCust} ({availableCustomers.length})
            </option>
            {availableCustomers.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.count})
              </option>
            ))}
          </select>
        )}

        {/* Conditional Reset */}
        {hasActiveFilter && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{t.salesResetFilters}</span>
          </button>
        )}
      </div>

      {/* Main Table matching Sales Order Schema with Unified Dark Slate #334155 Header */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto max-h-[70vh]">
          <table className="w-full text-xs text-left border-collapse border border-slate-200">
            {/* 2-Tier Header strictly aligned */}
            <thead className="bg-[#334155] text-white font-semibold sticky top-0 z-20 select-none">
              {/* Row 1 of Header */}
              <tr>
                {/* Kolom A: Customers */}
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-left font-semibold tracking-tight bg-[#334155] min-w-[150px] text-white select-none"
                >
                  <div className="flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-slate-300" />
                    <span>{t.salesThCustomers}</span>
                  </div>
                </th>
                {/* Kolom B: Tanggal Input PO */}
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-center font-semibold tracking-tight bg-[#334155] min-w-[120px] text-white"
                >
                  {t.salesThDatePo}
                </th>
                {/* Kolom C: NO PO */}
                <th
                  rowSpan={2}
                  onClick={() => {
                    haptic.selection();
                    setSortByPoAsc(!sortByPoAsc);
                  }}
                  title={t.salesSortPoAsc}
                  className="px-3 py-2.5 border border-slate-500/40 text-center font-semibold tracking-tight bg-[#334155] hover:bg-[#1E293B] cursor-pointer transition-colors min-w-[155px] select-none"
                >
                  <div className="flex items-center justify-center gap-1.5">
                    <span>{t.salesThNoPo}</span>
                    {sortByPoAsc ? (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold font-mono bg-[#24612A] text-white border border-white/20">
                        <ArrowDownAZ className="w-3 h-3" />
                        A-Z ↑
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-white/10 text-slate-200">
                        <ArrowUpDown className="w-2.5 h-2.5" />
                        {t.salesOrigTag}
                      </span>
                    )}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-center font-semibold tracking-tight bg-[#334155] min-w-[135px]"
                >
                  {t.salesThSubstance}
                </th>
                <th
                  rowSpan={2}
                  className="px-2 py-2.5 border border-slate-500/40 text-center font-semibold tracking-tight bg-[#334155] min-w-[76px]"
                >
                  {t.salesThFlute}
                </th>
                <th
                  colSpan={2}
                  className="px-2 py-1.5 border border-slate-500/40 text-center font-semibold tracking-tight bg-[#334155]"
                >
                  {t.salesThSize}
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-center font-semibold tracking-tight bg-[#334155] min-w-[145px]"
                >
                  {t.salesThArtikel}
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-left font-semibold tracking-tight bg-[#334155] min-w-[200px]"
                >
                  {t.salesThItemName}
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-right font-semibold tracking-tight bg-[#334155] min-w-[110px]"
                >
                  {t.salesThPoQty}
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-right font-semibold tracking-tight bg-[#334155] min-w-[115px]"
                >
                  {t.salesThPoWeight}
                </th>
                {deliveryMode !== 'TOTAL_ACCUMULATION' && (
                  <th
                    rowSpan={2}
                    className="px-3 py-2.5 border border-slate-500/40 text-center font-semibold tracking-tight bg-[#334155] min-w-[115px]"
                  >
                    {t.salesThPlanDate}
                  </th>
                )}
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-right font-semibold tracking-tight bg-[#334155] min-w-[110px]"
                >
                  {t.salesThPlanPcs}
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-right font-semibold tracking-tight bg-[#334155] min-w-[110px]"
                >
                  {t.salesThPlanKg}
                </th>
                {deliveryMode !== 'TOTAL_ACCUMULATION' && (
                  <>
                    <th
                      rowSpan={2}
                      className="px-2 py-2.5 border border-slate-500/40 text-center font-semibold tracking-tight bg-[#334155] min-w-[90px] text-slate-300"
                    >
                      {t.salesThRemarks}
                    </th>
                    <th
                      rowSpan={2}
                      className="px-3 py-2.5 border border-slate-500/40 text-center font-semibold tracking-tight bg-[#334155] min-w-[125px]"
                    >
                      {t.salesThActualDate}
                    </th>
                    <th
                      rowSpan={2}
                      className="px-3 py-2.5 border border-slate-500/40 text-center font-semibold tracking-tight bg-[#334155] min-w-[115px]"
                    >
                      {t.salesThNoSj}
                    </th>
                  </>
                )}
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-right font-semibold tracking-tight bg-[#334155] min-w-[110px]"
                >
                  <div className="flex flex-col items-end">
                    <span>{t.salesThDelivPcs}</span>
                    {deliveryMode === 'TOTAL_ACCUMULATION' && (
                      <span className="text-[9px] text-slate-300 font-normal font-mono">(Total PO)</span>
                    )}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-right font-semibold tracking-tight bg-[#334155] min-w-[110px]"
                >
                  <div className="flex flex-col items-end">
                    <span>{t.salesThDelivKg}</span>
                    {deliveryMode === 'TOTAL_ACCUMULATION' && (
                      <span className="text-[9px] text-slate-300 font-normal font-mono">(Total PO)</span>
                    )}
                  </div>
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-right font-semibold tracking-tight bg-[#334155] min-w-[105px]"
                >
                  {t.salesThSisaPcs}
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-right font-semibold tracking-tight bg-[#334155] min-w-[105px]"
                >
                  {t.salesThSisaKg}
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-right font-semibold tracking-tight bg-[#334155] min-w-[100px]"
                >
                  {t.salesThHarga}
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 border border-slate-500/40 text-right font-semibold tracking-tight bg-[#334155] min-w-[100px]"
                >
                  {t.salesThRpKg}
                </th>
              </tr>

              {/* Row 2 of Header (Sub-columns P and L for Size) */}
              <tr>
                <th className="px-2 py-1 border border-slate-500/40 text-center font-semibold bg-[#334155] min-w-[56px]">
                  P
                </th>
                <th className="px-2 py-1 border border-slate-500/40 text-center font-semibold bg-[#334155] min-w-[56px]">
                  L
                </th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-slate-200">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={deliveryMode === 'TOTAL_ACCUMULATION' ? 19 : 23}
                    className="px-4 py-12 text-center text-slate-400"
                  >
                    {t.salesNoFilterMatch}
                  </td>
                </tr>
              ) : (
                filteredRows.map((r) => {
                  const isFallbackRow = !r.isFirstScheduleOfPO;
                  const isK200SW = r.k200Type === 'K200_SW';
                  const isK200DW = r.k200Type === 'K200_DW';

                  // Clean neutral row styling (optional muted highlight via Tampilan toggle)
                  let rowBgClass = isFallbackRow ? 'bg-slate-50/50 hover:bg-slate-100/70' : 'bg-white hover:bg-slate-50';
                  if (highlightK200) {
                    if (isK200SW) {
                      rowBgClass = 'bg-amber-50/45 hover:bg-amber-50/80';
                    } else if (isK200DW) {
                      rowBgClass = 'bg-slate-100/80 hover:bg-slate-200/60';
                    }
                  }

                  return (
                    <tr
                      key={r.id}
                      className={`transition-colors ${rowBgClass}`}
                    >
                      {/* 0. Customers (Kolom A) */}
                      <td className="px-3 py-2 border border-slate-200 font-semibold text-slate-800">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span>{r.customerName || customerName}</span>
                          {r.customerCode && r.customerCode !== '-' && (
                            <span
                              className="text-[10px] px-1.5 py-0.2 rounded font-mono font-medium bg-slate-100 text-slate-600 border border-slate-200"
                              title={r.customerCode}
                            >
                              {r.customerCode}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 1. Tanggal Input PO (Kolom B) */}
                      <td className="px-3 py-2 border border-slate-200 text-center font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {r.dateReceivePO || ''}
                      </td>

                      {/* 2. NO PO (Kolom C) */}
                      <td className="px-3 py-2 border border-slate-200 font-medium text-slate-900">
                        {r.noPO ? (
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold">{r.noPO}</span>
                            {r.totalSchedulesCount > 1 && (
                              <span className="text-[10px] bg-slate-100 text-slate-500 px-1 py-0.2 rounded font-mono">
                                1/{r.totalSchedulesCount}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="flex items-center gap-1 text-slate-400 pl-3">
                            <span className="text-slate-300 font-mono text-[10px]">└</span>
                            <span className="text-[10px] italic font-mono text-slate-400">
                              (#{r.scheduleSequence})
                            </span>
                          </div>
                        )}
                      </td>

                      {/* 3. Substance */}
                      <td className="px-3 py-2 border border-slate-200 font-mono text-slate-800">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={r.isK200 || r.isK275 ? 'font-bold text-slate-950' : ''}>
                            {r.substance}
                          </span>
                          {isK200SW && (
                            <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                              K200 SW
                            </span>
                          )}
                          {isK200DW && (
                            <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                              K200 DW
                            </span>
                          )}
                          {r.k275Type === 'K275_SW' && (
                            <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                              K275 SW
                            </span>
                          )}
                          {r.k275Type === 'K275_DW' && (
                            <span className="text-[9px] font-semibold px-1 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200 font-mono">
                              K275 DW
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 4. Flute */}
                      <td className="px-2 py-2 border border-slate-200 text-center">
                        {r.flute ? getFluteBadge(r.flute, !r.isFirstScheduleOfPO) : '-'}
                      </td>

                      {/* 5. Size P */}
                      <td className="px-2 py-2 border border-slate-200 text-center font-mono tabular-nums text-slate-700">
                        {r.sizeP !== '' ? r.sizeP : ''}
                      </td>

                      {/* 6. Size L */}
                      <td className="px-2 py-2 border border-slate-200 text-center font-mono tabular-nums text-slate-700">
                        {r.sizeL !== '' ? r.sizeL : ''}
                      </td>

                      {/* 7. Artikel */}
                      <td className="px-3 py-2 border border-slate-200 font-mono font-medium text-slate-900">
                        {r.artikel}
                      </td>

                      {/* 8. Item Name */}
                      <td className="px-3 py-2 border border-slate-200 text-slate-700">
                        {r.itemName}
                      </td>

                      {/* 9. Qty (Pcs) */}
                      <td className="px-3 py-2 border border-slate-200 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {typeof r.qtyPcs === 'number' ? r.qtyPcs.toLocaleString('id-ID') : ''}
                      </td>

                      {/* 10. Qty (Kg) */}
                      <td className="px-3 py-2 border border-slate-200 text-right font-mono tabular-nums text-slate-700">
                        {typeof r.qtyKg === 'number' ? r.qtyKg.toLocaleString('id-ID') : ''}
                      </td>

                      {/* 11. Planning Date */}
                      {deliveryMode !== 'TOTAL_ACCUMULATION' && (
                        <td className="px-3 py-2 border border-slate-200 text-center font-mono tabular-nums font-medium text-slate-800">
                          {r.deliveryDate || ''}
                        </td>
                      )}

                      {/* 12. Qty Planning */}
                      <td className="px-3 py-2 border border-slate-200 text-right font-mono tabular-nums font-medium text-slate-800">
                        {typeof r.qtyDelivery === 'number'
                          ? r.qtyDelivery.toLocaleString('id-ID')
                          : r.qtyDelivery || ''}
                      </td>

                      {/* 13. Kg Planning */}
                      <td className="px-3 py-2 border border-slate-200 text-right font-mono tabular-nums font-medium text-slate-800">
                        {typeof r.kgDelivery === 'number'
                          ? r.kgDelivery.toLocaleString('id-ID')
                          : r.kgDelivery || ''}
                      </td>

                      {/* 14. Remarks, Actual Delivery Date, No SJ */}
                      {deliveryMode !== 'TOTAL_ACCUMULATION' && (
                        <>
                          <td className="px-2 py-2 border border-slate-200 text-center text-slate-300">
                            -
                          </td>
                          <td className="px-3 py-2 border border-slate-200 text-center font-mono tabular-nums text-slate-800">
                            {r.actualDeliveryDate || ''}
                          </td>
                          <td className="px-3 py-2 border border-slate-200 text-center font-mono">
                            {r.noSJ && r.noSJ !== '-' ? (
                              <span className="font-semibold text-[#24612A]">{r.noSJ}</span>
                            ) : r.noSJ === '-' ? (
                              <span className="text-slate-400">-</span>
                            ) : (
                              ''
                            )}
                          </td>
                        </>
                      )}

                      {/* Qty Delivery (Actual / Realisasi Kirim PCS) */}
                      <td className="px-3 py-2 border border-slate-200 text-right font-mono tabular-nums font-semibold text-[#24612A]">
                        {typeof r.actualQtyDelivery === 'number'
                          ? r.actualQtyDelivery.toLocaleString('id-ID')
                          : r.actualQtyDelivery || ''}
                      </td>

                      {/* Kg Delivery (Actual / Realisasi Kirim KG) */}
                      <td className="px-3 py-2 border border-slate-200 text-right font-mono tabular-nums font-semibold text-[#24612A]">
                        {typeof r.actualKgDelivery === 'number'
                          ? r.actualKgDelivery.toLocaleString('id-ID')
                          : r.actualKgDelivery || ''}
                      </td>

                      {/* Sisa OS (pcs) */}
                      <td
                        className={`px-3 py-2 border border-slate-200 text-right font-mono tabular-nums font-medium ${
                          typeof r.sisaOsPcs === 'number' && r.sisaOsPcs > 0
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {typeof r.sisaOsPcs === 'number'
                          ? r.sisaOsPcs.toLocaleString('id-ID')
                          : r.sisaOsPcs || ''}
                      </td>

                      {/* Sisa OS (kg) */}
                      <td
                        className={`px-3 py-2 border border-slate-200 text-right font-mono tabular-nums font-medium ${
                          typeof r.sisaOsKg === 'number' && r.sisaOsKg > 0
                            ? 'text-amber-700'
                            : 'text-slate-500'
                        }`}
                      >
                        {typeof r.sisaOsKg === 'number'
                          ? r.sisaOsKg.toLocaleString('id-ID')
                          : r.sisaOsKg || ''}
                      </td>

                      {/* Harga (Rp) */}
                      <td className="px-3 py-2 border border-slate-200 text-right font-mono tabular-nums font-medium text-slate-900">
                        {r.harga !== '' && typeof r.harga === 'number'
                          ? `Rp ${r.harga.toLocaleString('id-ID')}`
                          : ''}
                      </td>

                      {/* Rp/Kg */}
                      <td className="px-3 py-2 border border-slate-200 text-right font-mono tabular-nums font-medium text-slate-900">
                        {r.rpPerKg !== '' && typeof r.rpPerKg === 'number'
                          ? `Rp ${r.rpPerKg.toLocaleString('id-ID')}`
                          : ''}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Total Footer: Clean, unified Grand Total row */}
            <tfoot className="sticky bottom-0 z-10 border-t-2 border-slate-300 shadow-sm">
              <tr className="bg-slate-50 font-bold text-slate-900 text-xs">
                <td
                  colSpan={9}
                  className="px-3 py-2.5 border border-slate-200 text-center font-bold tracking-wider uppercase text-slate-800"
                >
                  {t.salesGrandTotalLabel} ({totals.totalPos} {t.unitPoShort} / {totals.totalArtikels} {t.salesThArtikel})
                </td>
                <td className="px-3 py-2.5 border border-slate-200 text-right font-mono tabular-nums font-bold text-slate-900">
                  {totals.sumQtyPcs.toLocaleString('id-ID')}
                </td>
                <td className="px-3 py-2.5 border border-slate-200 text-right font-mono tabular-nums font-bold text-slate-900">
                  {totals.sumQtyKg.toLocaleString('id-ID')}
                </td>
                {deliveryMode !== 'TOTAL_ACCUMULATION' && (
                  <td className="px-3 py-2.5 border border-slate-200 text-center text-slate-400">
                    -
                  </td>
                )}
                <td className="px-3 py-2.5 border border-slate-200 text-right font-mono tabular-nums font-bold text-slate-900 bg-slate-100/70">
                  {totals.sumQtyDelivery.toLocaleString('id-ID')}
                </td>
                <td className="px-3 py-2.5 border border-slate-200 text-right font-mono tabular-nums font-bold text-slate-900 bg-slate-100/70">
                  {totals.sumKgDelivery.toLocaleString('id-ID')}
                </td>
                {deliveryMode !== 'TOTAL_ACCUMULATION' && (
                  <>
                    <td className="px-2 py-2.5 border border-slate-200 text-center text-slate-400">
                      -
                    </td>
                    <td className="px-3 py-2.5 border border-slate-200 text-center text-slate-400">
                      -
                    </td>
                    <td className="px-3 py-2.5 border border-slate-200 text-center font-mono tabular-nums font-bold text-slate-700">
                      {totals.totalSJs > 0 ? `${totals.totalSJs} ${t.unitSJ}` : '-'}
                    </td>
                  </>
                )}
                <td className="px-3 py-2.5 border border-slate-200 text-right font-mono tabular-nums font-bold text-[#24612A] bg-[#24612A]/10">
                  {totals.sumActualQtyDelivery.toLocaleString('id-ID')}
                </td>
                <td className="px-3 py-2.5 border border-slate-200 text-right font-mono tabular-nums font-bold text-[#24612A] bg-[#24612A]/10">
                  {totals.sumActualKgDelivery.toLocaleString('id-ID')}
                </td>
                <td className="px-3 py-2.5 border border-slate-200 text-right font-mono tabular-nums font-bold text-amber-800 bg-amber-50">
                  {totals.sumSisaOsPcs.toLocaleString('id-ID')}
                </td>
                <td className="px-3 py-2.5 border border-slate-200 text-right font-mono tabular-nums font-bold text-amber-800 bg-amber-50">
                  {totals.sumSisaOsKg.toLocaleString('id-ID')}
                </td>
                <td className="px-3 py-2.5 border border-slate-200 text-center text-slate-400">
                  -
                </td>
                <td className="px-3 py-2.5 border border-slate-200 text-center text-slate-400">
                  -
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Modal Manajemen "Data Customer" */}
      <CustomerDataModal
        isOpen={isCustomerModalOpen}
        onClose={() => setIsCustomerModalOpen(false)}
        unregisteredCodes={unregisteredCustomerCodes}
        onDataChanged={() => setCustomerDataVersion((v) => v + 1)}
      />
    </div>
  );
};
