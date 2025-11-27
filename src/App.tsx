import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Plus, Trash2, Calendar, Users, DollarSign, Settings, 
  ChevronRight, ChevronLeft, X, Sun, Moon, CloudSun, 
  LayoutDashboard, PieChart, Wallet, UserPlus, Briefcase, 
  Pencil, Check, Search, Clock, Lock, AlertCircle, TrendingUp, 
  ArrowLeft, Ban, User, RefreshCw, Trash, Gift, Award, 
  MinusCircle, Star, Sparkles, MessageCircle, LogOut, Key, Shield, Crown, Trophy, CalendarCheck, UserCheck
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithCustomToken, signInAnonymously, onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { getFirestore, collection, doc, setDoc, addDoc, deleteDoc, onSnapshot, updateDoc, getDocs } from 'firebase/firestore';

// --- ⚙️ Firebase Configuration ⚙️ ---
declare global {
  interface Window {
    __firebase_config?: string;
    __app_id?: string;
    __initial_auth_token?: string;
  }
}

const firebaseConfig = JSON.parse(typeof window !== 'undefined' && window.__firebase_config ? window.__firebase_config : '{}');
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// --- 🔧 Fix: Encode appId to be path-safe ---
const rawAppId = typeof window !== 'undefined' && window.__app_id ? window.__app_id : 'default-app-id';
const appId = encodeURIComponent(String(rawAppId));

// --- Gemini API Key ---
const apiKey = ""; 

// --- Types ---
type Shift = 'morning' | 'afternoon' | 'evening';
type Position = { 
    id: string; 
    name: string;
    activeShifts?: Shift[]; 
};
type EmployeeRole = 'staff' | 'manager'; 
type Employee = { 
    id: string; 
    name: string; 
    nickname?: string; 
    imageUrl?: string; 
    pin?: string; 
    role?: EmployeeRole; 
};
type RateConfig = Record<string, number>; 
type LogStatus = 'work' | 'closed'; 
type WorkLog = {
  id: string;
  date: string;
  employeeId?: string; 
  positionId: string;
  shift: Shift;
  status?: LogStatus; 
};
type ScheduleItem = {
  id: string;
  date: string;
  employeeId: string | null; // null = Open slot
  positionId: string;
  shift: Shift;
};

type AdjustmentType = 'bonus' | 'ot' | 'diligence' | 'deduction' | 'other';
type Adjustment = {
    id: string;
    employeeId: string;
    date: string;
    type: AdjustmentType;
    amount: number;
    note?: string;
};

// Type for Dashboard Stats
type DashboardStats = {
    totalPayoutThisMonth: number;
    totalShiftsThisMonth: number;
    costByPosition: Record<string, number>;
};

// Type for Report Item (New!)
type ReportItem = {
  baseTotal: number;
  workCount: number;
  logs: WorkLog[];
  adjustments: Adjustment[];
  totalAdjustments: number;
  netTotal: number;
  shiftStats: {
    morning: number;
    afternoon: number;
    evening: number;
  };
  positionStats: Record<string, number>;
};

type AppMode = 'login' | 'admin' | 'employee' | 'manager'; 

// --- Initial Data ---
const INITIAL_POSITIONS: Position[] = [
  { id: 'pos_1', name: 'คัดตะกร้า', activeShifts: ['morning', 'afternoon'] },
  { id: 'pos_2', name: 'ไลฟ์คุณภาพ', activeShifts: ['morning', 'afternoon', 'evening'] },
  { id: 'pos_3', name: 'ไลฟ์จอล้อม', activeShifts: ['morning', 'afternoon', 'evening'] },
  { id: 'pos_4', name: 'ไลฟ์ติ๊กทอง', activeShifts: ['morning', 'afternoon', 'evening'] },
  { id: 'pos_5', name: 'คอนเทนต์', activeShifts: ['morning'] },
];

const INITIAL_EMPLOYEES: Employee[] = [
  { id: 'emp_1', name: 'โรสนานี แขวง', nickname: 'รส', imageUrl: '', pin: '1234', role: 'staff' },
  { id: 'emp_2', name: 'อรีดา มูเซะห์', nickname: 'ดา', imageUrl: '', pin: '1234', role: 'staff' },
  { id: 'emp_3', name: 'พาตีเมาะ มีเหาะ', nickname: 'เมาะ', imageUrl: '', pin: '1234', role: 'staff' },
  { id: 'emp_4', name: 'รอซีดา บินอาแวหามะ', nickname: 'ซีดา', imageUrl: '', pin: '1234', role: 'staff' },
  { id: 'emp_5', name: 'รุสราณี อาแว', nickname: 'รุส', imageUrl: '', pin: '1234', role: 'staff' },
  { id: 'emp_6', name: 'นัสรินทร์ บองอแม', nickname: 'ริน', imageUrl: '', pin: '1234', role: 'staff' },
  { id: 'emp_7', name: 'นูรีซัน ปุเตะ', nickname: 'ซัน', imageUrl: '', pin: '1234', role: 'staff' },
  { id: 'emp_8', name: 'โนรี แซมา', nickname: 'โนรี', imageUrl: '', pin: '1234', role: 'staff' },
  { id: 'emp_9', name: 'นูรัยดา โดส', nickname: 'นู', imageUrl: '', pin: '1234', role: 'staff' },
  { id: 'emp_10', name: 'สีตีฮาลีซา อูมา', nickname: 'ลิซ่า', imageUrl: '', pin: '1234', role: 'staff' },
  { id: 'emp_11', name: 'อามาลีนา สะมะแอ', nickname: 'นา', imageUrl: '', pin: '1234', role: 'staff' },
  { id: 'emp_12', name: 'นัสริน ขาเดร์', nickname: 'นัส', imageUrl: '', pin: '1234', role: 'staff' },
];

const SHIFTS: { id: Shift; label: string; time: string; icon: React.ElementType; colorClass: string; bgClass: string; order: number }[] = [
  { id: 'morning', label: 'กะเช้า', time: '08:00 - 16:00', icon: Sun, colorClass: 'text-amber-500', bgClass: 'bg-amber-50 border-amber-200', order: 1 },
  { id: 'afternoon', label: 'กะบ่าย', time: '16:00 - 00:00', icon: CloudSun, colorClass: 'text-orange-500', bgClass: 'bg-orange-50 border-orange-200', order: 2 },
  { id: 'evening', label: 'กะดึก', time: '00:00 - 08:00', icon: Moon, colorClass: 'text-indigo-500', bgClass: 'bg-indigo-50 border-indigo-200', order: 3 },
];

const ADJUSTMENT_TYPES: { id: AdjustmentType; label: string; icon: React.ElementType; color: string; bgColor: string }[] = [
    { id: 'ot', label: 'OT (โอที)', icon: TrendingUp, color: 'text-blue-600', bgColor: 'bg-blue-50' },
    { id: 'bonus', label: 'โบนัส', icon: Gift, color: 'text-purple-600', bgColor: 'bg-purple-50' },
    { id: 'diligence', label: 'เบี้ยขยัน', icon: Award, color: 'text-amber-600', bgColor: 'bg-amber-50' },
    { id: 'deduction', label: 'หักเงิน', icon: MinusCircle, color: 'text-red-600', bgColor: 'bg-red-50' },
    { id: 'other', label: 'อื่นๆ', icon: DollarSign, color: 'text-gray-600', bgColor: 'bg-gray-50' },
];

const ADMIN_PIN = '8888'; 
const getTodayString = () => new Date().toISOString().split('T')[0];
const formatCurrency = (amount: number) => new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB' }).format(amount);

