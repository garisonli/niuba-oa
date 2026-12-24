/**
 * 打印订单详情 — 把订单完整内容渲染到独立新窗口（不含主布局/菜单栏），
 * 自动调用 window.print()。
 *
 * 用法：printOrder(order)
 * order 对象字段与 /crm/orders/{id} 返回一致（含 items 数组、extra_notes、delivery_notes 等）。
 */

const STATUS_LABEL = {
  pending: '待备货',
  production: '生产中',
  shipped: '已发货',
  done: '已完成',
};

export function printOrder(order) {
  const items = order.items || [];
  const total = order.total_quantity ?? items.reduce((s, i) => s + (i.quantity || 0), 0);
  const statusText = STATUS_LABEL[order.status] || order.status || '-';

  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<title>订单 #${order.id}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  @page { size: A4 landscape; margin: 12mm 14mm; }
  body {
    font-family: "Microsoft YaHei", "PingFang SC", Arial, sans-serif;
    font-size: 13px;
    color: #111;
    background: #fff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .print-doc { max-width: 270mm; margin: 0 auto; padding: 6mm 0; }
  .doc-header { text-align: center; border-bottom: 2.5px solid #111; padding-bottom: 12px; margin-bottom: 16px; }
  .doc-header h1 { font-size: 22px; letter-spacing: 4px; font-weight: 700; }
  .doc-header .sub { font-size: 11px; color: #555; margin-top: 6px; }

  .section-title {
    font-size: 13px; font-weight: 700; color: #111;
    border-left: 4px solid #111; padding-left: 8px; margin: 16px 0 8px;
  }

  .meta-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    border: 1px solid #333;
    margin-bottom: 14px;
  }
  .meta-cell {
    padding: 8px 10px;
    border-right: 1px solid #ccc;
    border-bottom: 1px solid #ccc;
    display: flex; justify-content: space-between; gap: 8px;
    min-height: 34px;
  }
  .meta-cell:nth-child(3n) { border-right: none; }
  .meta-cell:nth-last-child(-n+3) { border-bottom: none; }
  .meta-cell .k { color: #666; font-size: 12px; white-space: nowrap; }
  .meta-cell .v { font-weight: 600; text-align: right; word-break: break-all; }
  .meta-cell.full { grid-column: span 3; }

  .notes-block { margin-bottom: 12px; }
  .notes-block .label { font-weight: 700; margin-bottom: 4px; font-size: 12px; }
  .notes-block .text {
    border: 1px solid #ccc; padding: 8px 10px; min-height: 32px;
    background: #fafafa; white-space: pre-wrap; word-break: break-all; font-size: 12px;
  }

  table.items { width: 100%; border-collapse: collapse; font-size: 12px; margin-bottom: 6px; }
  table.items th, table.items td { border: 1px solid #333; padding: 6px 10px; text-align: center; }
  table.items th { background: #f0f0f0; font-weight: 700; }
  table.items td.left { text-align: left; }
  .summary-row td { font-weight: 700; background: #f5f5f5; }

  .footer {
    margin-top: 28px;
    display: flex; justify-content: space-between;
    font-size: 12px; color: #333;
  }
  .footer .line { width: 130px; border-bottom: 1px solid #333; padding-bottom: 6px; font-size: 11px; color: #666; }

  @media print {
    body { margin: 0; }
    .print-doc { max-width: 100%; padding: 0; }
    .print-toolbar { display: none; }
  }
</style>
</head>
<body>
<div class="print-doc">

  <div class="doc-header">
    <h1>订 单 详 情</h1>
    <div class="sub">牛爸文化 OA 系统 · 订单编号：${order.id} · 打印时间：${new Date().toLocaleString('zh-CN')}</div>
  </div>

  <div class="section-title">基本信息</div>
  <div class="meta-grid">
    <div class="meta-cell"><span class="k">下单日期</span><span class="v">${order.order_date || '-'}</span></div>
    <div class="meta-cell"><span class="k">客户名称</span><span class="v">${order.customer_name || '-'}</span></div>
    <div class="meta-cell"><span class="k">旺旺号</span><span class="v">${order.wangwang || '-'}</span></div>
    <div class="meta-cell"><span class="k">封面类型</span><span class="v">${order.cover_type || '-'}</span></div>
    <div class="meta-cell"><span class="k">封面名称</span><span class="v">${order.cover_name || '-'}</span></div>
    <div class="meta-cell"><span class="k">套字类型</span><span class="v">${order.font_type || '-'}</span></div>
    <div class="meta-cell"><span class="k">套字位置</span><span class="v">${order.font_position_special || '正常'}</span></div>
    <div class="meta-cell"><span class="k">封面张数</span><span class="v">${total}</span></div>
    <div class="meta-cell"><span class="k">预计交货</span><span class="v">${order.expected_delivery_date || '-'}</span></div>
    <div class="meta-cell"><span class="k">状态</span><span class="v">${statusText}</span></div>
    <div class="meta-cell full"><span class="k">补充说明</span><span class="v" style="text-align:left">${escapeHtml(order.extra_notes || '') || '-'}</span></div>
    ${order.cover_design_file ? `<div class="meta-cell full"><span class="k">封面效果图</span><span class="v"><a href="${order.cover_design_file}" target="_blank">点击查看</a></span></div>` : ''}
    <div class="meta-cell full"><span class="k">到货验收</span><span class="v" style="text-align:left">${escapeHtml(order.delivery_notes || '') || '-'}</span></div>
  </div>

  <div class="section-title">订单明细</div>
  <table class="items">
    <thead>
      <tr>
        <th style="width:30%">学制规格</th>
        <th style="width:30%">班级</th>
        <th style="width:25%">封面颜色</th>
        <th style="width:15%">数量</th>
      </tr>
    </thead>
    <tbody>
      ${items.length > 0
        ? items.map(i => `<tr>
            <td class="left">${escapeHtml(i.term_type || '')}</td>
            <td class="left">${escapeHtml(i.class_name || '')}</td>
            <td>${escapeHtml(i.cover_color || '')}</td>
            <td>${i.quantity ?? 0}</td>
          </tr>`).join('')
        : `<tr><td class="left" colspan="4" style="text-align:center;color:#888">暂无明细</td></tr>`}
      <tr class="summary-row">
        <td class="left" colspan="3">合计（封面张数）</td>
        <td>${total}</td>
      </tr>
    </tbody>
  </table>

  <div class="footer">
    <div class="line">制单人：____________</div>
    <div class="line">审核：____________</div>
    <div class="line">日期：${new Date().toLocaleDateString('zh-CN')}</div>
  </div>

  <div style="margin-top:36px;text-align:center;" class="print-toolbar">
    <button onclick="window.print()" style="background:#1677ff;color:#fff;border:none;padding:8px 28px;font-size:14px;border-radius:4px;cursor:pointer">🖨 打印 / 另存为 PDF</button>
    <span style="margin-left:12px;font-size:11px;color:#888">若未自动弹出打印框，点此按钮</span>
  </div>
</div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=650');
  if (!win) {
    alert('浏览器阻止了弹窗，请允许弹窗后重试');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  // 自动打印：document.write 会取消新窗口已排队的定时器，
  // 所以从主窗口延时调 win.print()；新窗口里的按钮是兜底
  setTimeout(function () { if (win && !win.closed) win.print(); }, 400);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

export default printOrder;
