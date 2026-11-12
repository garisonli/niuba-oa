import { useState, useEffect, useRef, useCallback } from 'react';
import { Badge, Popover, List, Button, Typography, Empty, message } from 'antd';
import { BellOutlined, CheckOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { notificationAPI } from '../services/api';

const { Text } = Typography;

export default function NotificationBell() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const pollingRef = useRef(null);
  const navigate = useNavigate();

  const loadNotifications = useCallback(async () => {
    try {
      const data = await notificationAPI.list({ limit: 20 });
      setNotifications(data.items || []);
      setUnreadCount(data.unread_count || 0);
    } catch { /* silent */ }
  }, []);

  // Polling: 每 15 秒查一次未读
  useEffect(() => {
    loadNotifications();
    pollingRef.current = setInterval(() => {
      notificationAPI.list({ limit: 1, unread_only: true }).then(data => {
        setUnreadCount(data.unread_count || 0);
      }).catch(() => {});
    }, 15000);
    return () => clearInterval(pollingRef.current);
  }, [loadNotifications]);

  // 打开面板时刷新完整列表
  const handleOpenChange = async (visible) => {
    setOpen(visible);
    if (visible) {
      setLoading(true);
      await loadNotifications();
      setLoading(false);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationAPI.markAllRead();
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      setUnreadCount(0);
      message.success('全部标为已读');
    } catch { message.error('操作失败'); }
  };

  const handleItemClick = async (item) => {
    // 标记已读
    if (!item.is_read) {
      try {
        await notificationAPI.markRead(item.id);
        setNotifications(prev => prev.map(n =>
          n.id === item.id ? { ...n, is_read: true } : n
        ));
        setUnreadCount(prev => Math.max(0, prev - 1));
      } catch { /* ignore */ }
    }
    // 跳转到订单
    if (item.order_id) {
      setOpen(false);
      navigate(`/orders/${item.order_id}`);
    }
  };

  const content = (
    <div style={{ width: 320, maxHeight: 400, overflow: 'auto' }}>
      {notifications.length === 0 ? (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="暂无通知"
          style={{ margin: '24px 0' }}
        />
      ) : (
        <>
          <List
            dataSource={notifications}
            loading={loading}
            renderItem={(item) => (
              <List.Item
                onClick={() => handleItemClick(item)}
                style={{
                  cursor: 'pointer',
                  padding: '10px 12px',
                  background: item.is_read ? 'transparent' : '#f0f0ff',
                  borderLeft: item.is_read ? 'none' : '3px solid #4F46E5',
                  transition: 'background 0.2s',
                }}
              >
                <List.Item.Meta
                  title={
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text strong style={{ fontSize: 13 }}>{item.title}</Text>
                      {item.created_at && (
                        <Text type="secondary" style={{ fontSize: 11, flexShrink: 0, marginLeft: 8 }}>
                          {item.created_at.slice(5, 16)}
                        </Text>
                      )}
                    </div>
                  }
                  description={
                    <Text type="secondary" style={{ fontSize: 12 }} ellipsis={{ rows: 2 }}>
                      {item.message}
                    </Text>
                  }
                />
              </List.Item>
            )}
          />
          {unreadCount > 0 && (
            <div style={{ padding: '8px 12px', borderTop: '1px solid #f0f0f0', textAlign: 'center' }}>
              <Button
                size="small"
                type="text"
                icon={<CheckOutlined />}
                onClick={handleMarkAllRead}
              >
                全部标为已读 ({unreadCount})
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );

  return (
    <Popover
      content={content}
      title="通知"
      trigger="click"
      open={open}
      onOpenChange={handleOpenChange}
      placement="bottomRight"
    >
      <Badge count={unreadCount} size="small" offset={[-2, 2]}>
        <Button
          type="text"
          icon={<BellOutlined style={{ fontSize: 18 }} />}
          style={{ color: open ? '#4F46E5' : undefined }}
        />
      </Badge>
    </Popover>
  );
}
