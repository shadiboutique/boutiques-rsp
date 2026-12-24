import { useEffect } from 'react';
import { useBoutique } from '../context/BoutiqueContext';

const DATA = `Dashboard=ڈیش بورڈ;Inventory=اسٹاک;Products=مصنوعات;Product=پروڈکٹ;Customers=گاہک;Customer=گاہک;Bookings=بکنگز;Booking=بکنگ;New Booking=نئی بکنگ;Sales=فروخت;New Sale=نئی فروخت;Rentals=کرایہ;Rental=کرایہ;Returns=واپسی;Return=واپسی;Payments=ادائیگیاں;Payment=ادائیگی;Expenses=اخراجات;Expense=خرچہ;Reports=رپورٹس;Settings=ترتیبات;Calendar=کیلنڈر;Invoice=رسید;Invoices=رسیدیں;Staff=عملہ;Custom Orders=کسٹم آرڈرز;Orders=آرڈرز;Overview=جائزہ;Save=محفوظ کریں;Save Changes=تبدیلیاں محفوظ کریں;Cancel=منسوخ کریں;Delete=حذف کریں;Edit=ترمیم;Add=شامل کریں;Update=اپ ڈیٹ کریں;Close=بند کریں;Confirm=تصدیق کریں;Submit=جمع کریں;Search=تلاش کریں;Filter=فلٹر;View=دیکھیں;View All=سب دیکھیں;Details=تفصیل;Print=پرنٹ;Download=ڈاؤن لوڈ;Share=شیئر کریں;Export=ایکسپورٹ;Import=امپورٹ;Upload=اپ لوڈ;Back=واپس;Next=اگلا;Done=مکمل;Yes=ہاں;No=نہیں;All=سب;Add Product=پروڈکٹ شامل کریں;Add New Product=نئی پروڈکٹ شامل کریں;Add Customer=گاہک شامل کریں;Add Expense=خرچہ شامل کریں;Name=نام;Customer Name=گاہک کا نام;Product Name=پروڈکٹ کا نام;Phone=فون;Phone Number=فون نمبر;WhatsApp Number=واٹس ایپ نمبر;Address=پتہ;City=شہر;Email=ای میل;Password=پاس ورڈ;Category=قسم;Size=سائز;Color=رنگ;Price=قیمت;Sale Price=فروخت قیمت;Rent Price=کرایہ قیمت;Purchase Price=خرید قیمت;Quantity=تعداد;Stock=اسٹاک;Description=تفصیل;Notes=نوٹس;Date=تاریخ;Booking Date=بکنگ کی تاریخ;Delivery Date=حوالگی کی تاریخ;Return Date=واپسی کی تاریخ;Event Date=تقریب کی تاریخ;Status=حالت;Amount=رقم;Total=کل;Total Amount=کل رقم;Advance=ایڈوانس;Balance=بقایا;Remaining=باقی;Discount=رعایت;Security Deposit=سیکیورٹی ڈپازٹ;Paid=ادا شدہ;Pending=زیر التوا;Completed=مکمل;Cancelled=منسوخ;Available=دستیاب;Booked=بک شدہ;Rented=کرائے پر;Sold=فروخت شدہ;Today=آج;This Month=اس مہینے;Total Sales=کل فروخت;Total Bookings=کل بکنگز;Total Expenses=کل اخراجات;Revenue=آمدنی;Profit=منافع;Logout=لاگ آؤٹ;Login=لاگ ان;Sign In=سائن ان;Language=زبان;Dark=ڈارک;Light=لائٹ;Cash=نقد;Bank Transfer=بینک ٹرانسفر;Actions=کارروائیاں;Loading...=لوڈ ہو رہا ہے;Backup=بیک اپ;Restore=بحال کریں;View All Bookings=تمام بکنگز دیکھیں;Existing Client=پرانا گاہک;Client Full Name=گاہک کا پورا نام;City / Address=شہر / پتہ;Save Customer to CRM=گاہک محفوظ کریں;Save to Client CRM Profile=گاہک محفوظ کریں;Rental Start Date=کرایہ شروع ہونے کی تاریخ;Rental Start=کرایہ شروع;Pickup / Handover=وصولی / حوالگی;Wedding Event Day=شادی کا دن;Event Day=تقریب کا دن;Expected Return=متوقع واپسی;Pickup=وصولی;Waist=کمر;Shoulder=کندھا;Sleeve Length=آستین کی لمبائی;Add Item=آئٹم شامل کریں;Additional Charges=اضافی چارجز;Courtesy Discount=خصوصی رعایت;Original ID=اصل شناختی کارڈ;Passport=پاسپورٹ;Driving License=ڈرائیونگ لائسنس;ID Type=شناخت کی قسم;ID Card Type=کارڈ کی قسم;ID Card Number=شناختی کارڈ نمبر;ID Card Holder Name=کارڈ ہولڈر کا نام;Advance Payment Method=ایڈوانس کا طریقہ;Payment Method=ادائیگی کا طریقہ;Method=طریقہ;Advance Received=وصول شدہ ایڈوانس;Balance Due at Handover=حوالگی پر بقایا;Balance Due=بقایا رقم;Pending Balance=بقایا رقم;Pending Balances=بقایا رقوم;Agreed Rental=طے شدہ کرایہ;Agreed Rate=طے شدہ قیمت;Security Escrow=سیکیورٹی امانت;Confirmed=تصدیق شدہ;Partially Paid=کچھ ادا شدہ;Fully Paid=مکمل ادا شدہ;Ready for Pickup=وصولی کے لیے تیار;Rented Out=کرائے پر دیا گیا;Returned=واپس آ گیا;Overdue=تاخیر;Bookings List=بکنگز کی فہرست;Export PDF=پی ڈی ایف بنائیں;Any Date=کوئی بھی تاریخ;All Dates=تمام تاریخیں;Specific Date=مخصوص تاریخ;Pickup Date=وصولی کی تاریخ;All Balances=تمام بقایا;Reset=دوبارہ ترتیب;Open=کھولیں;Booking Details=بکنگ کی تفصیل;Client Info=گاہک کی معلومات;Schedule=شیڈول;Documents=دستاویزات;Event=تقریب;Collect=وصول کریں;Optional=اختیاری;Back to All Bookings=تمام بکنگز پر واپس;All Bookings=تمام بکنگز;Edit Booking=بکنگ میں ترمیم;Print Slip / Invoice=رسید پرنٹ کریں;Print Slip=رسید پرنٹ کریں;Share on WhatsApp=واٹس ایپ پر بھیجیں;Payment History=ادائیگی کی تاریخ;Booking Actions=بکنگ کے اختیارات;Edit Rental=کرایہ میں ترمیم;Cancel Rental=کرایہ منسوخ کریں;Counter Payment=کاؤنٹر ادائیگی;Collect a Balance=بقایا وصول کریں;Handover=حوالگی;Delete Booking=بکنگ حذف کریں;Delete Permanently=ہمیشہ کے لیے حذف کریں;Refund Method=رقم واپسی کا طریقہ;Cash Deposit=نقد ڈپازٹ;Today Sales=آج کی فروخت;Today Rental=آج کا کرایہ;Upcoming=آنے والی;Today Bookings=آج کی بکنگز;Month Revenue=ماہانہ آمدنی;Overdue Returns=تاخیر سے واپسی;Deposits Held=جمع شدہ ڈپازٹ;Est. Net Profit=متوقع خالص منافع;Total Products=کل پروڈکٹس;In boutique catalog=بوتیک کیٹلاگ میں;Ready for booking=بکنگ کے لیے تیار;With clients=گاہکوں کے پاس;Booked today=آج بک ہوئی;Scheduled events=طے شدہ تقریبات;Direct sales=براہ راست فروخت;Late returns=دیر سے واپسی;Preparation Checklist=تیاری کی فہرست;Quick Operations=فوری کام;Create New Booking=نئی بکنگ بنائیں;Dress Handover Portal=لباس حوالگی پورٹل;Open Handover Portal=حوالگی پورٹل کھولیں;Return & Security Refund=واپسی اور سیکیورٹی;Daily End-of-Day Report=روزانہ کی رپورٹ;Pending Client Balances=گاہکوں کا بقایا;Returns Due & Overdue=واجب اور تاخیر شدہ واپسی;Pickups Due Today & Tomorrow=آج اور کل کی وصولی;Financial Breakdown & Performance=مالی تفصیل`;

