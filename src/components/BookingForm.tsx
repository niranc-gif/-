/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Calendar, Clock, AlertTriangle, CheckCircle, Home, Phone, User, Users } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { doc, getDoc, collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { Booking, ROOMS, Staff } from '../types';
import { getAcademicYear, checkBookingConflict, triggerAppsScriptNotification } from '../utils';

interface BookingFormProps {
  user: { email: string; displayName: string | null };
  existingBookings: Booking[];
  appsScriptUrl: string;
  onBookingSuccess: () => void;
}

export default function BookingForm({ user, existingBookings, appsScriptUrl, onBookingSuccess }: BookingFormProps) {
  // Booking Form State
  const [title, setTitle] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('11:00');

  // Contact Information State
  const [staffProfile, setStaffProfile] = useState<Staff | null>(null);
  const [userName, setUserName] = useState('');
  const [userDepartment, setUserDepartment] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);

  // Status and Validation state
  const [systemError, setSystemError] = useState<string | null>(null);
  const [conflictWarning, setConflictWarning] = useState<Booking | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Look up user email in the Staff collection for auto-fill on boot
  useEffect(() => {
    async function fetchStaffProfile() {
      if (!user.email) {
        setIsLoadingProfile(false);
        return;
      }
      try {
        setIsLoadingProfile(true);
        const staffDocRef = doc(db, 'staff', user.email.toLowerCase());
        const staffSnap = await getDoc(staffDocRef);
        
        if (staffSnap.exists()) {
          const data = staffSnap.data() as Staff;
          setStaffProfile(data);
          setUserName(data.name || user.displayName || '');
          setUserDepartment(data.department || '');
          setUserPhone(data.phone || '');
        } else {
          // If staff entry doesn't exist, let user manually edit and fill
          setUserName(user.displayName || '');
          setUserDepartment('');
          setUserPhone('');
        }
      } catch (err) {
        console.error("Error loading staff profile for auto-fill:", err);
      } finally {
        setIsLoadingProfile(false);
      }
    }
    fetchStaffProfile();
  }, [user.email, user.displayName]);

  // Real-time conflict checker
  useEffect(() => {
    if (!selectedRoomId || !date || !startTime || !endTime) {
      setConflictWarning(null);
      return;
    }

    const roomObj = ROOMS.find(r => r.id === selectedRoomId);
    if (!roomObj) return;

    // Temporary mock booking for verification
    const tempBooking = {
      title,
      roomId: selectedRoomId,
      roomName: roomObj.name,
      date,
      startTime,
      endTime,
      userEmail: user.email,
      userName: userName,
      userDepartment: userDepartment,
      userPhone: userPhone,
      academicYear: getAcademicYear(date),
      month: date.substring(0, 7) // YYYY-MM
    };

    const conflict = checkBookingConflict(tempBooking, existingBookings);
    setConflictWarning(conflict);
  }, [selectedRoomId, date, startTime, endTime, existingBookings]);

  // Handle Form Submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSystemError(null);
    setSuccessMsg(null);

    // Initial logical validations
    if (!title.trim()) {
      setSystemError('กรุณากรอกหัวข้อการประชุม');
      return;
    }
    if (!selectedRoomId) {
      setSystemError('กรุณาเลือกห้องประชุม');
      return;
    }
    if (!date) {
      setSystemError('กรุณาเลือกวันที่');
      return;
    }

    // Past date blocker
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const selectedDateObj = new Date(date);
    selectedDateObj.setHours(0, 0, 0, 0);
    if (selectedDateObj < today) {
      setSystemError('ไม่สามารถจองห้องประชุมย้อนหลังได้');
      return;
    }

    // Hour sequence logic
    const startMins = startTime.split(':').map(Number);
    const endMins = endTime.split(':').map(Number);
    const startVal = startMins[0] * 60 + startMins[1];
    const endVal = endMins[0] * 60 + endMins[1];

    if (endVal <= startVal) {
      setSystemError('เวลาสิ้นสุด ต้องอยู่หลังเวลาเริ่มต้น');
      return;
    }

    if (!userName.trim()) {
      setSystemError('กรุณากรอกชื่อผู้จอง');
      return;
    }
    if (!userDepartment.trim()) {
      setSystemError('กรุณากรอกหน่วยงาน/คณะ');
      return;
    }
    if (!userPhone.trim()) {
      setSystemError('กรุณากรอกเบอร์ติดต่อ');
      return;
    }

    // Final Conflict validation check
    const roomObj = ROOMS.find(r => r.id === selectedRoomId);
    if (!roomObj) return;

    const tempBooking = {
      title,
      roomId: selectedRoomId,
      roomName: roomObj.name,
      date,
      startTime,
      endTime,
      userEmail: user.email,
      userName: userName,
      userDepartment: userDepartment,
      userPhone: userPhone,
      academicYear: getAcademicYear(date),
      month: date.substring(0, 7)
    };

    const conflict = checkBookingConflict(tempBooking, existingBookings);
    if (conflict) {
      setConflictWarning(conflict);
      setSystemError(`การจองทับซ้อนกับห้องอื่นที่มีอยู่แล้ว: ${conflict.title}`);
      return;
    }

    try {
      setIsSubmitting(true);
      const postPath = 'bookings';

      const bookingPayload: Omit<Booking, 'id'> = {
        title: title.trim(),
        roomId: selectedRoomId,
        roomName: roomObj.name,
        date,
        startTime,
        endTime,
        userEmail: user.email.toLowerCase(),
        userName: userName.trim(),
        userDepartment: userDepartment.trim(),
        userPhone: userPhone.trim(),
        status: 'pending', // default state
        academicYear: getAcademicYear(date),
        month: date.substring(0, 7),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      };

      const docRef = await addDoc(collection(db, postPath), bookingPayload);
      
      // Successfully registered booking
      const newBookingObj: Booking = {
        id: docRef.id,
        ...bookingPayload,
        createdAt: new Date(),
        updatedAt: new Date()
      };

      setSuccessMsg('ส่งคำขอจองห้องประชุมเรียบร้อยแล้ว! กรุณารอแอดมินพิจารณาอนุมัติ');
      setTitle('');
      setSelectedRoomId('');
      setDate('');
      
      // Trigger Apps Script Web App for notification emails
      if (appsScriptUrl) {
        triggerAppsScriptNotification('new_booking', newBookingObj, appsScriptUrl);
      }

      setTimeout(() => {
        setSuccessMsg(null);
        onBookingSuccess();
      }, 3000);

    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'bookings');
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedRoom = ROOMS.find(r => r.id === selectedRoomId);

  return (
    <div id="booking-form-card" className="bg-white rounded-[2rem] p-6 shadow-xs border border-slate-200/80">
      <div className="mb-6">
        <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2.5">
          <Calendar className="w-5 h-5 text-indigo-550" />
          ส่งคำขอประยุกต์จองห้องประชุม
        </h2>
        <p className="text-xs text-slate-400 mt-1">กรอกรายละเอียดตารางการประชุมตามระเบียบสถาบันอย่างถูกต้อง</p>
      </div>

      <AnimatePresence>
        {successMsg && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-6 p-4 bg-emerald-50 border border-emerald-100 text-emerald-800 rounded-2xl flex items-start space-x-3 text-xs font-semibold"
          >
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="whitespace-pre-line">{successMsg}</div>
          </motion.div>
        )}

        {systemError && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mb-6 p-4 bg-rose-50 border border-rose-100 text-rose-800 rounded-2xl flex items-start space-x-3 text-xs font-semibold"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>{systemError}</div>
          </motion.div>
        )}

        {conflictWarning && (
          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="mb-6 p-4 bg-amber-50 border border-amber-200 text-amber-900 rounded-2xl flex items-start space-x-3 shadow-xs text-xs font-semibold"
          >
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
            <div>
              <span className="font-bold block text-amber-850 mb-1">⚠️ ตารางและเวลาจองทับซ้อน (Overlap Conflict)</span>
              ขณะนี้มีคำขอหลักได้รับอนุมัติจองก่อนแล้วโดยคุณ <b>{conflictWarning.userName}</b> ({conflictWarning.userDepartment})
              <div className="mt-2 text-[11px] text-amber-800 bg-amber-100/40 p-2.5 rounded-xl border border-amber-250/20">
                <b>เรื่อง:</b> {conflictWarning.title} <br />
                <b>เวลา:</b> {conflictWarning.startTime} - {conflictWarning.endTime}น.
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">
            หัวข้อกิจกรรม / หัวข้อการประชุม <span className="text-rose-450">*</span>
          </label>
          <input
            id="meeting-title-input"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="ตัวอย่างเช่น: สัมมนาปรับปรุงหลักสูตรการศึกษา, คุยงานวิเคราะห์วิจัย"
            className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-4 py-2.5 text-sm font-medium focus:ring-2 focus:ring-indigo-500/80 outline-none text-slate-800 placeholder:text-slate-400 focus:bg-white transition-all"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">
              เลือกห้องประชุมที่ระบุ <span className="text-rose-450">*</span>
            </label>
            <select
              id="room-selector"
              required
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-4 py-2.5 text-sm font-medium focus:ring-2 focus:ring-indigo-500/80 outline-none text-slate-800 focus:bg-white transition-all"
            >
              <option value="">-- โปรดเลือกห้องปฏิบัติการ --</option>
              {ROOMS.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name} (จุ {room.capacity} คน)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">
              วันที่ประสงค์ขอใช้งาน <span className="text-rose-450">*</span>
            </label>
            <input
              id="date-picker-input"
              type="date"
              required
              value={date}
              min={new Date().toISOString().split('T')[0]}
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-4 py-2.5 text-sm font-medium focus:ring-2 focus:ring-indigo-500/80 outline-none text-slate-800 focus:bg-white transition-all"
            />
          </div>
        </div>

        {selectedRoom && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="p-3.5 bg-indigo-50/50 border border-indigo-100/50 rounded-2xl flex items-start space-x-3 text-xs"
          >
            <Home className="w-4.5 h-4.5 text-indigo-500 shrink-0 mt-0.5" />
            <div className="text-indigo-950 font-medium">
              <span className="font-bold text-indigo-900 block mb-0.5">ข้อมูลจำเพาะห้องประชุม:</span> 
              อุปกรณ์: {selectedRoom.equipment.join(', ')} <br />
              ขีดจำกัดความจุ: {selectedRoom.capacity} ท่านสูงสุด
            </div>
          </motion.div>
        )}

        <div className="grid grid-cols-2 gap-5">
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">
              เวลาเริ่มต้น <span className="text-rose-450">*</span>
            </label>
            <select
              id="start-time-selector"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-4 py-2.5 text-sm font-medium focus:ring-2 focus:ring-indigo-500/80 outline-none text-slate-800 focus:bg-white transition-all"
            >
              {Array.from({ length: 29 }).map((_, index) => {
                const hour = Math.floor(8 + index / 2);
                const min = index % 2 === 0 ? '00' : '30';
                const time = `${hour.toString().padStart(2, '0')}:${min}`;
                return <option key={time} value={time}>{time} น.</option>;
              })}
            </select>
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">
              เวลาสิ้นสุดการกิจกรรม <span className="text-rose-450">*</span>
            </label>
            <select
              id="end-time-selector"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full bg-slate-50 border border-slate-100 rounded-2xl px-4 py-2.5 text-sm font-medium focus:ring-2 focus:ring-indigo-500/80 outline-none text-slate-800 focus:bg-white transition-all"
            >
              {Array.from({ length: 29 }).map((_, index) => {
                const hour = Math.floor(8 + (index + 1) / 2);
                const min = (index + 1) % 2 === 0 ? '00' : '30';
                const time = `${hour.toString().padStart(2, '0')}:${min}`;
                return <option key={time} value={time}>{time} น.</option>;
              })}
            </select>
          </div>
        </div>

        {/* Contact Info Header */}
        <div className="border-t border-slate-100 pt-5">
          <h3 className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider mb-3 flex items-center">
            <Users className="w-4 h-4 mr-1.5 shrink-0" />
            ข้อมูลพิกัดผู้จองหลัก (Auto-fill profile)
          </h3>

          {isLoadingProfile ? (
            <div className="text-xs text-slate-400 animate-pulse py-2">กำลังดึงข้อมูลสารบัญบุคลากรมหาวิทยาลัยกรุงเทพ...</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="text-[11px] font-medium text-slate-400 mb-1 block">ชื่อผู้ติดต่อ</label>
                <div className="relative">
                  <User className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                  <input
                    id="user-name-input"
                    type="text"
                    required
                    value={userName}
                    onChange={(e) => setUserName(e.target.value)}
                    placeholder="ครู/อาจารย์ ผู้จองร่วม"
                    className="w-full pl-10 pr-4 py-2 bg-slate-150/40 border border-slate-100 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-indigo-550 outline-none text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-400 mb-1 block">คณะ / สังกัดผู้แทน</label>
                <div className="relative">
                  <Home className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                  <input
                    id="user-dept-input"
                    type="text"
                    required
                    value={userDepartment}
                    onChange={(e) => setUserDepartment(e.target.value)}
                    placeholder="เช่น สำนักงานวิชาการ"
                    className="w-full pl-10 pr-4 py-2 bg-slate-150/40 border border-slate-100 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-indigo-550 outline-none text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-400 mb-1 block">เบอร์ติดต่อภายใน</label>
                <div className="relative">
                  <Phone className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
                  <input
                    id="user-phone-input"
                    type="text"
                    required
                    value={userPhone}
                    onChange={(e) => setUserPhone(e.target.value)}
                    placeholder="เช่น 081234xxxx / ต่อ 342"
                    className="w-full pl-10 pr-4 py-2 bg-slate-150/40 border border-slate-100 rounded-xl text-xs font-semibold focus:ring-2 focus:ring-indigo-550 outline-none text-slate-800"
                  />
                </div>
              </div>
            </div>
          )}

          {!isLoadingProfile && !staffProfile && (
            <p className="text-[10px] text-amber-750 mt-3 bg-amber-50 p-2.5 rounded-xl border border-amber-200/50">
              💡 แนะนำ: อีเมล {user.email} ของท่านยังไม่ได้ระบุลงทะเบียนในสารบัญบุคลากรของระบบโดยแอดมิน เพื่อความแม่นยำระบบจึงให้ระบุข้อมูลติดต่อเพื่อเป็นบันทึกแบบ Real-time
            </p>
          )}
        </div>

        <button
          id="submit-booking-button"
          type="submit"
          disabled={isSubmitting || !!conflictWarning}
          className={`w-full py-3.5 rounded-2xl text-white font-bold text-sm shadow-md cursor-pointer transition-all duration-250 flex items-center justify-center space-x-2 ${
            isSubmitting || !!conflictWarning
              ? 'bg-slate-350 cursor-not-allowed shadow-none'
              : 'bg-indigo-600 hover:bg-indigo-750 active:scale-[0.99] shadow-indigo-100'
          }`}
        >
          {isSubmitting ? (
            <>
              <svg className="animate-spin h-4 w-4 text-white mr-3" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
              <span>กำลังส่งข้อมูลประเมินคิว...</span>
            </>
          ) : (
            <span>ยืนยันคำขอและบันทึกตาราง</span>
          )}
        </button>
      </form>
    </div>
  );
}
