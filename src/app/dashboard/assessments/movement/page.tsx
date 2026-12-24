'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Activity, ArrowLeft, Check, ChevronDown, ClipboardCheck, FileText,
  Footprints, HeartPulse, Save, UserRound, MessageSquare, RotateCcw
} from 'lucide-react';

type View = 'anterior' | 'lateral' | 'posterior';
type Exercise = 'gait' | 'singleLeg' | 'splitSquat';
type Finding = 'NORMAL' | 'ABNORMAL' | null;
type Side = 'RIGHT' | 'LEFT' | 'BOTH' | null;

type GaitItem = { finding: Finding; side: Side; pain: boolean | null; comment: string };
type BilateralSide = { finding: Finding; pain: boolean | null };
type BilateralItem = { right: BilateralSide; left: BilateralSide; comment: string };
type Performance = {
  quality: 'Good' | 'Fair' | 'Poor' | '';
  pain: boolean | null;
  painLocation: string;
  repetitions: string;
  differences: string;
  compensation: string;
  specialistComments: string;
};

const VIEWS: View[] = ['anterior', 'lateral', 'posterior'];
const VIEW_LABELS: Record<View, string> = { anterior: 'Anterior view', lateral: 'Lateral view', posterior: 'Posterior view' };

const GAIT_ITEMS: Record<View, { group: string; items: { id: string; label: string }[] }[]> = {
  anterior: [
    { group: 'Foot and ankle', items: [{ id: 'feetTurnOut', label: 'Feet turn out' }, { id: 'excessivePronation', label: 'Excessive pronation' }] },
    { group: 'Knee', items: [{ id: 'kneeValgus', label: 'Knee valgus' }, { id: 'kneeVarus', label: 'Knee varus' }] },
    { group: 'Whole body', items: [{ id: 'asymmetricalMovement', label: 'Asymmetrical movement' }] },
  ],
  lateral: [
    { group: 'Lumbo-pelvic-hip complex', items: [{ id: 'anteriorPelvicTilt', label: 'Excessive anterior pelvic tilt' }, { id: 'posteriorPelvicTilt', label: 'Excessive posterior pelvic tilt' }, { id: 'forwardTrunkLean', label: 'Excessive forward trunk lean' }] },
    { group: 'Knee', items: [{ id: 'reducedKneeFlexion', label: 'Reduced knee flexion' }] },
    { group: 'Foot and ankle', items: [{ id: 'heelToToe', label: 'Altered heel-to-toe progression' }] },
  ],
  posterior: [
    { group: 'Foot and ankle', items: [{ id: 'posteriorPronation', label: 'Excessive pronation' }] },
    { group: 'Lumbo-pelvic-hip complex', items: [{ id: 'pelvicAsymmetry', label: 'Pelvic asymmetry' }] },
    { group: 'Trunk', items: [{ id: 'alteredTrunkMovement', label: 'Altered trunk movement' }] },
    { group: 'Whole body', items: [{ id: 'asymmetricalGait', label: 'Asymmetrical gait pattern' }] },
  ],
};

const SQUAT_ITEMS: Record<View, { group: string; items: { id: string; label: string }[] }[]> = {
  anterior: [
    { group: 'Foot and ankle', items: [{ id: 'excessivePronation', label: 'Excessive pronation' }] },
    { group: 'Knee', items: [{ id: 'kneeValgus', label: 'Knee valgus' }, { id: 'kneeVarus', label: 'Knee varus' }] },
    { group: 'Lumbo-pelvic-hip complex', items: [{ id: 'inwardTrunkRotation', label: 'Inward trunk rotation' }, { id: 'outwardTrunkRotation', label: 'Outward trunk rotation' }] },
  ],
  lateral: [
    { group: 'Foot and ankle', items: [{ id: 'heelRise', label: 'Heel rise' }] },
    { group: 'Knee', items: [{ id: 'kneeDominance', label: 'Knee dominance' }] },
    { group: 'Lumbo-pelvic-hip complex', items: [{ id: 'anteriorPelvicTilt', label: 'Excessive anterior pelvic tilt' }, { id: 'posteriorPelvicTilt', label: 'Excessive posterior pelvic tilt' }, { id: 'forwardTrunkLean', label: 'Excessive forward trunk lean' }] },
  ],
  posterior: [
    { group: 'Lumbo-pelvic-hip complex', items: [{ id: 'asymmetricWeightShift', label: 'Asymmetric weight shift' }] },
  ],
};

