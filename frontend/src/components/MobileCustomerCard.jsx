import { RightOutlined } from '@ant-design/icons';

/**
 * 移动端客户卡片
 * onClick → 跳转详情
 */
export default function MobileCustomerCard({ customer, onClick }) {
  const { name, code, category, phone } = customer;

  return (
    <div
      className="customer-card"
      onClick={() => onClick?.(customer.id)}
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
        {/* 第一行：名称 + 编号 */}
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
            maxWidth: '70%',
          }}>
            {name}
          </span>
          <span style={{
            fontSize: 11,
            color: '#aaa',
            background: '#f5f5f5',
            padding: '1px 6px',
            borderRadius: 3,
            flexShrink: 0,
          }}>
            {code ? code.slice(-6) : ''}
          </span>
        </div>
        {/* 第二行：最多2个标签 */}
        <div style={{ display: 'flex', gap: 10, fontSize: 12, color: '#888' }}>
          {category && <span>{category}</span>}
          {category && phone && <span style={{ color: '#ddd' }}>|</span>}
          {phone && <span>📞 {phone}</span>}
          {!category && !phone && <span style={{ color: '#ccc' }}>暂无更多信息</span>}
        </div>
      </div>

      {/* 箭头 */}
      <RightOutlined style={{ color: '#ccc', fontSize: 14, flexShrink: 0, marginLeft: 8 }} />
    </div>
  );
}
