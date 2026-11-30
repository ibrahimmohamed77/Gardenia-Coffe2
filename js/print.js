// ===================================================================
// طباعة الفاتورة (الشيك) على طابعة حرارية 80 مم أو 58 مم
// ===================================================================
// الفكرة: بنبني صفحة صغيرة بحجم الفاتورة ونطبعها من المتصفح، فبتشتغل مع أي طابعة
// متثبّتة على الجهاز (USB / شبكة / بلوتوث)، والعربي بيتطبع سليم لأن المتصفح هو اللي بيرسمه.
// إعدادات الفاتورة بتتحفظ على الجهاز ده بس (جهاز الكاشير اللي عليه الطابعة).

const RC_KEY = "gd_receipt";
const RC_DEFAULT = {
  name: "جاردينيا كافيه",
  line2: "",
  footer: "شكراً لزيارتكم",
  paper: "80", // عرض الورق بالمللي: 80 أو 58
  auto: false, // طباعة تلقائية للشيك عند التحصيل
  autoOrder: false, // طباعة ورقة الطلب تلقائيا أول ما أي طلب جديد يتبعت (جهاز الباريستا/المطبخ)
};

function rcGet() {
  try {
    return Object.assign({}, RC_DEFAULT, JSON.parse(localStorage.getItem(RC_KEY)) || {});
  } catch (e) {
    return Object.assign({}, RC_DEFAULT);
  }
}
function rcSave(patch) {
  try {
    localStorage.setItem(RC_KEY, JSON.stringify(Object.assign(rcGet(), patch)));
  } catch (e) {}
}

// ===== تجهيز بيانات الفاتورة =====
// الشكل الموحّد: { title, where, customer, at, lines:[{n,p,q}], ps:{text,cost}, sub, disc, paidBefore, total, note, by }

// من حساب الطاولة الحالي (قبل التحصيل)
function rcFromTable(t) {
  return {
    title: "فاتورة",
    where: (t.ps ? "" : "طاولة ") + t.n,
    customer: t.c,
    at: Date.now(),
    lines: aggLines(t).map((x) => ({ n: x.n, p: x.p, q: x.q })),
    ps:
      t.ps && hoursOf(t) > 0
        ? { text: "بلايستيشن " + fmtH(hoursOf(t)) + " × " + t.r + " ج/س", cost: playCost(t) }
        : null,
    sub: sub(t),
    disc: +t.d || 0,
    paidBefore: +t.paid || 0,
    total: net(t),
    note: t.nt,
    by: ME ? ME.name : "",
  };
}

// من فاتورة محفوظة (للتحصيل التلقائي أو إعادة الطباعة)
function rcFromBill(h) {
  const m = {};
  (h.lines || []).forEach((l) =>
    (l.items || []).forEach((i) => {
      const k = i.n + "|" + i.p;
      (m[k] = m[k] || { n: i.n, p: i.p, q: 0 }).q += i.q;
    })
  );
  return {
    title: h.part ? "دفعة جزئية" : "فاتورة",
    where: (h.k == "ps" ? "" : "طاولة ") + h.tn,
    customer: h.c,
    at: h.t,
    lines: Object.values(m),
    ps:
      h.ps > 0
        ? { text: "بلايستيشن " + fmtH(h.hrs || 0) + " × " + (h.rate || 0) + " ج/س", cost: h.ps }
        : null,
    sub: h.sub,
    disc: h.d || 0,
    paidBefore: h.paidBefore || 0,
    total: h.tot,
    note: h.nt,
    by: h.by,
  };
}

// ===== شكل الفاتورة (HTML) =====
const rcMoney = (n) => (+n).toLocaleString("en-US", { maximumFractionDigits: 2 });
const rcDay = (ts) => new Date(ts).toLocaleDateString("en-GB");
// الوقت بنظام 12 ساعة (8:35 م) بدل 24 ساعة
const rcTime = (ts) =>
  new Date(ts)
    .toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })
    .replace("AM", "ص")
    .replace("PM", "م");