const emptyPerformance = (): Performance => ({
  quality: '', pain: null, painLocation: '', repetitions: '0',
  differences: '', compensation: '', specialistComments: '',
});

const emptyGait = (): Record<string, GaitItem> => {
  const result: Record<string, GaitItem> = {};
  Object.values(GAIT_ITEMS).flat().forEach(section => section.items.forEach(item => {
    result[item.id] = { finding: null, side: null, pain: null, comment: '' };
  }));
  return result;
};

const emptyBilateral = (): Record<string, BilateralItem> => {
  const result: Record<string, BilateralItem> = {};
  Object.values(SQUAT_ITEMS).flat().forEach(section => section.items.forEach(item => {
    result[item.id] = {
      right: { finding: null, pain: null },
      left: { finding: null, pain: null },
      comment: '',
    };
  }));
  return result;
};

const blankData = () => ({
  gait: { findings: emptyGait(), performance: emptyPerformance() },
  singleLeg: { findings: emptyBilateral(), performance: emptyPerformance() },
  splitSquat: { findings: emptyBilateral(), performance: emptyPerformance() },
});

function parseMovement(value: unknown) {
  if (!value) return blankData();
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    const blank = blankData();
    const source = (parsed as any)?.movementAssessment ?? parsed;
    return {
      gait: {
        findings: { ...blank.gait.findings, ...source?.gait?.findings },
        performance: { ...blank.gait.performance, ...source?.gait?.performance },
      },
      singleLeg: {
        findings: { ...blank.singleLeg.findings, ...source?.singleLeg?.findings },
        performance: { ...blank.singleLeg.performance, ...source?.singleLeg?.performance },
      },
      splitSquat: {
        findings: { ...blank.splitSquat.findings, ...source?.splitSquat?.findings },
        performance: { ...blank.splitSquat.performance, ...source?.splitSquat?.performance },
      },
    };
  } catch {
    return blankData();
  }
}

