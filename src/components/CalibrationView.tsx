import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpLeft, Download, Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import type {
  CalibrationEquipment,
  EquipmentStatus,
  MsaResult,
  MsaStudyRecord,
  MsaStudyType,
  QmsProcess,
} from '../types/qms';
import { exportRowsToCsv, generateId } from '../services/qmsStore';

interface CalibrationViewProps {
  equipments: CalibrationEquipment[];
  msaStudies: MsaStudyRecord[];
  processes: QmsProcess[];
  onAddEquipment: (eq: CalibrationEquipment) => void;
  onUpdateEquipment: (id: string, patch: Partial<CalibrationEquipment>) => void;
  onDeleteEquipment: (id: string) => void;
  onAddMsa: (msa: MsaStudyRecord) => void;
  onDeleteMsa: (id: string) => void;
  onOpenProcess: (processId: string) => void;
}

const EQUIPMENT_STATUSES: EquipmentStatus[] = [
  'معتبر',
  'نزدیک سررسید',
  'منقضی‌شده',
  'در حال کالیبراسیون',
  'خارج از سرویس',
];

const MSA_TYPES: MsaStudyType[] = [
  'GR&R متغیره',
  'MSA توصیفی (Kappa)',
  'Bias & Linearity',
  'Stability',
];

function computeDueDays(nextDate: string): number | null {
  if (!nextDate) return null;
  const target = new Date(nextDate);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getEffectiveStatus(eq: CalibrationEquipment): {
  label: string;
  textClass: string;
  dotClass: string;
} {
  if (eq.status === 'خارج از سرویس' || eq.status === 'در حال کالیبراسیون') {
    return { label: eq.status, textClass: 'text-slate-600', dotClass: 'bg-slate-400' };
  }
  const days = computeDueDays(eq.nextCalibrationDate);
  if (eq.status === 'منقضی‌شده' || (days !== null && days < 0)) {
    return { label: 'منقضی‌شده', textClass: 'text-red-700 font-bold', dotClass: 'bg-red-600' };
  }
  if (eq.status === 'نزدیک سررسید' || (days !== null && days <= 30)) {
    return { label: 'نزدیک سررسید', textClass: 'text-amber-700 font-semibold', dotClass: 'bg-amber-500' };
  }
  return { label: 'معتبر', textClass: 'text-emerald-700 font-medium', dotClass: 'bg-emerald-600' };
}

function evaluateGrr(grr: number): MsaResult {
  if (grr < 10) return 'پذیرفته‌شده';
  if (grr <= 30) return 'مشروط';
  return 'نامقبول';
}

export function CalibrationView({
  equipments,
  msaStudies,
  processes,
  onAddEquipment,
  onUpdateEquipment,
  onDeleteEquipment,
  onAddMsa,
  onDeleteMsa,
  onOpenProcess,
}: CalibrationViewProps) {
  const [activeTab, setActiveTab] = useState<'equipment' | 'msa' | 'analytics'>('equipment');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | EquipmentStatus>('ALL');
  const [confirmDeleteEqId, setConfirmDeleteEqId] = useState<string | null>(null);
  const [confirmDeleteMsaId, setConfirmDeleteMsaId] = useState<string | null>(null);

  // Add / Edit Equipment Modal
  const [showEqModal, setShowEqModal] = useState(false);
  const [editingEqId, setEditingEqId] = useState<string | null>(null);
  const [eqCode, setEqCode] = useState('');
  const [eqName, setEqName] = useState('');
  const [eqType, setEqType] = useState('کولیس دیجیتال');
  const [eqSerial, setEqSerial] = useState('');
  const [eqLocation, setEqLocation] = useState('کنترل کیفیت');
  const [eqProcessId, setEqProcessId] = useState('');
  const [eqRange, setEqRange] = useState('');
  const [eqLab, setEqLab] = useState('');
  const [eqInterval, setEqInterval] = useState('12');
  const [eqLastDate, setEqLastDate] = useState('');
  const [eqNextDate, setEqNextDate] = useState('');
  const [eqCertNo, setEqCertNo] = useState('');
  const [eqStatus, setEqStatus] = useState<EquipmentStatus>('معتبر');

  // Add MSA Modal
  const [showMsaModal, setShowMsaModal] = useState(false);
  const [msaEqId, setMsaEqId] = useState('');
  const [msaType, setMsaType] = useState<MsaStudyType>('GR&R متغیره');
  const [msaDate, setMsaDate] = useState(new Date().toISOString().slice(0, 10));
  const [msaChar, setMsaChar] = useState('');
  const [msaGrr, setMsaGrr] = useState('');
  const [msaNdc, setMsaNdc] = useState('');
  const [msaKappa, setMsaKappa] = useState('');
  const [msaEvaluator, setMsaEvaluator] = useState('');
  const [msaResult, setMsaResult] = useState<MsaResult>('پذیرفته‌شده');
  const [msaNotes, setMsaNotes] = useState('');

  const processById = useMemo(
    () => new Map(processes.map((p) => [p.id, p])),
    [processes],
  );
  const equipmentById = useMemo(
    () => new Map(equipments.map((e) => [e.id, e])),
    [equipments],
  );

  const summary = useMemo(() => {
    let valid = 0;
    let dueSoon = 0;
    let expired = 0;
    for (const eq of equipments) {
      const st = getEffectiveStatus(eq);
      if (st.label === 'معتبر') valid += 1;
      else if (st.label === 'نزدیک سررسید') dueSoon += 1;
      else if (st.label === 'منقضی‌شده') expired += 1;
    }
    return { total: equipments.length, valid, dueSoon, expired, msaCount: msaStudies.length };
  }, [equipments, msaStudies]);

  const filteredEquipments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return equipments.filter((eq) => {
      const st = getEffectiveStatus(eq);
      if (statusFilter !== 'ALL' && st.label !== statusFilter) return false;
      if (!q) return true;
      return (
        eq.code.toLowerCase().includes(q) ||
        eq.name.toLowerCase().includes(q) ||
        eq.equipmentType.toLowerCase().includes(q) ||
        eq.serialNumber.toLowerCase().includes(q) ||
        eq.location.toLowerCase().includes(q)
      );
    });
  }, [equipments, statusFilter, search]);

  const statusChartData = useMemo(
    () =>
      EQUIPMENT_STATUSES.map((st) => ({
        name: st,
        count: equipments.filter((e) => getEffectiveStatus(e).label === st).length,
      })),
    [equipments],
  );

  const grrChartData = useMemo(
    () =>
      msaStudies
        .filter((m) => m.studyType === 'GR&R متغیره' && m.grrPercent !== undefined)
        .map((m) => {
          const eq = equipmentById.get(m.equipmentId);
          return {
            name: eq ? eq.code : m.code,
            grr: m.grrPercent!,
            char: m.characteristic,
          };
        }),
    [msaStudies, equipmentById],
  );

  const openAddEq = () => {
    setEditingEqId(null);
    setEqCode(`CAL-${String(equipments.length + 1).padStart(3, '0')}`);
    setEqName('');
    setEqType('کولیس دیجیتال');
    setEqSerial('');
    setEqLocation('کنترل کیفیت');
    setEqProcessId('');
    setEqRange('');
    setEqLab('');
    setEqInterval('12');
    setEqLastDate('');
    setEqNextDate('');
    setEqCertNo('');
    setEqStatus('معتبر');
    setShowEqModal(true);
  };

  const openEditEq = (eq: CalibrationEquipment) => {
    setEditingEqId(eq.id);
    setEqCode(eq.code);
    setEqName(eq.name);
    setEqType(eq.equipmentType);
    setEqSerial(eq.serialNumber);
    setEqLocation(eq.location);
    setEqProcessId(eq.processId || '');
    setEqRange(eq.rangeAndAccuracy);
    setEqLab(eq.calibrationLab);
    setEqInterval(String(eq.intervalMonths));
    setEqLastDate(eq.lastCalibrationDate);
    setEqNextDate(eq.nextCalibrationDate);
    setEqCertNo(eq.certificateNo);
    setEqStatus(eq.status);
    setShowEqModal(true);
  };

  const handleSaveEq = (e: React.FormEvent) => {
    e.preventDefault();
    if (!eqCode.trim() || !eqName.trim()) return;
    const payload = {
      code: eqCode.trim().toUpperCase(),
      name: eqName.trim(),
      equipmentType: eqType.trim() || 'ابزار اندازه‌گیری',
      serialNumber: eqSerial.trim(),
      location: eqLocation.trim() || 'تضمین کیفیت',
      processId: eqProcessId || undefined,
      rangeAndAccuracy: eqRange.trim(),
      calibrationLab: eqLab.trim(),
      intervalMonths: Math.max(1, Number(eqInterval) || 12),
      lastCalibrationDate: eqLastDate,
      nextCalibrationDate: eqNextDate,
      certificateNo: eqCertNo.trim(),
      status: eqStatus,
    };
    if (editingEqId) {
      onUpdateEquipment(editingEqId, payload);
    } else {
      onAddEquipment({
        id: generateId('cal'),
        ...payload,
        createdAt: new Date().toISOString(),
      });
    }
    setShowEqModal(false);
  };

  const handleSaveMsa = (e: React.FormEvent) => {
    e.preventDefault();
    if (!msaEqId || !msaChar.trim()) return;
    const grrNum =
      msaGrr.trim() !== '' && !Number.isNaN(Number(msaGrr)) ? Number(msaGrr) : undefined;
    const finalResult =
      msaType === 'GR&R متغیره' && grrNum !== undefined ? evaluateGrr(grrNum) : msaResult;

    onAddMsa({
      id: generateId('msa'),
      code: `MSA-${String(msaStudies.length + 1).padStart(3, '0')}`,
      equipmentId: msaEqId,
      studyType: msaType,
      studyDate: msaDate,
      characteristic: msaChar.trim(),
      grrPercent: grrNum,
      ndc: msaNdc.trim() !== '' ? Number(msaNdc) : undefined,
      kappaValue: msaKappa.trim() !== '' ? Number(msaKappa) : undefined,
      evaluator: msaEvaluator.trim() || 'کارشناس متروولوژی',
      result: finalResult,
      notes: msaNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    setShowMsaModal(false);
    setMsaChar('');
    setMsaGrr('');
    setMsaNdc('');
    setMsaKappa('');
    setMsaNotes('');
  };

  const handleExportCsv = () => {
    exportRowsToCsv(
      'calibration-equipment-list.csv',
      ['کد تجهیز', 'نام تجهیز', 'نوع', 'شماره سریال', 'محل استقرار', 'محدوده و دقت', 'آزمایشگاه', 'آخرین کالیبراسیون', 'سررسید بعدی', 'شماره گواهی', 'وضعیت'],
      equipments.map((e) => [
        e.code,
        e.name,
        e.equipmentType,
        e.serialNumber,
        e.location,
        e.rangeAndAccuracy,
        e.calibrationLab,
        e.lastCalibrationDate,
        e.nextCalibrationDate,
        e.certificateNo,
        getEffectiveStatus(e).label,
      ]),
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            کالیبراسیون تجهیزات و تحلیل سیستم اندازه‌گیری (MSA)
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            کنترل سررسید کالیبراسیون ابزارهای اندازه‌گیری، گواهینامه‌های ISO/IEC 17025 و ثبت مطالعات Gauge R&R مطابق بند 7.1.5 استاندارد IATF 16949.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {equipments.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              خروجی CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (activeTab === 'msa') {
                setMsaEqId(equipments[0]?.id || '');
                setShowMsaModal(true);
              } else {
                openAddEq();
              }
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {activeTab === 'msa' ? 'ثبت مطالعه MSA جدید' : 'افزودن تجهیز جدید'}
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-slate-500">کل تجهیزات</div>
          <div className="text-xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {summary.total}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-emerald-700 font-medium">معتبر</div>
          <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {summary.valid}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-amber-700 font-medium">نزدیک سررسید (≤۳۰ روز)</div>
          <div className="text-xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {summary.dueSoon}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="text-xs text-red-700 font-medium">منقضی‌شده</div>
          <div className="text-xl font-bold font-mono tabular-nums text-red-700 mt-1">
            {summary.expired}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 col-span-2 sm:col-span-1">
          <div className="text-xs text-teal-700 font-medium">مطالعات MSA</div>
          <div className="text-xl font-bold font-mono tabular-nums text-teal-700 mt-1">
            {summary.msaCount}
          </div>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: 'equipment', label: `تجهیزات و کالیبراسیون (${equipments.length})` },
              { id: 'msa', label: `مطالعات MSA / GR&R (${msaStudies.length})` },
              { id: 'analytics', label: 'تحلیل و نمودارها' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === tab.id
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === 'equipment' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجو کد، نام، سریال..."
                className="pr-9 pl-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg w-48"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | EquipmentStatus)}
              className="text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
            >
              <option value="ALL">همه وضعیت‌ها</option>
              {EQUIPMENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Tab 1: Equipment Register */}
      {activeTab === 'equipment' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredEquipments.length === 0 ? (
            <div className="p-12 text-center space-y-3">
              <p className="text-sm text-slate-600">
                هنوز تجهیز اندازه‌گیری در سامانه ثبت نشده است.
              </p>
              <button
                type="button"
                onClick={openAddEq}
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
              >
                ثبت اولین تجهیز
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="py-3 px-4 font-semibold">کد تجهیز</th>
                    <th className="py-3 px-3 font-semibold">نام / نوع ابزار</th>
                    <th className="py-3 px-3 font-semibold">محل / فرآیند</th>
                    <th className="py-3 px-3 font-semibold">محدوده و دقت</th>
                    <th className="py-3 px-3 font-semibold">سررسید بعدی</th>
                    <th className="py-3 px-3 font-semibold">وضعیت</th>
                    <th className="py-3 px-3 font-semibold">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEquipments.map((eq) => {
                    const st = getEffectiveStatus(eq);
                    const days = computeDueDays(eq.nextCalibrationDate);
                    const proc = eq.processId ? processById.get(eq.processId) : undefined;
                    const confirming = confirmDeleteEqId === eq.id;

                    return (
                      <tr key={eq.id} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-mono font-bold text-teal-700 whitespace-nowrap">
                          {eq.code}
                          {eq.serialNumber && (
                            <div className="text-[10px] text-slate-400 font-normal">
                              S/N: {eq.serialNumber}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{eq.name}</div>
                          <div className="text-[11px] text-slate-500">{eq.equipmentType}</div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="text-slate-700">{eq.location}</div>
                          {proc && (
                            <button
                              type="button"
                              onClick={() => onOpenProcess(proc.id)}
                              className="text-[11px] font-mono text-teal-700 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                            >
                              {proc.code}
                              <ArrowUpLeft className="w-3 h-3" />
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-600">
                          {eq.rangeAndAccuracy || '—'}
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                          <div className="text-slate-800">{eq.nextCalibrationDate || '—'}</div>
                          {days !== null && (
                            <div
                              className={`text-[10px] ${
                                days < 0
                                  ? 'text-red-700'
                                  : days <= 30
                                  ? 'text-amber-700'
                                  : 'text-slate-400'
                              }`}
                            >
                              {days < 0 ? `${Math.abs(days)} روز گذشته` : `${days} روز مانده`}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-1.5 ${st.textClass}`}>
                            <span className={`w-2 h-2 rounded-full ${st.dotClass}`} />
                            {st.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditEq(eq)}
                              className="p-1.5 text-slate-400 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                              title="ویرایش تجهیز"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            {confirming ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteEquipment(eq.id);
                                    setConfirmDeleteEqId(null);
                                  }}
                                  className="px-2 py-0.5 bg-red-600 text-white rounded text-[11px] cursor-pointer"
                                >
                                  حذف
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEqId(null)}
                                  className="text-slate-500 text-[11px] cursor-pointer"
                                >
                                  لغو
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteEqId(eq.id)}
                                className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                                title="حذف تجهیز"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: MSA / GR&R */}
      {activeTab === 'msa' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            {msaStudies.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <p className="text-sm text-slate-600">
                  هنوز مطالعه MSA / GR&R ثبت نشده است.
                </p>
                {equipments.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMsaEqId(equipments[0].id);
                      setShowMsaModal(true);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                  >
                    ثبت اولین مطالعه MSA
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-right">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-3 px-4 font-semibold">کد</th>
                      <th className="py-3 px-3 font-semibold">تجهیز</th>
                      <th className="py-3 px-3 font-semibold">نوع مطالعه</th>
                      <th className="py-3 px-3 font-semibold">ویژگی اندازه‌گیری</th>
                      <th className="py-3 px-3 font-semibold">%GR&R / Kappa</th>
                      <th className="py-3 px-3 font-semibold">ndc</th>
                      <th className="py-3 px-3 font-semibold">نتیجه</th>
                      <th className="py-3 px-3 font-semibold">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {msaStudies.map((m) => {
                      const eq = equipmentById.get(m.equipmentId);
                      const resClass =
                        m.result === 'پذیرفته‌شده'
                          ? 'text-emerald-700 font-semibold'
                          : m.result === 'مشروط'
                          ? 'text-amber-700 font-semibold'
                          : 'text-red-700 font-bold';
                      const confirming = confirmDeleteMsaId === m.id;
                      return (
                        <tr key={m.id} className="hover:bg-slate-50">
                          <td className="py-3 px-4 font-mono font-bold text-teal-700">
                            {m.code}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900">
                              {eq ? `${eq.code} — ${eq.name}` : 'تجهیز حذف‌شده'}
                            </div>
                            <div className="text-[11px] font-mono text-slate-400">
                              {m.studyDate}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                            {m.studyType}
                          </td>
                          <td className="py-3 px-3 text-slate-800">{m.characteristic}</td>
                          <td className="py-3 px-3 font-mono tabular-nums font-semibold">
                            {m.grrPercent !== undefined
                              ? `${m.grrPercent}%`
                              : m.kappaValue !== undefined
                              ? `κ = ${m.kappaValue}`
                              : '—'}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-slate-700">
                            {m.ndc ?? '—'}
                          </td>
                          <td className={`py-3 px-3 whitespace-nowrap ${resClass}`}>
                            {m.result}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {confirming ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onDeleteMsa(m.id);
                                    setConfirmDeleteMsaId(null);
                                  }}
                                  className="px-2 py-0.5 bg-red-600 text-white rounded text-[11px] cursor-pointer"
                                >
                                  حذف
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMsaId(null)}
                                  className="text-slate-500 text-[11px] cursor-pointer"
                                >
                                  لغو
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMsaId(m.id)}
                                className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 bg-emerald-50/60 border border-emerald-200/80 rounded-lg">
              <div className="font-bold text-emerald-800">%GR&R کمتر از ۱۰٪</div>
              <div className="text-emerald-700 mt-0.5">سیستم اندازه‌گیری قابل قبول (Acceptable)</div>
            </div>
            <div className="p-3 bg-amber-50/60 border border-amber-200/80 rounded-lg">
              <div className="font-bold text-amber-800">%GR&R بین ۱۰٪ تا ۳۰٪</div>
              <div className="text-amber-700 mt-0.5">مشروط بر اهمیت کاربرد و هزینه اصلاح</div>
            </div>
            <div className="p-3 bg-red-50/60 border border-red-200/80 rounded-lg">
              <div className="font-bold text-red-800">%GR&R بالای ۳۰٪</div>
              <div className="text-red-700 mt-0.5">نامقبول — نیازمند بهبود ابزار یا آموزش اپراتور</div>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Analytics */}
      {activeTab === 'analytics' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">توزیع وضعیت کالیبراسیون تجهیزات</h3>
            {equipments.length === 0 ? (
              <div className="text-xs text-slate-500 py-10 text-center">
                هنوز تجهیزی برای نمایش نمودار ثبت نشده است.
              </div>
            ) : (
              <div className="h-[260px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusChartData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} />
                    <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip />
                    <Bar dataKey="count" name="تعداد" fill="#0F766E" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">مقایسه %GR&R مطالعات MSA</h3>
            {grrChartData.length === 0 ? (
              <div className="text-xs text-slate-500 py-10 text-center">
                هنوز مطالعه GR&R متغیره‌ای ثبت نشده است.
              </div>
            ) : (
              <div className="h-[260px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={grrChartData} margin={{ top: 12, right: 16, left: 0, bottom: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} />
                    <YAxis tick={{ fill: '#475569', fontSize: 11 }} tickLine={false} axisLine={false} />
                    <Tooltip />
                    <ReferenceLine y={10} stroke="#059669" strokeDasharray="4 4" label={{ value: '10%', position: 'insideTopRight', fill: '#047857', fontSize: 10 }} />
                    <ReferenceLine y={30} stroke="#DC2626" strokeDasharray="4 4" label={{ value: '30%', position: 'insideTopRight', fill: '#B91C1C', fontSize: 10 }} />
                    <Bar dataKey="grr" name="%GR&R" fill="#334155" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add / Edit Equipment Modal */}
      {showEqModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setShowEqModal(false)}
        >
          <form
            onSubmit={handleSaveEq}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">
                {editingEqId ? 'ویرایش مشخصات تجهیز' : 'افزودن تجهیز پایش و اندازه‌گیری'}
              </h3>
              <button type="button" onClick={() => setShowEqModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">کد تجهیز *</label>
                <input required value={eqCode} onChange={(e) => setEqCode(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div className="col-span-2">
                <label className="block text-xs text-slate-600 mb-1">نام تجهیز *</label>
                <input required value={eqName} onChange={(e) => setEqName(e.target.value)} placeholder="مثال: کولیس دیجیتال میتوتویو" className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">نوع ابزار</label>
                <input value={eqType} onChange={(e) => setEqType(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">شماره سریال</label>
                <input value={eqSerial} onChange={(e) => setEqSerial(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">وضعیت</label>
                <select value={eqStatus} onChange={(e) => setEqStatus(e.target.value as EquipmentStatus)} className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white">
                  {EQUIPMENT_STATUSES.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">محل استقرار</label>
                <input value={eqLocation} onChange={(e) => setEqLocation(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">فرآیند مرتبط</label>
                <select value={eqProcessId} onChange={(e) => setEqProcessId(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white">
                  <option value="">انتخاب اختیاری...</option>
                  {processes.map((p) => (
                    <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">محدوده و دقت</label>
                <input value={eqRange} onChange={(e) => setEqRange(e.target.value)} placeholder="0–150mm / ±0.01mm" className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">آزمایشگاه مرجع (17025)</label>
                <input value={eqLab} onChange={(e) => setEqLab(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">دوره (ماه)</label>
                <input type="number" min="1" value={eqInterval} onChange={(e) => setEqInterval(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">آخرین کالیبراسیون</label>
                <input type="date" value={eqLastDate} onChange={(e) => setEqLastDate(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-2 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">سررسید بعدی</label>
                <input type="date" value={eqNextDate} onChange={(e) => setEqNextDate(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-2 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">شماره گواهی</label>
                <input value={eqCertNo} onChange={(e) => setEqCertNo(e.target.value)} className="w-full font-mono text-xs border border-slate-300 rounded-lg px-2.5 py-2" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowEqModal(false)} className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">انصراف</button>
              <button type="submit" className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer">ذخیره تجهیز</button>
            </div>
          </form>
        </div>
      )}

      {/* Add MSA Study Modal */}
      {showMsaModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4"
          onClick={() => setShowMsaModal(false)}
        >
          <form
            onSubmit={handleSaveMsa}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h3 className="text-base font-bold text-slate-900">ثبت مطالعه MSA / GR&R</h3>
              <button type="button" onClick={() => setShowMsaModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">تجهیز *</label>
                <select required value={msaEqId} onChange={(e) => setMsaEqId(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white">
                  <option value="">انتخاب تجهیز...</option>
                  {equipments.map((e) => (
                    <option key={e.id} value={e.id}>{e.code} — {e.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">نوع مطالعه</label>
                <select value={msaType} onChange={(e) => setMsaType(e.target.value as MsaStudyType)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white">
                  {MSA_TYPES.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">ویژگی اندازه‌گیری‌شده *</label>
                <input required value={msaChar} onChange={(e) => setMsaChar(e.target.value)} placeholder="مثلاً قطر شفت ±0.05" className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">تاریخ مطالعه</label>
                <input type="date" value={msaDate} onChange={(e) => setMsaDate(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">%GR&R</label>
                <input type="number" step="any" value={msaGrr} onChange={(e) => setMsaGrr(e.target.value)} placeholder="مثلاً 8.4" className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">ndc</label>
                <input type="number" value={msaNdc} onChange={(e) => setMsaNdc(e.target.value)} placeholder="≥ 5" className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Kappa</label>
                <input type="number" step="any" value={msaKappa} onChange={(e) => setMsaKappa(e.target.value)} placeholder="≥ 0.75" className="w-full font-mono text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">ارزیاب / کارشناس</label>
                <input value={msaEvaluator} onChange={(e) => setMsaEvaluator(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">نتیجه مطالعه</label>
                <select value={msaType === 'GR&R متغیره' && msaGrr.trim() !== '' ? evaluateGrr(Number(msaGrr) || 0) : msaResult} onChange={(e) => setMsaResult(e.target.value as MsaResult)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white">
                  <option value="پذیرفته‌شده">پذیرفته‌شده</option>
                  <option value="مشروط">مشروط</option>
                  <option value="نامقبول">نامقبول</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">توضیحات</label>
              <textarea rows={2} value={msaNotes} onChange={(e) => setMsaNotes(e.target.value)} className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowMsaModal(false)} className="px-4 py-2 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer">انصراف</button>
              <button type="submit" className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer">ذخیره مطالعه MSA</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
