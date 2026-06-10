/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Upload, Key, Clipboard, CheckCircle, Smartphone, User, Mail, Database, HelpCircle, Activity, Info, RefreshCw } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { doc, getDoc, setDoc, collection, getDocs, deleteDoc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { Staff } from '../types';
import { parseStaffCSV } from '../utils';

interface AdminDashboardProps {
  appsScriptUrl: string;
  onUpdateAppsScriptUrl: (url: string) => void;
}

export default function AdminDashboard({ appsScriptUrl, onUpdateAppsScriptUrl }: AdminDashboardProps) {
  const [inputUrl, setInputUrl] = useState(appsScriptUrl);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  
  // CSV Import State
  const [isDragging, setIsDragging] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [importProgress, setImportProgress] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Staff list state
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [isLoadingStaff, setIsLoadingStaff] = useState(true);
  const [copiedScript, setCopiedScript] = useState(false);

  // Sync state input field
  useEffect(() => {
    setInputUrl(appsScriptUrl);
  }, [appsScriptUrl]);

  // Fetch current staff records
  const fetchStaffList = async () => {
    try {
      setIsLoadingStaff(true);
      const querySnapshot = await getDocs(collection(db, 'staff'));
      const list: Staff[] = [];
      querySnapshot.forEach((docSnap) => {
        list.push(docSnap.data() as Staff);
      });
      setStaffList(list.sort((a, b) => a.name.localeCompare(b.name, 'th')));
    } catch (err) {
      console.error("Error loading staff catalog:", err);
    } finally {
      setIsLoadingStaff(false);
    }
  };

  useEffect(() => {
    fetchStaffList();
  }, []);

  // Save Apps Script URL
  const handleSaveSetting = async () => {
    setSaveStatus(null);
    if (!inputUrl.trim()) {
      setSaveStatus('Error: กรุณากรอก URL ของ Google Apps Script');
      return;
    }
    
    try {
      const configRef = doc(db, 'system_settings', 'config');
      await setDoc(configRef, {
        appsScriptUrl: inputUrl.trim(),
        updatedAt: serverTimestamp()
      }, { merge: true });

      onUpdateAppsScriptUrl(inputUrl.trim());
      setSaveStatus('Success: บันทึกข้อมูลเรียบร้อยแล้ว!');
      setTimeout(() => setSaveStatus(null), 3000);
    } catch (err) {
      setSaveStatus('Error: ล้มเหลวในการบันทึกข้อมูล');
      console.error(err);
    }
  };

  // Drag and Drop implementation
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const processFile = (file: File) => {
    setCsvError(null);
    setImportProgress(null);

    if (!file.name.endsWith('.csv')) {
      setCsvError('กรุณาเลือกไฟล์ประเภท .CSV เท่านั้น');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
      const text = e.target?.result as string;
      if (!text) {
        setCsvError('ไม่สามารถอ่านข้อมูลในไฟล์ได้');
        return;
      }

      const parsedStaff = parseStaffCSV(text);
      if (parsedStaff.length === 0) {
        setCsvError('ไม่พบข้อมูลรายชื่ออาจารย์ในไฟล์ หรือหัวข้อคอลัมน์ (Header) ไม่ถูกต้อง คอลัมน์ที่รองรับ: Email, Name, Department, Phone อย่างน้อยที่สุดต้องมี Email และ Name');
        return;
      }

      try {
        setImportProgress(`กำลังนำเข้าข้อมูลสำหรับอาจารย์จำนวน ${parsedStaff.length} รายการ...`);
        // Batch upload nodes to firestore
        const batchSize = 100;
        let batch = writeBatch(db);
        let operationsCount = 0;

        for (let i = 0; i < parsedStaff.length; i++) {
          const staffMember = parsedStaff[i];
          const staffRef = doc(db, 'staff', staffMember.email);
          batch.set(staffRef, {
            ...staffMember,
            updatedAt: serverTimestamp()
          }, { merge: true });

          operationsCount++;
          if (operationsCount >= batchSize) {
            await batch.commit();
            batch = writeBatch(db);
            operationsCount = 0;
            setImportProgress(`เขียนข้อมูลสำเสร็จแล้ว ${i + 1} จากทั้งหมด ${parsedStaff.length}...`);
          }
        }

        if (operationsCount > 0) {
          await batch.commit();
        }

        setImportProgress(`🎉 นำเข้าข้อมูลสำเร็จทั้งหมด ${parsedStaff.length} รายการ เรียบร้อยแล้ว!`);
        fetchStaffList();
        setTimeout(() => setImportProgress(null), 5000);
      } catch (err) {
        setCsvError('เกิดข้อผิดพลาดในการนำเข้าข้อมูลเข้าระบบฐานข้อมูล Firestore');
        console.error(err);
      }
    };
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  // Copy Apps Script to Clipboard
  const handleCopyScript = () => {
    const rawScript = `// โค้ด Google Apps Script สำหรับการส่งอีเมลและสร้างคิวลง Google Calendar
// วิธีติดตั้ง:
// 1. ไปที่ link calendar.google.com หรือเข้าสู่ระบบ google sheet เปล่าๆ
// 2. กดเมนู Extensions (ส่วนขยาย) -> Apps Script
// 3. วางโค้ดด้านล่างนี้ทับทั้งหมด แล้วเปลี่ยนค่าอีเมลแอดมินหรือความต้องการ
// 4. กดบันทึก และคลิกปุ่ม "Deploy" (การให้บริการใช้งาน) -> "New deployment"
// 5. เลือกประเภท "Web app" (เว็บแอป), ตั้งค่า "Execute as" เป็น "Me" (ตัวฉันเอง)
// 6. ตั้งค่า "Who has access" เป็น "Anyone" (ทุกคน) สำคัญมาก!
// 7. กด Deploy ทำตามขั้นตอนให้สิทธิ์การใช้งาน แล้วคัดลอก Web app URL มาเติมในระบบจองห้องประชุม

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var action = data.action; // 'new_booking' | 'status_change'
    var booking = data.booking;
    
    var recipient = booking.userEmail;
    var adminEmail = "kulachet.l@bu.ac.th";
    
    if (action === "new_booking") {
      // ส่งเมลล์หาแอดมินแจ้งตรวจสอบคิวใหม่
      MailApp.sendEmail({
        to: adminEmail,
        subject: "ระบบจองห้องประชุม - มีคำขอจองคิวใหม่: " + booking.title,
        htmlBody: "<h3>มีคำขอจองห้องประชุมใหม่ของบุคลากร</h3>" +
                  "<p><b>หัวข้อการประชุม:</b> " + booking.title + "</p>" +
                  "<p><b>ห้องที่จอง:</b> " + booking.roomName + "</p>" +
                  "<p><b>ผู้จองหลัก:</b> " + booking.userName + " (" + booking.userDepartment + ")</p>" +
                  "<p><b>เบอร์ติดต่อ:</b> " + booking.userPhone + "</p>" +
                  "<p><b>วันเวลา:</b> " + booking.date + " เวลา " + booking.startTime + " - " + booking.endTime + " น.</p>" +
                  "<p>กรุณาตรวจสอบและอนุมัติในระบบหน้า Admin</p>"
      });
      
      // ส่งเมลล์ใบจองแจ้งผู้จองว่าได้รับเรื่องแล้ว
      MailApp.sendEmail({
        to: recipient,
        subject: "ระบบจองห้องประชุม - ได้รับคำขอจองสำเร็จ " + booking.title,
        htmlBody: "<h3>ตั๋วรับคำขอจองห้องประชุมสำเร็จ</h3>" +
                  "<p>สวัสดีคุณ <b>" + booking.userName + "</b>,</p>" +
                  "<p>ทางระบบได้รับเรื่องการขอใช้บริการจองห้องประชุมเรียบร้อยแล้ว รายละเอียดดังนี้:</p>" +
                  "<ul>" +
                  "<li><b>ห้อง:</b> " + booking.roomName + "</li>" +
                  "<li><b>หัวข้อการประชุม:</b> " + booking.title + "</li>" +
                  "<li><b>วันที่จอง:</b> " + booking.date + "</li>" +
                  "<li><b>เวลา:</b> " + booking.startTime + " - " + booking.endTime + " น.</li>" +
                  "</ul>" +
                  "<p><b>สถานะปัจจุบัน:</b> <span style='color:orange;'>รอคณะบริหารดำเนินการพิจารณาหลักเกณฑ์</span></p>"
      });
    } else if (action === "status_change") {
      var isApproved = booking.status === "approved";
      var statusString = isApproved ? "อนุมัติแล้ว (Approved)" : "ไม่อนุมัติ/ยกเลิก (Cancelled)";
      var textThemeColor = isApproved ? "#10B981" : "#EF4444";
      
      MailApp.sendEmail({
        to: recipient,
        subject: "ระบบจองห้องประชุม - แจ้งผลการพิจารณาคำขอ: " + booking.title,
        htmlBody: "<h3>แจ้งผลการอนุมัติการจองห้องประชุม</h3>" +
                  "<p>เรียนคุณ " + booking.userName + ",</p>" +
                  "<p>รายการจองห้องประชุมของท่านได้รับการพิจารณาสถานะเรียบร้อยแล้ว:</p>" +
                  "<p><b>หัวข้อ:</b> " + booking.title + "</p>" +
                  "<p><b>ห้อง:</b> " + booking.roomName + "</p>" +
                  "<p><b>วันและเวลา:</b> " + booking.date + " (เวลา " + booking.startTime + " - " + booking.endTime + " น.)</p>" +
                  "<p><b>ผลตรวจสอบ:</b> <span style='color: " + textThemeColor + "; font-weight: bold; font-size:16px;'>" + statusString + "</span></p>" +
                  "<p>ขอบคุณสำหรับการใช้บริการบริหารจัดการทรัพยากรส่วนกลาง</p>"
      });
      
      // หากอนุมัติแล้ว สร้างกิจกรรมลง Google Calendar อัตโนมัติ
      if (isApproved) {
        try {
          var calendar = CalendarApp.getDefaultCalendar();
          var startDateTime = new Date(booking.date + "T" + booking.startTime + ":00");
          var endDateTime = new Date(booking.date + "T" + booking.endTime + ":00");
          calendar.createEvent(
            "จองห้อง: " + booking.title + " [" + booking.roomName + "]",
            startDateTime,
            endDateTime,
            {
              description: "ผู้สำรองคิว: " + booking.userName + "\\nหน่วยงาน: " + booking.userDepartment + "\\nเบอร์ต่อ: " + booking.userPhone,
              location: booking.roomName
            }
          );
        } catch (e) {
          Logger.log("Calendar error: " + e.toString());
        }
      }
    }
    
    return ContentService.createTextOutput(JSON.stringify({ status: "success" }))
                         .setMimeType(ContentService.MimeType.JSON);
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({ status: "error", message: error.toString() }))
                         .setMimeType(ContentService.MimeType.JSON);
  }
}`;

    navigator.clipboard.writeText(rawScript);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 3000);
  };

  const handleDeleteStaff = async (email: string) => {
    if (!confirm(`คุณต้องการลบคุณครู/อาจารย์ ${email} ออกจากระบบฐานข้อมูลการดึงประวัติหรือไม่?`)) return;
    try {
      await deleteDoc(doc(db, 'staff', email));
      setStaffList(prev => prev.filter(s => s.email !== email));
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Overview stats */}
      <h2 className="text-xl font-bold text-gray-900 font-sans tracking-tight mb-2">หน้าจัดการสำหรับผู้ดูแลระบบ (Admin Control Unit)</h2>

      {/* Grid containing Webhook Settings & CSV Importer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        
        {/* Card 1: Google Apps Script Webhook Configuration */}
        <div id="gas-setting-card" className="bg-white/90 backdrop-blur-md rounded-3xl border border-gray-150 shadow-md p-6">
          <div className="flex items-center space-x-3 mb-4">
            <div className="p-2.5 bg-violet-50 text-violet-600 rounded-xl">
              <Key className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-800">เชื่อมต่อ Google Apps Script อัจฉริยะ</h3>
              <p className="text-xs text-gray-500">สำหรับดูแลส่งเมล์ยืนยัน & ลงนัดอัตโนมัติบน Google Calendar</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wide mb-1.5">Apps Script Web App URL</label>
              <input
                id="apps-script-url-input"
                type="url"
                value={inputUrl}
                onChange={(e) => setInputUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-indigo-500 outline-none text-gray-800 font-mono"
              />
            </div>

            <button
              id="save-apps-script-url"
              onClick={handleSaveSetting}
              className="px-5 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-sm font-semibold cursor-pointer active:scale-95 transition"
            >
              แก้ไขและตรวจสอบ Webhook
            </button>

            {saveStatus && (
              <div className={`p-3 text-xs rounded-xl ${
                saveStatus.startsWith('Success') ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-rose-50 text-rose-800 border border-rose-200'
              }`}>
                {saveStatus}
              </div>
            )}

            {/* Custom Google Apps Script Copier */}
            <div className="bg-gray-950 text-gray-100 rounded-2xl overflow-hidden mt-6">
              <div className="flex items-center justify-between px-4 py-2.5 bg-gray-900 border-b border-gray-800">
                <span className="text-[11px] font-semibold text-indigo-300 font-mono">gas-script-template.js</span>
                <button
                  id="copy-script-template-button"
                  onClick={handleCopyScript}
                  className="flex items-center space-x-1 text-xs text-gray-400 hover:bg-gray-850 px-2 py-1 rounded cursor-pointer transition text-[11px]"
                >
                  {copiedScript ? (
                    <>
                      <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">คัดลอกแล้ว!</span>
                    </>
                  ) : (
                    <>
                      <Clipboard className="w-3.5 h-3.5" />
                      <span>คลิกคัดลอกโค้ด</span>
                    </>
                  )}
                </button>
              </div>
              <div className="p-3 text-[10px] font-mono leading-relaxed h-[135px] overflow-y-auto scrollbar-thin scrollbar-thumb-gray-800 text-gray-300">
                <pre>{`function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var action = data.action; // 'new_booking' | 'status_change'
    var booking = data.booking;
    
    var recipient = booking.userEmail;
    var adminEmail = "kulachet.l@bu.ac.th";
    
    if (action === "new_booking") { ... }
    else if (action === "status_change") { ... }
  }`}</pre>
              </div>
              <p className="p-2.5 bg-gray-900 text-gray-400 text-[10px] italic border-t border-gray-850">
                ℹ️ วางโค้ดนี้ใน Apps Script เพื่อส่งอีเมลจากเมลกลาง และจดตารางนัดบน Google Calendar ของคุณอัจฉริยะทันที
              </p>
            </div>
          </div>
        </div>

        {/* Card 2: Staff database uploader via CSV */}
        <div id="csv-upload-card" className="bg-white/90 backdrop-blur-md rounded-3xl border border-gray-150 shadow-md p-6">
          <div className="flex items-center space-x-3 mb-4">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl">
              <Upload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-gray-800">นำเข้าทะเบียนรายชื่ออาจารย์ (CSV)</h3>
              <p className="text-xs text-gray-500">สำหรับใช้ระบุเบอร์โทรและแผนกเพื่อ auto-fill ข้อมูลการจองทันที</p>
            </div>
          </div>

          <div className="space-y-4">
            {/* Drag and Drop Container */}
            <div
              id="csv-drag-container"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-2xl p-6 text-center transition cursor-pointer flex flex-col items-center justify-center space-y-2 ${
                isDragging
                  ? 'border-indigo-500 bg-indigo-55/30'
                  : 'border-gray-200 bg-gray-50 hover:bg-gray-100/50'
              }`}
            >
              <input
                id="csv-file-input"
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept=".csv"
                className="hidden"
              />
              <Database className="w-8 h-8 text-indigo-400" />
              <div className="text-sm font-semibold text-gray-700">ลากไฟล์ CSV มาวางที่นี่ หรือ คลิกเพื่อเลือกไฟล์</div>
              <p className="text-[10px] text-gray-400 max-w-sm">
                รองรับไฟล์ UTF-8 คอลัมน์ที่จำเป็น <b>Email, Name, Department, Phone</b> (เช่น: niran.c@bu.ac.th, นิรันดร์, คณะเทคโนโลยีสารสนเทศ, 0812345678)
              </p>
            </div>

            {csvError && (
              <div className="p-3 bg-rose-50 text-rose-800 border border-rose-100 rounded-xl text-xs font-semibold">
                ⚠️ ข้อผิดพลาด: {csvError}
              </div>
            )}

            {importProgress && (
              <div className="p-3 bg-indigo-50 text-indigo-800 border border-indigo-100 rounded-xl text-xs font-medium flex items-center space-x-2">
                <RefreshCw className="w-4 h-4 text-indigo-600 animate-spin shrink-0" />
                <span>{importProgress}</span>
              </div>
            )}

            <div className="p-3 bg-gray-50 rounded-xl text-xs text-gray-500 flex items-start space-x-2.5">
              <Info className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
              <div>
                <b>คำแนะนำ:</b> ระบบจะจัดเก็บและดึงข้อมูล profile ของเบอร์ต่อและแผนกเฉพาะตอนกรอกอีเมล @bu.ac.th เพื่อความเป็นส่วนตัวสูงสุด
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Directory list viewer of staff saved in system */}
      <div id="staff-catalog-card" className="bg-white rounded-3xl border border-gray-100 shadow-xl overflow-hidden mt-8">
        <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-gray-900 flex items-center">
              <Database className="w-5 h-5 mr-2 text-indigo-600" />
              ฐานข้อมูลรายชื่อบุคลากรเพื่อ Auto-fill ({staffList.length} รายการในคลัง)
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">ระบบจะดึงแผนกและเบอร์โทรเหล่านี้มาป้อนข้อมูลผู้ใช้ให้อัตโนมัติในตอนส่งคำขอ</p>
          </div>

          <button
            id="refresh-staff-button"
            onClick={fetchStaffList}
            className="p-2 text-gray-500 hover:text-indigo-600 rounded-xl transition cursor-pointer"
            title="รีเฟรชรายชื่อ"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {isLoadingStaff ? (
          <div className="py-12 text-center text-sm text-gray-400 animate-pulse">กำลังดึงข้อมูลสารบัญบุคลากร...</div>
        ) : staffList.length === 0 ? (
          <div className="py-12 text-center text-sm text-gray-400 italic">
            ยังไม่มีข้อมูลสารบัญผู้ใช้ในระบบ กรุณาอัปโหลดไฟล์สารบัญประเภท CSV ด้านบน
          </div>
        ) : (
          <div className="max-h-[350px] overflow-y-auto">
            <table className="w-full text-left font-sans text-xs">
              <thead>
                <tr className="bg-gray-100/50 text-gray-500 uppercase font-semibold border-b border-gray-250 sticky top-0">
                  <th className="px-6 py-3">ครู / อาจารย์ ผู้จองหลัก</th>
                  <th className="px-6 py-3">อีเมลมหาวิทยาลัย</th>
                  <th className="px-6 py-3">กลุ่มงาน / แผนกวิชา</th>
                  <th className="px-6 py-3">เบอร์ต่อภายใน</th>
                  <th className="px-6 py-3 text-center">ลบ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-150">
                {staffList.map((st) => (
                  <tr key={st.email} className="hover:bg-gray-50 transition">
                    <td className="px-6 py-2.5 font-bold text-gray-950 flex items-center">
                      <User className="w-3.5 h-3.5 mr-1.5 text-gray-400" />
                      {st.name}
                    </td>
                    <td className="px-6 py-2.5 text-gray-600 font-mono">{st.email}</td>
                    <td className="px-6 py-2.5 text-gray-600">{st.department}</td>
                    <td className="px-6 py-2.5 text-gray-650 font-medium">
                      <Smartphone className="inline w-3 h-3 mr-1 text-gray-400" />
                      {st.phone}
                    </td>
                    <td className="px-6 py-2.5 text-center">
                      <button
                        id={`delete-staff-${st.email.replace(/[@.]/g, '-')}`}
                        onClick={() => handleDeleteStaff(st.email)}
                        className="text-gray-300 hover:text-rose-500 transition cursor-pointer"
                        title="ลบรายชื่ออก"
                      >
                        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 mx-auto">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
