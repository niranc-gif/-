/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { LogOut, Calendar, Database, ShieldAlert, BookOpen, Clock } from 'lucide-react';

interface HeaderProps {
  user: { email: string; displayName: string | null };
  isAdmin: boolean;
  activeTab: 'book' | 'history' | 'admin';
  setActiveTab: (tab: 'book' | 'history' | 'admin') => void;
  onSignOut: () => void;
}

export default function Header({ user, isAdmin, activeTab, setActiveTab, onSignOut }: HeaderProps) {
  // Get initials for the badge
  const initials = user.displayName
    ? user.displayName.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
    : user.email.substring(0, 2).toUpperCase();

  return (
    <header className="h-16 bg-white border-b border-slate-200 sticky top-0 z-50 shadow-sm/50">
      <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-full">
          
          {/* Logo Brand Group */}
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-md shadow-indigo-100">
              <Calendar className="w-5 h-5 text-white" />
            </div>
            <div>
              <span className="font-bold text-xl tracking-tight text-slate-800">
                BU <span className="text-indigo-600">MEETING</span>
              </span>
            </div>
          </div>

          {/* Navigation Tab Group (Desktop) */}
          <div className="hidden md:flex items-center gap-2 bg-slate-100/80 p-1 rounded-2xl border border-slate-200">
            <button
              id="nav-tab-book-desktop"
              onClick={() => setActiveTab('book')}
              className={`px-4 py-2 text-xs font-bold rounded-xl cursor-pointer flex items-center space-x-1.5 transition ${
                activeTab === 'book'
                  ? 'bg-white text-indigo-650 shadow-xs border border-slate-200/40'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Calendar className="w-4 h-4" />
              <span>ส่งคำขอจองห้อง</span>
            </button>

            <button
              id="nav-tab-history-desktop"
              onClick={() => setActiveTab('history')}
              className={`px-4 py-2 text-xs font-bold rounded-xl cursor-pointer flex items-center space-x-1.5 transition ${
                activeTab === 'history'
                  ? 'bg-white text-indigo-650 shadow-xs border border-slate-200/40'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>ตารางการใช้ห้อง</span>
            </button>

            {isAdmin && (
              <button
                id="nav-tab-admin-desktop"
                onClick={() => setActiveTab('admin')}
                className={`px-4 py-2 text-xs font-bold rounded-xl cursor-pointer flex items-center space-x-1.5 transition ${
                  activeTab === 'admin'
                    ? 'bg-white text-indigo-650 shadow-xs border border-slate-200/40'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Database className="w-4 h-4" />
                <span>แผงผู้ดูแลสถิติ</span>
              </button>
            )}
          </div>

          {/* User Signout block */}
          <div className="flex items-center gap-3">
            
            <div className="hidden lg:block text-right border-r border-slate-200 pr-4">
              <p className="text-xs font-bold text-slate-900 leading-none">
                {user.displayName || 'บุคลากรวิชาการ'}
              </p>
              <p className="text-[10px] text-slate-500 font-mono mt-1 flex items-center justify-end gap-1.5 leading-none">
                {isAdmin ? (
                  <span className="text-[9px] font-bold text-violet-600 bg-violet-50 px-1.5 py-0.5 rounded-full">
                    ADMIN
                  </span>
                ) : (
                  <span className="text-[9px] font-bold text-indigo-500 bg-indigo-50 px-1.5 py-0.5 rounded-full">
                    STAFF
                  </span>
                )}
                {user.email}
              </p>
            </div>

            <div className="w-9 h-9 rounded-full bg-indigo-50 border-2 border-indigo-100 flex items-center justify-center text-indigo-700 font-bold text-xs select-none shadow-xs">
              {initials}
            </div>

            <button
              id="sign-out-widget"
              onClick={onSignOut}
              className="p-2 border border-slate-200 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-xl cursor-pointer transition flex items-center justify-center"
              title="ออกจากระบบ"
            >
              <LogOut className="w-4.5 h-4.5" />
            </button>
          </div>

        </div>

        {/* Mobile Sub-Navigation tabs */}
        <div className="md:hidden flex items-center justify-around border-t border-slate-100 bg-white py-2.5 absolute left-0 right-0 top-16 shadow-lg z-40">
          <button
            id="nav-tab-book-mobile"
            onClick={() => setActiveTab('book')}
            className={`flex flex-col items-center cursor-pointer space-y-1 text-[10px] font-bold ${
              activeTab === 'book' ? 'text-indigo-600' : 'text-slate-400'
            }`}
          >
            <Calendar className="w-4.5 h-4.5" />
            <span>คำขอจอง</span>
          </button>

          <button
            id="nav-tab-history-mobile"
            onClick={() => setActiveTab('history')}
            className={`flex flex-col items-center cursor-pointer space-y-1 text-[10px] font-bold ${
              activeTab === 'history' ? 'text-indigo-600' : 'text-slate-400'
            }`}
          >
            <Clock className="w-4.5 h-4.5" />
            <span>ตารางเวลา</span>
          </button>

          {isAdmin && (
            <button
              id="nav-tab-admin-mobile"
              onClick={() => setActiveTab('admin')}
              className={`flex flex-col items-center cursor-pointer space-y-1 text-[10px] font-bold ${
                activeTab === 'admin' ? 'text-indigo-600' : 'text-slate-400'
              }`}
            >
              <Database className="w-4.5 h-4.5" />
              <span>แอดมิน</span>
            </button>
          )}
        </div>

      </div>
    </header>
  );
}
