/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Booking {
  id: string;
  title: string;
  roomId: string;
  roomName: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  userEmail: string;
  userName: string;
  userDepartment: string;
  userPhone: string;
  status: 'pending' | 'approved' | 'cancelled';
  academicYear: number; // YYYY
  month: string; // YYYY-MM
  createdAt: any; // Firestore Timestamp
  updatedAt: any; // Firestore Timestamp
}

export interface Staff {
  email: string;
  name: string;
  department: string;
  phone: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface AdminProfile {
  uid: string;
  email: string;
  name: string;
  createdAt: any;
}

export interface SystemSetting {
  appsScriptUrl: string;
  updatedAt: any;
}

export interface Room {
  id: string;
  name: string;
  capacity: number;
  equipment: string[];
  color: string;
}

export const ROOMS: Room[] = [
  {
    id: 'room-1',
    name: 'ห้องประชุมแก้ววิเชียร (ชั้น 3 อาคารอธิการบดี)',
    capacity: 20,
    equipment: ['Smart TV', 'Projector', 'Whiteboard', 'Webcam'],
    color: 'bg-indigo-50 border-indigo-200 text-indigo-700'
  },
  {
    id: 'room-2',
    name: 'ห้องสัมมนาเพชรพิกุล (ชั้น 4 อาคารเรียนรวม)',
    capacity: 50,
    equipment: ['Dual Projectors', 'Sound System', 'Dynamic Mics', 'Stage'],
    color: 'bg-violet-50 border-violet-200 text-violet-700'
  },
  {
    id: 'room-3',
    name: 'ห้องคุยงานแก้วอนันต์ (ห้องสมุดดิจิทัล ชั้น 2)',
    capacity: 8,
    equipment: ['Small Display', 'Whiteboard', 'Cozy Chairs'],
    color: 'bg-purple-50 border-purple-200 text-purple-700'
  },
  {
    id: 'room-4',
    name: 'ห้องประชุมดาวเรือง (คณะวิทยาศาสตร์และเทคโนโลยี)',
    capacity: 15,
    equipment: ['Widescreen TV', 'Conference Cam', 'HDMI Port'],
    color: 'bg-fuchsia-50 border-fuchsia-200 text-fuchsia-700'
  },
  {
    id: 'room-5',
    name: 'ห้องประชุมทานตะวัน (สำนักหอสมุด ชั้น 5)',
    capacity: 30,
    equipment: ['Large Screen', 'Hybrid Audio', 'Presenter Clicker'],
    color: 'bg-emerald-50 border-emerald-200 text-emerald-700'
  }
];

export const ADMIN_EMAIL = 'kulachet.l@bu.ac.th';
