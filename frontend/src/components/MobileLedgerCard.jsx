import { EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { Tag, Popconfirm } from 'antd';

const RECORD_STYLE = {
  income: { color: '#10B981', bg: '#f0fdf4', label: '收入' },
  expense: { color: '#EF4444', bg: '#fef2f2', label: '支出' },
};

export default function MobileLedgerCard({ record, onEdit, onDelete }) {
  const style = RECORD_STYLE[record.record_type] || RECORD_STYLE.expense;

  return (
    <div
      className="customer-card"
      style={{
        padding: '12px 14px',
        background: '#fff',
        borderBottom: '1px solid #f0f0f0',
        touchAction: 'manipulation',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      {/* 第一行：日期 + 类型标签 */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 6,
      }}>
        <span style={{ fontSize: 13, color: '#888' }}>
          {record.record_date || '-'}
          {record.payer ? ` · ${record.payer}` : ''}
        </span>
        <Tag color={style.color} style={{ marginRight: 0, fontSize: 11, lineHeight: '18px' }}>
          {style.label}
        </Tag>
      </div>

      {/* 第二行：分类/项目 + 金额 */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 4,
      }}>
        <div style={{ flex: 1, minWidth: 0, marginRight: 8 }}>
          <span style={{ fontSize: 14, fontWeight: 500, color: '#1a1a1a' }}>
            {record.category}
          </span>
          {record.item && (
            <span style={{ fontSize: 12, color: '#999', marginLeft: 6 }}>
              / {record.item}
            </span>
          )}
        </div>
        <span style={{
          fontSize: 16,
          fontWeight: 700,
          color: style.color,
          whiteSpace: 'nowrap',
        }}>
          ¥{Number(record.amount || 0).toFixed(2)}
        </span>
      </div>

      {/* 第三行：备注 + 操作 */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}>
        <span style={{
          fontSize: 12,
          color: '#bbb',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          flex: 1,
          minWidth: 0,
          marginRight: 8,
        }}>
          {record.notes || '无备注'}
        </span>
        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
          <span
            onClick={() => onEdit?.(record)}
            role="button"
            tabIndex={0}
            style={{
              fontSize: 16,
              color: '#4F46E5',
              cursor: 'pointer',
              padding: '2px 6px',
            }}
          >
            <EditOutlined />
          </span>
          <Popconfirm title="确定删除？" onConfirm={() => onDelete?.(record.id)}>
            <span
              role="button"
              tabIndex={0}
              style={{
                fontSize: 16,
                color: '#EF4444',
                cursor: 'pointer',
                padding: '2px 6px',
              }}
            >
              <DeleteOutlined />
            </span>
          </Popconfirm>
        </div>
      </div>
    </div>
  );
}
