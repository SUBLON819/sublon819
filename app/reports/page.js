'use client';

import { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
// ลบการ import Sidebar ออกได้ หากไม่ได้ใช้งานที่อื่นในไฟล์นี้
import { TrendingUp, DollarSign, Calendar, FileText, ArrowUpRight } from 'lucide-react';

export default function ReportsPage() {
  const [loans, setLoans] = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);

  // ดึงข้อมูลจาก Supabase
  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [loansRes, paymentsRes] = await Promise.all([
        supabase.from('loans').select('*'),
        supabase.from('payments').select('*').order('created_at', { ascending: false })
      ]);

      if (loansRes.data) setLoans(loansRes.data);
      if (paymentsRes.data) setPayments(paymentsRes.data);
    } catch (error) {
      console.error('Error fetching report data:', error);
    } finally {
      setLoading(false);
    }
  };

  // คำนวณยอดรวมทั้งหมด
  const totalCollected = payments.reduce((sum, p) => {
    const targetLoan = loans.find(l => l.id === p.loan_id);
    const extraProfit = (targetLoan && targetLoan.loan_type === 'ยอดค้างรอเคลียร์') ? Number(p.amount || 0) : 0;
    return sum + extraProfit + Number(p.interest_paid || 0) + Number(p.fine_amount || 0);
  }, 0);

  const totalPrincipalPaid = payments.reduce((sum, p) => sum + Number(p.principal_paid || 0), 0);

  return (
    // เอา <Sidebar /> ออกจากตรงนี้ เหลือแค่ <main> หรือ Layout ที่ถูกต้อง
    <main className="flex-1 p-6 md:p-8 space-y-6 overflow-y-auto bg-[#F5F2EB] text-[#450a0a]">
      <div className="flex justify-between items-center border-b border-[#D4AF37]/60 pb-4">
        <div>
          <h1 className="text-xl font-black text-[#800000] flex items-center gap-2">
            <TrendingUp className="w-6 h-6 text-[#800000]" />
            รายงานผลประกอบการประจำเดือน
          </h1>
          <p className="text-xs text-[#450a0a]/75">สรุปภาพรวมรายรับ กำไร และประวัติการทำรายการทั้งหมดของระบบ</p>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#fffdf9] border-2 border-[#D4AF37] rounded-2xl p-5 space-y-2 shadow-sm">
          <div className="text-xs text-[#800000] font-bold">กำไรสะสมและดอกเบี้ยรวม</div>
          <div className="text-2xl font-black font-mono text-[#800000]">
            ฿{totalCollected.toLocaleString()}
          </div>
          <p className="text-[10px] text-[#450a0a]/65">รวมดอกเบี้ย ค่าปรับ และยอดค้างรอเคลียร์ที่จัดเก็บแล้ว</p>
        </div>

        <div className="bg-[#fffdf9] border-2 border-[#800000]/70 rounded-2xl p-5 space-y-2 shadow-sm">
          <div className="text-xs text-[#450a0a] font-bold">ยอดรับชำระเงินต้นสะสม</div>
          <div className="text-2xl font-black font-mono text-[#450a0a]">
            ฿{totalPrincipalPaid.toLocaleString()}
          </div>
          <p className="text-[10px] text-[#450a0a]/65">ยอดเงินต้นรวมที่ลูกหนี้ผ่อนชำระคืนเข้ามา</p>
        </div>

        <div className="bg-gradient-to-br from-[#800000] to-[#450a0a] border-2 border-[#D4AF37] rounded-2xl p-5 space-y-2 shadow-sm text-[#F5F2EB]">
          <div className="text-xs text-[#FFD700] font-bold">จำนวนรายการรับชำระทั้งหมด</div>
          <div className="text-2xl font-black font-mono text-[#FFD700]">
            {payments.length} รายการ
          </div>
          <p className="text-[10px] text-[#F5F2EB]/75">ประวัติการทำรายการทั้งหมดในระบบ</p>
        </div>
      </div>

      {/* Payments History Table */}
      <div className="bg-[#fffdf9] border-2 border-[#D4AF37]/70 rounded-2xl p-5 space-y-4 shadow-sm">
        <h2 className="text-sm font-bold text-[#450a0a] flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#800000]" />
          ประวัติการรับชำระเงินล่าสุด
        </h2>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#D4AF37]/60 bg-[#800000] text-[#FFD700]">
                <th className="p-3 font-semibold rounded-tl-lg">วันที่ / เวลา</th>
                <th className="p-3 font-semibold">รหัสบิล / ลูกหนี้</th>
                <th className="p-3 font-semibold">ยอดรับชำระ</th>
                <th className="p-3 font-semibold rounded-tr-lg">หมายเหตุ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D4AF37]/30">
              {loading ? (
                <tr>
                  <td colSpan="4" className="text-center py-6 text-[#450a0a]/50">กำลังโหลดข้อมูล...</td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan="4" className="text-center py-6 text-[#450a0a]/50">ไม่พบประวัติการชำระเงินในระบบ</td>
                </tr>
              ) : (
                payments.map((p) => {
                  const targetLoan = loans.find(l => l.id === p.loan_id);
                  return (
                    <tr key={p.id} className="hover:bg-[#F5F2EB]/80 transition-colors">
                      <td className="p-3 text-[#450a0a]/75 font-mono">
                        {new Date(p.created_at).toLocaleString('th-TH')}
                      </td>
                      <td className="p-3 font-bold text-[#450a0a]">
                        {targetLoan ? `${targetLoan.bill_code} - ${targetLoan.full_name}` : 'ไม่ระบุข้อมูล'}
                      </td>
                      <td className="p-3 font-mono font-bold text-[#800000]">
                        ฿{Number(p.amount || 0).toLocaleString()}
                      </td>
                      <td className="p-3 text-[#450a0a]/80">{p.note || '-'}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