function buildReceiptHtml(r) {
  const s = rcGet();
  const mm = s.paper === "58" ? 58 : 80;
  const fs = mm === 58 ? 11 : 13;

  const rows = r.lines
    .map(
      (l) => `<tr>
        <td class="n">${esc(l.n)}</td>
        <td class="p">${rcMoney(l.p)}</td>
        <td class="q">${l.q}</td>
        <td class="t">${rcMoney(l.p * l.q)}</td>
      </tr>`
    )
    .join("");
  const psRow = r.ps
    ? `<tr><td class="n" colspan="3">${esc(r.ps.text)}</td><td class="t">${rcMoney(r.ps.cost)}</td></tr>`
    : "";

  const meta = (k, v) =>
    v ? `<div class="m"><span>${k}</span><b dir="auto">${esc(v)}</b></div>` : "";
  const line = (k, v, cls) => `<div class="m ${cls || ""}"><span>${k}</span><b>${v}</b></div>`;

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>${esc(r.title)}</title>
<style>
  @page { size: ${mm}mm auto; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body {
    width: ${mm}mm;
    padding: 3mm 3mm 6mm;
    color: #000;
    font: ${fs}px/1.55 Tahoma, "Segoe UI", Arial, sans-serif;
  }
  h1 { margin: 0 0 2px; text-align: center; font-size: ${fs + 6}px; letter-spacing: 0.5px; }
  .c { text-align: center; }
  .sep { border-top: 1px dashed #000; margin: 7px 0; }
  .dbl { border-top: 3px double #000; margin: 7px 0; }
  .title { text-align: center; margin: 4px 0 6px; }
  .title b { display: inline-block; border: 1.5px solid #000; border-radius: 4px; padding: 1px 16px; font-size: ${fs + 1}px; }
  .m { display: flex; justify-content: space-between; gap: 8px; padding: 1px 0; }
  .m span { color: #222; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th { text-align: right; border-top: 1px solid #000; border-bottom: 1px solid #000; padding: 3px 0; font-size: ${fs - 1}px; }
  td { padding: 4px 0; vertical-align: baseline; border-bottom: 1px dotted #888; word-wrap: break-word; }
  tbody tr:last-child td { border-bottom: 0; }
  .p { width: ${mm === 58 ? 19 : 17}%; text-align: center; }
  .q { width: ${mm === 58 ? 19 : 14}%; text-align: center; font-weight: 700; }
  .t { width: ${mm === 58 ? 21 : 20}%; text-align: left; white-space: nowrap; font-weight: 700; }
  th.t { text-align: left; }
  .big { margin-top: 6px; padding: 4px 6px; border: 2px solid #000; border-radius: 4px; font-size: ${fs + 4}px; font-weight: 700; }
  .note { margin-top: 5px; }
  .foot { margin-top: 2px; font-size: ${fs - 1}px; }
</style>
</head>
<body>
  <h1>${esc(s.name)}</h1>
  ${s.line2 ? `<div class="c">${esc(s.line2)}</div>` : ""}
  <div class="dbl"></div>
  <div class="title"><b>${esc(r.title)}</b></div>
  ${meta("المكان", r.where)}
  ${meta("العميل", r.customer)}
  ${meta("التاريخ", rcDay(r.at))}
  ${meta("الوقت", rcTime(r.at))}
  ${meta("الكاشير", r.by)}
  <div class="sep"></div>
  <table>
    <thead><tr><th class="n">الصنف</th><th class="p">السعر</th><th class="q">الكمية</th><th class="t">الإجمالي</th></tr></thead>
    <tbody>${rows}${psRow}</tbody>
  </table>
  <div class="sep"></div>
  ${line("المجموع", rcMoney(r.sub) + " ج")}
  ${r.disc ? line("الخصم", "- " + rcMoney(r.disc) + " ج") : ""}
  ${r.paidBefore ? line("مدفوع سابقا", "- " + rcMoney(r.paidBefore) + " ج") : ""}
  ${line("الإجمالي", rcMoney(r.total) + " ج", "big")}
  ${r.note ? `<div class="note">ملاحظات: ${esc(r.note)}</div>` : ""}
  <div class="sep"></div>
  <div class="c foot">${esc(s.footer)}</div>
</body>
</html>`;
}

// ===== ورقة الطلب (للباريستا / المطبخ): من غير أسعار، الخط كبير والاسم واضح =====
// o: { where, at, by, no, items:[{n,q}], note }
function buildOrderHtml(o) {
  const s = rcGet();
  const mm = s.paper === "58" ? 58 : 80;
  const fs = mm === 58 ? 13 : 15;
  const rows = o.items
    .map(
      (i) => `<div class="i"><span class="q">${i.q}×</span><span class="n">${esc(i.n)}</span></div>`
    )
    .join("");
  const total = o.items.reduce((a, i) => a + i.q, 0);
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>ورقة طلب</title>
<style>
  @page { size: ${mm}mm auto; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body { width: ${mm}mm; padding: 3mm 3mm 7mm; color: #000; font: ${fs}px/1.5 Tahoma, "Segoe UI", Arial, sans-serif; }
  .c { text-align: center; }
  .tag { text-align: center; font-size: ${fs - 2}px; letter-spacing: 1px; }
  .where { margin: 4px 0; padding: 4px 0; border: 3px solid #000; border-radius: 6px; text-align: center; font-size: ${fs + 13}px; font-weight: 700; line-height: 1.3; }
  .m { display: flex; justify-content: space-between; gap: 8px; padding: 1px 0; font-size: ${fs - 1}px; }
  .sep { border-top: 1px dashed #000; margin: 7px 0; }
  .dbl { border-top: 3px double #000; margin: 6px 0; }
  .i { display: flex; align-items: baseline; gap: 8px; padding: 5px 0; border-bottom: 1px dotted #777; }
  .i:last-child { border-bottom: 0; }
  .q { min-width: ${mm === 58 ? 34 : 42}px; font-size: ${fs + 8}px; font-weight: 700; text-align: center; }
  .n { flex: 1; font-size: ${fs + 5}px; font-weight: 700; word-wrap: break-word; }
  .note { margin-top: 8px; padding: 5px 6px; border: 2px dashed #000; border-radius: 4px; font-size: ${fs + 1}px; font-weight: 700; }
  .cnt { text-align: center; font-size: ${fs - 1}px; }
</style>
</head>
<body>
  <div class="tag">— طلب جديد —</div>
  <div class="where">${esc(o.where)}</div>
  <div class="m"><span>الوقت</span><b>${rcTime(o.at)}</b></div>
  <div class="m"><span>التاريخ</span><b>${rcDay(o.at)}</b></div>
  ${o.by ? `<div class="m"><span>الجرسون</span><b dir="auto">${esc(o.by)}</b></div>` : ""}
  ${o.no ? `<div class="m"><span>رقم الطلب</span><b>${o.no}</b></div>` : ""}
  <div class="dbl"></div>
  ${rows}
  ${o.note ? `<div class="note">ملاحظة: ${esc(o.note)}</div>` : ""}
  <div class="sep"></div>
  <div class="cnt">إجمالي الأصناف: <b>${total}</b></div>
</body>
</html>`;
}
// من طلب (Ticket) محفوظ
function rcFromTicket(x) {
  const n = TK.filter((z) => z.tid === x.tid)
    .sort((a, b) => a.at - b.at)
    .findIndex((z) => z.id === x.id);
  return {
    where: (x.ps ? "" : "طاولة ") + x.tn,
    at: x.at,
    by: x.by,
    no: n >= 0 ? n + 1 : 0,
    items: x.items.map((i) => ({ n: i.n, q: i.q })),
    note: x.nt,
  };
}

// ===== الطباعة =====
function printHtml(html) {
  const mm = rcGet().paper === "58" ? 58 : 80;
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true");
  f.style.cssText = "position:fixed;left:-9999px;top:0;height:10px;border:0;width:" + mm + "mm";
  document.body.appendChild(f);
  const d = f.contentWindow.document;
  d.open();
  d.write(html);
  d.close();
  setTimeout(() => {
    try {
      f.contentWindow.focus();
      f.contentWindow.print();
    } catch (e) {
      toast("تعذر الطباعة من المتصفح", true);
    }
    setTimeout(() => f.remove(), 60000);
  }, 300);
}
function printReceipt(r) {
  printHtml(buildReceiptHtml(r));
}
function printOrder(o) {
  printHtml(buildOrderHtml(o));
}

// ===== أزرار واجهة =====
function printTable(id) {
  const t = T(id || cur);
  if (!t || !busy(t)) return alert("مفيش طلبات تتطبع");
  printReceipt(rcFromTable(t));
}
// طباعة ورقة طلب واحد (للباريستا)
function printTicket(id) {
  const x = TK.find((z) => z.id === id);
  if (x) printOrder(rcFromTicket(x));
}
// طباعة كل طلبات الطاولة اللي لسه ماتنزلتش في ورقة واحدة
function printPending(tid) {
  const t = T(tid || cur);
  const ts = t ? tk(t).filter((x) => x.status !== "served") : [];
  if (!ts.length) return alert("مفيش طلبات في الانتظار تتطبع");
  printOrder({
    where: (t.ps ? "" : "طاولة ") + t.n,
    at: Date.now(),
    by: ts.length === 1 ? ts[0].by : "",
    no: 0,
    items: aggItems(ts),
    note: ts
      .map((x) => x.nt)
      .filter(Boolean)
      .join(" — "),
  });
}
function aggItems(ts) {
  const m = {};
  ts.forEach((x) =>
    x.items.forEach((i) => {
      (m[i.n] = m[i.n] || { n: i.n, q: 0 }).q += i.q;
    })
  );
  return Object.values(m);
}
function reprintBill(id) {
  const h = BILLS.find((b) => b.id === id);
  if (h) printReceipt(rcFromBill(h));
}
// بيتنادى بعد التحصيل لو الطباعة التلقائية شغالة
function autoPrint(bill) {
  if (rcGet().auto) printReceipt(rcFromBill(bill));
}
// بيتنادى لما يوصل طلب جديد من أي جهاز: لو الجهاز ده معمول له طباعة طلبات تلقائية بيطبعه
function autoPrintOrder(x) {
  if (rcGet().autoOrder) printOrder(rcFromTicket(x));
}
function toggleAutoOrder() {
  rcSave({ autoOrder: !rcGet().autoOrder });
  settings();
}
function toggleAutoPrint() {
  rcSave({ auto: !rcGet().auto });
  settings();
}
function printSettings() {
  const s = rcGet();
  modal(
    "إعدادات الفاتورة المطبوعة",
    [
      { l: "اسم المحل", v: s.name },
      { l: "سطر تحت الاسم (عنوان / تليفون)", v: s.line2, ph: "اختياري" },
      { l: "رسالة آخر الفاتورة", v: s.footer },
      {
        l: "عرض الورق",
        t: "select",
        v: s.paper,
        opts: [
          ["80", "80 مم (الأشهر)"],
          ["58", "58 مم"],
        ],
      },
    ],
    (v) => {
      rcSave({ name: v[0] || RC_DEFAULT.name, line2: v[1], footer: v[2], paper: v[3] });
      toast("تم حفظ إعدادات الطباعة");
      if (screen == "s") settings();
    },
    "الإعدادات دي بتتحفظ على الجهاز ده بس (جهاز الكاشير اللي عليه الطابعة)."
  );
}
function testPrintOrder() {
  printOrder({
    where: "طاولة 5",
    at: Date.now(),
    by: ME ? ME.name : "",
    no: 2,
    items: [
      { n: "لاتيه", q: 2 },
      { n: "شاي", q: 1 },
      { n: "ام علي مكسرات", q: 1 },
    ],
    note: "بدون سكر",
  });
}
function testPrint() {
  printReceipt({
    title: "فاتورة تجريبية",
    where: "طاولة 5",
    customer: "ابراهيم",
    at: Date.now(),
    lines: [
      { n: "شاي", p: 10, q: 2 },
      { n: "لاتيه", p: 30, q: 1 },
      { n: "ام علي مكسرات", p: 40, q: 1 },
    ],
    ps: null,
    sub: 90,
    disc: 5,
    paidBefore: 0,
    total: 85,
    note: "",
    by: ME ? ME.name : "",
  });
}
