'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Sidebar from '@/components/Sidebar';
import { Menu, ArrowLeft, RefreshCw, Home } from 'lucide-react';

export default function RootLayoutClient({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const isApplyPage = pathname === '/apply';

  // State สำหรับควบคุมการเปิด-ปิด Sidebar บนมือถือ
  const [sidebarOpen, setSidebarOpen] = useState(false);

  return (
    <>
      {/* Sidebar เฉพาะหน้าเว็บที่ไม่ใช่หน้าสมัคร (Apply) */}
      {!isApplyPage && (
        <Sidebar 
          isOpen={sidebarOpen} 
          onClose={() => setSidebarOpen(false)} 
        />
      )}

      <main className="flex-1 overflow-y-auto flex flex-col min-w-0 bg-[#F5F2EB] text-[#450a0a]">
        {/* แถบ Header ด้านบน (เฉพาะหน้าจอขนาดเล็ก/มือถือ หรือพื้นที่ที่ไม่มี Sidebar ซ่อนอยู่) */}
        {!isApplyPage && (
          <div className="p-3 sm:p-4 bg-[#800000] border-b border-[#D4AF37]/60 flex items-center justify-between shadow-sm">
            
            {/* ฝั่งซ้าย: ปุ่มเมนูแฮมเบอร์เกอร์เปิด Sidebar และโลโก้ */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="text-[#FFD700] hover:text-white p-1.5 rounded-lg bg-[#450a0a] hover:bg-[#5c0e0e] border border-[#D4AF37]/40 transition-colors cursor-pointer"
                title="เปิดเมนู"
              >
                <Menu className="w-6 h-6" />
              </button>
              <span className="font-bold text-[#FFD700] text-sm tracking-wider">SUBLON819</span>
            </div>

            {/* ฝั่งขวา: ปุ่มควบคุม 3 ปุ่ม (ย้อนกลับ, รีเฟรช, หน้าแรก) */}
            <div className="flex items-center gap-1.5">
              {/* 1. ปุ่มลูกศรย้อนกลับหน้าเมื่อกี้ */}
              <button
                onClick={() => router.back()}
                className="w-9 h-9 bg-[#450a0a] hover:bg-[#5c0e0e] text-[#F5F2EB] hover:text-[#FFD700] border border-[#D4AF37]/40 rounded-xl flex items-center justify-center transition-colors shadow cursor-pointer"
                title="ย้อนกลับหน้าเมื่อกี้"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>

              {/* 2. ปุ่มรีเฟรชหน้าจอ (อยู่ตรงกลาง) */}
              <button
                onClick={() => window.location.reload()}
                className="w-9 h-9 bg-[#450a0a] hover:bg-[#5c0e0e] text-[#F5F2EB] hover:text-[#FFD700] border border-[#D4AF37]/40 rounded-xl flex items-center justify-center transition-colors shadow cursor-pointer"
                title="รีเฟรชหน้าจอ"
              >
                <RefreshCw className="w-4 h-4" />
              </button>

              {/* 3. ปุ่มหน้าบ้าน/แดชบอร์ด (อยู่มุมขวาสุด) */}
              <button
                onClick={() => router.push('/')}
                className="w-9 h-9 bg-[#D4AF37] hover:bg-[#FFD700] text-[#450a0a] border border-[#FFD700]/60 rounded-xl flex items-center justify-center transition-colors shadow cursor-pointer font-bold"
                title="กลับหน้าแดชบอร์ด"
              >
                <Home className="w-4 h-4" />
              </button>
            </div>

          </div>
        )}

        {children}
      </main>
    </>
  );
}
