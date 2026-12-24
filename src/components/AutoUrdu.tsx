import { useEffect } from 'react';
import { useBoutique } from '../context/BoutiqueContext';

const DATA = `Dashboard=ڈیش بورڈ;Inventory=اسٹاک;Products=مصنوعات;Product=پروڈکٹ;Customers=گاہک;Customer=گاہک;Bookings=بکنگز;Booking=بکنگ;New Booking=نئی بکنگ;Sales=فروخت;New Sale=نئی فروخت;Rentals=کرایہ;Rental=کرایہ;Returns=واپسی;Return=واپسی;Payments=ادائیگیاں;Payment=ادائیگی;Expenses=اخراجات;Expense=خرچہ;Reports=رپورٹس;Settings=ترتیبات;Calendar=کیلنڈر;Invoice=رسید;Invoices=رسیدیں;Staff=عملہ;Custom Orders=کسٹم آرڈرز;Orders=آرڈرز;Overview=جائزہ;Save=محفوظ کریں;Save Changes=تبدیلیاں محفوظ کریں;Cancel=منسوخ کریں;Delete=حذف کریں;Edit=ترمیم;Add=شامل کریں;Update=اپ ڈیٹ کریں;Close=بند کریں;Confirm=تصدیق کریں;Submit=جمع کریں;Search=تلاش کریں;Filter=فلٹر;View=دیکھیں;View All=سب دیکھیں;Details=تفصیل;Print=پرنٹ;Download=ڈاؤن لوڈ;Share=شیئر کریں;Export=ایکسپورٹ;Import=امپورٹ;Upload=اپ لوڈ;Back=واپس;Next=اگلا;Done=مکمل;Yes=ہاں;No=نہیں;All=سب;Add Product=پروڈکٹ شامل کریں;Add New Product=نئی پروڈکٹ شامل کریں;Add Customer=گاہک شامل کریں;Add Expense=خرچہ شامل کریں;Name=نام;Customer Name=گاہک کا نام;Product Name=پروڈکٹ کا نام;Phone=فون;Phone Number=فون نمبر;WhatsApp Number=واٹس ایپ نمبر;Address=پتہ;City=شہر;Email=ای میل;Password=پاس ورڈ;Category=قسم;Size=سائز;Color=رنگ;Price=قیمت;Sale Price=فروخت قیمت;Rent Price=کرایہ قیمت;Purchase Price=خرید قیمت;Quantity=تعداد;Stock=اسٹاک;Description=تفصیل;Notes=نوٹس;Date=تاریخ;Booking Date=بکنگ کی تاریخ;Delivery Date=حوالگی کی تاریخ;Return Date=واپسی کی تاریخ;Event Date=تقریب کی تاریخ;Status=حالت;Amount=رقم;Total=کل;Total Amount=کل رقم;Advance=ایڈوانس;Balance=بقایا;Remaining=باقی;Discount=رعایت;Security Deposit=سیکیورٹی ڈپازٹ;Paid=ادا شدہ;Pending=زیر التوا;Completed=مکمل;Cancelled=منسوخ;Available=دستیاب;Booked=بک شدہ;Rented=کرائے پر;Sold=فروخت شدہ;Today=آج;This Month=اس مہینے;Total Sales=کل فروخت;Total Bookings=کل بکنگز;Total Expenses=کل اخراجات;Revenue=آمدنی;Profit=منافع;Logout=لاگ آؤٹ;Login=لاگ ان;Sign In=سائن ان;Language=زبان;Dark=ڈارک;Light=لائٹ;Cash=نقد;Bank Transfer=بینک ٹرانسفر;Actions=کارروائیاں;Loading...=لوڈ ہو رہا ہے;Backup=بیک اپ;Restore=بحال کریں`;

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
    run();
    const observer = new MutationObserver(run);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    return () => {
      observer.disconnect();
      texts.forEach(([en, ur], node) => {
        if (node.nodeValue === ur) node.nodeValue = en;
      });
      inputs.forEach((en, el) => el.setAttribute('placeholder', en));
    };
  }, [language]);

  return null;
}