function ChoiceGroup<T extends string | boolean>({
  value, options, onChange, disabled = false,
}: {
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <div className="inline-flex rounded-lg border border-slate-300 bg-white overflow-hidden shadow-[0_1px_1px_rgba(15,23,42,0.03)]">
      {options.map((option, index) => (
        <button
          key={String(option.value)}
          type="button"
          disabled={disabled}
          onClick={() => onChange(option.value)}
          className={`px-3 py-2 text-xs font-medium transition whitespace-nowrap ${index ? 'border-l border-slate-200' : ''} ${value === option.value ? 'bg-[#183650] text-white' : 'text-slate-600 hover:bg-teal-50'} disabled:opacity-35 disabled:cursor-not-allowed`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function PerformanceRecord({
  title, value, onChange,
}: {
  title: string;
  value: Performance;
  onChange: (next: Performance) => void;
}) {
  const update = (key: keyof Performance, next: string | boolean | null) => onChange({ ...value, [key]: next });
  const inputClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-teal-500 focus:ring-2 focus:ring-teal-100 placeholder:text-slate-400';
  return (
    <section className="mt-5 rounded-xl border border-slate-200 border-t-4 border-t-[#20aaa5] bg-white p-5 sm:p-6 shadow-sm">
      <h3 className="mb-5 text-base font-bold tracking-wide text-[#183650]">Performance record: {title}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
        <div>
          <label className="mb-2 block text-xs font-semibold text-slate-700">Movement quality</label>
          <ChoiceGroup value={value.quality} options={[{ value: 'Good', label: 'Good' }, { value: 'Fair', label: 'Fair' }, { value: 'Poor', label: 'Poor' }]} onChange={v => update('quality', v)} />
        </div>
        <div>
          <label className="mb-2 block text-xs font-semibold text-slate-700">Pain</label>
          <ChoiceGroup value={value.pain} options={[{ value: false, label: 'No' }, { value: true, label: 'Yes' }]} onChange={v => update('pain', v)} />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">Pain location</label>
          <input className={inputClass} value={value.painLocation} onChange={e => update('painLocation', e.target.value)} placeholder="e.g. anterior right knee" />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">Repetitions completed</label>
          <input type="number" min="0" className={inputClass} value={value.repetitions} onChange={e => update('repetitions', e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">Side-to-side differences</label>
          <textarea rows={3} className={inputClass} value={value.differences} onChange={e => update('differences', e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">Movement compensation</label>
          <textarea rows={3} className={inputClass} value={value.compensation} onChange={e => update('compensation', e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-slate-700">Specialist comments</label>
          <textarea rows={3} className={inputClass} value={value.specialistComments} onChange={e => update('specialistComments', e.target.value)} />
        </div>
      </div>
    </section>
  );
}

export default function MovementAssessmentPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const savedId = searchParams.get('id');

  const [clients, setClients] = useState<any[]>([]);
  const [specialists, setSpecialists] = useState<any[]>([]);
  const [clientId, setClientId] = useState('');
  const [specialistId, setSpecialistId] = useState('');
  const [assessmentDate, setAssessmentDate] = useState(new Date().toISOString().slice(0, 10));
  const [exercise, setExercise] = useState<Exercise>('gait');
  const [view, setView] = useState<View>('anterior');
  const [data, setData] = useState(blankData);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [clientResponse, specialistResponse] = await Promise.all([
          fetch('/api/clients'), fetch('/api/specialists'),
        ]);
        const clientRows = clientResponse.ok ? await clientResponse.json() : [];
        const specialistRows = specialistResponse.ok ? await specialistResponse.json() : [];
        if (!active) return;
        setClients(Array.isArray(clientRows) ? clientRows : []);
        setSpecialists(Array.isArray(specialistRows) ? specialistRows : []);
        if (Array.isArray(clientRows) && clientRows[0]) setClientId(clientRows[0].id);
        if (Array.isArray(specialistRows) && specialistRows[0]) setSpecialistId(specialistRows[0].id);

        if (savedId) {
          const response = await fetch('/api/assessments');
          if (response.ok) {
            const records = await response.json();
            const record = Array.isArray(records) ? records.find((item: any) => item.id === savedId) : null;
            if (record) {
              setClientId(record.clientId || '');
              setSpecialistId(record.specialistId || '');
              setAssessmentDate(new Date(record.assessmentDate || record.date).toISOString().slice(0, 10));
              setData(parseMovement(record.functionalMovement));
              setLoadedId(record.id);
            } else {
              setNotice('Saved movement assessment could not be found.');
            }
          }
        }
      } catch (error) {
        console.error('Unable to load movement assessment setup:', error);
        setNotice('Could not load clients or specialists. Please refresh and try again.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => { active = false; };
  }, [savedId]);

  const current = data[exercise];
  const sections = exercise === 'gait' ? GAIT_ITEMS[view] : SQUAT_ITEMS[view];
  const allRows = useMemo(() => Object.values(sections).flatMap(section => section.items), [sections]);
  const totalForView = allRows.length;
  const scoredForView = exercise === 'gait'
    ? allRows.filter(item => (current.findings as Record<string, GaitItem>)[item.id]?.finding !== null).length
    : allRows.filter(item => {
        const row = (current.findings as Record<string, BilateralItem>)[item.id];
        return row?.right.finding !== null && row?.left.finding !== null;
      }).length;

  const counters = useMemo(() => {
    let abnormal = 0;
    let painful = 0;
    if (exercise === 'gait') {
      Object.values(current.findings as Record<string, GaitItem>).forEach(item => {
        if (item.finding === 'ABNORMAL') abnormal += 1;
        if (item.pain === true) painful += 1;
      });
    } else {
      Object.values(current.findings as Record<string, BilateralItem>).forEach(item => {
        if (item.right.finding === 'ABNORMAL') abnormal += 1;
        if (item.left.finding === 'ABNORMAL') abnormal += 1;
        if (item.right.pain === true) painful += 1;
        if (item.left.pain === true) painful += 1;
      });
    }
    if (current.performance.pain === true) painful += 1;
    return { abnormal, painful };
  }, [current, exercise]);

  const updateExercise = (next: Exercise) => {
    setExercise(next);
    setView('anterior');
    setNotice('');
  };

  const updateGait = (id: string, patch: Partial<GaitItem>) => {
    setData(prev => ({
      ...prev,
      gait: { ...prev.gait, findings: { ...prev.gait.findings, [id]: { ...prev.gait.findings[id], ...patch } } },
    }));
  };

  const updateBilateral = (id: string, side: 'right' | 'left', patch: Partial<BilateralSide>) => {
    setData(prev => {
      const next: any = { ...prev };
      next[exercise] = {
        ...next[exercise],
        findings: {
          ...next[exercise].findings,
          [id]: { ...next[exercise].findings[id], [side]: { ...next[exercise].findings[id][side], ...patch } },
        },
      };
      return next;
    });
  };

  const updateBilateralComment = (id: string, comment: string) => {
    setData(prev => {
      const next: any = { ...prev };
      next[exercise] = {
        ...next[exercise],
        findings: { ...next[exercise].findings, [id]: { ...next[exercise].findings[id], comment } },
      };
      return next;
    });
  };

  const markUnscoredNormal = () => {
    if (exercise === 'gait') {
      setData(prev => {
        const findings = { ...prev.gait.findings };
        allRows.forEach(item => {
          if (findings[item.id].finding === null) findings[item.id] = { ...findings[item.id], finding: 'NORMAL', side: null };
        });
        return { ...prev, gait: { ...prev.gait, findings } };
      });
    } else {
      setData(prev => {
        const findings = { ...prev[exercise].findings };
        allRows.forEach(item => {
          const row = findings[item.id];
          findings[item.id] = {
            ...row,
            right: row.right.finding === null ? { ...row.right, finding: 'NORMAL' } : row.right,
            left: row.left.finding === null ? { ...row.left, finding: 'NORMAL' } : row.left,
          };
        });
        const next: any = { ...prev };
        next[exercise] = { ...next[exercise], findings };
        return next;
      });
    }
  };

  const save = async () => {
    if (!clientId) {
      setNotice('Select a client before saving this assessment.');
      return;
    }
    setSaving(true);
    setNotice('');
    try {
      const payload = {
        assessmentId: loadedId,
        clientId,
        specialistId: specialistId || null,
        type: 'MOVEMENT_ASSESSMENT',
        assessmentDate,
        functionalMovement: { movementAssessment: data },
      };
      const response = await fetch('/api/assessments', {
        method: loadedId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to save assessment');
      setLoadedId(result.id || loadedId);
      setNotice('Findings saved successfully.');
      if (!loadedId && result.id) router.replace(`/dashboard/assessments/movement?id=${result.id}`);
    } catch (error: any) {
      setNotice(error.message || 'Unable to save findings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const exerciseTitle = exercise === 'gait' ? 'Gait assessment' : exercise === 'singleLeg' ? 'Single-leg squat' : 'Split squat';

  return (
    <div className="min-h-[calc(100vh-64px)] bg-[#f8f9fa] text-[#183650]">
      <div className="flex min-h-[calc(100vh-64px)]">
        <aside className="hidden md:flex w-[244px] shrink-0 flex-col border-r border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-6 py-6">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#183650] text-sm font-black text-white">A</div>
              <span className="text-sm font-semibold tracking-[0.18em] text-[#183650]">AUREX</span>
            </div>
            <p className="mt-10 text-[11px] tracking-wide text-slate-500">Clinical Exercise &amp; Medical Fitness</p>
          </div>
          <div className="px-3 py-5">
            <p className="px-3 pb-3 text-xs font-semibold text-slate-500">Client &amp; session</p>
            <div className="space-y-1">
              <button type="button" disabled className="w-full cursor-not-allowed rounded-md px-3 py-3 text-left text-sm text-slate-400">1. Overhead squat</button>
              <button type="button" onClick={() => updateExercise('singleLeg')} className={`w-full rounded-md px-3 py-3 text-left text-sm transition ${exercise !== 'gait' ? 'bg-[#183650] font-semibold text-white' : 'text-slate-600 hover:bg-slate-50'}`}>2. Single-leg / split</button>
              <button type="button" onClick={() => updateExercise('gait')} className={`w-full rounded-md px-3 py-3 text-left text-sm transition ${exercise === 'gait' ? 'bg-[#183650] font-semibold text-white' : 'text-slate-600 hover:bg-slate-50'}`}>3. Gait</button>
              <button type="button" disabled className="w-full cursor-not-allowed rounded-md px-3 py-3 text-left text-sm text-slate-400">4. Other functional</button>
            </div>
            <div className="mt-5 border-t border-slate-100 pt-4">
              <p className="px-3 text-[11px] text-slate-400">Other assessment modules remain available from the main dashboard.</p>
              <Link href="/dashboard/assessments" className="mt-3 block rounded-md px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50">Report</Link>
              <Link href="/dashboard/assessments" className="block rounded-md px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50">Saved &amp; compare</Link>
            </div>
          </div>
          <div className="mt-auto border-t border-slate-100 p-4">
            <Link href="/dashboard/assessments" className="flex items-center gap-2 text-xs font-medium text-slate-500 hover:text-[#183650]"><ArrowLeft className="h-4 w-4" /> Back to assessments</Link>
          </div>
        </aside>

        <main className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 flex min-h-[68px] flex-wrap items-center justify-between gap-3 bg-[#183650] px-5 py-3 text-white shadow-sm sm:px-7">
            <div>
              <div className="text-sm font-bold tracking-wide">{clients.find(c => c.id === clientId)?.clientId || 'New movement assessment'}</div>
              <div className="text-xs text-slate-200">{new Date(assessmentDate + 'T00:00:00').toLocaleDateString('en-CA')}</div>
            </div>
            <div className="flex items-center gap-4 sm:gap-6">
              <div className="text-xs text-slate-100"><strong className="mr-1 text-base">{counters.abnormal}</strong> abnormal</div>
              <div className="text-xs text-slate-100"><strong className="mr-1 text-base">{counters.painful}</strong> painful movements</div>
              <button type="button" onClick={save} disabled={saving || loading} className="inline-flex items-center gap-2 rounded-lg bg-[#20aaa5] px-4 py-2.5 text-xs font-bold text-[#10344b] shadow transition hover:bg-[#35c1ba] disabled:cursor-not-allowed disabled:opacity-60">
                <Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save findings'}
              </button>
            </div>
          </header>

          <div className="mx-auto max-w-[1180px] px-4 py-7 sm:px-7">
            {notice && <div className={`mb-4 rounded-lg border px-4 py-3 text-sm ${notice.includes('successfully') ? 'border-teal-200 bg-teal-50 text-teal-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>{notice}</div>}
            {loading ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">Loading assessment…</div>
            ) : (
              <>
                <div className="mb-6 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
                  <label className="text-xs font-semibold text-slate-600">Client
                    <select value={clientId} onChange={e => setClientId(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-teal-500">
                      <option value="">Select client</option>
                      {clients.map(client => <option key={client.id} value={client.id}>{client.name} ({client.clientId})</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-600">Specialist
                    <select value={specialistId} onChange={e => setSpecialistId(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-teal-500">
                      <option value="">Select specialist</option>
                      {specialists.map(specialist => <option key={specialist.id} value={specialist.id}>{specialist.name}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-600">Assessment date
                    <input type="date" value={assessmentDate} onChange={e => setAssessmentDate(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none focus:border-teal-500" />
                  </label>
                </div>

                <div className="mb-6">
                  <h1 className="text-2xl font-bold tracking-tight text-[#183650]">{exercise === 'gait' ? 'Gait assessment' : 'Single-leg squat / split squat'}</h1>
                  <p className="mt-1 text-sm text-slate-500">{exercise === 'gait' ? 'Observe several strides at a self-selected pace from each view.' : 'Score right and left side by side. The affected side is worked out for you.'}</p>
                  {exercise !== 'gait' && (
                    <div className="mt-4 inline-flex rounded-lg border border-slate-300 bg-white p-1">
                      <button type="button" onClick={() => updateExercise('singleLeg')} className={`rounded-md px-3 py-2 text-xs font-semibold ${exercise === 'singleLeg' ? 'bg-[#183650] text-white' : 'text-slate-600'}`}>Single-leg squat</button>
                      <button type="button" onClick={() => updateExercise('splitSquat')} className={`rounded-md px-3 py-2 text-xs font-semibold ${exercise === 'splitSquat' ? 'bg-[#183650] text-white' : 'text-slate-600'}`}>Split squat</button>
                    </div>
                  )}
                  {exercise === 'gait' && (
                    <div className="mt-4 inline-flex rounded-lg border border-slate-300 bg-white p-1">
                      <button type="button" onClick={() => updateExercise('gait')} className="rounded-md bg-[#183650] px-3 py-2 text-xs font-semibold text-white">Gait</button>
                      <button type="button" onClick={() => updateExercise('singleLeg')} className="rounded-md px-3 py-2 text-xs font-semibold text-slate-600">Single-leg / split</button>
                    </div>
                  )}
                </div>

                <div className="mb-4 flex gap-1 overflow-x-auto border-b border-slate-300">
                  {VIEWS.map(tab => (
                    <button key={tab} type="button" onClick={() => setView(tab)} className={`min-w-[145px] border-b-[3px] px-4 py-3 text-left text-xs font-semibold capitalize transition ${view === tab ? 'border-[#20aaa5] text-[#183650]' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                      {VIEW_LABELS[tab]} · {scoredForView}/{totalForView}
                    </button>
                  ))}
                </div>

                <button type="button" onClick={markUnscoredNormal} className="mb-4 inline-flex items-center gap-2 rounded-lg border border-[#183650] bg-white px-4 py-2.5 text-xs font-semibold text-[#183650] transition hover:bg-teal-50">
                  <Check className="h-4 w-4" /> Mark unscored items Normal ({view})
                </button>

                <div className="space-y-4">
                  {sections.map(section => (
                    <section key={section.group} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                      <h2 className="border-b border-slate-200 bg-[#e8f6f5] px-4 py-3 text-sm font-bold tracking-wide text-[#183650]">{section.group}</h2>
                      <div className="divide-y divide-slate-200">
                        {section.items.map(item => {
                          const key = `${exercise}-${view}-${item.id}`;
                          if (exercise === 'gait') {
                            const finding = (current.findings as Record<string, GaitItem>)[item.id];
                            return (
                              <div key={item.id} className="px-4 py-4">
                                <div className="grid grid-cols-1 items-center gap-4 xl:grid-cols-[minmax(170px,1fr)_max-content_max-content_max-content_auto]">
                                  <h3 className="text-sm font-semibold tracking-wide text-[#183650]">{item.label}</h3>
                                  <div><span className="mb-1.5 block text-[11px] text-slate-500">Finding</span><ChoiceGroup value={finding.finding} options={[{ value: 'NORMAL', label: 'Normal' }, { value: 'ABNORMAL', label: 'Abnormal' }]} onChange={v => updateGait(item.id, { finding: v, side: v === 'NORMAL' ? null : finding.side })} /></div>
                                  <div><span className="mb-1.5 block text-[11px] text-slate-500">Side</span><ChoiceGroup value={finding.side} disabled={finding.finding !== 'ABNORMAL'} options={[{ value: 'RIGHT', label: 'Right' }, { value: 'LEFT', label: 'Left' }, { value: 'BOTH', label: 'Both' }]} onChange={v => updateGait(item.id, { side: v })} /></div>
                                  <div><span className="mb-1.5 block text-[11px] text-slate-500">Pain</span><ChoiceGroup value={finding.pain} options={[{ value: false, label: 'No' }, { value: true, label: 'Yes' }]} onChange={v => updateGait(item.id, { pain: v })} /></div>
                                  <button type="button" onClick={() => setOpenComments(prev => ({ ...prev, [key]: !prev[key] }))} className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-900"><MessageSquare className="h-3.5 w-3.5" /> {finding.comment ? 'Edit comment' : '+ Comment'}</button>
                                </div>
                                {openComments[key] && <textarea rows={2} value={finding.comment} onChange={e => updateGait(item.id, { comment: e.target.value })} placeholder="Add an observation or clinical comment…" className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500" />}
                              </div>
                            );
                          }
                          const finding = (current.findings as Record<string, BilateralItem>)[item.id];
                          return (
                            <div key={item.id} className="px-4 py-4">
                              <div className="grid grid-cols-1 items-center gap-4 xl:grid-cols-[minmax(150px,1fr)_minmax(190px,auto)_minmax(190px,auto)_auto]">
                                <h3 className="text-sm font-semibold tracking-wide text-[#183650]">{item.label}</h3>
                                {(['right', 'left'] as const).map(side => (
                                  <div key={side} className="space-y-2">
                                    <div>
                                      <span className="mb-1.5 block text-[11px] font-medium text-slate-500">{side === 'right' ? 'Right side' : 'Left side'}</span>
                                      <ChoiceGroup value={finding[side].finding} options={[{ value: 'NORMAL', label: 'Normal' }, { value: 'ABNORMAL', label: 'Abnormal' }]} onChange={v => updateBilateral(item.id, side, { finding: v })} />
                                    </div>
                                    <div>
                                      <span className="mb-1.5 block text-[11px] text-slate-500">Pain</span>
                                      <ChoiceGroup value={finding[side].pain} options={[{ value: false, label: 'No' }, { value: true, label: 'Yes' }]} onChange={v => updateBilateral(item.id, side, { pain: v })} />
                                    </div>
                                  </div>
                                ))}
                                <button type="button" onClick={() => setOpenComments(prev => ({ ...prev, [key]: !prev[key] }))} className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 underline underline-offset-2 hover:text-teal-900"><MessageSquare className="h-3.5 w-3.5" /> {finding.comment ? 'Edit comment' : '+ Comment'}</button>
                              </div>
                              {openComments[key] && <textarea rows={2} value={finding.comment} onChange={e => updateBilateralComment(item.id, e.target.value)} placeholder="Add an observation or clinical comment…" className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-teal-500" />}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>

                <PerformanceRecord
                  title={exerciseTitle}
                  value={current.performance}
                  onChange={next => setData(prev => {
                    const updated: any = { ...prev };
                    updated[exercise] = { ...updated[exercise], performance: next };
                    return updated;
                  })}
                />

                <div className="mt-6 flex flex-col-reverse items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row">
                  <Link href="/dashboard/assessments" className="text-xs font-semibold text-slate-500 hover:text-slate-800">Back to assessments</Link>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" onClick={() => setView('anterior')} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"><RotateCcw className="mr-1 inline h-3.5 w-3.5" /> Start at anterior</button>
                    <button type="button" onClick={save} disabled={saving} className="inline-flex items-center gap-2 rounded-lg bg-[#20aaa5] px-5 py-2.5 text-xs font-bold text-[#10344b] hover:bg-[#35c1ba] disabled:opacity-60"><Save className="h-4 w-4" /> {saving ? 'Saving…' : 'Save findings'}</button>
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
