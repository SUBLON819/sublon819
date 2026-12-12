'use client';

import { useState, useRef } from 'react';
import { User, Edit3, Trash2, ExternalLink, FileText, Clock, Download, Share2, Printer, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import html2canvas from 'html2canvas';

// 📌 ฟังก์ชันดึงวันที่ปัจจุบัน (YYYY-MM-DD) ตามเวลาประเทศไทย
function getThaiTodayString() {
  const options = { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' };
  const formatter = new Intl.DateTimeFormat('en-CA', options);
  return formatter.format(new Date());
}

// 📌 ฟังก์ชันแปลง Date เป็น YYYY-MM-DD ตามเวลาไทย
function formatThaiDate(dateInput) {
  if (!dateInput) return '';
  const dateObj = new Date(dateInput);
  const options = { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' };
  return new Intl.DateTimeFormat('en-CA', options).format(dateObj);
}

// 📌 ฟังก์ชันคำนวณดอกเบี้ยสะสม + รวมค่าปรับเรียลไทม์ (รองรับเงื่อนไขเริ่มนับดอกเบี้ยวันพรุ่งนี้)
function calculateAccruedInterest(loan) {
  if (!loan || loan.status !== 'อนุมัติแล้ว') return 0;
  
  const currentFine = Number(loan.fine_amount || 0);

  if (loan.loan_type === 'จบต้นดอก') {
    return Number(loan.total_interest || 0) + currentFine;
  }

  if (loan.loan_type !== 'ดอกลอย' && (!loan.loan_type || !loan.loan_type.includes('รอเคลียร์'))) {
    return currentFine;
  }
  
  const oldRemainingInterest = Number(loan.remaining_interest || 0);
  const startDateStr = loan.interest_start_date || loan.loan_date || loan.created_at;
  if (!startDateStr) return oldRemainingInterest + currentFine;

  const cleanStartDate = startDateStr.split('T')[0];
  const [startYear, startMonth, startDay] = cleanStartDate.split('-').map(Number);
  const startDate = new Date(startYear, startMonth - 1, startDay);

  const thaiTodayStr = getThaiTodayString();
  const [todayYear, todayMonth, todayDay] = thaiTodayStr.split('-').map(Number);
  const today = new Date(todayYear, todayMonth - 1, todayDay);
  
  const diffTime = today - startDate;
  let diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));

  // 🔍 ตรวจสอบว่าบิลนี้ตั้งค่าเริ่มนับวันพรุ่งนี้ (calc_next_day) หรือไม่
  const isCalcNextDay = loan.calc_next_day === true || loan.calc_next_day === 'true';

  if (!isCalcNextDay) {
    // ถ้าไม่ได้ติ๊ก ให้บวก 1 วันตามปกติเพื่อให้คิดดอกเบี้ยตั้งแต่วันทำรายการ
    diffDays += 1;
  } else {
    // ถ้าติ๊กเริ่มนับวันพรุ่งนี้ วันแรก (diffDays === 0) จะไม่บวกเพิ่ม ดอกเบี้ยจะเป็น 0
    diffDays = Math.max(0, diffDays);
  }
  
  const days = Math.max(0, diffDays);
  const origPrin = Number(loan.principal_amount || 0);
  const currentPrin = Number(loan.remaining_principal ?? origPrin);
  let dailyRate = Number(loan.daily_interest || 0);

  if (origPrin > 0 && loan.loan_type === 'ดอกลอย') {
    const originalDailyInt = Number(loan.daily_interest || 0);
    dailyRate = (originalDailyInt * currentPrin) / origPrin;
  }

  const newlyAccrued = days * dailyRate;

  return newlyAccrued + oldRemainingInterest + currentFine;
}

export default function CustomerDetail({
  selectedCustomerName,
  customerLoans = [],
  customerPayments = [],
  customerInfo = {},
  onClose,
  onOpenEditModal,
  onDeleteLoan,
  onOpenPaymentModal,
  adminBankList = []
}) {
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);
  const [noticeLoans, setNoticeLoans] = useState([]); // บิลที่เลือกสำหรับออกใบแจ้งยอด
  const [customNoticeAmount, setCustomNoticeAmount] = useState('');
  const [noticeForm, setNoticeForm] = useState({
    bank_name: '',
    account_number: '',
    account_name: '',
    qr_code_image: ''
  });
  const hiddenCaptureRef = useRef(null);

  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [latestPaymentRecord, setLatestPaymentRecord] = useState(null);
  const receiptCaptureRef = useRef(null);

  // 📌 State สำหรับเปิด-ปิดดูประวัติบิลที่ปิดยอดแล้ว
  const [showClosedLoans, setShowClosedLoans] = useState(false);

  // 🔍 แยกประเภทบิล: Active (ยังไม่จบ) vs Closed (ชำระครบแล้ว)
  const activeLoans = customerLoans.filter(l => {
    const remPrin = Number(l.remaining_principal ?? l.principal_amount ?? 0);
    const isPaidStatus = l.status === 'ชำระแล้ว';
    return !isPaidStatus && remPrin > 0;
  });

  // 📌 State เก็บ ID บิลที่ถูกเลือกติ๊กในหน้าประวัติลูกค้า (เริ่มต้นเลือกทุกบิล Active)
  const [selectedLoanIds, setSelectedLoanIds] = useState(() => activeLoans.map(l => l.id));

  const closedLoans = customerLoans.filter(l => {
    const remPrin = Number(l.remaining_principal ?? l.principal_amount ?? 0);
    const isPaidStatus = l.status === 'ชำระแล้ว';
    return isPaidStatus || remPrin === 0;
  });

  const totalCustomerRemaining = activeLoans
    .reduce((sum, l) => sum + Number((l.remaining_principal ?? l.principal_amount) || 0), 0);
  
  const totalCustomerAccruedInterest = customerLoans.reduce((sum, l) => sum + calculateAccruedInterest(l), 0);
  
  const totalCustomerPaid = customerPayments.reduce((sum, p) => sum + Number(p.payment_amount ?? p.amount ?? 0), 0);

  // ฟังก์ชันสลับการเลือกบิล
  const toggleSelectLoan = (loanId) => {
    if (selectedLoanIds.includes(loanId)) {
      setSelectedLoanIds(selectedLoanIds.filter(id => id !== loanId));
    } else {
      setSelectedLoanIds([...selectedLoanIds, loanId]);
    }
  };

  // เลือกทั้งหมด / ยกเลิกเลือกทั้งหมดเฉพาะบิล Active
  const handleSelectAllActive = () => {
    const activeIds = activeLoans.map(l => l.id);
    if (selectedLoanIds.length === activeIds.length) {
      setSelectedLoanIds([]);
    } else {
      setSelectedLoanIds(activeIds);
    }
  };

  // คำนวณยอดรวมเฉพาะบิลที่ถูกติ๊กเลือก (เงินต้นคงเหลือ + ดอกเบี้ยสะสมเรียลไทม์)
  const calculateSelectedTotalAmount = () => {
    return activeLoans
      .filter(l => selectedLoanIds.includes(l.id))
      .reduce((sum, loan) => {
        const prin = Number(loan.remaining_principal ?? loan.principal_amount ?? 0);
        const accrued = calculateAccruedInterest(loan);
        return sum + prin + accrued;
      }, 0);
  };

  const handleDownloadNoticeImage = async () => {
    if (!hiddenCaptureRef.current) return;
    try {
      const canvas = await html2canvas(hiddenCaptureRef.current, { scale: 2, useCORS: true, backgroundColor: '#F5F2EB' });
      const image = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = image;
      a.download = `Notice-${selectedCustomerName}.png`;
      a.click();
    } catch (err) {
      console.error('Error generating image:', err);
      alert('เกิดข้อผิดพลาดในการสร้างรูปภาพ');
    }
  };

  const handleShareNoticeImage = async () => {
    if (!hiddenCaptureRef.current) return;
    try {
      const canvas = await html2canvas(hiddenCaptureRef.current, { scale: 2, useCORS: true, backgroundColor: '#F5F2EB' });
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        const file = new File([blob], `Notice-${selectedCustomerName}.png`, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'บิลแจ้งยอดชำระ',
            text: `แจ้งยอดชำระของคุณ ${selectedCustomerName}`,
          });
        } else {
          alert('เบราว์เซอร์นี้ไม่รองรับการแชร์ไฟล์โดยตรง กรุณาใช้ปุ่มดาวน์โหลดรูปภาพแทนครับ');
        }
      });
    } catch (err) {
      console.error('Error sharing image:', err);
    }
  };

  const handleDownloadReceiptImage = async () => {
    if (!receiptCaptureRef.current) return;
    try {
      const canvas = await html2canvas(receiptCaptureRef.current, { scale: 2, useCORS: true, backgroundColor: '#F5F2EB' });
      const image = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = image;
      a.download = `Receipt-${latestPaymentRecord?.bill_code || 'Customer'}.png`;
      a.click();
    } catch (err) {
      console.error('Error generating receipt image:', err);
      alert('เกิดข้อผิดพลาดในการสร้างใบเสร็จ');
    }
  };

  const handleShareReceiptImage = async () => {
    if (!receiptCaptureRef.current) return;
    try {
      const canvas = await html2canvas(receiptCaptureRef.current, { scale: 2, useCORS: true, backgroundColor: '#F5F2EB' });
      canvas.toBlob(async (blob) => {
        if (!blob) return;
        const file = new File([blob], `Receipt-${latestPaymentRecord?.bill_code || 'Customer'}.png`, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'ใบเสร็จรับเงิน',
            text: `ใบเสร็จรับเงินของคุณ ${selectedCustomerName}`,
          });
        } else {
          alert('เบราว์เซอร์นี้ไม่รองรับการแชร์ไฟล์โดยตรง กรุณาใช้ปุ่มดาวน์โหลดรูปภาพแทนครับ');
        }
      });
    } catch (err) {
      console.error('Error sharing receipt image:', err);
    }
  };

  return (
    <div className="fixed inset-0 bg-[#F5F2EB] z-50 flex flex-col overflow-hidden animate-in fade-in duration-200 text-[#450a0a] touch-pan-y" style={{ touchAction: 'manipulation' }}>
      
      {/* Header ของ Modal ประวัติลูกค้า */}
      <div className="bg-gradient-to-r from-[#450a0a] via-[#800000] to-[#5c0e0e] text-[#F5F2EB] px-4 sm:px-8 py-4 flex justify-between items-start sm:items-center gap-2.5 shadow-md shrink-0 relative border-b border-[#D4AF37]/60">
        <div className="flex items-center gap-2.5 min-w-0 flex-1 pr-16 sm:pr-0">
          <div className="w-10 h-10 bg-[#D4AF37]/20 border border-[#D4AF37] rounded-xl flex items-center justify-center shrink-0">
            <User className="w-6 h-6 text-[#FFD700]" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm sm:text-lg font-black flex flex-wrap items-center gap-2 text-[#FFD700]">
              <span className="truncate">{selectedCustomerName}</span>
              <button
                type="button"
                onClick={() => {
                  const targetLoan = customerLoans[0];
                  if (onOpenEditModal) onOpenEditModal(targetLoan);
                }}
                className="px-3 py-1 bg-[#D4AF37] hover:bg-[#FFD700] text-[#450a0a] font-bold rounded-lg text-xs flex items-center gap-1 shadow-md cursor-pointer transition-colors shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>แก้ไขข้อมูล</span>
              </button>
            </h2>
            <p className="text-xs text-[#F5F2EB]/80">ระบบแสดงข้อมูลสัญญาและประวัติการชำระเงินแบบเต็มหน้าจอ</p>
          </div>
        </div>

        <button 
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 sm:static px-4 py-2 bg-[#2b0505]/80 hover:bg-[#2b0505] text-[#FFD700] font-bold rounded-xl text-xs sm:text-sm flex flex-col items-center justify-center leading-tight shadow-lg transition-all cursor-pointer shrink-0 border border-[#D4AF37]/60"
        >
          <span className="text-sm sm:text-base font-black">✕ ปิด</span>
          <span className="text-[10px] text-[#F5F2EB]/80">หน้าจอ</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-4 max-w-4xl mx-auto w-full box-border text-sm">
        
        {/* ข้อมูลติดต่อ + ปุ่มพิมพ์ใบเสร็จ และ ออกบิลแจ้งยอด */}
        <div className="bg-[#fffdf9] p-4 sm:p-5 rounded-2xl border-2 border-[#D4AF37]/70 space-y-3 shadow-sm relative">
          {activeLoans.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 justify-end sm:absolute sm:right-4 sm:top-4">
              <button
                type="button"
                onClick={() => {
                  if (customerPayments.length === 0) {
                    alert('ยังไม่มีประวัติการชำระเงินสำหรับออกใบเสร็จ');
                    return;
                  }
                  setLatestPaymentRecord(customerPayments[0]);
                  setReceiptModalOpen(true);
                }}
                className="px-3 py-2 bg-[#450a0a] hover:bg-[#800000] text-[#FFD700] border border-[#D4AF37] font-bold rounded-lg text-xs shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>พิมพ์ใบเสร็จ</span>
              </button>

              <button
                type="button"
                disabled={selectedLoanIds.length === 0}
                onClick={() => {
                  const chosenLoans = activeLoans.filter(l => selectedLoanIds.includes(l.id));
                  if (chosenLoans.length === 0) {
                    alert('กรุณาเลือกบิลที่ต้องการแจ้งยอดอย่างน้อย 1 บิลครับ');
                    return;
                  }
                  setNoticeLoans(chosenLoans);
                  const totalAmt = calculateSelectedTotalAmount();
                  setCustomNoticeAmount(totalAmt);
                  
                  if (adminBankList.length > 0) {
                    setNoticeForm(adminBankList[0]);
                  } else {
                    setNoticeForm({
                      bank_name: '',
                      account_number: '',
                      account_name: '',
                      qr_code_image: ''
                    });
                  }

                  setNoticeModalOpen(true);
                }}
                className={`px-3 py-2 font-bold rounded-lg text-xs shadow-sm transition-colors flex items-center gap-1.5 ${
                  selectedLoanIds.length > 0 
                    ? 'bg-[#800000] hover:bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] cursor-pointer' 
                    : 'bg-[#F5F2EB] text-[#450a0a]/40 border border-[#D4AF37]/30 cursor-not-allowed'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>แจ้งยอดบิลที่เลือก ({selectedLoanIds.length})</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pr-0 sm:pr-[320px]">
            <div>
              <span className="text-[#450a0a]/65 block text-xs">เบอร์โทรศัพท์:</span> 
              <span className="font-mono font-bold text-[#450a0a] text-base">{customerInfo.phone || 'ไม่มีข้อมูล'}</span>
            </div>
            <div>
              <span className="text-[#450a0a]/65 block text-xs">บัญชีธนาคาร:</span> 
              <div className="font-mono font-bold text-[#450a0a] text-base">
                <div>{customerInfo.bank_name || '-'}</div>
                <div>{customerInfo.account_number ? `(${customerInfo.account_number})` : ''}</div>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1 border-t border-[#D4AF37]/40 pr-0 sm:pr-[320px]">
            <span className="text-[#450a0a]/65 text-xs">Facebook:</span> 
            {customerInfo.facebook_link ? (
              <a 
                href={customerInfo.facebook_link.startsWith('http') ? customerInfo.facebook_link : `https://${customerInfo.facebook_link}`} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="px-4 py-2 bg-[#800000] hover:bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] font-bold rounded-xl text-xs sm:text-sm inline-flex items-center gap-1.5 shadow-md transition-all cursor-pointer"
              >
                <span>🔗 ไปที่ Facebook ลูกค้า</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            ) : (
              <span className="text-[#450a0a]/45">ไม่มีข้อมูล</span>
            )}
          </div>
        </div>

        {/* ยอดสรุปตัวเลข 3 ช่อง */}
        <div className="grid grid-cols-3 gap-3 sm:gap-6 my-6 w-full">
          <div className="relative flex flex-col items-center justify-center py-4 px-2 sm:py-6 sm:px-4 rounded-2xl bg-[#fffdf9] border-2 border-[#800000] text-[#450a0a] shadow-md overflow-hidden">
            <span className="text-xs sm:text-sm font-extrabold text-[#800000] text-center leading-tight">ดอกเบี้ยสะสม (+ค่าปรับ)</span>
            <span className="text-base sm:text-lg font-mono font-black text-[#450a0a] text-center mt-2 truncate w-full">฿{totalCustomerAccruedInterest.toLocaleString()}</span>
          </div>

          <div className="relative flex flex-col items-center justify-center py-4 px-2 sm:py-6 sm:px-4 rounded-2xl bg-[#fffdf9] border-2 border-[#D4AF37] text-[#450a0a] shadow-md overflow-hidden">
            <span className="text-xs sm:text-sm font-extrabold text-[#800000] text-center leading-tight">ยอดหนี้คงเหลือ</span>
            <span className="text-base sm:text-lg font-mono font-black text-[#800000] text-center mt-2 truncate w-full">฿{totalCustomerRemaining.toLocaleString()}</span>
          </div>

          <div className="relative flex flex-col items-center justify-center py-4 px-2 sm:py-6 sm:px-4 rounded-2xl bg-gradient-to-br from-[#800000] to-[#450a0a] border-2 border-[#D4AF37] text-[#F5F2EB] shadow-md overflow-hidden">
            <span className="text-xs sm:text-sm font-extrabold text-[#FFD700] text-center leading-tight">ยอดชำระแล้ว</span>
            <span className="text-base sm:text-lg font-mono font-black text-[#FFD700] text-center mt-2 truncate w-full">฿{totalCustomerPaid.toLocaleString()}</span>
          </div>
        </div>

        {/* ================= 📌 โซนที่ 1: รายการสัญญาที่ยังเปิดใช้งาน (Active Loans) พร้อม Checkbox เลือกบิล ================= */}
        <div className="space-y-3 bg-[#fffdf9] p-4 sm:p-5 rounded-2xl border-2 border-[#D4AF37]/70 shadow-sm">
          <div className="flex justify-between items-center border-b border-[#D4AF37]/40 pb-2">
            <h4 className="font-bold text-[#450a0a] text-sm sm:text-base flex items-center gap-2">
              <span>📝 สัญญาที่ต้องติดตามเก็บเงิน ({activeLoans.length} บิล)</span>
            </h4>
            {activeLoans.length > 0 && (
              <button
                type="button"
                onClick={handleSelectAllActive}
                className="text-xs text-[#800000] font-bold underline hover:text-[#450a0a] cursor-pointer"
              >
                {selectedLoanIds.length === activeLoans.length ? 'ยกเลิกเลือกทั้งหมด' : 'เลือกทั้งหมด'}
              </button>
            )}
          </div>
          
          {activeLoans.length === 0 ? (
            <div className="text-[#450a0a] bg-[#F5F2EB] border border-[#D4AF37] rounded-xl p-4 text-center text-xs sm:text-sm font-bold">
              🎉 ลูกค้ารายนี้ไม่มีบิลค้างชำระ (ปิดยอดครบทุกสัญญาแล้ว)
            </div>
          ) : (
            <div className="space-y-3">
              {activeLoans.map((loan) => {
                const isChecked = selectedLoanIds.includes(loan.id);
                const accrued = calculateAccruedInterest(loan);
                const currentRemaining = Number(loan.remaining_principal ?? loan.principal_amount ?? 0);
                const hasFine = Number(loan.fine_amount || 0) > 0;
                const loanPayments = customerPayments.filter(p => String(p.loan_id) === String(loan.id));
                const latestPayment = loanPayments.length > 0 ? loanPayments[0] : null;

                return (
                  <div 
                    key={loan.id} 
                    onClick={() => toggleSelectLoan(loan.id)}
                    className={`border rounded-xl sm:rounded-2xl p-3.5 sm:p-5 space-y-3 transition-all cursor-pointer ${
                      isChecked 
                        ? 'bg-[#F5F2EB]/80 border-[#800000] shadow-sm' 
                        : 'bg-[#fffdf9] border-[#D4AF37]/50 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Checkbox เลือกบิล */}
                      <div className="pt-1">
                        <input 
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}} // จัดการผ่าน div ด้านนอก
                          className="w-4 h-4 text-[#800000] rounded border-[#D4AF37] cursor-pointer accent-[#800000]"
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-sm sm:text-base font-bold text-[#800000]">บิล: {loan.bill_code}</span>
                              <span className="text-sm sm:text-base font-bold text-[#450a0a]">{loan.full_name || selectedCustomerName}</span>
                            </div>
                            
                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#450a0a]/80 mt-1">
                              <span className="shrink-0">ประเภท: {loan.loan_type}</span> 
                              <span className="text-[#D4AF37] hidden sm:inline">|</span> 
                              <span className="shrink-0">รอบจ่าย: <strong className="text-[#800000]">{loan.payment_schedule || 'จ่ายทุกวัน'}</strong></span> 
                              <span className="text-[#D4AF37] hidden sm:inline">|</span> 
                              <span className="flex items-center gap-1 text-[#450a0a] font-mono font-bold shrink-0">
                                <Clock className="w-3.5 h-3.5 text-[#800000]" />
                                สร้าง: {loan.loan_date || (loan.created_at ? formatThaiDate(loan.created_at) : '-')}
                              </span>
                              <span className="text-[#D4AF37] hidden sm:inline">|</span>
                              <span className="shrink-0">ครบกำหนด: <span className="text-[#800000] font-mono font-bold">{loan.cycle_date || '-'}</span></span>

                              {latestPayment && (
                                <>
                                  <span className="text-[#D4AF37] hidden sm:inline">|</span>
                                  <span className="inline-flex items-center gap-1 bg-[#fffdf9] border border-[#D4AF37] text-[#450a0a] px-2 py-0.5 rounded font-mono font-bold text-xs shrink-0">
                                    🟢 ตัดล่าสุด: {formatThaiDate(latestPayment.created_at)} (฿{Number(latestPayment.payment_amount || latestPayment.amount || 0).toLocaleString()})
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                          
                          <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
                            {hasFine && (
                              <span className="bg-[#800000] border border-[#D4AF37] text-[#FFD700] px-3 py-1 rounded-full font-mono font-bold text-xs shadow-sm animate-pulse">
                                🚨 ค่าปรับ: ฿{Number(loan.fine_amount || 0).toLocaleString()}
                              </span>
                            )}
                            <span className="px-2.5 py-1 rounded text-xs font-bold shrink-0 bg-[#F5F2EB] text-[#800000] border border-[#800000]">
                              {loan.status || 'อนุมัติแล้ว'}
                            </span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-sm bg-[#fffdf9] p-3 sm:p-4 rounded-xl border border-[#D4AF37]/60 mt-3">
                          <div>
                            <span className="text-[#450a0a]/60 block text-xs">เงินต้น / ยอดขอกู้:</span>
                            <span className="font-mono font-bold text-[#450a0a] text-base">฿{Number(loan.principal_amount || 0).toLocaleString()}</span>
                          </div>
                          <div>
                            <span className="text-[#450a0a]/60 block text-xs">คงเหลือ:</span>
                            <span className="font-mono font-bold text-[#800000] text-base">฿{currentRemaining.toLocaleString()}</span>
                          </div>
                          <div>
                            <span className="text-[#450a0a]/60 block text-xs">ดอกเบี้ย/วัน:</span>
                            <span className="font-mono font-bold text-[#450a0a] text-base">฿{Number(loan.daily_interest || 0).toLocaleString()}</span>
                          </div>
                          <div>
                            <span className="text-[#450a0a]/60 block text-xs">ดอกสะสมเรียลไทม์:</span>
                            <span className="font-mono font-bold text-[#800000] text-base">฿{accrued.toLocaleString()}</span>
                          </div>
                        </div>

                        <div className="flex gap-2.5 pt-2 flex-wrap sm:flex-nowrap justify-between items-center" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => onDeleteLoan(loan.id, loan.bill_code)}
                            className="px-3.5 py-2 bg-[#F5F2EB] hover:bg-[#800000] text-[#800000] hover:text-[#FFD700] border border-[#800000]/40 font-bold rounded-xl text-xs sm:text-sm transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
                            title="ลบรายการบิลนี้"
                          >
                            <Trash2 className="w-4 h-4" />
                            <span>ลบบิลนี้</span>
                          </button>

                          <div className="flex gap-2 flex-1 sm:justify-end flex-wrap">
                            <button
                              type="button"
                              onClick={() => onOpenPaymentModal(loan)}
                              className="flex-1 sm:flex-initial px-5 py-2.5 bg-[#800000] hover:bg-[#450a0a] text-[#FFD700] border border-[#D4AF37]/60 font-bold rounded-xl text-xs sm:text-sm shadow-md transition-colors cursor-pointer"
                            >
                              บันทึกรับชำระ
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ================= 📌 โซนที่ 2: สัญญาที่ปิดยอด/ชำระครบแล้ว (Closed / Completed Loans) ================= */}
        {closedLoans.length > 0 && (
          <div className="bg-[#fffdf9] border-2 border-[#D4AF37]/60 rounded-2xl p-4 sm:p-5 shadow-sm space-y-3">
            <div 
              onClick={() => setShowClosedLoans(!showClosedLoans)}
              className="flex justify-between items-center cursor-pointer select-none"
            >
              <h4 className="font-bold text-[#450a0a] text-sm sm:text-base flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[#800000]" />
                <span>ประวัติสัญญาที่ปิดยอดแล้ว ({closedLoans.length} บิล)</span>
              </h4>
              <button type="button" className="text-xs text-[#450a0a] font-bold flex items-center gap-1 bg-[#D4AF37] hover:bg-[#FFD700] px-3 py-1.5 rounded-xl transition-colors">
                {showClosedLoans ? (
                  <>ซ่อนรายละเอียด <ChevronUp className="w-4 h-4" /></>
                ) : (
                  <>แสดงรายการ <ChevronDown className="w-4 h-4" /></>
                )}
              </button>
            </div>

            {showClosedLoans && (
              <div className="space-y-3 pt-2 border-t border-[#D4AF37]/40 animate-in fade-in duration-150">
                {closedLoans.map((loan) => (
                  <div key={loan.id} className="bg-[#F5F2EB] border border-[#D4AF37]/70 rounded-xl p-3.5 space-y-2 shadow-sm">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#FFD700] bg-[#800000] px-2 py-0.5 rounded text-xs">บิล: {loan.bill_code}</span>
                        <span className="font-bold text-[#450a0a] text-xs sm:text-sm">{loan.loan_type}</span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> ปิดยอดแล้ว
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs bg-[#fffdf9] p-2.5 rounded-lg border border-[#D4AF37]/40 font-mono">
                      <div>
                        <span className="text-[#450a0a]/60 block text-[10px]">เงินต้นเดิม:</span>
                        <span className="font-bold text-[#450a0a]">฿{Number(loan.principal_amount || 0).toLocaleString()}</span>
                      </div>
                      <div>
                        <span className="text-[#450a0a]/60 block text-[10px]">ยอดค้างปัจจุบัน:</span>
                        <span className="font-bold text-[#800000]">฿0</span>
                      </div>
                      <div>
                        <span className="text-[#450a0a]/60 block text-[10px]">วันที่สร้าง:</span>
                        <span className="font-bold text-[#450a0a]/80">{loan.loan_date || '-'}</span>
                      </div>
                    </div>

                    <div className="flex justify-between items-center pt-1">
                      <button
                        type="button"
                        onClick={() => onDeleteLoan(loan.id, loan.bill_code)}
                        className="text-xs text-[#800000] hover:text-[#450a0a] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> ลบบิลนี้ออกจากประวัติ
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ประวัติการชำระเงินย้อนหลัง */}
        <div className="space-y-3 bg-[#fffdf9] p-4 sm:p-5 rounded-2xl border-2 border-[#D4AF37]/70 shadow-sm">
          <h4 className="font-bold text-[#450a0a] border-b border-[#D4AF37]/40 pb-2 text-sm sm:text-base">ประวัติการชำระเงินย้อนหลัง ({customerPayments.length} รายการ)</h4>
          {customerPayments.length === 0 ? (
            <div className="text-[#450a0a]/50 text-center py-6 text-xs sm:text-sm">ยังไม่มีประวัติการชำระเงิน</div>
          ) : (
            <div className="space-y-2">
              {customerPayments.map((p) => (
                <div key={p.id} className="bg-[#F5F2EB]/60 p-3 rounded-xl border border-[#D4AF37]/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-1.5 text-xs sm:text-sm">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold bg-[#800000] text-[#FFD700] px-2.5 py-0.5 rounded text-xs border border-[#D4AF37]">
                      บิล: {p.bill_code || '-'}
                    </span>

                    <span className="font-mono font-bold text-[#800000] text-sm sm:text-base">฿{Number(p.payment_amount ?? p.amount ?? 0).toLocaleString()}</span>
                    <span className="text-[#450a0a] bg-[#fffdf9] border border-[#D4AF37]/50 px-2 py-0.5 rounded text-xs">หมายเหตุ: {p.note || 'รับชำระปกติ'}</span>
                    {Number(p.fine_amount || 0) > 0 && <span className="text-[#800000] font-bold">(ค่าปรับ +{p.fine_amount})</span>}
                    {Number(p.discount_amount || 0) > 0 && <span className="text-[#450a0a] font-bold">(ส่วนลด -{p.discount_amount})</span>}
                  </div>
                  <div className="text-xs text-[#450a0a]/70 font-mono">
                    {new Date(p.created_at).toLocaleString('th-TH')}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

      </div>

      {/* ================= 📌 Notice Bill Modal (รวมบิลที่เลือก) ================= */}
      {noticeModalOpen && noticeLoans.length > 0 && (
        <div className="fixed inset-0 bg-[#2b0505]/70 backdrop-blur-sm z-50 flex items-center justify-center p-3">
          <div className="bg-[#fffdf9] border-2 border-[#D4AF37] rounded-2xl sm:rounded-3xl w-[92%] max-w-sm p-4 sm:p-5 shadow-2xl space-y-3.5 animate-in fade-in zoom-in duration-150 max-h-[85vh] overflow-y-auto text-sm text-[#450a0a]">
            <div className="flex justify-between items-center border-b border-[#D4AF37]/50 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-[#F5F2EB] border border-[#D4AF37] flex items-center justify-center text-[#800000] font-bold text-sm">📄</span>
                <h3 className="font-black text-[#450a0a] text-sm sm:text-base">
                  ออกบิลแจ้งยอดรวม ({noticeLoans.length} บิล)
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setNoticeModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F5F2EB] hover:bg-[#D4AF37]/30 text-[#450a0a] flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-[#F5F2EB] border border-[#D4AF37]/70 rounded-2xl p-3.5 space-y-2 font-medium text-[#450a0a] text-xs sm:text-sm">
              <div>ชื่อลูกค้า: <span className="font-bold text-[#450a0a]">{selectedCustomerName}</span></div>
              <div className="text-[11px] text-[#800000]">
                รายการบิล: {noticeLoans.map(l => l.bill_code).join(', ')}
              </div>
              <div className="flex justify-between items-center border-t border-[#D4AF37]/50 pt-2 mt-1">
                <span className="font-bold text-[#450a0a]">ยอดชำระสุทธิรวม:</span>
                <input 
                  type="number"
                  value={customNoticeAmount}
                  onChange={(e) => setCustomNoticeAmount(e.target.value)}
                  style={{ fontSize: '16px' }}
                  className="w-36 text-right font-mono font-black text-[#800000] bg-white border border-[#D4AF37] rounded-xl p-2.5 outline-none text-base"
                />
              </div>
            </div>

            <div className="space-y-2.5 bg-[#F5F2EB]/60 border border-[#D4AF37]/60 rounded-2xl p-3.5">
              <div className="text-xs font-bold text-[#450a0a] flex justify-between items-center">
                <span>ข้อมูลบัญชีโอนชำระ / สแกนจ่าย</span>
                <span className="text-[10px] text-[#800000] font-semibold">คลิกปุ่มด่วนด้านล่างเพื่อเติมข้อมูล</span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setNoticeForm({
                    ...noticeForm,
                    bank_name: 'ธนาคารกรุงศรีอยุธยา (Krungsri)',
                    account_number: '8039319819',
                    account_name: 'หนึ่งฤดี นาน้อย'
                  })}
                  className="px-2.5 py-1.5 bg-[#fffdf9] hover:bg-[#D4AF37]/25 border border-[#D4AF37] text-[#450a0a] rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span>🟡</span> กรุงศรี (8039)
                </button>
                
                <button
                  type="button"
                  onClick={() => setNoticeForm({
                    ...noticeForm,
                    bank_name: 'ธนาคารออมสิน (GSB)',
                    account_number: '020409437819',
                    account_name: 'หนึ่งฤดี นาน้อย'
                  })}
                  className="px-2.5 py-1.5 bg-[#fffdf9] hover:bg-[#D4AF37]/25 border border-[#D4AF37] text-[#450a0a] rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span>🩷</span> ออมสิน (4378)
                </button>

                <button
                  type="button"
                  onClick={() => setNoticeForm({
                    ...noticeForm,
                    bank_name: 'วอเลต',
                    account_number: '0929237819',
                    account_name: 'หนึ่งฤดี นาน้อย'
                  })}
                  className="px-2.5 py-1.5 bg-[#fffdf9] hover:bg-[#D4AF37]/25 border border-[#D4AF37] text-[#450a0a] rounded-lg text-[11px] font-bold transition-colors cursor-pointer flex items-center gap-1"
                >
                  <span>🟠</span> วอเลต (7819)
                </button>
              </div>
              
              <div className="space-y-2.5 pt-1">
                <div>
                  <label className="text-xs text-[#450a0a]/80 font-semibold">ธนาคาร:</label>
                  <select
                    value={noticeForm.bank_name}
                    onChange={(e) => setNoticeForm({...noticeForm, bank_name: e.target.value})}
                    style={{ fontSize: '16px' }}
                    className="w-full border border-[#D4AF37] rounded-xl p-2.5 font-bold bg-white outline-none text-[#450a0a] text-base"
                  >
                    <option value="">-- เลือกธนาคาร --</option>
                    <option value="ธนาคารทหารไทยธนชาติ (TTB)">ธนาคารทหารไทยธนชาติ (TTB)</option>
                    <option value="ธนาคารกสิกรไทย (KBANK)">ธนาคารกสิกรไทย (KBANK)</option>
                    <option value="ธนาคารไทยพาณิชย์ (SCB)">ธนาคารไทยพาณิชย์ (SCB)</option>
                    <option value="ธนาคารกรุงไทย (KTB)">ธนาคารกรุงไทย (KTB)</option>
                    <option value="ธนาคารกรุงศรีอยุธยา (Krungsri)">ธนาคารกรุงศรีอยุธยา (Krungsri)</option>
                    <option value="ธนาคารเกียรตินาคินภัทร (KKP)">ธนาคารเกียรตินาคินภัทร (KKP)</option>
                    <option value="ธนาคารออมสิน (GSB)">ธนาคารออมสิน (GSB)</option>
                    <option value="ธ.ก.ส. (BAAC)">ธ.ก.ส. (BAAC)</option>
                    <option value="ธนาคารกรุงเทพ (BBL)">ธนาคารกรุงเทพ (BBL)</option>
                    <option value="พร้อมเพย์ (PromptPay)">พร้อมเพย์ (PromptPay)</option>
                    <option value="วอเลต">วอเลต (TrueMoney Wallet)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs text-[#450a0a]/80 font-semibold">เลขบัญชี:</label>
                  <input 
                    type="text" placeholder="xxx-x-xxxxx-x"
                    value={noticeForm.account_number}
                    onChange={(e) => setNoticeForm({...noticeForm, account_number: e.target.value})}
                    style={{ fontSize: '16px' }}
                    className="w-full border border-[#D4AF37] rounded-xl p-2.5 font-mono font-bold bg-white text-[#450a0a] outline-none text-base"
                  />
                </div>
                <div>
                  <label className="text-xs text-[#450a0a]/80 font-semibold">ชื่อบัญชี:</label>
                  <input 
                    type="text" placeholder="ชื่อเจ้าของบัญชี"
                    value={noticeForm.account_name}
                    onChange={(e) => setNoticeForm({...noticeForm, account_name: e.target.value})}
                    style={{ fontSize: '16px' }}
                    className="w-full border border-[#D4AF37] rounded-xl p-2.5 font-bold bg-white text-[#450a0a] outline-none text-base"
                  />
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  <div className="w-12 h-12 border border-dashed border-[#D4AF37] rounded-xl overflow-hidden bg-white flex items-center justify-center relative shrink-0">
                    {noticeForm.qr_code_image ? (
                      <img src={noticeForm.qr_code_image} alt="QR Code" className="w-full h-full object-contain" />
                    ) : (
                      <div className="text-center p-0.5 text-[10px] text-[#450a0a]/50">QR</div>
                    )}
                  </div>
                  <label className="px-3.5 py-2.5 bg-white border border-[#800000] text-[#800000] font-bold rounded-xl text-xs hover:bg-[#F5F2EB] cursor-pointer text-center flex-1">
                    📁 อัปโหลด QR Code
                    <input 
                      type="file" accept="image/*" className="hidden"
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onloadend = () => {
                            setNoticeForm(prev => ({ ...prev, qr_code_image: reader.result }));
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div style={{ position: 'fixed', left: '-9999px', top: '-9999px', pointerEvents: 'none' }}>
              <div ref={hiddenCaptureRef} style={{ width: '420px', background: '#F5F2EB', padding: '28px 24px', boxSizing: 'border-box', fontFamily: 'sans-serif', color: '#450a0a', borderRadius: '16px', border: '2px solid #D4AF37', boxShadow: '0 4px 20px rgba(0,0,0,0.08)' }}>
                <div style={{ textAlign: 'center', borderBottom: '2px solid #800000', paddingBottom: '14px', marginBottom: '16px' }}>
                  <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#800000', margin: 0 }}>แจ้งยอดค้างชำระรวม (NOTICE)</h2>
                  <p style={{ fontSize: '11px', color: '#450a0a', margin: '4px 0 0 0' }}>SUBLON 819</p>
                </div>

                <div style={{ background: '#fffdf9', border: '1px solid #D4AF37', borderRadius: '12px', padding: '14px', marginBottom: '14px', fontSize: '13px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}><span style={{ color: '#450a0a', fontWeight: 'bold' }}>ชื่อลูกค้า:</span> <span style={{ fontWeight: 'bold', color: '#450a0a' }}>{selectedCustomerName}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}><span style={{ color: '#450a0a', fontWeight: 'bold' }}>รหัสบิลที่แจ้ง:</span> <span style={{ fontFamily: 'monospace', fontWeight: 'bold', color: '#450a0a' }}>{noticeLoans.map(l => l.bill_code).join(', ')}</span></div>
                  
                  <div style={{ borderTop: '1px solid #D4AF37', paddingTop: '10px', marginTop: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#450a0a', fontWeight: 'bold', fontSize: '13px' }}>ยอดชำระสุทธิรวม:</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 'bold', color: '#800000', fontSize: '20px' }}>฿{Number(customNoticeAmount || 0).toLocaleString()}</span>
                  </div>
                </div>

                <div style={{ background: '#fffdf9', border: '1px solid #D4AF37', borderRadius: '12px', padding: '14px', display: 'flex', gap: '12px', alignItems: 'center' }}>
                  <div style={{ flex: 1, fontSize: '12px' }}>
                    <div style={{ fontWeight: 'bold', color: '#800000', marginBottom: '8px' }}>ช่องทางการชำระเงิน</div>
                    <div style={{ marginBottom: '6px' }}><span style={{ color: '#450a0a' }}>ธนาคาร:</span> <strong style={{ color: '#450a0a' }}>{noticeForm.bank_name || '-'}</strong></div>
                    <div style={{ marginBottom: '6px' }}><span style={{ color: '#450a0a' }}>เลขบัญชี:</span> <strong style={{ fontFamily: 'monospace', color: '#450a0a' }}>{noticeForm.account_number || '-'}</strong></div>
                    <div><span style={{ color: '#450a0a' }}>ชื่อบัญชี:</span> <strong style={{ color: '#450a0a' }}>{noticeForm.account_name || '-'}</strong></div>
                  </div>

                  {noticeForm.qr_code_image && (
                    <div style={{ width: '90px', height: '90px', border: '1px solid #D4AF37', borderRadius: '8px', background: '#F5F2EB', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', flexShrink: 0 }}>
                      <img src={noticeForm.qr_code_image} alt="QR" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#D4AF37]/50 flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setNoticeModalOpen(false)}
                className="px-4 py-2 bg-[#F5F2EB] hover:bg-[#D4AF37]/25 text-[#450a0a] border border-[#D4AF37]/60 font-bold rounded-xl cursor-pointer text-xs sm:text-sm"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleDownloadNoticeImage}
                className="px-4 py-2 bg-[#800000] hover:bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] font-bold rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer text-xs sm:text-sm"
              >
                <Download className="w-4 h-4" />
                <span>ดาวน์โหลดรูป</span>
              </button>
              <button
                type="button"
                onClick={handleShareNoticeImage}
                className="px-4 py-2 bg-[#D4AF37] hover:bg-[#FFD700] text-[#450a0a] font-bold rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer text-xs sm:text-sm"
              >
                <Share2 className="w-4 h-4" />
                <span>แชร์ภาพ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 📌 Receipt Modal ================= */}
      {receiptModalOpen && latestPaymentRecord && (
        <div className="fixed inset-0 bg-[#2b0505]/70 backdrop-blur-sm z-50 flex items-center justify-center p-3">
          <div className="bg-[#fffdf9] border-2 border-[#D4AF37] rounded-2xl sm:rounded-3xl w-[92%] max-w-sm p-4 sm:p-5 shadow-2xl space-y-3.5 animate-in fade-in zoom-in duration-150 max-h-[85vh] overflow-y-auto text-sm text-[#450a0a]">
            <div className="flex justify-between items-center border-b border-[#D4AF37]/50 pb-2.5">
              <div className="flex items-center gap-2">
                <span className="w-8 h-8 rounded-xl bg-[#F5F2EB] border border-[#D4AF37] flex items-center justify-center text-[#800000] font-bold text-sm">🧾</span>
                <h3 className="font-black text-[#450a0a] text-sm sm:text-base">
                  ใบเสร็จรับเงิน (RECEIPT): <span className="font-mono text-[#800000]">{latestPaymentRecord.bill_code}</span>
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setReceiptModalOpen(false)}
                className="w-8 h-8 rounded-full bg-[#F5F2EB] hover:bg-[#D4AF37]/30 text-[#450a0a] flex items-center justify-center font-bold text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="bg-[#F5F2EB] border border-[#D4AF37]/70 rounded-2xl p-3.5 space-y-2 text-[#450a0a] text-xs sm:text-sm font-medium">
              <div className="flex justify-between">
                <span>ชื่อลูกค้า:</span>
                <span className="font-bold text-[#450a0a]">{selectedCustomerName}</span>
              </div>
              <div className="flex justify-between">
                <span>ยอดชำระล่าสุด:</span>
                <span className="font-mono font-bold text-[#800000] text-base">฿{Number(latestPaymentRecord.payment_amount ?? latestPaymentRecord.amount ?? 0).toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span>หมายเหตุ:</span>
                <span>{latestPaymentRecord.note || 'รับชำระปกติ'}</span>
              </div>
              <div className="flex justify-between text-xs text-[#450a0a]/70 border-t border-[#D4AF37]/50 pt-2">
                <span>วันที่ชำระ:</span>
                <span>{new Date(latestPaymentRecord.created_at).toLocaleString('th-TH')}</span>
              </div>
            </div>

            <div style={{ position: 'fixed', left: '-9999px', top: '-9999px', pointerEvents: 'none' }}>
              <div ref={receiptCaptureRef} style={{ width: '420px', background: '#F5F2EB', padding: '28px 24px', boxSizing: 'border-box', fontFamily: 'sans-serif', color: '#450a0a', borderRadius: '16px', border: '2px solid #D4AF37', boxShadow: '0 4px 20px rgba(0,0,0,0.08)' }}>
                <div style={{ textAlign: 'center', borderBottom: '2px solid #800000', paddingBottom: '14px', marginBottom: '16px' }}>
                  <h2 style={{ fontSize: '18px', fontWeight: 'bold', color: '#800000', margin: 0 }}>ใบเสร็จรับเงิน / RECEIPT</h2>
                  <p style={{ fontSize: '11px', color: '#450a0a', margin: '4px 0 0 0' }}>SUBLON 819</p>
                </div>

                <div style={{ background: '#fffdf9', border: '1px solid #D4AF37', borderRadius: '12px', padding: '14px', marginBottom: '14px', fontSize: '13px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}><span style={{ color: '#450a0a', fontWeight: 'bold' }}>รหัสบิล:</span> <span style={{ fontFamily: 'monospace', fontWeight: 'bold', color: '#450a0a' }}>{latestPaymentRecord.bill_code}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}><span style={{ color: '#450a0a', fontWeight: 'bold' }}>ชื่อลูกค้า:</span> <span style={{ fontWeight: 'bold', color: '#450a0a' }}>{selectedCustomerName}</span></div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}><span style={{ color: '#450a0a', fontWeight: 'bold' }}>วันที่ชำระ:</span> <span style={{ fontFamily: 'monospace', color: '#450a0a' }}>{new Date(latestPaymentRecord.created_at).toLocaleString('th-TH')}</span></div>
                  
                  <div style={{ borderTop: '1px solid #D4AF37', paddingTop: '10px', marginTop: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ color: '#450a0a', fontWeight: 'bold', fontSize: '13px' }}>จำนวนเงินที่ชำระ:</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 'bold', color: '#800000', fontSize: '20px' }}>฿{Number(latestPaymentRecord.payment_amount ?? latestPaymentRecord.amount ?? 0).toLocaleString()}</span>
                  </div>
                </div>

                <div style={{ textAlign: 'center', fontSize: '11px', color: '#450a0a', borderTop: '1px dashed #D4AF37', paddingTop: '12px' }}>
                  <p style={{ margin: 0 }}>ขอบคุณที่ใช้บริการครับ / ขอให้กิจการรุ่งเรือง</p>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#D4AF37]/50 flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setReceiptModalOpen(false)}
                className="px-4 py-2 bg-[#F5F2EB] hover:bg-[#D4AF37]/25 text-[#450a0a] border border-[#D4AF37]/60 font-bold rounded-xl cursor-pointer text-xs sm:text-sm"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleDownloadReceiptImage}
                className="px-4 py-2 bg-[#800000] hover:bg-[#450a0a] text-[#FFD700] border border-[#D4AF37] font-bold rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer text-xs sm:text-sm"
              >
                <Download className="w-4 h-4" />
                <span>ดาวน์โหลดใบเสร็จ</span>
              </button>
              <button
                type="button"
                onClick={handleShareReceiptImage}
                className="px-4 py-2 bg-[#D4AF37] hover:bg-[#FFD700] text-[#450a0a] font-bold rounded-xl shadow-md flex items-center gap-1.5 cursor-pointer text-xs sm:text-sm"
              >
                <Share2 className="w-4 h-4" />
                <span>แชร์ใบเสร็จ</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
