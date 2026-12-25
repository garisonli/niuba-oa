import { RightOutlined } from '@ant-design/icons';

const statusColor = {
  pending: { bg: '#fffbeb', color: '#d97706', label: '待收款' },
  production: { bg: '#eff6ff', color: '#2563eb', label: '生产中' },
  shipped: { bg: '#ecfdf5', color: '#059669', label: '已发货' },
  done: { bg: '#f3f4f6', color: '#6b7280', label: '已完成' },
};

/**
 * 移动端订单卡片
 * onClick → 跳转详情
 */
export default function MobileOrderCard({ order, onClick }) {
  const s = statusColor[order.status] || statusColor.pending;

  return (
    <div
      className="customer-card"
      onClick={() => onClick?.(order.id)}
      role="button"
      tabIndex={0}
      style={{
        display: 'flex',
        alignItems: 'center',
        padding: '14px 16px',
        background: '#fff',
        borderBottom: '1px solid #f0f0f0',
        cursor: 'pointer',
        transition: 'background 0.15s',
        touchAction: 'manipulation',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      {/* 左侧主要信息 */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 6,
        }}>
          <span style={{
            fontSize: 15,
            fontWeight: 600,
            color: '#1a1a1a',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            maxWidth: '65%',
          }}>
            {order.customer_name || '未知客户'}
          </span>
          <span style={{
            fontSize: 11,
            padding: '1px 8px',
            borderRadius: 4,
            color: s.color,
            background: s.bg,
            flexShrink: 0,
          }}>
            {s.label}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 10, fontSize: 12, color: '#888' }}>
          {order.order_date && <span>📅 {order.order_date}</span>}
          {order.order_date && order.total_quantity > 0 && <span style={{ color: '#ddd' }}>|</span>}
          {order.total_quantity > 0 && <span>{order.total_quantity}张</span>}
          {!order.order_date && order.total_quantity === 0 && (
            <span style={{ color: '#ccc' }}>查看详情</span>
          )}
        </div>
      </div>

      {/* 箭头 */}
      <RightOutlined style={{ color: '#ccc', fontSize: 14, flexShrink: 0, marginLeft: 8 }} />
    </div>
  );
}
