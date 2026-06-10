/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Booking, Staff } from './types';

/**
 * Calculates academic year based on Date string.
 * Academic year starts in August (month 8) and ends in July of the following year.
 * E.g., Date: 2025-08-15 => Academic Year: 2025
 *       Date: 2026-07-20 => Academic Year: 2025
 */
export function getAcademicYear(dateStr: string): number {
  if (!dateStr) return new Date().getFullYear();
  const date = new Date(dateStr);
  if (isNaN(date.getTime())) {
    // If string parsing fails, try splitting manually
    const parts = dateStr.split('-');
    if (parts.length >= 2) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      if (month >= 8) return year;
      return year - 1;
    }
    return new Date().getFullYear();
  }
  const year = date.getFullYear();
  const month = date.getMonth(); // 0 is Jan, 7 is Aug
  if (month >= 7) {
    return year;
  } else {
    return year - 1;
  }
}

/**
 * List of months in academic order (Aug -> Jul)
 */
export const ACADEMIC_MONTHS = [
  { value: '08', label: 'สิงหาคม (Aug)', labelEn: 'August' },
  { value: '09', label: 'กันยายน (Sep)', labelEn: 'September' },
  { value: '10', label: 'ตุลาคม (Oct)', labelEn: 'October' },
  { value: '11', label: 'พฤศจิกายน (Nov)', labelEn: 'November' },
  { value: '12', label: 'ธันวาคม (Dec)', labelEn: 'December' },
  { value: '01', label: 'มกราคม (Jan)', labelEn: 'January' },
  { value: '02', label: 'กุมภาพันธ์ (Feb)', labelEn: 'February' },
  { value: '03', label: 'มีนาคม (Mar)', labelEn: 'March' },
  { value: '04', label: 'เมษายน (Apr)', labelEn: 'April' },
  { value: '05', label: 'พฤษภาคม (May)', labelEn: 'May' },
  { value: '06', label: 'มิถุนายน (Jun)', labelEn: 'June' },
  { value: '07', label: 'กรกฎาคม (Jul)', labelEn: 'July' }
];

/**
 * Formats time string to display form
 */
export function formatTime(timeStr: string): string {
  if (!timeStr) return '';
  return timeStr;
}

/**
 * Check if two time intervals overlap on the same day and room.
 */
export function isOverlapping(
  start1: string,
  end1: string,
  start2: string,
  end2: string
): boolean {
  // Convert times to minutes for easy comparison
  const s1 = timeToMinutes(start1);
  const e1 = timeToMinutes(end1);
  const s2 = timeToMinutes(start2);
  const e2 = timeToMinutes(end2);

  return s1 < e2 && s2 < e1;
}

export function timeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
}

/**
 * Check booking conflict against existing bookings
 */
export function checkBookingConflict(
  newBooking: Omit<Booking, 'id' | 'status' | 'createdAt' | 'updatedAt'>,
  existingBookings: Booking[],
  excludeBookingId?: string
): Booking | null {
  for (const b of existingBookings) {
    if (b.id === excludeBookingId) continue;
    if (b.status === 'cancelled') continue;
    if (b.roomId === newBooking.roomId && b.date === newBooking.date) {
      if (isOverlapping(newBooking.startTime, newBooking.endTime, b.startTime, b.endTime)) {
        return b;
      }
    }
  }
  return null;
}

/**
 * Triggers Google Apps Script Web App for email notifications and Calendar events.
 */
export async function triggerAppsScriptNotification(
  action: 'new_booking' | 'status_change',
  booking: Booking,
  appsScriptUrl: string
): Promise<boolean> {
  if (!appsScriptUrl || appsScriptUrl.trim() === '') {
    console.log("No Apps Script Web App URL configured. Skipping notification trigger.");
    return false;
  }

  try {
    const payload = {
      action,
      booking: {
        id: booking.id,
        title: booking.title,
        roomId: booking.roomId,
        roomName: booking.roomName,
        date: booking.date,
        startTime: booking.startTime,
        endTime: booking.endTime,
        userEmail: booking.userEmail,
        userName: booking.userName,
        userDepartment: booking.userDepartment,
        userPhone: booking.userPhone,
        status: booking.status
      }
    };

    // Apps Script web apps can be fussy with pre-flight CORS preflights.
    // If needed we can use no-cors mode, but sending JSON content often requires normal fetch.
    const response = await fetch(appsScriptUrl, {
      method: 'POST',
      mode: 'cors',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8', 
      },
      body: JSON.stringify(payload)
    });

    if (response.ok) {
      console.log("Notification trigger success:", response.status);
      return true;
    } else {
      console.warn("Notification web app returned error code:", response.status);
      return false;
    }
  } catch (error) {
    console.error("Error invoking Google Apps Script notification webhook:", error);
    return false;
  }
}

/**
 * Parse CSV format containing staff profiles
 * Example: Email, Name, Department, Phone
 */
export function parseStaffCSV(text: string): Omit<Staff, 'createdAt' | 'updatedAt'>[] {
  const result: Omit<Staff, 'createdAt' | 'updatedAt'>[] = [];
  const lines = text.split(/\r?\n/);
  if (lines.length <= 1) return [];

  // Parse header to identify indexes
  const header = lines[0].toLowerCase().split(',');
  const emailIdx = header.findIndex(h => h.includes('email') || h.includes('อีเมล'));
  const nameIdx = header.findIndex(h => h.includes('name') || h.includes('ชื่อ'));
  const deptIdx = header.findIndex(h => h.includes('dept') || h.includes('faculty') || h.includes('แผนก') || h.includes('หน่วยงาน'));
  const phoneIdx = header.findIndex(h => h.includes('phone') || h.includes('tel') || h.includes('เบอร์') || h.includes('โทร'));

  // Default fallback index mapping if header not parsed accurately
  const eIdx = emailIdx !== -1 ? emailIdx : 0;
  const nIdx = nameIdx !== -1 ? nameIdx : 1;
  const dIdx = deptIdx !== -1 ? deptIdx : 2;
  const pIdx = phoneIdx !== -1 ? phoneIdx : 3;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Simple split helper handling potential quoted field commas
    const cells: string[] = [];
    let insideQuotes = false;
    let currentCell = '';
    for (let charIdx = 0; charIdx < line.length; charIdx++) {
      const char = line[charIdx];
      if (char === '"') {
        insideQuotes = !insideQuotes;
      } else if (char === ',' && !insideQuotes) {
        cells.push(currentCell.trim());
        currentCell = '';
      } else {
        currentCell += char;
      }
    }
    cells.push(currentCell.trim());

    if (cells.length < 2) continue; // Must have at least email and name

    const email = cells[eIdx] || '';
    const name = cells[nIdx] || '';
    const department = cells[dIdx] || 'ไม่ระบุหน่วยงาน';
    const phone = cells[pIdx] || '-';

    if (email && email.includes('@')) {
      result.push({
        email: email.toLowerCase(),
        name,
        department,
        phone
      });
    }
  }

  return result;
}
