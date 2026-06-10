/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from 'react';
import { Search, Calendar, ChevronDown, CheckCircle2, AlertCircle, XOctagon, RefreshCw, Filter } from 'lucide-react';
import { Booking, ROOMS } from '../types';
import { ACADEMIC_MONTHS, getAcademicYear } from '../utils';

interface BookingTableProps {
  bookings: Booking[];
  isAdmin: boolean;
  onUpdateStatus?: (booking: Booking, newStatus: 'approved' | 'cancelled') => void;
  onDeleteBooking?: (id: string) => void;
  isLoading: boolean;
}

export default function BookingTable({
  bookings,
  isAdmin,
  onUpdateStatus,
  onDeleteBooking,
  isLoading
}: BookingTableProps) {
  const currentYear = new Date().getFullYear();
  // Academic Year options (Aug to Jul)
  const availableAcademicYears = useMemo(() => {
    const years = new Set<number>();
    years.add(getAcademicYear(new Date().toISOString().split('T')[0]));
    // Add years from existing bookings if any
    bookings.forEach(b => {
      if (b.academicYear) years.add(b.academicYear);
    });
    // Ensure we have at least a decent span
    years.add(2024);
    years.add(2025);
    years.add(2026);
    return Array.from(years).sort((a, b) => b - a);
  }, [bookings]);

  // Filters State
  const [selectedAcademicYear, setSelectedAcademicYear] = useState<number>(() => {
    return getAcademicYear(new Date().toISOString().split('T')[0]);
  });
  const [selectedMonthVal, setSelectedMonthVal] = useState<string>('all'); // 'all' or '08', '09', etc.
  const [selectedStatus, setSelectedStatus] = useState<string>('all'); // 'all', 'pending', 'approved', 'cancelled'
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState<string>('all');

  // Calculate matching real months for the academic year path
  // E.g., if Academic Year is 2025: Aug 2025, Jan 2026, Jul 2026, etc.
  const academicMonthItems = useMemo(() => {
    return ACADEMIC_MONTHS.map(m => {
      const numericMonth = parseInt(m.value, 10);
      const calendarYear = numericMonth >= 8 ? selectedAcademicYear : selectedAcademicYear + 1;
      const monthStr = `${calendarYear}-${m.value}`; // YYYY-MM
      return {
        ...m,
        monthStr
      };
    });
  }, [selectedAcademicYear]);

  // Filter Bookings
  const filteredBookings = useMemo(() => {
    return bookings.filter(b => {
      // 1. Academic Year filter
      if (b.academicYear !== selectedAcademicYear) return false;

      // 2. Academic Month filter
      if (selectedMonthVal !== 'all') {
        const expectedMonthKey = `${b.month}`; // YYYY-MM
        const mathObj = academicMonthItems.find(item => item.value === selectedMonthVal);
        if (!mathObj || expectedMonthKey !== mathObj.monthStr) {
          return false;
        }
      }

      // 3. Status filter
      if (selectedStatus !== 'all' && b.status !== selectedStatus) return false;

      // 4. Room filter
      if (selectedRoomId !== 'all' && b.roomId !== selectedRoomId) return false;

      // 5. Search text filter
      if (searchTerm.trim() !== '') {
        const query = searchTerm.toLowerCase();
        const matchTitle = b.title?.toLowerCase().includes(query);
        const matchName = b.userName?.toLowerCase().includes(query);
        const matchDept = b.userDepartment?.toLowerCase().includes(query);
        const matchRoom = b.roomName?.toLowerCase().includes(query);
        const matchEmail = b.userEmail?.toLowerCase().includes(query);
        return matchTitle || matchName || matchDept || matchRoom || matchEmail;
      }

      return true;
    });
  }, [bookings, selectedAcademicYear, selectedMonthVal, selectedStatus, selectedRoomId, searchTerm, academicMonthItems]);

  const stats = useMemo(() => {
    const academicClassBookings = bookings.filter(b => b.academicYear === selectedAcademicYear);
    return {
      total: academicClassBookings.length,
      approved: academicClassBookings.filter(b => b.status === 'approved').length,
      pending: academicClassBookings.filter(b => b.status === 'pending').length,
      cancelled: academicClassBookings.filter(b => b.status === 'cancelled').length
    };
  }, [bookings, selectedAcademicYear]);

  return (
    <div className="space-y-6">
      {/* Search and Filters Bento Section */}
      <div className="bg-white rounded-[2rem] border border-slate-100 p-6 shadow-sm">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-4 flex items-center gap-2">
          <Filter className="w-4 h-4 text-indigo-500" />
          ระเบียบค้นหาและคัดกรองปฏิทินการจอง
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {/* 1. Academic Year */}
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">
              ปีการศึกษาปฏิบัติการ
            </label>
            <div className="relative">
              <select
                id="academic-year-filter"
                value={selectedAcademicYear}
                onChange={(e) => {
                  setSelectedAcademicYear(Number(e.target.value));
                  setSelectedMonthVal('all'); // Reset month
                }}
                className="w-full bg-slate-50 border-none rounded-2xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 text-slate-900 font-bold"
              >
                {availableAcademicYears.map(year => (
                  <option key={year} value={year}>
                    ปีการศึกษา {year + 543} ({year})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 2. Room Filter */}
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">
              ห้องปฏิบัติการ
            </label>
            <select
              id="room-filter"
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="w-full bg-slate-50 border-none rounded-2xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-indigo-500 text-slate-900 font-bold"
            >
              <option value="all">แสดงห้องประชุมทั้งหมด</option>
              {ROOMS.map(room => (
                <option key={room.id} value={room.id}>{room.name}</option>
              ))}
            </select>
          </div>

          {/* 3. Search Field */}
          <div className="md:col-span-2">
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5 block">
              ค้นหาความถูกต้อง (หัวข้อ, แผนก, นามปากกา)
            </label>
            <div className="relative">
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
              <input
                id="search-input"
                type="text"
                placeholder="ป้อนข้อมูลที่ประสงค์สืบค้นเพื่อกรองตารางประวัติ..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-indigo-500 text-slate-900 font-medium placeholder:text-slate-450"
              />
            </div>
          </div>
        </div>

        {/* 4. Academic Months Pills Navigation (Aug -> Jul) */}
        <div className="mt-5 pt-4 border-t border-slate-100">
          <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2.5 block">
            จำแนกพิกัดตามปฏิทินปีวิชาการ:
          </label>
          <div className="flex flex-wrap gap-2 overflow-x-auto pb-1 scrollbar-thin">
            <button
              id="month-all-pill"
              onClick={() => setSelectedMonthVal('all')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-full cursor-pointer transition-all ${
                selectedMonthVal === 'all'
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              แสดงทุกเดือน (All)
            </button>
            {academicMonthItems.map((m) => {
              const countForMonth = bookings.filter(b => {
                if (b.academicYear !== selectedAcademicYear) return false;
                return b.month === m.monthStr;
              }).length;

              return (
                <button
                  id={`month-pill-${m.value}`}
                  key={m.value}
                  onClick={() => setSelectedMonthVal(m.value)}
                  className={`px-3.5 py-1.5 text-xs font-bold rounded-full transition-all flex items-center space-x-1 cursor-pointer ${
                    selectedMonthVal === m.value
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-100'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <span>{m.label}</span>
                  {countForMonth > 0 && (
                    <span className={`ml-1 px-1.5 py-0.2 text-[9px] rounded-full font-sans ${selectedMonthVal === m.value ? 'bg-white text-indigo-700 font-bold' : 'bg-slate-200 text-slate-600'}`}>
                      {countForMonth}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick Statistics Banner for selected Academic Year */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
        <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm">
          <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">คำขอทั้งหมดปีนี้</p>
          <p className="text-3xl font-bold text-slate-850">{stats.total}</p>
        </div>
        <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm border-l-4 border-l-emerald-500">
          <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">อนุมัติแล้ว</p>
          <p className="text-3xl font-bold text-emerald-600">{stats.approved}</p>
        </div>
        <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm border-l-4 border-l-amber-400">
          <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">กำลังพิจารณา</p>
          <p className="text-3xl font-bold text-amber-500">{stats.pending}</p>
        </div>
        <div className="bg-white rounded-[2rem] p-6 border border-slate-100 shadow-sm border-l-4 border-l-slate-400">
          <p className="text-slate-400 text-xs font-bold uppercase tracking-wider mb-1">ยกเลิก/ปฏิเสธ</p>
          <p className="text-3xl font-bold text-slate-500">{stats.cancelled}</p>
        </div>
      </div>

      {/* State Filter Pills & Actual table */}
      <div className="bg-white rounded-[2.5rem] flex flex-col border border-slate-100 shadow-sm overflow-hidden">
        {/* Status Tab Filter bar */}
        <div className="px-8 py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-50/50 border-b border-rose-50/10">
          <div className="flex bg-slate-100 p-0.5 rounded-xl self-start">
            {['all', 'pending', 'approved', 'cancelled'].map((st) => (
              <button
                id={`status-tab-${st}`}
                key={st}
                onClick={() => setSelectedStatus(st)}
                className={`px-4 py-2 text-xs font-bold rounded-lg cursor-pointer transition ${
                  selectedStatus === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {st === 'all' && 'ทั้งหมด'}
                {st === 'pending' && 'รอดำเนินการ'}
                {st === 'approved' && 'อนุมัติแล้ว'}
                {st === 'cancelled' && 'ยกเลิก/ปฏิเสธ'}
              </button>
            ))}
          </div>

          <div className="text-xs font-bold text-slate-400 uppercase tracking-widest">
            คำขอคิวที่พร้อมประเมิน <b>{filteredBookings.length}</b> รายการ
          </div>
        </div>

        {/* Loading Spinner */}
        {isLoading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3">
            <RefreshCw className="w-8 h-8 text-indigo-550 animate-spin" />
            <p className="text-xs text-slate-450 font-bold uppercase tracking-wider">กำลังโหลดและประสานตารางคิวแบบ Real-time...</p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <AlertCircle className="w-10 h-10 text-slate-200 mx-auto mb-3" />
            <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider">ไม่พบคิวการจองในระบบ</h4>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              ยังไม่มีคำขอการจองห้องประชุมในช่วงเวลาหรือสถานะที่คุณระบุในสารบัญ สามารถเริ่มส่งแบบขอจองใหม่ได้ทันที
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/50 border-b border-slate-100/80">
                  <th className="px-6 py-4 text-[11px] font-bold text-slate-400 uppercase tracking-widest">ห้องปฏิบัติการ</th>
                  <th className="px-6 py-4 text-[11px] font-bold text-slate-400 uppercase tracking-widest">จุดประสงค์กิจกรรม</th>
                  <th className="px-6 py-4 text-[11px] font-bold text-slate-400 uppercase tracking-widest">ตามปฏิทินปฏิบัติงาน</th>
                  <th className="px-6 py-4 text-[11px] font-bold text-slate-400 uppercase tracking-widest">ข้อมูลผู้จองหลัก</th>
                  <th className="px-6 py-4 text-[11px] font-bold text-slate-400 uppercase tracking-widest text-center">สถานะ</th>
                  {isAdmin && <th className="px-6 py-4 text-[11px] font-bold text-slate-400 uppercase tracking-widest text-center">ตัวเลือกแอดมิน</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs font-medium">
                {filteredBookings.map((booking) => {
                  return (
                    <tr key={booking.id} className="hover:bg-slate-50/40 transition-colors group">
                      {/* Room Column */}
                      <td className="px-6 py-4 max-w-[200px]">
                        <div className="font-bold text-slate-800">{booking.roomName}</div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">ROOM_ID: {booking.roomId}</div>
                      </td>

                      {/* Title / Topic */}
                      <td className="px-6 py-4">
                        <div className="font-bold text-slate-800 font-sans break-words">{booking.title}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[240px]">
                          E-mail: {booking.userEmail}
                        </div>
                      </td>

                      {/* Date & Time */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center text-slate-800 font-bold">
                          <Calendar className="w-3.5 h-3.5 mr-1.5 text-indigo-500 shrink-0" />
                          {new Date(booking.date).toLocaleDateString('th-TH', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric'
                          })}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-1 flex items-center font-bold">
                          <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5"></span>
                          เวลา {booking.startTime} - {booking.endTime} น.
                        </div>
                      </td>

                      {/* Requester Contact */}
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="font-bold text-slate-800">{booking.userName}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{booking.userDepartment}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5 font-mono">TEL: {booking.userPhone}</div>
                      </td>

                      {/* Status badge */}
                      <td className="px-6 py-4 whitespace-nowrap text-center">
                        {booking.status === 'approved' && (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-emerald-50 text-emerald-700 border border-emerald-100">
                            <CheckCircle2 className="w-3 h-3 mr-1" />
                            อนุมัติแล้ว
                          </span>
                        )}
                        {booking.status === 'pending' && (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-amber-50 text-amber-700 border border-amber-200/50">
                            <AlertCircle className="w-3 h-3 mr-1" />
                            รอตรวจสอบ
                          </span>
                        )}
                        {booking.status === 'cancelled' && (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wide bg-slate-100 text-slate-500 border border-slate-200">
                            <XOctagon className="w-3 h-3 mr-1" />
                            ยกเลิกแล้ว
                          </span>
                        )}
                      </td>

                      {/* Admin Actions */}
                      {isAdmin && (
                        <td className="px-6 py-4 whitespace-nowrap text-center">
                          <div className="flex items-center justify-center space-x-2.5">
                            {booking.status === 'pending' && (
                              <>
                                <button
                                  id={`approve-btn-${booking.id}`}
                                  onClick={() => onUpdateStatus?.(booking, 'approved')}
                                  className="px-3 py-1 text-[10px] font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg cursor-pointer transition shadow-xs"
                                >
                                  อนุมัติจอง
                                </button>
                                <button
                                  id={`cancel-btn-${booking.id}`}
                                  onClick={() => onUpdateStatus?.(booking, 'cancelled')}
                                  className="px-3 py-1 text-[10px] font-bold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-100 rounded-lg cursor-pointer transition"
                                >
                                  ยกเลิกคิว
                                </button>
                              </>
                            )}

                            {booking.status === 'approved' && (
                              <button
                                id={`revoke-btn-${booking.id}`}
                                onClick={() => onUpdateStatus?.(booking, 'cancelled')}
                                className="px-3 py-1 text-[10px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200/30 rounded-lg cursor-pointer transition"
                              >
                                เปลื่ยนเป็นยกเลิก
                              </button>
                            )}

                            {booking.status === 'cancelled' && (
                              <button
                                id={`reapprove-btn-${booking.id}`}
                                onClick={() => onUpdateStatus?.(booking, 'approved')}
                                className="px-3 py-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/35 rounded-lg cursor-pointer transition"
                              >
                                เปลี่ยนเป็นอนุมัติ
                              </button>
                            )}

                            {onDeleteBooking && (
                              <button
                                id={`delete-btn-${booking.id}`}
                                onClick={() => {
                                  if (confirm('คุณต้องการดำเนินการลบคำขอนี้ออกจากฐานระบบแบบถาวรหรือไม่?')) {
                                    onDeleteBooking(booking.id);
                                  }
                                }}
                                className="p-1 text-slate-300 hover:text-rose-500 rounded transition cursor-pointer"
                                title="ลบข้อมูลสัมบูรณ์"
                              >
                                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-4 h-4">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                                </svg>
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
