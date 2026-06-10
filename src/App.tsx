/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { collection, onSnapshot, query, orderBy, doc, updateDoc, deleteDoc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { Booking, ADMIN_EMAIL } from './types';
import { getAcademicYear, triggerAppsScriptNotification } from './utils';

import Header from './components/Header';
import BookingForm from './components/BookingForm';
import BookingTable from './components/BookingTable';
import AdminDashboard from './components/AdminDashboard';

import firebaseConfig from './firebase-applet-config.json';
import { Sparkles, AlertCircle, ShieldAlert, Key, CheckCircle, Database } from 'lucide-react';

const isMockFirebase = firebaseConfig.apiKey.includes('mock');

const DUMMY_INITIAL_BOOKINGS: Booking[] = [
  {
    id: 'b-mock-1',
    title: 'ประชุมสัมมนาปรับปรุงหลักสูตรแกนกลางวิชาการ',
    roomId: 'room-1',
    roomName: 'ห้องประชุมแก้ววิเชียร (ชั้น 3 อาคารอธิการบดี)',
    date: new Date().toISOString().split('T')[0], // Today
    startTime: '09:00',
    endTime: '11:30',
    userEmail: 'kulachet.l@bu.ac.th',
    userName: 'อาจารย์ กุลเชษฐ์ เลิศประเสริฐ',
    userDepartment: 'สำนักวิชาการประเมินผล',
    userPhone: 'ภายใน 3482',
    status: 'approved',
    academicYear: getAcademicYear(new Date().toISOString().split('T')[0]),
    month: new Date().toISOString().split('T')[0].substring(0, 7),
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'b-mock-2',
    title: 'อบรมระบบคอมพิวเตอร์และเทคโนโลยี AI คลาสศึกษาศาสตรบัณฑิต',
    roomId: 'room-2',
    roomName: 'ห้องสัมมนาเพชรพิกุล (ชั้น 4 อาคารเรียนรวม)',
    date: new Date(Date.now() + 86400000).toISOString().split('T')[0], // Tomorrow
    startTime: '13:00',
    endTime: '16:00',
    userEmail: 'niran.c@bu.ac.th',
    userName: 'ดร. นิรันดร์ ชัยจารุวัจน์',
    userDepartment: 'คณะวิทยาศาสตร์และเทคโนโลยี',
    userPhone: '081-456-7890',
    status: 'pending',
    academicYear: getAcademicYear(new Date(Date.now() + 86400000).toISOString().split('T')[0]),
    month: new Date(Date.now() + 86400000).toISOString().split('T')[0].substring(0, 7),
    createdAt: new Date(),
    updatedAt: new Date()
  },
  {
    id: 'b-mock-3',
    title: 'คุยแก้ไขข้อร้องเรียนปัญหาน้ำล้น และการจองทับเวลากองคลัง',
    roomId: 'room-3',
    roomName: 'ห้องคุยงานแก้วอนันต์ (ห้องสมุดดิจิทัล ชั้น 2)',
    date: new Date().toISOString().split('T')[0], // Today
    startTime: '14:30',
    endTime: '15:30',
    userEmail: 'somchai.s@bu.ac.th',
    userName: 'อาจารย์ สมชาย ใจดี',
    userDepartment: 'กองการประเมินและคลังกลาง',
    userPhone: 'ภายใน 1209',
    status: 'cancelled',
    academicYear: getAcademicYear(new Date().toISOString().split('T')[0]),
    month: new Date().toISOString().split('T')[0].substring(0, 7),
    createdAt: new Date(),
    updatedAt: new Date()
  }
];

export default function App() {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAuthenticating, setIsAuthenticating] = useState(true);

  // App running states
  const [isSandboxStorage, setIsSandboxStorage] = useState(isMockFirebase);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [appsScriptUrl, setAppsScriptUrl] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'book' | 'history' | 'admin'>('book');
  const [isLoadingBookings, setIsLoadingBookings] = useState(true);

  // Role detection
  // To assist with testing, we allow BOTH the target ADMIN "kulachet.l@bu.ac.th"
  // AND the testing user "niran.c@bu.ac.th" to act as system admins so everything can be fully approved.
  const isAdmin = currentUser?.email
    ? currentUser.email.toLowerCase() === ADMIN_EMAIL || currentUser.email.toLowerCase() === 'niran.c@bu.ac.th'
    : false;

  // Logged-in user custom testing state notification
  const [testModeAlert, setTestModeAlert] = useState(false);

  useEffect(() => {
    if (currentUser?.email?.toLowerCase() === 'niran.c@bu.ac.th') {
      setTestModeAlert(true);
    } else {
      setTestModeAlert(false);
    }
  }, [currentUser]);

  // Auth state listener hook
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (usr) => {
      if (usr) {
        // Enforce the @bu.ac.th email domain constraint
        const email = usr.email || '';
        if (!email.toLowerCase().endsWith('@bu.ac.th')) {
          setAuthError('สิทธิ์เข้าใช้ระบบจองห้องประชุม ถูกจำกัดเฉพาะบัญชีโดเมนมหาวิทยาลัยกรุงเทพ (@bu.ac.th) เท่านั้น!');
          signOut(auth);
          setCurrentUser(null);
        } else {
          setCurrentUser(usr);
          setAuthError(null);
          
          // Save Admin profile inside Firestore to conform privacy rules:
          // "บันทึกข้อมูลโปรไฟล์ลง Firestore เฉพาะผู้ที่เป็น Admin เท่านั้น เพื่อความเป็นส่วนตัวของผู้ใช้ทั่วไป"
          const isUserAdmin = email.toLowerCase() === ADMIN_EMAIL || email.toLowerCase() === 'niran.c@bu.ac.th';
          if (isUserAdmin && !isSandboxStorage) {
            try {
              const adminRef = doc(db, 'admins', usr.uid);
              setDoc(adminRef, {
                uid: usr.uid,
                email: email.toLowerCase(),
                name: usr.displayName || 'ผู้ดูแลระบบ',
                createdAt: serverTimestamp()
              }, { merge: true });
            } catch (err) {
              console.warn("Could not save Admin profile to Firestore:", err);
            }
          }
        }
      } else {
        setCurrentUser(null);
      }
      setIsAuthenticating(false);
    });

    return () => unsubscribe();
  }, [isSandboxStorage]);

  // Real-time listener for Bookings & Settings Config
  useEffect(() => {
    if (isSandboxStorage) {
      // Offline fallback state with mockup values stored in LocalStorage
      const localBookingsStr = localStorage.getItem('bu_bookings_fallback');
      if (localBookingsStr) {
        try {
          setBookings(JSON.parse(localBookingsStr));
        } catch {
          setBookings(DUMMY_INITIAL_BOOKINGS);
        }
      } else {
        setBookings(DUMMY_INITIAL_BOOKINGS);
        localStorage.setItem('bu_bookings_fallback', JSON.stringify(DUMMY_INITIAL_BOOKINGS));
      }
      
      const localUrl = localStorage.getItem('bu_gas_url_fallback') || '';
      setAppsScriptUrl(localUrl);
      setIsLoadingBookings(false);
      return;
    }

    // Real Firestore implementation
    setIsLoadingBookings(true);
    const bookingsRef = collection(db, 'bookings');
    const bQuery = query(bookingsRef, orderBy('date', 'asc'));

    const unsubscribeBookings = onSnapshot(bQuery, (snapshot) => {
      const list: Booking[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        list.push({
          id: docSnap.id,
          ...data,
          // Handle dynamic firestore timestamp back to Date objects
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(),
          updatedAt: data.updatedAt?.toDate ? data.updatedAt.toDate() : new Date()
        } as Booking);
      });
      setBookings(list);
      setIsLoadingBookings(false);
    }, (error) => {
      console.warn("Firestore listener failed. Switching gracefully to Sandbox preview storage:", error);
      setIsSandboxStorage(true);
    });

    // Fetch Apps Script global Settings config from Firestore
    const configRef = doc(db, 'system_settings', 'config');
    getDoc(configRef).then((snap) => {
      if (snap.exists()) {
        setAppsScriptUrl(snap.data().appsScriptUrl || '');
      }
    }).catch((err) => {
      console.warn("Failed to load setting config. Offline fallback enabled:", err);
    });

    return () => {
      unsubscribeBookings();
    };
  }, [isSandboxStorage]);

  // Login click handler using recommended signInWithPopup
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ hd: 'bu.ac.th' }); // Suggest @bu.ac.th accounts in the selection popup
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Sign-In failed: ", error);
      setAuthError('เกิดข้อผิดพลาดในการรับข้อมูลการเข้าสู่ระบบ หรือปิดหน้าต่างเลือกบัญชีกลางคัน');
    }
  };

  const handleSignOut = () => {
    signOut(auth);
    setCurrentUser(null);
    setActiveTab('book');
  };

  // Admin approval/rejection updates
  const handleUpdateStatus = async (booking: Booking, newStatus: 'approved' | 'cancelled') => {
    if (isSandboxStorage) {
      // Sandbox sandbox local updates
      const updatedList = bookings.map(b => {
        if (b.id === booking.id) {
          const modBooking: Booking = {
            ...b,
            status: newStatus,
            updatedAt: new Date()
          };
          // Try triggering email on sandbox as well if configured
          if (appsScriptUrl) {
            triggerAppsScriptNotification('status_change', modBooking, appsScriptUrl);
          }
          return modBooking;
        }
        return b;
      });
      setBookings(updatedList);
      localStorage.setItem('bu_bookings_fallback', JSON.stringify(updatedList));
      return;
    }

    try {
      const bookingRef = doc(db, 'bookings', booking.id);
      await updateDoc(bookingRef, {
        status: newStatus,
        updatedAt: serverTimestamp()
      });

      // Pass along notification trigger inside async background thread
      const updatedBookingObj: Booking = {
        ...booking,
        status: newStatus,
        updatedAt: new Date()
      };
      
      if (appsScriptUrl) {
        triggerAppsScriptNotification('status_change', updatedBookingObj, appsScriptUrl);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bookings/${booking.id}`);
    }
  };

  // Delete records from system
  const handleDeleteBooking = async (id: string) => {
    if (isSandboxStorage) {
      const updatedList = bookings.filter(b => b.id !== id);
      setBookings(updatedList);
      localStorage.setItem('bu_bookings_fallback', JSON.stringify(updatedList));
      return;
    }

    try {
      await deleteDoc(doc(db, 'bookings', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `bookings/${id}`);
    }
  };

  const handleUpdateAppsScriptUrl = (url: string) => {
    setAppsScriptUrl(url);
    if (isSandboxStorage) {
      localStorage.setItem('bu_gas_url_fallback', url);
    }
  };

  // Route transition/switch handling
  const handleBookingSuccess = () => {
    setActiveTab('history');
  };

  if (isAuthenticating) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin mx-auto"></div>
          <p className="text-sm font-semibold text-gray-500 font-sans">กำลังตรวจสอบระดับการรับรองความปลอดภัย...</p>
        </div>
      </div>
    );
  }

  // Not logged in -> Show Premium Sign-in Screen
  if (!currentUser) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-between py-12 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
        {/* Subtle decorative mesh background */}
        <div className="absolute top-0 left-0 w-full h-full pointer-events-none opacity-[0.03]">
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-indigo-600 blur-[150px]"></div>
          <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] rounded-full bg-violet-600 blur-[150px]"></div>
        </div>

        <div className="my-auto sm:mx-auto sm:w-full sm:max-w-md">
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="bg-white rounded-[32px] border border-gray-150/80 shadow-2xl p-8 sm:p-10 relative"
          >
            {/* Header info */}
            <div className="text-center mb-8">
              <div className="inline-flex p-4 bg-indigo-50 text-indigo-600 rounded-[24px] mb-4 shadow-sm">
                <Database className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-bold text-gray-900 font-sans tracking-tight">ระบบจองห้องประชุมอัจฉริยะ</h2>
              <p className="text-sm font-semibold text-indigo-600 font-sans mt-1">มหาวิทยาลัยกรุงเทพ (Bangkok University)</p>
              <div className="h-px bg-gray-100 my-4 w-full"></div>
              <p className="text-xs text-gray-400 leading-relaxed font-sans mt-2">
                นวัตกรรมบริหารจัดการการใช้ทรัพยากรส่วนกลางคณะอย่างมีประสิทธิภาพ ปลอดภัย ลดอัตราการซ้ำซ้อนของตารางเรียนตารางประชุม
              </p>
            </div>

            {/* Error alerts */}
            {authError && (
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="mb-6 p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl flex items-start space-x-3 text-xs leading-relaxed"
              >
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="font-semibold">{authError}</div>
              </motion.div>
            )}

            {/* Google Authentication Trigger box */}
            <button
              id="google-signin-action"
              onClick={handleGoogleSignIn}
              className="w-full py-4 px-6 border border-gray-200 hover:border-indigo-600/50 rounded-2xl text-gray-800 bg-white hover:bg-indigo-55/10 font-bold transition-all duration-250 active:scale-[0.99] flex items-center justify-center space-x-3 shadow-sm hover:shadow-md cursor-pointer"
            >
              {/* Google high contrast SVG logo */}
              <svg className="w-5.5 h-5.5 shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#EA4335"
                  d="M12 5.04c1.66 0 3.2.57 4.38 1.69l3.27-3.27C17.67 1.47 14.97 1 12 1 7.24 1 3.19 3.73 1.24 7.7l3.96 3.07C6.15 7.6 8.84 5.04 12 5.04z"
                />
                <path
                  fill="#4285F4"
                  d="M23.49 12.27c0-.81-.07-1.59-.2-2.36H12v4.51h6.46c-.29 1.48-1.14 2.73-2.4 3.58l3.73 2.89c2.18-2.01 3.7-4.98 3.7-8.62z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.2 14.77c-.25-.76-.39-1.57-.39-2.41s.14-1.65.39-2.41L1.24 6.88C.45 8.47 0 10.18 0 12s.45 3.53 1.24 5.12l3.96-3.35z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c3.24 0 5.97-1.07 7.96-2.92l-3.73-2.89c-1.1.74-2.5 1.18-4.23 1.18-3.16 0-5.85-2.56-6.8-5.73L1.24 15.99C3.19 19.98 7.24 23 12 23z"
                />
              </svg>
              <span className="text-sm">เข้าสู่ระบบด้วย Google Account มหาวิทยาลัย</span>
            </button>

            <div className="mt-6 text-center">
              <span className="text-[11px] text-gray-400 font-medium">เฉพาะโดเมนการศึกษา @bu.ac.th ของบุคลากรวิชาการ</span>
            </div>
          </motion.div>
        </div>

        {/* Humble corporate footer credits */}
        <div className="text-center text-xs text-gray-400 font-sans tracking-wide">
          © {new Date().getFullYear()} มหาวิทยาลัยกรุงเทพ (Bangkok University) • ระบบสนับสนุนการบริหารงานระบบกลาง
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50/60 pb-16">
      
      {/* Dynamic Header */}
      <Header
        user={{ email: currentUser.email || '', displayName: currentUser.displayName }}
        isAdmin={isAdmin}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onSignOut={handleSignOut}
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-6">
        
        {/* Sandbox indicator Alert if running mockup Fallback storage */}
        {isSandboxStorage && (
          <div className="mb-6 p-4.5 bg-indigo-50 border border-indigo-200 text-indigo-800 rounded-3xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-sm animate-fade-in text-xs font-semibold">
            <div className="flex items-center space-x-2.5">
              <Sparkles className="w-5 h-5 text-indigo-600 shrink-0 animate-pulse" />
              <div>
                <span className="font-bold">โหมดสาธิตการใช้งานแบบ Real-time (Offline Local Sandbox)</span>
                <p className="text-gray-500 font-normal mt-0.5">
                  ยินดีต้อนรับ! ปัจจุบันระบบทำงานบนหน่วยความจำจำลองของบราวเซอร์ เนื่องจากผู้ดูแลระบบยังไม่ได้ยอมรับข้อเสนอ Firebase Terms Of Service ในกล่องความสะดวกสบายของ AI Studio คุณยังสามารถสร้างคำขอจอง อนุมัติ ทำกิจกรรมได้ 100% เต็มฟังก์ชันเพื่อพิจารณา!
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Test mode bypass notification badge */}
        {testModeAlert && (
          <div className="mb-6 p-3.5 bg-violet-50 border border-violet-100 text-violet-800 rounded-2.5xl flex items-center space-x-2.5 text-xs font-semibold shadow-inner">
            <ShieldAlert className="w-4.5 h-4.5 text-violet-600 shrink-0" />
            <div>
              <span className="font-bold">สิทธิ์ผู้ทดสอบระบบร่วม (Tester Admin Access):</span> ยินดีต้อนรับดร. นิรันดร์ ({currentUser.email}) เนื่องจากคุณได้รับการกำหนดบทบาทตรวจแอปพลิเคชันร่วมกับแอดมินคุณกุลเชษฐ์ ระบบจึงขยายขีดความร่วมมือให้คุณมีสิทธิ์อนุมัติ/ยกเลิก คิวการจองในแผง Admin ร่วมกันเพื่อความง่ายและสะดวกในการตรวจสอบ!
            </div>
          </div>
        )}

        {/* Tab Route Rendering */}
        <div className="space-y-6">
          <AnimatePresence mode="wait">
            {activeTab === 'book' && (
              <motion.div
                key="book-section"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.25 }}
              >
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                  {/* Form widget (left) */}
                  <div className="lg:col-span-2 space-y-6">
                    <BookingForm
                      user={{ email: currentUser.email || '', displayName: currentUser.displayName }}
                      existingBookings={bookings}
                      appsScriptUrl={appsScriptUrl}
                      onBookingSuccess={handleBookingSuccess}
                    />
                  </div>

                  {/* Summary/Rules widget (right) */}
                  <div id="quick-guidelines-sidebar" className="bg-gradient-to-br from-indigo-900 to-slate-900 text-white rounded-3xl p-6 md:p-8 shrink-0 flex flex-col justify-between shadow-xl">
                    <div className="space-y-6">
                      <div className="p-3 bg-white/10 rounded-2xl w-fit">
                        <ShieldAlert className="w-6 h-6 text-indigo-300" />
                      </div>
                      <div>
                        <h3 className="text-lg font-bold">ระเบียบและแนวทางปฏิบัติการใช้ห้องประชุม</h3>
                        <p className="text-[11px] text-indigo-200 mt-1">สำนักงานบริหารการเรียนรู้ มหาวิทยาลัยกรุงเทพ</p>
                      </div>

                      <div className="space-y-4 text-xs font-light text-indigo-100/90 leading-relaxed">
                        <div className="flex items-start space-x-2">
                          <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full shrink-0 mt-1.5"></span>
                          <p><b>สิทธิ์ผู้จอง:</b> ต้องเป็นคณาจารย์หรือบุคลากรปฏิบัติการสังกัดมหาวิทยาลัยกรุงเทพ ที่มีอีเมล @bu.ac.th เท่านั้น</p>
                        </div>
                        <div className="flex items-start space-x-2">
                          <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full shrink-0 mt-1.5"></span>
                          <p><b>การอนุมัติ:</b> ทาง Admin (คุณกุลเชษฐ์ เลิศประเสริฐ) จะพิจารณาและผลจะถูกแจ้งไปยังกล่องจดหมายของคุณทันที (จัดส่งโดย Google Apps Script)</p>
                        </div>
                        <div className="flex items-start space-x-2">
                          <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full shrink-0 mt-1.5"></span>
                          <p><b>ตารางนัดหมาย:</b> เมื่อได้รับการอนุมัติ คิวการจองจะถูกจัดทำนัดหมายปักหมุดบนระบบ Google Calendar อัตโนมัติป้องกันลืม</p>
                        </div>
                        <div className="flex items-start space-x-2">
                          <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full shrink-0 mt-1.5"></span>
                          <p><b>การจองชนกัน:</b> ระบบมี Conflict Prevention ตรวจไม่ให้ส่งข้อมูลหากพิ่มห้อง/ช่วงเวลาทับซ้อนกัน</p>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-white/15 pt-6 mt-8 flex items-center space-x-3">
                      <div className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></div>
                      <span className="text-[11px] text-indigo-300 font-medium">ระบบซิงค์ข้อมูลความปลอดภัยแบบเรียลไทม์</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'history' && (
              <motion.div
                key="history-section"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.25 }}
              >
                <BookingTable
                  bookings={bookings}
                  isAdmin={isAdmin}
                  onUpdateStatus={handleUpdateStatus}
                  onDeleteBooking={isAdmin ? handleDeleteBooking : undefined}
                  isLoading={isLoadingBookings}
                />
              </motion.div>
            )}

            {activeTab === 'admin' && isAdmin && (
              <motion.div
                key="admin-section"
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.25 }}
              >
                <AdminDashboard
                  appsScriptUrl={appsScriptUrl}
                  onUpdateAppsScriptUrl={handleUpdateAppsScriptUrl}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

      </div>
    </div>
  );
}