const DICT = new Map(DATA.split(';').map((p) => p.split('=') as [string, string]).map(([en, ur]) => [en.toLowerCase(), ur]));

function toUrdu(text: string): string {
  const m = text.match(/^(\s*(?:\+\s*)?)(.*?)(\s*[:*]?\s*)$/s);
  const ur = m && DICT.get(m[2].toLowerCase());
  return m && ur ? m[1] + ur + m[3] : text;
}

export function AutoUrdu() {
  const { language } = useBoutique();

  useEffect(() => {
    if (language !== 'ur') return;
    const texts = new Map<Text, [string, string]>();
    const inputs = new Map<Element, string>();
    const run = () => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode as Text;
        const parent = node.parentElement;
        // An <option> without a value uses its text as the saved value, so leave it alone
        if (!parent || parent.closest('script,style,textarea,option:not([value])')) continue;
        const value = node.nodeValue ?? '';
        const next = toUrdu(value);
        if (next !== value) {
          texts.set(node, [value, next]);
          node.nodeValue = next;
        }
      }
      document.body.querySelectorAll('[placeholder]').forEach((el) => {
        const value = el.getAttribute('placeholder') ?? '';
        const next = toUrdu(value);
        if (next !== value) {
          inputs.set(el, value);
          el.setAttribute('placeholder', next);
        }
      });
    };
    document.documentElement.lang = 'ur';
    run();
    let frame = 0;
    const observer = new MutationObserver(() => {
      if (!frame) frame = requestAnimationFrame(() => { frame = 0; run(); });
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.documentElement.lang = 'en';
      texts.forEach(([en, ur], node) => {
        if (node.nodeValue === ur) node.nodeValue = en;
      });
      inputs.forEach((en, el) => el.setAttribute('placeholder', en));
    };
  }, [language]);

  return null;
}