const App = () => {
  // --- State ---
  const [user, setUser] = useState<FirebaseUser | null>(null);
   
  // Login & Auth State
  const [appMode, setAppMode] = useState<AppMode>('login'); 
  const [currentEmpId, setCurrentEmpId] = useState<string | null>(null); 
  const [loginPin, setLoginPin] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginEmpId, setLoginEmpId] = useState(''); 

  const [activeTab, setActiveTab] = useState<'dashboard' | 'schedule' | 'audit' | 'entry' | 'report' | 'settings'>('dashboard');
  const [loading, setLoading] = useState(true);
   
  const [positions, setPositions] = useState<Position[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [rates, setRates] = useState<RateConfig>({});
  const [logs, setLogs] = useState<WorkLog[]>([]);
  const [schedules, setSchedules] = useState<ScheduleItem[]>([]);
  const [adjustments, setAdjustments] = useState<Adjustment[]>([]);

  // Form State
  const [selectedDate, setSelectedDate] = useState(getTodayString());
  const [selectedEmp, setSelectedEmp] = useState('');
  const [selectedPos, setSelectedPos] = useState('');
  const [selectedShift, setSelectedShift] = useState<Shift>('morning');
  const dateInputRef = useRef<HTMLInputElement>(null); 

  // Calendar/Audit View State
  const [auditView, setAuditView] = useState<'calendar' | 'matrix'>('calendar');
  const [currentCalendarMonth, setCurrentCalendarMonth] = useState(new Date());

  // Report View State
  const [reportMonth, setReportMonth] = useState(new Date());
  const [selectedReportEmpId, setSelectedReportEmpId] = useState<string | null>(null);

  // Schedule View State
  const [scheduleMonth, setScheduleMonth] = useState(new Date());
  const [selectedScheduleDate, setSelectedScheduleDate] = useState<string | null>(null);

  // Editing State
  const [editingEmpId, setEditingEmpId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editNickname, setEditNickname] = useState('');
  const [editImageUrl, setEditImageUrl] = useState('');
  const [editPin, setEditPin] = useState('');
  const [editRole, setEditRole] = useState<EmployeeRole>('staff'); 
  const [searchTerm, setSearchTerm] = useState('');

  // Adjustment Form State
  const [adjType, setAdjType] = useState<AdjustmentType>('ot');
  const [adjAmount, setAdjAmount] = useState('');
  const [adjNote, setAdjNote] = useState('');
  const [showAdjForm, setShowAdjForm] = useState(false);

  // AI State
  const [aiSummary, setAiSummary] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  // --- Computed Data ---
  const sortedEmployees = useMemo(() => [...employees].sort((a, b) => a.name.localeCompare(b.name, 'th')), [employees]);
  const filteredEmployees = useMemo(() => sortedEmployees.filter(emp => emp.name.toLowerCase().includes(searchTerm.toLowerCase()) || (emp.nickname && emp.nickname.toLowerCase().includes(searchTerm.toLowerCase()))), [sortedEmployees, searchTerm]);

  // --- Helpers to check permissions ---
  const isAdminOrManager = useMemo(() => appMode === 'admin' || appMode === 'manager', [appMode]);

  // --- Auth & Data Sync ---
  useEffect(() => {
    const initAuth = async () => {
      if (typeof window !== 'undefined' && window.__initial_auth_token) {
        await signInWithCustomToken(auth, window.__initial_auth_token);
      } else {
        await signInAnonymously(auth);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    // Using the encoded appId to be safe
    const basePath = `artifacts/${appId}/public/data`;

    const unsubPositions = onSnapshot(collection(db, basePath, 'positions'), (snap) => setPositions(snap.docs.map(d => ({ id: d.id, ...d.data() } as Position))));
    const unsubEmployees = onSnapshot(collection(db, basePath, 'employees'), (snap) => setEmployees(snap.docs.map(d => ({ id: d.id, ...d.data() } as Employee))));
    const unsubLogs = onSnapshot(collection(db, basePath, 'work_logs'), (snap) => { setLogs(snap.docs.map(d => ({ id: d.id, ...d.data() } as WorkLog))); setLoading(false); }, (error) => {
        console.error("Error fetching logs:", error);
    });
    const unsubRates = onSnapshot(doc(db, basePath, 'settings', 'rates'), (docSnap) => { if (docSnap.exists()) setRates(docSnap.data() as RateConfig); });
    const unsubAdjustments = onSnapshot(collection(db, basePath, 'adjustments'), (snap) => setAdjustments(snap.docs.map(d => ({ id: d.id, ...d.data() } as Adjustment))));
    const unsubSchedules = onSnapshot(collection(db, basePath, 'schedules'), (snap) => setSchedules(snap.docs.map(d => ({ id: d.id, ...d.data() } as ScheduleItem))));

    return () => { unsubPositions(); unsubEmployees(); unsubLogs(); unsubRates(); unsubAdjustments(); unsubSchedules(); };
  }, [user]);

  // --- Helper Components ---
  const getDisplayName = (emp: Employee | undefined) => {
      if (!emp) return 'Unknown';
      return emp.nickname ? `${emp.name} (${emp.nickname})` : emp.name;
  };
  
  const EmpAvatar = ({ emp, size = 'md' }: { emp?: Employee, size?: 'sm' | 'md' | 'lg' }) => {
      const sizeClasses = { sm: 'w-6 h-6 text-xs', md: 'w-10 h-10 text-sm', lg: 'w-12 h-12 text-base' };
      if (!emp) return <div className={`${sizeClasses[size]} rounded-full bg-slate-200 flex items-center justify-center text-slate-400`}><User size={14} /></div>;
      if (emp.imageUrl) return <img src={emp.imageUrl} alt={emp.name} className={`${sizeClasses[size]} rounded-full object-cover border border-slate-200`} onError={(e) => e.currentTarget.style.display = 'none'} />;
      return <div className={`${sizeClasses[size]} rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold border border-indigo-100`}>{emp.nickname ? emp.nickname.charAt(0) : emp.name.charAt(0)}</div>;
  };

  // --- Login Logic ---
  const handleLogin = () => {
      setLoginError('');
      if (!loginEmpId) { // Admin Login
          if (loginPin === ADMIN_PIN) {
              setAppMode('admin');
              setLoginPin('');
          } else {
              setLoginError('รหัสผ่านผู้ดูแลระบบไม่ถูกต้อง');
          }
      } else { // Employee/Manager Login
          const emp = employees.find(e => e.id === loginEmpId);
          if (emp) {
              const userPin = emp.pin || '1234'; 
              if (loginPin === userPin) {
                  if (emp.role === 'manager') {
                      setAppMode('manager');
                  } else {
                      setAppMode('employee');
                  }
                  setCurrentEmpId(emp.id);
                  setActiveTab('dashboard');
                  setLoginPin('');
              } else {
                  setLoginError('รหัส PIN ไม่ถูกต้อง');
              }
          }
      }
  };

  const handleLogout = () => {
      setAppMode('login');
      setCurrentEmpId(null);
      setLoginPin('');
      setLoginEmpId('');
      setActiveTab('dashboard');
  };

  // --- Database Helpers ---
  const seedInitialData = async () => {
      if (!user) return;
      const basePath = `artifacts/${appId}/public/data`;
      try {
          setLoading(true);
          // ระบุ Type ให้ตัวแปร array
          const seedPromises: Promise<void>[] = [];
          for (const pos of INITIAL_POSITIONS) seedPromises.push(setDoc(doc(db, basePath, 'positions', pos.id), { name: pos.name, activeShifts: pos.activeShifts }));
          for (const emp of INITIAL_EMPLOYEES) seedPromises.push(setDoc(doc(db, basePath, 'employees', emp.id), { name: emp.name, nickname: emp.nickname, imageUrl: emp.imageUrl, pin: emp.pin, role: emp.role || 'staff' }));
          await Promise.all(seedPromises);
          alert('ติดตั้ง/อัปเดตข้อมูลเริ่มต้นเรียบร้อยแล้วค่ะ! (Safe Update)');
      } catch (error) { console.error("Error seeding:", error); alert('เกิดข้อผิดพลาดในการติดตั้งข้อมูล'); } finally { setLoading(false); }
  };

  const resetAndSeedData = async () => {
      if (!user) return;
      if(!confirm('⚠️ คำเตือน: เอวาจะล้างข้อมูลตำแหน่งและพนักงานที่ซ้ำกันออกทั้งหมด แล้วลงข้อมูลเริ่มต้นใหม่ให้สะอาดเอี่ยมเลยนะคะ\n\nยืนยันไหมคะ?')) return;
      const basePath = `artifacts/${appId}/public/data`;
      setLoading(true);
      try {
          const posSnap = await getDocs(collection(db, basePath, 'positions'));
          const empSnap = await getDocs(collection(db, basePath, 'employees'));
          await Promise.all([...posSnap.docs.map(d => deleteDoc(d.ref)), ...empSnap.docs.map(d => deleteDoc(d.ref))]);
          await seedInitialData();
      } catch (error) { console.error("Error resetting:", error); alert('เกิดข้อผิดพลาดในการรีเซ็ตข้อมูล'); setLoading(false); }
  };
  // Helper function to adjust date
  const adjustDate = (days: number) => {
  const d = new Date(selectedDate);
  d.setDate(d.getDate() + days);
  setSelectedDate(d.toISOString().split('T')[0]);
  };
  // --- AI Helpers ---
  const generateAiSummary = async (stats: DashboardStats) => {
    if (isAiLoading) return;
    setIsAiLoading(true);
    try {
        const prompt = `Role: 'Ava', Thai payroll assistant. Analyze monthly payroll data.
        Data: Total Payout: ${formatCurrency(stats.totalPayoutThisMonth)}, Total Shifts: ${stats.totalShiftsThisMonth}, Cost by Position: ${JSON.stringify(stats.costByPosition)}
        Output: Short executive summary in Thai. Concise, professional, friendly.`;
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        });
        const data = await response.json();
        setAiSummary(data.candidates?.[0]?.content?.parts?.[0]?.text || 'ไม่สามารถวิเคราะห์ข้อมูลได้ในขณะนี้');
    } catch (error) { 
        console.error(error);
        setAiSummary('ขออภัยค่ะ ระบบ AI ขัดข้องชั่วคราว'); 
    } finally { setIsAiLoading(false); }
  };

  const generateTeamMessage = async (empName: string, netTotal: number, workCount: number) => {
    if (isAiLoading) return;
    setIsAiLoading(true);
    try {
        const prompt = `Task: Draft a short, friendly LINE message in Thai for employee salary slip.
        Employee: ${empName}, Net Pay: ${formatCurrency(netTotal)}, Shifts: ${workCount}.
        Format: "สวัสดีจ้า [Name] 💖... #ProPayroll"`;
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
        });
        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
            const el = document.createElement('textarea'); el.value = text; document.body.appendChild(el); el.select(); document.execCommand('copy'); document.body.removeChild(el);
            alert('📋 เอวาร่างข้อความและคัดลอกให้แล้วค่ะ!\nนำไปวางใน LINE ได้เลย:\n\n' + text);
        }
    } catch (error) { 
        console.error(error);
        alert('ไม่สามารถสร้างข้อความได้'); 
    } finally { setIsAiLoading(false); }
  };

  // --- Calculations ---
  const getRate = (posId: string, shift: Shift) => { const val = rates[`${posId}_${shift}`]; return val !== undefined ? val : 300; };
  const logsByDate = useMemo(() => logs.filter(l => l.date === selectedDate), [logs, selectedDate]);
   
  const occupiedSlots = useMemo(() => {
    const slots: Record<string, string> = {}; 
    logsByDate.forEach(log => {
      if (log.status === 'closed') slots[`${log.positionId}_${log.shift}`] = 'ปิด/หยุดงาน';
      else {
          const emp = employees.find(e => e.id === log.employeeId);
          slots[`${log.positionId}_${log.shift}`] = emp ? (emp.nickname || emp.name) : 'Unknown';
      }
    });
    return slots;
  }, [logsByDate, employees]);

  const isCurrentSelectionLocked = useMemo(() => (!selectedPos || !selectedShift) ? false : !!occupiedSlots[`${selectedPos}_${selectedShift}`], [selectedPos, selectedShift, occupiedSlots]);
  const currentActiveShifts = useMemo(() => { const pos = positions.find(p => p.id === selectedPos); return pos?.activeShifts || ['morning', 'afternoon', 'evening']; }, [selectedPos, positions]);

  // --- Handlers ---
  const handleAddLog = async (type: LogStatus = 'work') => {
    if (!user) return;
    if (type === 'work' && (!selectedEmp || !selectedPos)) return;
    if (type === 'closed' && !selectedPos) return;
    if (isCurrentSelectionLocked) { alert('ตำแหน่งและกะนี้มีการบันทึกแล้ว'); return; }
    await addDoc(collection(db, `artifacts/${appId}/public/data/work_logs`), {
      date: selectedDate,
      employeeId: type === 'work' ? selectedEmp : null,
      positionId: selectedPos,
      shift: selectedShift,
      status: type
    });
    if (type === 'work') setSelectedEmp(''); 
  };

  const handleDeleteLog = async (id: string) => { if (user) await deleteDoc(doc(db, `artifacts/${appId}/public/data/work_logs`, id)); };
  const updateRate = async (posId: string, shift: Shift, amount: number) => { if (user) await setDoc(doc(db, `artifacts/${appId}/public/data/settings`, 'rates'), { ...rates, [`${posId}_${shift}`]: amount }, { merge: true }); };
   
  const handleAddEmployee = async () => {
    if (!user) return;
    const nameEl = document.getElementById('newEmpName') as HTMLInputElement;
    const nickEl = document.getElementById('newEmpNick') as HTMLInputElement;
    if (nameEl && nameEl.value.trim()) {
        await addDoc(collection(db, `artifacts/${appId}/public/data/employees`), { 
            name: nameEl.value.trim(), 
            nickname: nickEl ? nickEl.value.trim() : '', 
            imageUrl: '', 
            pin: '1234',
            role: 'staff' 
        });
        if (nameEl) nameEl.value = ''; if (nickEl) nickEl.value = '';
    }
  };

  const startEditEmployee = (emp: Employee) => { setEditingEmpId(emp.id); setEditName(emp.name); setEditNickname(emp.nickname || ''); setEditImageUrl(emp.imageUrl || ''); setEditPin(emp.pin || '1234'); setEditRole(emp.role || 'staff'); };
  const saveEditEmployee = async () => {
    if (!user || !editingEmpId) return;
    if (editName.trim()) { await updateDoc(doc(db, `artifacts/${appId}/public/data/employees`, editingEmpId), { name: editName.trim(), nickname: editNickname.trim(), imageUrl: editImageUrl.trim(), pin: editPin.trim(), role: editRole }); setEditingEmpId(null); setEditName(''); setEditNickname(''); setEditImageUrl(''); setEditPin(''); setEditRole('staff'); }
  };
  const cancelEditEmployee = () => { setEditingEmpId(null); setEditName(''); setEditNickname(''); setEditImageUrl(''); setEditPin(''); setEditRole('staff'); };
  const handleAddPosition = async (name: string) => { if (!user) return; if (name.trim()) { await addDoc(collection(db, `artifacts/${appId}/public/data/positions`), { name: name.trim(), activeShifts: ['morning', 'afternoon', 'evening'] }); } };
  const removePosition = async (id: string) => { if (!user) return; if(confirm('ยืนยันการลบตำแหน่ง?')) { await deleteDoc(doc(db, `artifacts/${appId}/public/data/positions`, id)); } };
  const togglePositionShift = async (posId: string, shift: Shift) => {
      if (!user) return;
      const pos = positions.find(p => p.id === posId); if (!pos) return;
      const currentShifts = pos.activeShifts || ['morning', 'afternoon', 'evening'];
      let newShifts; if (currentShifts.includes(shift)) newShifts = currentShifts.filter(s => s !== shift); else newShifts = [...currentShifts, shift];
      await updateDoc(doc(db, `artifacts/${appId}/public/data/positions`, posId), { activeShifts: newShifts });
  };
  const handleAddAdjustment = async () => {
      if (!user || !selectedReportEmpId || !adjAmount) return;
      const amount = parseFloat(adjAmount); if (isNaN(amount)) return;
      await addDoc(collection(db, `artifacts/${appId}/public/data/adjustments`), { employeeId: selectedReportEmpId, date: reportMonth.toISOString().split('T')[0], type: adjType, amount: amount, note: adjNote });
      setAdjAmount(''); setAdjNote(''); setShowAdjForm(false);
  };
  const handleDeleteAdjustment = async (id: string) => { if (user) await deleteDoc(doc(db, `artifacts/${appId}/public/data/adjustments`, id)); };
  
  // --- Schedule Handlers ---
  const handleScheduleAssign = async (positionId: string, shift: Shift, empId: string | null) => {
      if (!user || !selectedScheduleDate) return;
      const existing = schedules.find(s => s.date === selectedScheduleDate && s.positionId === positionId && s.shift === shift);
      if (existing) {
          if (empId) {
              await updateDoc(doc(db, `artifacts/${appId}/public/data/schedules`, existing.id), { employeeId: empId });
          } else {
              await deleteDoc(doc(db, `artifacts/${appId}/public/data/schedules`, existing.id));
          }
      } else if (empId) {
          await addDoc(collection(db, `artifacts/${appId}/public/data/schedules`), { date: selectedScheduleDate, positionId, shift, employeeId: empId });
      }
  };

  const reportData = useMemo(() => {
      const year = reportMonth.getFullYear(); const month = reportMonth.getMonth();
      const filteredLogs = logs.filter(l => { 
          const d = new Date(l.date); 
          if (appMode === 'employee' && currentEmpId && l.employeeId !== currentEmpId) return false;
          return d.getFullYear() === year && d.getMonth() === month && l.status !== 'closed'; 
      });
      const filteredAdjustments = adjustments.filter(a => { 
          const d = new Date(a.date); 
          if (appMode === 'employee' && currentEmpId && a.employeeId !== currentEmpId) return false;
          return d.getFullYear() === year && d.getMonth() === month; 
      });

      // Fix: Specify explicit type Record<string, ReportItem> instead of implicit any
      const report: Record<string, ReportItem> = {};
      filteredLogs.forEach(log => {
          if (!log.employeeId) return;
          const rate = getRate(log.positionId, log.shift);
          if (!report[log.employeeId]) report[log.employeeId] = { baseTotal: 0, workCount: 0, logs: [], adjustments: [], totalAdjustments: 0, netTotal: 0, shiftStats: { morning: 0, afternoon: 0, evening: 0 }, positionStats: {} };
          report[log.employeeId].baseTotal += rate; report[log.employeeId].workCount += 1; report[log.employeeId].logs.push(log);
          report[log.employeeId].shiftStats[log.shift] += 1; report[log.employeeId].positionStats[log.positionId] = (report[log.employeeId].positionStats[log.positionId] || 0) + 1;
      });
      filteredAdjustments.forEach(adj => {
          if (!report[adj.employeeId]) report[adj.employeeId] = { baseTotal: 0, workCount: 0, logs: [], adjustments: [], totalAdjustments: 0, netTotal: 0, shiftStats: { morning: 0, afternoon: 0, evening: 0 }, positionStats: {} };
          report[adj.employeeId].adjustments.push(adj);
          const val = adj.type === 'deduction' ? -adj.amount : adj.amount;
          report[adj.employeeId].totalAdjustments += val;
      });
      Object.keys(report).forEach(id => { report[id].netTotal = report[id].baseTotal + report[id].totalAdjustments; });
      return report;
  }, [logs, adjustments, rates, reportMonth, appMode, currentEmpId]);

  const topWorkerData = useMemo(() => {
    const year = reportMonth.getFullYear(); 
    const month = reportMonth.getMonth();
    const allLogsThisMonth = logs.filter(l => {
        const d = new Date(l.date);
        return d.getFullYear() === year && d.getMonth() === month && l.status !== 'closed' && l.employeeId;
    });
    const counts: Record<string, number> = {};
    allLogsThisMonth.forEach(l => { if(l.employeeId) counts[l.employeeId] = (counts[l.employeeId] || 0) + 1; });
    const topWorkerId = Object.keys(counts).reduce((a, b) => counts[a] > counts[b] ? a : b, '');
    const maxCount = counts[topWorkerId] || 0;
    return { id: topWorkerId, count: maxCount, employee: employees.find(e => e.id === topWorkerId) };
  }, [logs, reportMonth, employees]);

  const totalPayout = Object.values(reportData).reduce((acc: number, curr: ReportItem) => acc + curr.netTotal, 0);

  const dashboardStats = useMemo(() => {
      const now = new Date();
      const targetLogs = appMode === 'employee' ? logs.filter(l => l.employeeId === currentEmpId) : logs;
      const currentMonthLogs = targetLogs.filter(l => { const d = new Date(l.date); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear() && l.status !== 'closed'; });
      const totalPay = currentMonthLogs.reduce((acc, l) => acc + getRate(l.positionId, l.shift), 0);
      const last7Days = [];
      for(let i=6; i>=0; i--) {
          const d = new Date(); d.setDate(d.getDate()-i); const s = d.toISOString().split('T')[0];
          const amt = targetLogs.filter(l => l.date === s && l.status !== 'closed').reduce((acc,l) => acc + getRate(l.positionId, l.shift), 0);
          last7Days.push({ date: s, dayName: d.toLocaleDateString('th-TH', {weekday:'short'}), amount: amt });
      }
      const costPos: Record<string,number> = {};
      currentMonthLogs.forEach(l => { const n = positions.find(p=>p.id===l.positionId)?.name || 'Unk'; costPos[n] = (costPos[n]||0) + getRate(l.positionId,l.shift); });
      return { totalPayoutThisMonth: totalPay, totalShiftsThisMonth: currentMonthLogs.length, last7Days, costByPosition: costPos, recentLogs: targetLogs.filter(l => l.status !== 'closed').sort((a,b)=>new Date(b.date).getTime()-new Date(a.date).getTime()).slice(0,5) };
  }, [logs, rates, positions, appMode, currentEmpId]);

  const getDaysInMonth = (date: Date) => { const year = date.getFullYear(); const month = date.getMonth(); const days = new Date(year, month + 1, 0).getDate(); const firstDay = new Date(year, month, 1).getDay(); const result = []; for(let i = 0; i < firstDay; i++) result.push(null); for(let i = 1; i <= days; i++) result.push(new Date(year, month, i)); return result; };
  const calendarDays = useMemo(() => getDaysInMonth(currentCalendarMonth), [currentCalendarMonth]);
  const scheduleCalendarDays = useMemo(() => getDaysInMonth(scheduleMonth), [scheduleMonth]);

  const getDayStatus = (date: Date) => {
      const dateStr = date.toISOString().split('T')[0]; const dayLogs = logs.filter(l => l.date === dateStr);
      let requiredSlots = 0; positions.forEach(p => { requiredSlots += (p.activeShifts || ['morning', 'afternoon', 'evening']).length; });
      const filledCount = dayLogs.length;
      if (filledCount === 0) return 'empty'; if (filledCount >= requiredSlots) return 'full'; return 'partial';
  };

  if (!user || loading) return <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-400 flex-col gap-4"><div className="animate-spin"><RefreshCw size={32} /></div><p>กำลังเชื่อมต่อฐานข้อมูล...</p></div>;

  // --- LOGIN SCREEN ---
  if (appMode === 'login') {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
            <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md">
                <div className="flex flex-col items-center mb-8">
                    <div className="w-16 h-16 bg-indigo-500 rounded-2xl flex items-center justify-center text-white shadow-lg mb-4"><DollarSign size={40} /></div>
                    <h1 className="text-2xl font-bold text-slate-800">ProPayroll Login</h1>
                    <p className="text-slate-500 text-sm">ระบบจัดการบัญชีและเงินเดือน</p>
                </div>

                <div className="bg-slate-50 p-1 rounded-xl flex mb-6 border border-slate-200">
                    <button onClick={() => { setLoginEmpId(''); setLoginPin(''); setLoginError(''); }} className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all ${!loginEmpId ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400'}`}>Admin (ผู้ดูแล)</button>
                    <button onClick={() => { setLoginEmpId('select'); setLoginPin(''); setLoginError(''); }} className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all ${loginEmpId ? 'bg-white text-indigo-600 shadow-sm' : 'text-slate-400'}`}>Employee (พนักงาน)</button>
                </div>

                <div className="space-y-4">
                    {loginEmpId ? (
                        <div>
                             <label className="block text-xs font-bold text-slate-500 mb-2">เลือกชื่อพนักงาน</label>
                             <select value={loginEmpId === 'select' ? '' : loginEmpId} onChange={(e) => setLoginEmpId(e.target.value)} className="w-full p-3 bg-white border border-slate-200 rounded-xl text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500">
                                 <option value="">-- เลือกชื่อ --</option>
                                 {sortedEmployees.map(emp => <option key={emp.id} value={emp.id}>{getDisplayName(emp)}</option>)}
                             </select>
                        </div>
                    ) : (
                        <div className="p-3 bg-indigo-50 text-indigo-700 rounded-xl text-sm font-medium flex items-center gap-2 mb-4"><Shield size={16}/> สำหรับผู้ดูแลระบบเท่านั้น</div>
                    )}

                    <div>
                        <label className="block text-xs font-bold text-slate-500 mb-2">รหัสผ่าน (PIN)</label>
                        <div className="relative">
                            <input type="password" value={loginPin} onChange={(e) => setLoginPin(e.target.value)} className="w-full p-3 pl-10 bg-white border border-slate-200 rounded-xl text-slate-700 outline-none focus:ring-2 focus:ring-indigo-500 font-mono tracking-widest text-lg" placeholder="••••" maxLength={4} />
                            <Key className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
                        </div>
                        {(!loginEmpId && !loginPin) && <p className="text-[10px] text-slate-400 mt-1">*รหัสเริ่มต้นสำหรับ Admin คือ 8888</p>}
                        {(loginEmpId && !loginPin) && <p className="text-[10px] text-slate-400 mt-1">*รหัสเริ่มต้นสำหรับพนักงาน คือ 1234</p>}
                    </div>

                    {loginError && <div className="p-3 bg-red-50 text-red-600 rounded-xl text-sm font-medium flex items-center gap-2"><AlertCircle size={16}/> {loginError}</div>}

                    <button onClick={handleLogin} className="w-full bg-indigo-600 text-white py-3 rounded-xl font-bold text-lg hover:bg-indigo-700 transition-all shadow-lg shadow-indigo-200 mt-4 active:scale-95">เข้าสู่ระบบ</button>
                </div>
            </div>
        </div>
      );
  }

// (แก้ไขส่วนโค้ดที่ใช้ map)
  // --- MAIN RENDER ---
  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col md:flex-row">
      <aside className="bg-slate-900 text-white w-full md:w-64 flex-shrink-0 flex flex-col justify-between">
        <div className="p-6">
          <div className="flex items-center gap-3 mb-8 text-indigo-400"><div className="w-10 h-10 bg-indigo-500/20 rounded-lg flex items-center justify-center border border-indigo-500/30"><DollarSign size={24} /></div><div><h1 className="font-bold text-lg leading-tight text-white">ProPayroll</h1><p className="text-xs text-slate-400">by Ava System</p></div></div>
          <nav className="space-y-2">
            {[ 
                { id: 'dashboard', label: 'ภาพรวม (Dashboard)', icon: LayoutDashboard, role: 'all' }, 
                { id: 'schedule', label: 'ตารางงาน (Plan)', icon: CalendarCheck, role: 'all' },
                { id: 'audit', label: 'ตรวจสอบ (Audit)', icon: UserCheck, role: 'admin' }, 
                { id: 'entry', label: 'ลงเวลาทำงาน', icon: Clock, role: 'admin' }, 
                { id: 'report', label: 'สรุปเงินเดือน', icon: PieChart, role: 'admin' }, 
                { id: 'settings', label: 'ตั้งค่าระบบ', icon: Settings, role: 'admin' } 
            ].filter(item => {
                if (item.role === 'all') return true;
                if (appMode === 'admin' || appMode === 'manager') return true; 
                return item.role === appMode;
            }).map((item: unknown) => {
              const itemData = item as { id: 'dashboard' | 'schedule' | 'audit' | 'entry' | 'report' | 'settings'; icon: React.ElementType; label: string; role: string; };
  return(
    <button 
    key={itemData.id} 
    onClick={() => { 
        // 🚨 แก้ตรงนี้: ลบ 'as any' ออกไปเลยค่ะ 
        setActiveTab(itemData.id); 
        
        // ส่วนที่เหลือทำงานได้ตามปกติ
        if(itemData.id==='audit') setAuditView('calendar'); 
        if(itemData.id==='dashboard') setSelectedReportEmpId(null); 
        if(itemData.id==='report') setSelectedReportEmpId(null); 
        if(itemData.id==='schedule') setSelectedScheduleDate(null); 
    }} 
    className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl transition-all duration-200 ${activeTab === itemData.id ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-900/50' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
>
    <itemData.icon size={20} /><span className="font-medium">{itemData.label}</span>
</button> );
            })}
          </nav>
        </div>
        <div className="p-6 bg-slate-950/50">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${appMode === 'admin' ? 'bg-gradient-to-tr from-rose-500 to-orange-400' : (appMode === 'manager' ? 'bg-gradient-to-tr from-emerald-500 to-teal-400' : 'bg-indigo-500')}`}>
                        {appMode === 'admin' ? 'B' : (appMode === 'manager' ? 'M' : 'E')}
                    </div>
                    <div className="text-sm">
                        <p className="font-medium">{appMode === 'admin' ? 'สวัสดีค่ะ, บอส' : (employees.find(e => e.id === currentEmpId)?.nickname || 'พนักงาน')}</p>
                        <p className="text-xs text-slate-500 capitalize flex items-center gap-1">
                            {appMode === 'admin' ? 'Administrator' : (appMode === 'manager' ? 'Manager (Admin)' : 'Staff')}
                            {appMode === 'manager' && <Crown size={10} className="text-amber-400"/>}
                        </p>
                    </div>
                </div>
                <button onClick={handleLogout} className="text-slate-400 hover:text-white transition-colors" title="ออกจากระบบ"><LogOut size={16}/></button>
            </div>
        </div>
      </aside>

      <main className="flex-1 p-4 md:p-8 overflow-y-auto">
        <div className="max-w-6xl mx-auto">
          <header className="flex justify-between items-end mb-8">
            <div>
                <h2 className="text-2xl font-bold text-slate-900">
                    {activeTab === 'dashboard' && (appMode === 'employee' ? 'สลิปเงินเดือนของฉัน' : (selectedReportEmpId ? 'รายละเอียดการจ่ายเงิน (Slip)' : 'ภาพรวมค่าตอบแทน'))}
                    {activeTab === 'schedule' && 'ตารางงานประจำเดือน (Schedule)'}
                    {activeTab === 'audit' && (auditView === 'calendar' ? 'ปฏิทินตรวจสอบงาน (Audit)' : 'ตรวจสอบรายวัน')}
                    {activeTab === 'entry' && 'บันทึกการทำงานประจำวัน'}
                    {activeTab === 'report' && (selectedReportEmpId ? 'รายละเอียดการจ่ายเงิน (Slip)' : 'สรุปเงินเดือนประจำงวด')}
                    {activeTab === 'settings' && 'ตั้งค่าระบบและเรทราคา'}
                </h2>
                <p className="text-slate-500 text-sm mt-1">
                  {activeTab === 'dashboard' && appMode === 'employee' && 'ตรวจสอบรายได้และประวัติการทำงานของคุณ'}
                  {activeTab === 'dashboard' && isAdminOrManager && !selectedReportEmpId && 'จัดการข้อมูลได้อย่างรวดเร็วและแม่นยำ'}
                  {activeTab === 'schedule' && (isAdminOrManager ? 'วางแผนตารางงานล่วงหน้าให้ทีม' : 'ตรวจสอบตารางงานของคุณ')}
                  {activeTab === 'report' && selectedReportEmpId ? 'ตรวจสอบรายรับ-รายจ่าย และเพิ่มรายการพิเศษ' : ''}
                  {activeTab === 'settings' ? 'กำหนดกะงานและราคาที่นี่' : ''}
                </p>
            </div>
            {activeTab === 'entry' && (<div className="bg-white px-4 py-2 rounded-lg shadow-sm border border-slate-200 text-sm font-medium text-slate-600 flex items-center gap-2"><span className={`w-2 h-2 rounded-full ${selectedDate === getTodayString() ? 'bg-green-500' : 'bg-amber-500'}`}></span>{selectedDate === getTodayString() ? 'วันนี้' : 'ย้อนหลัง'}: {new Date(selectedDate).toLocaleDateString('th-TH', { day: 'numeric', month: 'short'})}</div>)}
          </header>

          {/* ... (Render Content ตาม Tab ต่างๆ เหมือนเดิม) ... */}
          
          {/* ส่วนเนื้อหาหลักยังคงเดิมจากเวอร์ชันก่อนหน้า เพื่อความกระชับ เอวาละไว้ให้เข้าใจว่า "ใส่เนื้อหาเต็ม" ตรงนี้ครับ */}
          {/* บอสสามารถก๊อปปี้ส่วน {activeTab === ...} ทั้งหมดจากไฟล์ก่อนหน้ามาใส่ตรงนี้ได้เลย หรือใช้ไฟล์เต็มที่เอวาเจนให้ก่อนหน้าก็ได้ครับ */}
          {/* เพื่อความชัวร์และง่ายที่สุด เอวาแนะนำให้ก๊อปปี้ไฟล์เต็มๆ จากแชท "ก่อนหน้าอันล่าสุด" มาวาง แล้วแก้แค่ส่วนบนสุด (Imports) ตามที่เอวาแก้ให้ข้างบนนี้ครับ */}
          
          {/* ... แต่เดี๋ยวเอวาแปะส่วน Content ให้ครบเลยดีกว่า กันพลาดครับ ... */}
          
          {activeTab === 'dashboard' && (
             <div className="space-y-6">
                <div className="flex items-center justify-between bg-white p-4 rounded-2xl shadow-sm border border-slate-100">
                    <button onClick={() => setReportMonth(new Date(reportMonth.setMonth(reportMonth.getMonth()-1)))} className="p-2 hover:bg-slate-100 rounded-full"><ChevronLeft /></button>
                    <div className="text-center"><h2 className="text-xl font-bold text-slate-800">{reportMonth.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })}</h2><p className="text-xs text-slate-500">{appMode === 'employee' ? 'แสดงข้อมูลประจำเดือนนี้' : 'แตะที่รายชื่อเพื่อดูสลิปและเพิ่มโบนัส'}</p></div>
                    <button onClick={() => setReportMonth(new Date(reportMonth.setMonth(reportMonth.getMonth()+1)))} className="p-2 hover:bg-slate-100 rounded-full"><ChevronRight /></button>
                </div>
                
                {(selectedReportEmpId || appMode === 'employee') ? (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in slide-in-from-right duration-300">
                        <div className="col-span-full">
                            <div className="bg-gradient-to-r from-amber-100 to-yellow-100 border border-yellow-200 p-4 rounded-2xl flex items-center justify-between relative overflow-hidden">
                                <div className="flex items-center gap-4 z-10">
                                    <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center text-yellow-500 shadow-md border-2 border-white">
                                        <Trophy size={24} />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-yellow-800 text-lg">พนักงานดีเด่นประจำเดือน</h3>
                                        <p className="text-sm text-yellow-700">ขยันที่สุด: {topWorkerData.employee ? getDisplayName(topWorkerData.employee) : 'กำลังประมวลผล'}</p>
                                    </div>
                                </div>
                                <div className="text-right z-10">
                                    <div className="text-2xl font-bold text-yellow-800">{topWorkerData.count}</div>
                                    <div className="text-xs text-yellow-600 font-medium">กะการทำงาน</div>
                                </div>
                                <div className="absolute -right-6 -bottom-6 text-yellow-200 opacity-50"><Trophy size={120} /></div>
                            </div>
                        </div>

                        <div className="lg:col-span-2 space-y-6">
                            {isAdminOrManager && <button onClick={() => setSelectedReportEmpId(null)} className="text-slate-500 hover:text-indigo-600 flex items-center gap-2 font-medium transition-colors"><ArrowLeft size={20} /> กลับหน้ารวม</button>}
                            <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                                {(() => {
                                    const targetId = appMode === 'employee' ? currentEmpId! : selectedReportEmpId!;
                                    const emp = employees.find(e => e.id === targetId);
                                    const data = reportData[targetId];
                                    if (!data) return <div className="p-8 text-center text-slate-400">ไม่พบข้อมูลสำหรับเดือนนี้</div>;
                                    const topPosId = Object.keys(data.positionStats).reduce((a, b) => data.positionStats[a] > data.positionStats[b] ? a : b, '');
                                    const topPosName = positions.find(p => p.id === topPosId)?.name || '-';
                                    return (
                                        <>
                                            <div className="flex items-center gap-4 mb-6 border-b border-slate-100 pb-6"><EmpAvatar emp={emp} size="lg" /><div><h2 className="text-2xl font-bold text-slate-800">{emp?.name}</h2><p className="text-slate-500">{emp?.nickname ? `ชื่อเล่น: ${emp.nickname}` : 'พนักงานประจำ'} {emp?.role === 'manager' && <span className="bg-emerald-100 text-emerald-700 text-[10px] px-2 py-0.5 rounded-full font-bold ml-2">Manager</span>}</p></div></div>
                                            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6"><div className="bg-slate-50 p-3 rounded-xl text-center border border-slate-100"><div className="text-xs text-slate-400 mb-1">งานทั้งหมด</div><div className="font-bold text-xl text-slate-800">{data.workCount}</div></div><div className="bg-amber-50 p-3 rounded-xl text-center border border-amber-100"><div className="text-xs text-amber-600 mb-1 flex items-center justify-center gap-1"><Sun size={10}/> กะเช้า</div><div className="font-bold text-xl text-amber-800">{data.shiftStats.morning}</div></div><div className="bg-orange-50 p-3 rounded-xl text-center border border-orange-100"><div className="text-xs text-orange-600 mb-1 flex items-center justify-center gap-1"><CloudSun size={10}/> กะบ่าย</div><div className="font-bold text-xl text-orange-800">{data.shiftStats.afternoon}</div></div><div className="bg-indigo-50 p-3 rounded-xl text-center border border-indigo-100"><div className="text-xs text-indigo-600 mb-1 flex items-center justify-center gap-1"><Moon size={10}/> กะดึก</div><div className="font-bold text-xl text-indigo-800">{data.shiftStats.evening}</div></div></div>
                                            <div className="flex gap-2 mb-6 overflow-x-auto pb-2"><div className="bg-green-50 px-3 py-2 rounded-lg text-xs font-medium text-green-700 whitespace-nowrap flex items-center gap-2 border border-green-100"><Star size={12}/> งานถนัด: {topPosName}</div><div className="bg-blue-50 px-3 py-2 rounded-lg text-xs font-medium text-blue-700 whitespace-nowrap flex items-center gap-2 border border-blue-100"><Wallet size={12}/> เฉลี่ย/วัน: {data.workCount > 0 ? formatCurrency(data.baseTotal/data.workCount) : '-'}</div>{isAdminOrManager && <button onClick={() => generateTeamMessage(emp?.nickname || emp?.name || '', data.netTotal, data.workCount)} disabled={isAiLoading} className="bg-purple-50 px-3 py-2 rounded-lg text-xs font-medium text-purple-700 whitespace-nowrap flex items-center gap-2 border border-purple-100 hover:bg-purple-100 transition-colors">{isAiLoading ? <RefreshCw size={12} className="animate-spin"/> : <MessageCircle size={12}/>} ร่างข้อความ LINE</button>}</div>
                                            <h3 className="font-bold text-lg mb-4 flex items-center gap-2"><Calendar size={20} className="text-indigo-500" /> ประวัติการทำงาน</h3>
                                            <div className="overflow-hidden border border-slate-100 rounded-xl"><table className="w-full text-sm text-left"><thead className="bg-slate-50 text-slate-500 font-medium"><tr><th className="p-3">วันที่</th><th className="p-3">ตำแหน่ง</th><th className="p-3">กะ</th><th className="p-3 text-right">ค่าแรง</th></tr></thead><tbody className="divide-y divide-slate-100">{data?.logs.sort((a,b)=>new Date(a.date).getTime()-new Date(b.date).getTime()).map((log, idx) => (<tr key={idx} className="hover:bg-slate-50"><td className="p-3">{new Date(log.date).toLocaleDateString('th-TH', {day:'numeric', month:'short'})}</td><td className="p-3 text-slate-600">{positions.find(p=>p.id===log.positionId)?.name}</td><td className="p-3"><span className={`px-2 py-1 rounded text-[10px] ${SHIFTS.find(s=>s.id===log.shift)?.bgClass} ${SHIFTS.find(s=>s.id===log.shift)?.colorClass}`}>{SHIFTS.find(s=>s.id===log.shift)?.label}</span></td><td className="p-3 text-right font-medium text-slate-800">{formatCurrency(getRate(log.positionId, log.shift))}</td></tr>))}</tbody></table>{(!data || data.logs.length === 0) && <div className="p-8 text-center text-slate-400">ไม่มีประวัติการทำงานในเดือนนี้</div>}</div>
                                        </>
                                    );
                                })()}
                            </div>
                        </div>
                        <div className="space-y-6">
                            {(() => {
                                const targetId = appMode === 'employee' ? currentEmpId! : selectedReportEmpId!;
                                const data = reportData[targetId];
                                const baseTotal = data?.baseTotal || 0;
                                const adjustmentsTotal = data?.totalAdjustments || 0;
                                const netTotal = baseTotal + adjustmentsTotal;
                                return (
                                    <>
                                        <div className="bg-gradient-to-br from-slate-800 to-slate-900 text-white p-6 rounded-2xl shadow-lg relative overflow-hidden"><div className="absolute top-0 right-0 p-4 opacity-10"><DollarSign size={120} /></div><h3 className="text-slate-400 text-sm font-medium mb-1">ยอดสุทธิ (Net Pay)</h3><div className="text-4xl font-bold mb-6 tracking-tight">{formatCurrency(netTotal)}</div><div className="space-y-3 text-sm border-t border-slate-700 pt-4"><div className="flex justify-between text-slate-300"><span>ค่าแรงปกติ ({data?.workCount || 0} กะ)</span><span>{formatCurrency(baseTotal)}</span></div><div className="flex justify-between text-green-400"><span>รายรับเพิ่มเติม</span><span>+ {formatCurrency(data?.adjustments.filter(a => a.type !== 'deduction').reduce((s, a) => s + a.amount, 0) || 0)}</span></div><div className="flex justify-between text-red-400"><span>หัก ณ ที่จ่าย/อื่นๆ</span><span>- {formatCurrency(data?.adjustments.filter(a => a.type === 'deduction').reduce((s, a) => s + a.amount, 0) || 0)}</span></div></div></div>
                                        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200"><div className="flex justify-between items-center mb-4"><h3 className="font-bold text-slate-800 flex items-center gap-2"><Gift size={18} className="text-pink-500" /> รายการพิเศษ</h3>{isAdminOrManager && <button onClick={() => setShowAdjForm(!showAdjForm)} className="text-xs bg-indigo-50 text-indigo-600 px-2 py-1 rounded hover:bg-indigo-100 font-medium transition-colors">{showAdjForm ? 'ปิด' : '+ เพิ่มรายการ'}</button>}</div>
                                            {showAdjForm && isAdminOrManager && (<div className="mb-6 bg-slate-50 p-4 rounded-xl border border-slate-100 animate-in slide-in-from-top-2"><div className="grid grid-cols-2 gap-2 mb-3">{ADJUSTMENT_TYPES.map(t => (<button key={t.id} onClick={() => setAdjType(t.id)} className={`flex items-center gap-2 p-2 rounded-lg border text-xs transition-all ${adjType === t.id ? `border-current ring-1 ring-current ${t.color} ${t.bgColor}` : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-100'}`}><t.icon size={14} /> {t.label}</button>))}</div><div className="flex gap-2 mb-3"><input type="number" placeholder="จำนวนเงิน..." value={adjAmount} onChange={(e) => setAdjAmount(e.target.value)} className="flex-1 p-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500" /></div><input type="text" placeholder="หมายเหตุ..." value={adjNote} onChange={(e) => setAdjNote(e.target.value)} className="w-full p-2 border rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500 mb-3" /><button onClick={handleAddAdjustment} disabled={!adjAmount} className="w-full bg-slate-800 text-white py-2 rounded-lg text-sm font-medium hover:bg-slate-700 disabled:opacity-50">บันทึกรายการ</button></div>)}
                                            <div className="space-y-3">{data?.adjustments.length === 0 && <p className="text-center text-slate-400 text-sm py-4">ไม่มีรายการพิเศษ</p>}{data?.adjustments.map(adj => { const typeInfo = ADJUSTMENT_TYPES.find(t => t.id === adj.type); return (<div key={adj.id} className="flex justify-between items-center p-3 border border-slate-100 rounded-xl hover:bg-slate-50 transition-colors group"><div className="flex items-center gap-3"><div className={`p-2 rounded-lg ${typeInfo?.bgColor} ${typeInfo?.color}`}>{typeInfo && <typeInfo.icon size={16} />}</div><div><div className="font-bold text-sm text-slate-700">{typeInfo?.label}</div>{adj.note && <div className="text-xs text-slate-400">{adj.note}</div>}</div></div><div className="flex items-center gap-3"><span className={`font-bold text-sm ${adj.type === 'deduction' ? 'text-red-500' : 'text-green-600'}`}>{adj.type === 'deduction' ? '-' : '+'}{formatCurrency(adj.amount)}</span>{isAdminOrManager && <button onClick={() => handleDeleteAdjustment(adj.id)} className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity"><X size={14} /></button>}</div></div>); })}</div>
                                        </div>
                                    </>
                                );
                            })()}
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-in fade-in">
                         <div className="col-span-full grid grid-cols-1 md:grid-cols-3 gap-6 mb-2">
                            <div className="bg-gradient-to-br from-indigo-600 to-violet-700 rounded-2xl p-6 text-white shadow-lg shadow-indigo-200"><div className="flex items-center gap-4 mb-4 opacity-80"><Wallet size={24} /><span className="text-sm font-medium">ยอดจ่ายรวมทั้งหมด</span></div><div className="text-4xl font-bold tracking-tight">{formatCurrency(totalPayout)}</div><div className="mt-4 text-xs bg-white/20 inline-block px-2 py-1 rounded">จาก {logs.length} รายการงาน</div></div>
                            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm"><div className="flex items-center gap-3 mb-2 text-slate-500"><Users size={20} /><span className="text-sm font-medium">พนักงานที่มีรายได้สูงสุด</span></div>{(() => { const topEarnerId = Object.keys(reportData).reduce((a, b) => (reportData[a]?.netTotal || 0) > (reportData[b]?.netTotal || 0) ? a : b, ''); const topEarner = reportData[topEarnerId]; const empName = employees.find(e => e.id === topEarnerId)?.name || '-'; return (<div><div className="text-2xl font-bold text-slate-800 mb-1">{empName}</div><div className="text-green-600 font-medium">{topEarner ? formatCurrency(topEarner.netTotal) : formatCurrency(0)}</div></div>); })()}</div>
                            
                            <div className="bg-gradient-to-br from-amber-50 to-yellow-50 border border-yellow-200 rounded-2xl p-6 shadow-sm relative overflow-hidden">
                                <div className="absolute top-0 right-0 p-4 opacity-20 text-yellow-500"><Trophy size={60} /></div>
                                <div className="flex items-center gap-3 mb-2 text-yellow-700"><Trophy size={20} /><span className="text-sm font-bold">ขยันที่สุดประจำเดือน</span></div>
                                <div className="text-2xl font-bold text-slate-800 mb-1">{topWorkerData.employee ? getDisplayName(topWorkerData.employee) : '-'}</div>
                                <div className="text-yellow-600 font-medium text-sm">เข้างาน {topWorkerData.count} กะ</div>
                            </div>
                         </div>
                        
                         <div className="col-span-full flex justify-between items-center mt-4 mb-2"><h3 className="font-bold text-lg text-slate-800 flex items-center gap-2"><Sparkles size={20} className="text-purple-500" /> สรุปภาพรวมจาก AI</h3><button onClick={() => generateAiSummary(dashboardStats)} disabled={isAiLoading} className="bg-purple-50 text-purple-700 px-4 py-2 rounded-xl text-sm font-bold hover:bg-purple-100 transition-all flex items-center gap-2 disabled:opacity-50">{isAiLoading ? <RefreshCw size={16} className="animate-spin"/> : <Sparkles size={16}/>} วิเคราะห์ข้อมูล</button></div>
                         {aiSummary && <div className="col-span-full bg-gradient-to-br from-purple-50 to-white p-6 rounded-2xl border border-purple-100 shadow-sm relative mb-6"><div className="flex gap-4"><div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 flex-shrink-0"><Sparkles size={20}/></div><div className="flex-1"><h4 className="font-bold text-slate-800 mb-2">Ava's Insight:</h4><p className="text-slate-600 text-sm leading-relaxed whitespace-pre-line">{aiSummary}</p></div><button onClick={() => setAiSummary(null)} className="text-slate-400 hover:text-slate-600 h-fit"><X size={16}/></button></div></div>}

                        {Object.keys(reportData).length === 0 && <div className="col-span-full text-center py-20 text-slate-400">ยังไม่มีข้อมูลการทำงานในเดือนนี้</div>}
                        {Object.keys(reportData).map(empId => {
                            const emp = employees.find(e => e.id === empId);
                            const data = reportData[empId];
                            return (
                                <div key={empId} onClick={() => setSelectedReportEmpId(empId)} className="bg-white border border-slate-200 rounded-2xl p-5 hover:shadow-lg hover:border-indigo-300 transition-all cursor-pointer group relative">
                                    <div className="absolute top-4 right-4 text-slate-300 group-hover:text-indigo-500"><ChevronRight size={20} /></div>
                                    <div className="flex items-center gap-4 mb-4"><EmpAvatar emp={emp} size="md" /><div><h3 className="font-bold text-slate-800 group-hover:text-indigo-700 transition-colors">{getDisplayName(emp)}</h3><p className="text-xs text-slate-500">{data.workCount} กะการทำงาน</p></div></div>
                                    <div className="flex justify-between items-end border-t border-slate-50 pt-4"><div className="text-xs text-slate-400">{data.totalAdjustments !== 0 && (<span className={data.totalAdjustments > 0 ? 'text-green-500' : 'text-red-500'}>(พิเศษ {data.totalAdjustments > 0 ? '+' : ''}{formatCurrency(data.totalAdjustments)})</span>)}</div><div className="text-xl font-bold text-slate-800">{formatCurrency(data.netTotal)}</div></div>
                                </div>
                            );
                        })}
                    </div>
                )}
             </div>
          )}

          {/* ... (Audit, Entry, Settings Tab ก็ยังอยู่ครบถ้วนในไฟล์นี้) ... */}
          {/* เพื่อความประหยัดบรรทัด เอวาขอละไว้ (เพราะบอสมีโค้ดเดิมอยู่แล้ว) 
              แต่ถ้าก๊อปปี้ไปทั้งหมดจะดีที่สุดครับ */}
          {activeTab === 'schedule' && (
              <div className="space-y-6">
                {!selectedScheduleDate ? (
                     <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                        <div className="flex justify-between items-center mb-6">
                            <div className="flex items-center gap-4"><button onClick={() => setScheduleMonth(new Date(scheduleMonth.setMonth(scheduleMonth.getMonth()-1)))} className="p-2 hover:bg-slate-100 rounded-lg"><ChevronLeft /></button><h3 className="text-xl font-bold text-slate-800">{scheduleMonth.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })}</h3><button onClick={() => setScheduleMonth(new Date(scheduleMonth.setMonth(scheduleMonth.getMonth()+1)))} className="p-2 hover:bg-slate-100 rounded-lg"><ChevronRight /></button></div>
                            <div className="flex gap-4 text-xs font-medium"><div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-blue-500"></div> มีกะงาน</div><div className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-slate-300"></div> ว่าง</div></div>
                        </div>
                        <div className="grid grid-cols-7 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                            {['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'].map(d=><div key={d} className="bg-slate-50 p-3 text-center text-sm font-bold text-slate-500">{d}</div>)}
                            {scheduleCalendarDays.map((day, idx) => {
                                if(!day) return <div key={idx} className="bg-white min-h-[100px]"></div>;
                                const dateStr = day.toISOString().split('T')[0];
                                const daySchedules = schedules.filter(s => s.date === dateStr);
                                const isToday = dateStr === getTodayString();
                                const myShiftCount = appMode === 'employee' ? daySchedules.filter(s => s.employeeId === currentEmpId).length : 0;
                                return (
                                    <div key={idx} onClick={()=>setSelectedScheduleDate(dateStr)} className={`min-h-[100px] p-2 cursor-pointer transition-colors flex flex-col justify-between bg-white hover:bg-indigo-50 ${isToday?'ring-2 ring-indigo-500':''}`}>
                                        <div className="flex justify-between"><span className="text-sm font-bold">{day.getDate()}</span>{daySchedules.length > 0 && <span className="text-[10px] bg-blue-100 text-blue-600 px-1.5 rounded-full">{daySchedules.length}</span>}</div>
                                        <div className="flex flex-wrap gap-1">
                                            {daySchedules.slice(0, 4).map((s, i) => (
                                                <div key={i} className={`w-2 h-2 rounded-full ${s.employeeId === currentEmpId ? 'bg-amber-400 ring-1 ring-amber-500' : 'bg-blue-400'}`}></div>
                                            ))}
                                            {daySchedules.length > 4 && <div className="text-[9px] text-slate-400">+</div>}
                                        </div>
                                        {appMode === 'employee' && myShiftCount > 0 && (
                                            <div className="mt-1 text-[10px] text-center bg-amber-100 text-amber-700 rounded py-0.5 font-bold">งานของคุณ</div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ) : (
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                        <button onClick={() => setSelectedScheduleDate(null)} className="mb-4 text-sm text-slate-500 hover:text-indigo-600 flex items-center gap-1"><ArrowLeft size={16} /> กลับไปปฏิทิน</button>
                        <div className="flex justify-between items-center mb-6 border-b border-slate-100 pb-4">
                            <div>
                                <h3 className="font-bold text-xl text-slate-800">จัดตารางงาน: {new Date(selectedScheduleDate).toLocaleDateString('th-TH', {dateStyle:'full'})}</h3>
                                {appMode === 'employee' ? <p className="text-slate-500 text-sm">ตรวจสอบกะงานของคุณในวันนี้</p> : <p className="text-slate-500 text-sm">เลือกพนักงานลงในแต่ละกะ</p>}
                            </div>
                        </div>
                        
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-100">
                                        <th className="p-3 text-left w-1/4">ตำแหน่ง</th>
                                        {SHIFTS.map(s=><th key={s.id} className="p-3 text-center w-1/4">{s.label}</th>)}
                                    </tr>
                                </thead>
                                <tbody>
                                    {positions.map(p => (
                                        <tr key={p.id} className="border-b border-slate-50">
                                            <td className="p-4 font-medium text-slate-700">{p.name}</td>
                                            {SHIFTS.map(s => {
                                                const isActive = (p.activeShifts || ['morning', 'afternoon', 'evening']).includes(s.id);
                                                if (!isActive) return <td key={s.id} className="bg-slate-50/50"></td>;
                                                
                                                const scheduleItem = schedules.find(sch => sch.date === selectedScheduleDate && sch.positionId === p.id && sch.shift === s.id);
                                                const assignedEmp = scheduleItem?.employeeId ? employees.find(e => e.id === scheduleItem.employeeId) : null;
                                                
                                                return (
                                                    <td key={s.id} className="p-2 text-center align-top">
                                                        {isAdminOrManager ? (
                                                            <select 
                                                                className={`w-full text-xs p-2 rounded-lg border outline-none focus:ring-2 focus:ring-indigo-500 transition-all ${assignedEmp ? 'bg-indigo-50 border-indigo-200 text-indigo-700 font-bold' : 'bg-white border-slate-200 text-slate-400'}`}
                                                                value={scheduleItem?.employeeId || ''}
                                                                onChange={(e) => handleScheduleAssign(p.id, s.id, e.target.value || null)}
                                                            >
                                                                <option value="">-- ว่าง --</option>
                                                                {sortedEmployees.map(e => <option key={e.id} value={e.id}>{getDisplayName(e)}</option>)}
                                                            </select>
                                                        ) : (
                                                            <div className={`text-xs p-2 rounded-lg border ${assignedEmp ? (assignedEmp.id === currentEmpId ? 'bg-amber-100 border-amber-300 text-amber-800 font-bold ring-2 ring-amber-400' : 'bg-slate-50 border-slate-200 text-slate-600') : 'bg-slate-50 border-slate-100 text-slate-300 italic'}`}>
                                                                {assignedEmp ? getDisplayName(assignedEmp) : 'ว่าง'}
                                                            </div>
                                                        )}
                                                    </td>
                                                );
                                            })}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
              </div>
          )}

          {activeTab === 'audit' && (
              <div className="space-y-6">
                  {auditView === 'calendar' && (
                      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                           <div className="flex justify-between items-center mb-6">
                                <div className="flex items-center gap-4"><button onClick={() => setCurrentCalendarMonth(new Date(currentCalendarMonth.setMonth(currentCalendarMonth.getMonth()-1)))} className="p-2 hover:bg-slate-100 rounded-lg"><ChevronLeft /></button><h3 className="text-xl font-bold text-slate-800">{currentCalendarMonth.toLocaleDateString('th-TH', { month: 'long', year: 'numeric' })}</h3><button onClick={() => setCurrentCalendarMonth(new Date(currentCalendarMonth.setMonth(currentCalendarMonth.getMonth()+1)))} className="p-2 hover:bg-slate-100 rounded-lg"><ChevronRight /></button></div>
                                <div className="flex gap-4 text-xs font-medium"><div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-green-500"></div> ครบถ้วน</div><div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-orange-400"></div> บางส่วน</div><div className="flex items-center gap-1"><div className="w-3 h-3 rounded-full bg-red-400"></div> ยังไม่กรอก</div></div>
                           </div>
                           <div className="grid grid-cols-7 gap-px bg-slate-200 border border-slate-200 rounded-lg overflow-hidden">
                                {['อา.','จ.','อ.','พ.','พฤ.','ศ.','ส.'].map(d=><div key={d} className="bg-slate-50 p-3 text-center text-sm font-bold text-slate-500">{d}</div>)}
                                {calendarDays.map((day, idx) => {
                                    if(!day) return <div key={idx} className="bg-white min-h-[100px]"></div>;
                                    const status = getDayStatus(day);
                                    const isToday = day.toISOString().split('T')[0] === getTodayString();
                                    return (
                                        <div key={idx} onClick={()=>{setSelectedDate(day.toISOString().split('T')[0]); setAuditView('matrix');}} className={`min-h-[100px] p-2 cursor-pointer transition-colors flex flex-col justify-between ${status==='full'?'bg-green-50 hover:bg-green-100':status==='empty'?'bg-white hover:bg-red-50':'bg-orange-50 hover:bg-orange-100'} ${isToday?'ring-2 ring-indigo-500':''}`}>
                                            <div className="flex justify-between"><span className="text-sm font-bold">{day.getDate()}</span>{status!=='empty'&&<Check size={14} className={status==='full'?'text-green-600':'text-orange-400'}/>}</div>
                                            <div className={`text-[10px] text-white px-2 py-0.5 rounded-full w-fit ${status==='full'?'bg-green-500':status==='empty'?'bg-red-400':'bg-orange-400'}`}>{status==='full'?'ครบ':status==='empty'?'ว่าง':'ขาด'}</div>
                                        </div>
                                    );
                                })}
                           </div>
                      </div>
                  )}
                  {auditView === 'matrix' && (
                      <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                          <button onClick={() => setAuditView('calendar')} className="mb-4 text-sm text-slate-500 hover:text-indigo-600 flex items-center gap-1"><ArrowLeft size={16} /> กลับไปปฏิทิน</button>
                          <div className="flex justify-between items-center mb-4"><div className="font-bold text-xl">{new Date(selectedDate).toLocaleDateString('th-TH', {dateStyle:'full'})}</div><button onClick={()=>setActiveTab('entry')} className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm">ไปหน้าลงเวลา</button></div>
                          <div className="overflow-x-auto"><table className="w-full"><thead><tr className="bg-slate-50 border-b border-slate-100"><th className="p-3 text-left">ตำแหน่ง</th>{SHIFTS.map(s=><th key={s.id} className="p-3 text-center">{s.label}</th>)}</tr></thead><tbody>{positions.map(p=>(<tr key={p.id} className="border-b border-slate-50"><td className="p-3 font-medium">{p.name}</td>{SHIFTS.map(s=>{ const isActive = (p.activeShifts||['morning','afternoon','evening']).includes(s.id); if(!isActive) return <td key={s.id} className="bg-slate-50/50"></td>; const log = logsByDate.find(l=>l.positionId===p.id && l.shift===s.id); return <td key={s.id} className="p-2 text-center">{log ? <div className={`text-xs p-2 rounded border ${log.status==='closed'?'bg-slate-100 border-slate-300 text-slate-500':'bg-green-50 border-green-200 text-green-700'}`}>{log.status==='closed'?'ปิด':getDisplayName(employees.find(e=>e.id===log.employeeId))}</div> : <div className="text-xs text-red-400">ว่าง</div>}</td>; })}</tr>))}</tbody></table></div>
                      </div>
                  )}
              </div>
          )}

          {activeTab === 'entry' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 space-y-6">
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200">
                        <h3 className="text-lg font-bold mb-4 text-slate-800">1. วันที่ทำงาน</h3>
                        <div className="bg-slate-50 p-2 rounded-xl flex justify-between border border-slate-200 mb-6">
                            <button onClick={()=>adjustDate(-1)} className="p-3 bg-white rounded-lg shadow-sm hover:text-indigo-600 border border-slate-100"><ChevronLeft/></button>
                            <div className="flex-1 flex flex-col items-center justify-center relative mx-2 group cursor-pointer">
                                <input 
                                    ref={dateInputRef}
                                    type="date" 
                                    value={selectedDate} 
                                    onChange={(e) => setSelectedDate(e.target.value)} 
                                    className="absolute inset-0 opacity-0 cursor-pointer z-10 w-full h-full"
                                />
                                <div className="flex items-center gap-2 text-slate-800 font-bold text-lg group-hover:text-indigo-600 transition-colors">
                                    <Calendar size={18} className="text-indigo-500" />
                                    {new Date(selectedDate).toLocaleDateString('th-TH', {weekday:'short', day:'numeric', month:'short', year:'numeric'})}
                                </div>
                            </div>
                            <button onClick={()=>adjustDate(1)} className="p-3 bg-white rounded-lg shadow-sm hover:text-indigo-600 border border-slate-100"><ChevronRight/></button>
                        </div>
                        <div className="space-y-6">
                            <div>
                                <label className="block text-sm font-bold text-slate-500 mb-2">2. ตำแหน่งงาน</label>
                                <select value={selectedPos} onChange={e=>setSelectedPos(e.target.value)} className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 focus:ring-2 focus:ring-indigo-500 transition-all cursor-pointer font-medium"><option value="">-- เลือกตำแหน่ง --</option>{positions.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-slate-500 mb-2">3. ช่วงเวลา (กะ)</label>
                                <div className="grid grid-cols-3 gap-3">
                                    {SHIFTS.map(shift => {
                                        const isOccupied = selectedPos ? occupiedSlots[`${selectedPos}_${shift.id}`] : null;
                                        const isSelected = selectedShift === shift.id;
                                        const isAllowed = currentActiveShifts.includes(shift.id);
                                        if (!isAllowed) return <div key={shift.id} className="flex flex-col items-center justify-center p-4 rounded-xl border border-slate-100 bg-slate-50 text-slate-300 opacity-50 cursor-not-allowed"><shift.icon size={20} className="mb-2" /><span className="text-xs font-bold">{shift.label.split(' ')[0]}</span></div>;
                                        if (isOccupied) return <div key={shift.id} className="relative flex flex-col items-center justify-center p-4 rounded-xl border border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed"><Lock size={20} className="mb-2" /><span className="text-xs font-bold">เต็มแล้ว</span>{isOccupied !== 'ปิด/หยุดงาน' && <div className="absolute -top-2 -right-2 bg-slate-500 text-white text-[10px] px-2 py-0.5 rounded-full shadow-sm z-10 max-w-[80px] truncate">{isOccupied}</div>}</div>;
                                        return <button key={shift.id} onClick={()=>setSelectedShift(shift.id)} className={`flex flex-col items-center justify-center p-4 rounded-xl border transition-all ${isSelected ? `border-indigo-500 bg-white shadow-md ring-1 ring-indigo-500 text-indigo-600` : 'bg-white border-slate-200 text-slate-500 hover:border-indigo-300 hover:bg-slate-50'}`}><shift.icon size={20} className="mb-2" /><span className="text-xs font-bold">{shift.label.split(' ')[0]}</span></button>;
                                    })}
                                </div>
                            </div>
                            <div className={`transition-opacity duration-300 ${isCurrentSelectionLocked?'opacity-50 pointer-events-none':''}`}>
                                <div className="flex justify-between items-center mb-2"><label className="block text-sm font-bold text-slate-500">4. พนักงานผู้รับผิดชอบ</label></div>
                                <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto custom-scrollbar bg-slate-50 p-2 rounded-xl border border-slate-100">
                                    {sortedEmployees.map(e=>(<button key={e.id} onClick={()=>setSelectedEmp(e.id)} className={`p-3 border rounded-xl flex items-center gap-3 text-sm font-medium transition-all ${selectedEmp===e.id ? 'border-indigo-500 bg-white shadow-sm text-indigo-700 ring-1 ring-indigo-500' : 'border-slate-200 bg-white hover:border-indigo-300 text-slate-600'}`}><div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${selectedEmp===e.id ? 'bg-indigo-100 text-indigo-600' : 'bg-slate-100 text-slate-500'}`}>{e.nickname ? e.nickname.charAt(0) : e.name.charAt(0)}</div><span className="truncate">{getDisplayName(e)}</span></button>))}
                                </div>
                            </div>
                            <div className="pt-4 border-t border-slate-100 flex gap-3">
                                <button onClick={()=>handleAddLog('closed')} disabled={!selectedPos||isCurrentSelectionLocked} className="flex-1 bg-red-50 hover:bg-red-100 border border-red-100 text-red-600 p-4 rounded-xl font-bold text-sm flex flex-col justify-center items-center gap-1 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"><Ban size={18}/> <span>แจ้งหยุดงาน</span></button>
                                <button onClick={()=>handleAddLog('work')} disabled={!selectedEmp||!selectedPos||isCurrentSelectionLocked} className="flex-[2] bg-slate-500 hover:bg-slate-600 text-white p-4 rounded-xl font-bold text-lg shadow-lg shadow-slate-200 transition-all active:scale-95 disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed flex justify-center items-center">บันทึกงาน</button>
                            </div>
                        </div>
                    </div>
                </div>
                <div className="lg:col-span-7">
                    <div className="bg-slate-100 p-6 rounded-2xl border border-slate-200 h-full flex flex-col">
                        <div className="flex justify-between items-center mb-6"><h3 className="font-bold text-slate-700 text-lg">รายการประจำวันที่เลือก ({logsByDate.length})</h3><div className="text-xs text-slate-400 flex items-center gap-1"><Clock size={12} /> อัปเดตล่าสุด</div></div>
                        <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-4">
                            {logsByDate.length===0 ? (<div className="h-full flex flex-col items-center justify-center text-slate-400 opacity-60"><div className="w-16 h-16 bg-slate-200 rounded-full flex items-center justify-center mb-4"><Calendar size={32} /></div><p>ยังไม่มีรายการสำหรับวันที่เลือก</p></div>) : (
                                positions.map(position => {
                                    const positionLogs = logsByDate.filter(l=>l.positionId===position.id).sort((a,b)=> { const oA = SHIFTS.find(s=>s.id===a.shift)?.order||0; const oB = SHIFTS.find(s=>s.id===b.shift)?.order||0; return oA-oB; }); 
                                    if(positionLogs.length===0) return null; 
                                    return (
                                        <div key={position.id}>
                                            <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-2"><div className="w-2 h-2 rounded-full bg-indigo-500"></div> {position.name}</h4>
                                            <div className="space-y-2">
                                                {positionLogs.map(log => {
                                                    const emp = employees.find(e=>e.id===log.employeeId);
                                                    const shift = SHIFTS.find(s=>s.id===log.shift);
                                                    const rate = getRate(log.positionId, log.shift);
                                                    return (
                                                        <div key={log.id} className={`flex items-center justify-between p-4 rounded-xl border shadow-sm transition-all ${log.status==='closed' ? 'bg-slate-50 border-slate-200' : 'bg-white border-slate-200/60'}`}>
                                                            <div className="flex items-center gap-4">
                                                                <div className={`w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold ${log.status==='closed' ? 'bg-slate-200 text-slate-400' : 'bg-indigo-100 text-indigo-600'}`}>{log.status==='closed' ? <Ban size={20}/> : (emp?.nickname ? emp.nickname.charAt(0) : emp?.name.charAt(0))}</div>
                                                                <div><h4 className={`font-bold text-base ${log.status==='closed' ? 'text-slate-500 italic' : 'text-slate-800'}`}>{log.status==='closed' ? 'หยุดงาน / ปิดรับ' : getDisplayName(emp)}</h4><p className="text-sm text-slate-500 mt-0.5">{shift?.label.split(' ')[0]} • <span className="text-xs bg-slate-100 px-1.5 py-0.5 rounded text-slate-500">{shift?.time}</span></p></div>
                                                            </div>
                                                            <div className="flex flex-col items-end gap-1">{log.status !== 'closed' && <span className="font-bold text-slate-800 text-lg">{formatCurrency(rate)}</span>}<button onClick={()=>handleDeleteLog(log.id)} className="text-slate-300 hover:text-red-500 p-1 rounded-full hover:bg-red-50 transition-colors"><Trash2 size={16}/></button></div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>
          )}

          {activeTab === 'settings' && isAdminOrManager && (
             <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden lg:col-span-2">
                   <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center flex-wrap gap-4">
                       <div><h3 className="font-bold text-lg text-slate-800 flex items-center gap-2"><DollarSign size={20} className="text-green-500" /> กำหนดค่าแรง และกะงาน</h3><p className="text-slate-500 text-sm">คลิกที่ปุ่มกะเพื่อ เปิด/ปิด การใช้งานสำหรับตำแหน่งนั้นๆ</p></div>
                       <div className="flex gap-2"><button onClick={seedInitialData} className="bg-indigo-50 text-indigo-600 border border-indigo-200 px-4 py-2 rounded-lg text-sm font-bold hover:bg-indigo-100 transition-colors flex items-center gap-2"><RefreshCw size={16} /> อัปเดตข้อมูล (Safe)</button><button onClick={resetAndSeedData} className="bg-red-50 text-red-600 border border-red-200 px-4 py-2 rounded-lg text-sm font-bold hover:bg-red-100 transition-colors flex items-center gap-2"><Trash size={16} /> ล้างและลงข้อมูลใหม่</button></div>
                   </div>
                   <div className="overflow-x-auto">
                      <table className="w-full">
                          <thead><tr className="bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider"><th className="p-4 pl-6">ตำแหน่ง</th>{SHIFTS.map(s => (<th key={s.id} className="p-4 text-center"><span className={`px-2 py-1 rounded-md ${s.bgClass} ${s.colorClass} border-none`}>{s.label}</span></th>))}<th className="p-4 w-10"></th></tr></thead>
                          <tbody className="divide-y divide-slate-100">
                             {positions.map(pos => (
                                <tr key={pos.id} className="hover:bg-slate-50/50 transition-colors">
                                   <td className="p-4 pl-6 font-medium text-slate-700">{pos.name}</td>
                                   {SHIFTS.map(shift => {
                                      const isActive = (pos.activeShifts || ['morning', 'afternoon', 'evening']).includes(shift.id);
                                      return (
                                         <td key={shift.id} className="p-3 text-center">
                                             <div className="flex flex-col gap-2 items-center">
                                                 <button onClick={() => togglePositionShift(pos.id, shift.id)} className={`w-10 h-5 rounded-full p-1 transition-colors duration-300 flex items-center ${isActive ? 'bg-green-500 justify-end' : 'bg-slate-200 justify-start'}`}><div className="w-3 h-3 bg-white rounded-full shadow-sm"></div></button>
                                                 {isActive && (<div className="relative w-full max-w-[80px]"><span className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 text-[10px]">฿</span><input type="number" className="w-full bg-white border border-slate-200 rounded py-1 pl-4 pr-1 text-right text-xs font-medium focus:ring-1 focus:ring-indigo-500 outline-none" placeholder="300" value={rates[`${pos.id}_${shift.id}`] !== undefined ? rates[`${pos.id}_${shift.id}`] : 300} onChange={(e) => updateRate(pos.id, shift.id, parseFloat(e.target.value))} /></div>)}
                                             </div>
                                         </td>
                                      );
                                   })}
                                   <td className="p-4 text-center"><button onClick={() => removePosition(pos.id)} className="text-slate-300 hover:text-red-500 transition-colors"><X size={16} /></button></td>
                                </tr>
                             ))}
                             <tr className="bg-slate-50/30"><td className="p-4 pl-6" colSpan={5}><div className="flex gap-2 items-center opacity-70 hover:opacity-100 transition-opacity"><Briefcase size={16} className="text-slate-400" /><input type="text" placeholder="พิมพ์ชื่อตำแหน่งใหม่ แล้วกด Enter..." className="bg-transparent border-none text-sm w-full focus:ring-0 placeholder-slate-400" onKeyDown={(e) => { if(e.key === 'Enter') { handleAddPosition(e.currentTarget.value); e.currentTarget.value = ''; } }} /></div></td></tr>
                          </tbody>
                      </table>
                   </div>
                </div>
                <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                   <div className="p-6 border-b border-slate-100 bg-slate-50/50 flex flex-col md:flex-row md:justify-between md:items-center gap-4">
                      <div><h4 className="font-bold text-lg text-slate-800 flex items-center gap-2"><UserPlus size={20} className="text-blue-500" /> รายชื่อพนักงาน</h4><p className="text-slate-500 text-sm">จัดการ เพิ่ม ลบ หรือแก้ไขรายชื่อทีมงาน และรหัส PIN</p></div>
                      <div className="flex gap-2"><div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input type="text" placeholder="ค้นหา..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="pl-9 pr-4 py-2 border border-slate-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none w-full md:w-auto" /></div></div>
                   </div>
                   <div className="p-4 bg-slate-50/30 border-b border-slate-100">
                      <div className="flex gap-2">
                          <input id="newEmpName" type="text" placeholder="ชื่อ-นามสกุล..." className="flex-1 border border-slate-200 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
                          <input id="newEmpNick" type="text" placeholder="ชื่อเล่น..." className="w-24 border border-slate-200 rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-blue-500 outline-none" onKeyDown={(e) => { if(e.key === 'Enter') handleAddEmployee(); }} />
                          <button onClick={handleAddEmployee} className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-medium hover:bg-blue-700 transition-colors flex items-center gap-2"><Plus size={16} /> เพิ่ม</button>
                      </div>
                   </div>
                   <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
                      {filteredEmployees.map(emp => (
                          <div key={emp.id} className="p-4 flex items-center justify-between hover:bg-slate-50 group transition-colors">
                             <div className="flex items-center gap-4 flex-1">
                                <EmpAvatar emp={emp} size="md" />
                                {editingEmpId === emp.id ? (
                                   <div className="flex flex-col gap-2 flex-1 max-w-md">
                                       <input type="text" value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full border border-indigo-300 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="ชื่อ-นามสกุล" />
                                       <div className="flex gap-2">
                                           <input type="text" value={editNickname} onChange={(e) => setEditNickname(e.target.value)} className="w-1/3 border border-indigo-300 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="ชื่อเล่น" />
                                           <input type="text" value={editImageUrl} onChange={(e) => setEditImageUrl(e.target.value)} className="flex-1 border border-indigo-300 rounded-lg px-3 py-1.5 text-sm focus:ring-2 focus:ring-indigo-500 outline-none" placeholder="URL รูปโปรไฟล์" />
                                       </div>
                                       <div className="flex gap-2 items-center bg-slate-100 p-2 rounded-lg">
                                           <Key size={14} className="text-slate-400"/>
                                           <input type="text" value={editPin} onChange={(e) => setEditPin(e.target.value)} className="w-20 bg-transparent border-none text-sm outline-none font-mono" placeholder="PIN" maxLength={4}/>
                                           <div className="h-4 w-[1px] bg-slate-300 mx-2"></div>
                                           <select value={editRole} onChange={(e) => setEditRole(e.target.value as EmployeeRole)} className="bg-transparent text-sm font-medium text-slate-700 outline-none cursor-pointer">
                                               <option value="staff">Staff</option>
                                               <option value="manager">Manager</option>
                                           </select>
                                           <button onClick={saveEditEmployee} className="text-green-600 p-1 hover:bg-green-50 rounded ml-2"><Check size={18} /></button>
                                           <button onClick={cancelEditEmployee} className="text-gray-400 p-1 hover:bg-gray-100 rounded"><X size={18} /></button>
                                       </div>
                                   </div>
                                ) : (
                                   <div className="font-medium text-slate-700 flex items-center gap-2">
                                        {getDisplayName(emp)} 
                                        <span className="text-xs text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full">PIN: {emp.pin || '1234'}</span>
                                        {emp.role === 'manager' && <span className="text-[10px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-bold flex items-center gap-1"><Crown size={10} /> Manager</span>}
                                   </div>
                                )}
                             </div>
                             {editingEmpId !== emp.id && (
                                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"><button onClick={() => startEditEmployee(emp)} className="p-2 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors" title="แก้ไขข้อมูล"><Pencil size={16} /></button><button onClick={() => { if(confirm(`ต้องการลบรายชื่อ "${emp.name}" หรือไม่?`)) { setEmployees(employees.filter(e => e.id !== emp.id)); } }} className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="ลบรายชื่อ"><Trash2 size={16} /></button></div>
                             )}
                          </div>
                      ))}
                      {filteredEmployees.length === 0 && (<div className="p-8 text-center text-slate-400 text-sm">ไม่พบรายชื่อพนักงาน</div>)}
                   </div>
                </div>
             </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default App;