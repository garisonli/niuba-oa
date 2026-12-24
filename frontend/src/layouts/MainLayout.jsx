import { useState, useEffect } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { authAPI } from '../services/api';
import { Layout, Menu, Avatar, Dropdown, Typography, Button, Modal, Input, Space, message, Drawer } from 'antd';
import {
  TeamOutlined,
  ShoppingCartOutlined,
  SettingOutlined,
  LogoutOutlined,
  DatabaseOutlined,
  WalletOutlined,
  HomeOutlined,
  UserOutlined,
  KeyOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  AuditOutlined,
  BuildOutlined,
  BoxPlotOutlined,
  CarOutlined,
  TrophyOutlined,
  BookOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import NotificationBell from '../components/NotificationBell';
import { useMobile } from '../hooks/useMobile';

const { Header, Sider, Content } = Layout;
const { Text } = Typography;

export default function MainLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isMobile } = useMobile();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [pwdModalOpen, setPwdModalOpen] = useState(false);
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [changingPwd, setChangingPwd] = useState(false);
  const user = (() => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } })();
  const isAdmin = user.role === 'admin';

  const menuItems = [
    {
      key: '/customers',
      icon: <TeamOutlined />,
      label: '客户管理',
      adminOnly: true,
    },
    {
      key: '/orders',
      icon: <ShoppingCartOutlined />,
      label: '订单记录',
      adminOnly: false,
    },
    {
      key: 'divider1',
      type: 'divider',
      adminOnly: false,
    },
    {
      key: 'divider_ledger',
      type: 'divider',
      adminOnly: false,
    },
    {
      key: '/company-ledger',
      icon: <WalletOutlined />,
      label: '公司财务记账',
      adminOnly: true,
    },
    {
      key: '/personal-ledger',
      icon: <HomeOutlined />,
      label: '个人生活记账',
      adminOnly: false,
    },
    {
      key: 'divider2',
      type: 'divider',
      adminOnly: false,
    },
    {
      key: 'divider_future',
      type: 'divider',
      adminOnly: false,
    },
    {
      key: 'sub_future',
      icon: <AuditOutlined />,
      label: '供应商管理',
      adminOnly: true,
      children: [
        {
          key: '/cover-print',
          icon: <BuildOutlined />,
          label: '封面印刷',
        },
        {
          key: '/inner-cert',
          icon: <TrophyOutlined />,
          label: '单页奖状',
        },
        {
          key: '/notebook-print',
          icon: <BookOutlined />,
          label: '本子印刷',
        },
        {
          key: '/inventory',
          icon: <BoxPlotOutlined />,
          label: '库存管理',
          disabled: true,
        },
      ],
    },
    {
      key: 'sub_shipping',
      icon: <CarOutlined />,
      label: '快递发货',
      adminOnly: true,
      children: [
        {
          key: '/express-weight',
          icon: <BuildOutlined />,
          label: '快递重量记录',
        },
        {
          key: '/problem-piece',
          icon: <WarningOutlined />,
          label: '问题件登记',
        },
      ],
    },
    {
      key: '/settings',
      icon: <SettingOutlined />,
      label: '系统设置',
      adminOnly: true,
    },
  ];

  const filterMenu = (items) => {
    return items
      .filter(item => !item.adminOnly || isAdmin)
      .map(item => {
        if (item.children) return { ...item, children: filterMenu(item.children) };
        return item;
      });
  };

  const handleMenuClick = ({ key }) => {
    if (key.startsWith('/')) {
      navigate(key);
      if (isMobile) setMobileDrawerOpen(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  const handleChangePassword = async () => {
    if (!oldPwd || !newPwd) { message.warning('请填写密码'); return; }
    if (newPwd.length < 4) { message.warning('新密码至少4位'); return; }
    setChangingPwd(true);
    try {
      await authAPI.changePassword(oldPwd, newPwd);
      message.success('密码修改成功');
      setPwdModalOpen(false);
      setOldPwd('');
      setNewPwd('');
    } catch (err) {
      message.error(err.response?.data?.detail || '修改失败');
    } finally {
      setChangingPwd(false);
    }
  };

  const userMenu = {
    items: [
      { key: 'role', label: `角色: ${isAdmin ? '管理员' : '普通员工'}`, disabled: true },
      { type: 'divider' },
      { key: 'password', label: '修改密码', icon: <KeyOutlined /> },
      { type: 'divider' },
      { key: 'logout', label: '退出登录', icon: <LogoutOutlined />, danger: true },
    ],
    onClick: ({ key }) => {
      if (key === 'logout') handleLogout();
      if (key === 'password') setPwdModalOpen(true);
    },
  };

  useEffect(() => {
    if (!localStorage.getItem('token')) navigate('/login');
  }, []);

  const menuContent = (
    <Menu
      theme={isMobile ? 'light' : 'dark'}
      mode="inline"
      selectedKeys={[location.pathname]}
      items={filterMenu(menuItems)}
      onClick={handleMenuClick}
    />
  );

  // ─── 移动端布局：Drawer + 顶部栏 ───
  if (isMobile) {
    return (
      <Layout style={{ minHeight: '100vh', background: '#f5f5f5' }}>
        {/* 顶部导航栏 */}
        <Header style={{
          background: '#4F46E5',
          padding: '0 12px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          height: 48,
          position: 'sticky',
          top: 0,
          zIndex: 100,
          boxShadow: '0 2px 8px rgba(79,70,229,0.2)',
        }}>
          <Button
            type="text"
            icon={<MenuFoldOutlined style={{ color: '#fff', fontSize: 20 }} />}
            onClick={() => setMobileDrawerOpen(true)}
            style={{ padding: 4, height: 'auto' }}
          />
          <Text style={{ color: '#fff', fontSize: 16, fontWeight: 600 }}>
            {(() => {
              const path = location.pathname;
              if (path.startsWith('/customers')) return '客户管理';
              if (path.startsWith('/orders')) return '订单记录';
              if (path.startsWith('/cover-print')) return '封面印刷';
              if (path.startsWith('/inner-cert')) return '单页奖状';
              if (path.startsWith('/notebook-print')) return '本子印刷';
              if (path.startsWith('/express-weight')) return '快递重量记录';
              if (path.startsWith('/problem-piece')) return '问题件登记';
              if (path.startsWith('/settings')) return '系统设置';
              return '牛爸OA';
            })()}
          </Text>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <NotificationBell />
            <Dropdown menu={userMenu}>
              <Avatar
                icon={<UserOutlined />}
                size="small"
                style={{ background: 'rgba(255,255,255,0.2)', cursor: 'pointer' }}
              />
            </Dropdown>
          </div>
        </Header>

        {/* 侧边抽屉 */}
        <Drawer
          title={
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{
                width: 32, height: 32, borderRadius: 8,
                background: 'linear-gradient(135deg, #4F46E5, #7C3AED)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <span style={{ fontSize: 14, color: '#fff', fontWeight: 'bold' }}>牛</span>
              </div>
              <span style={{ fontWeight: 600 }}>牛爸文化OA</span>
            </div>
          }
          placement="left"
          onClose={() => setMobileDrawerOpen(false)}
          open={mobileDrawerOpen}
          width={250}
          styles={{ body: { padding: 0 } }}
        >
          {menuContent}
        </Drawer>

        {/* 页面内容 */}
        <Content style={{ minHeight: 'calc(100vh - 48px)' }}>
          <Outlet />
        </Content>

        <Modal
          title="修改密码"
          open={pwdModalOpen}
          onCancel={() => { setPwdModalOpen(false); setOldPwd(''); setNewPwd(''); }}
          onOk={handleChangePassword}
          confirmLoading={changingPwd}
          okText="确认修改"
          cancelText="取消"
        >
          <Space direction="vertical" style={{ width: '100%' }}>
            <Input.Password placeholder="当前密码" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} />
            <Input.Password placeholder="新密码（至少4位）" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
          </Space>
        </Modal>
      </Layout>
    );
  }

  // ─── 桌面端布局：固定侧边栏 ───
  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        theme="dark"
        width={220}
      >
        <div style={{
          height: 64,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          fontSize: collapsed ? 16 : 18,
          fontWeight: 'bold',
          borderBottom: '1px solid rgba(255,255,255,0.1)',
        }}>
          {collapsed ? '牛爸' : '牛爸文化OA系统'}
        </div>
        {menuContent}
      </Sider>
      <Layout>
        <Header style={{
          background: '#fff',
          padding: '0 24px',
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          borderBottom: '1px solid #f0f0f0',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <NotificationBell />
            <Dropdown menu={userMenu}>
              <div style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Avatar icon={<UserOutlined />} size="small" />
                <Text>{user.display_name || user.username}</Text>
              </div>
            </Dropdown>
          </div>
        </Header>
        <Content style={{
          margin: 16,
          background: 'transparent',
          borderRadius: 8,
          padding: 0,
          overflow: 'auto',
        }}>
          <Outlet />
        </Content>
      </Layout>

      <Modal
        title="修改密码"
        open={pwdModalOpen}
        onCancel={() => { setPwdModalOpen(false); setOldPwd(''); setNewPwd(''); }}
        onOk={handleChangePassword}
        confirmLoading={changingPwd}
        okText="确认修改"
        cancelText="取消"
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <Input.Password placeholder="当前密码" value={oldPwd} onChange={(e) => setOldPwd(e.target.value)} />
          <Input.Password placeholder="新密码（至少4位）" value={newPwd} onChange={(e) => setNewPwd(e.target.value)} />
        </Space>
      </Modal>
    </Layout>
  );
}
