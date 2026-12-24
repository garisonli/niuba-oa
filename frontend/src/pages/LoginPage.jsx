import { useState } from 'react';
import { Form, Input, Button, Card, Checkbox, message, Typography } from 'antd';
import { UserOutlined, LockOutlined } from '@ant-design/icons';
import { authAPI } from '../services/api';
import { useNavigate } from 'react-router-dom';
import { useMobile } from '../hooks/useMobile';

const { Title, Text } = Typography;

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { isMobile } = useMobile();

  const onFinish = async (values) => {
    setLoading(true);
    try {
      const data = await authAPI.login(values.username, values.password, values.remember_me);
      localStorage.setItem('token', data.access_token);
      localStorage.setItem('user', JSON.stringify(data.user));
      message.success(`欢迎回来, ${data.user.display_name || data.user.username}`);
      navigate('/');
    } catch (err) {
      message.error(err.response?.data?.detail || '登录失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      background: 'linear-gradient(135deg, #667eea 0%, #4F46E5 50%, #3730a3 100%)',
      padding: isMobile ? 16 : 0,
    }}>
      {/* 背景装饰 */}
      <div style={{
        position: 'fixed',
        top: '-50%',
        right: '-20%',
        width: 600,
        height: 600,
        borderRadius: '50%',
        background: 'rgba(255,255,255,0.05)',
        pointerEvents: 'none',
      }} />
      <div style={{
        position: 'fixed',
        bottom: '-30%',
        left: '-10%',
        width: 400,
        height: 400,
        borderRadius: '50%',
        background: 'rgba(255,255,255,0.03)',
        pointerEvents: 'none',
      }} />

      <Card
        style={{
          width: isMobile ? '100%' : 400,
          borderRadius: 16,
          boxShadow: '0 20px 60px rgba(0,0,0,0.15)',
          border: 'none',
        }}
      >
        {/* Logo & 标题 */}
        <div style={{
          textAlign: 'center',
          marginBottom: 32,
          paddingTop: 8,
        }}>
          <div style={{
            width: 64,
            height: 64,
            borderRadius: 16,
            background: 'linear-gradient(135deg, #4F46E5, #7C3AED)',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 16,
            boxShadow: '0 4px 12px rgba(79,70,229,0.3)',
          }}>
            <span style={{ fontSize: 28, color: '#fff', fontWeight: 'bold' }}>牛</span>
          </div>
          <Title level={4} style={{ margin: 0, color: '#1a1a1a' }}>牛爸文化 OA 系统</Title>
          <Text type="secondary" style={{ fontSize: 13 }}>客户关系管理平台</Text>
        </div>

        <Form onFinish={onFinish} size="large" layout="vertical">
          <Form.Item
            name="username"
            rules={[{ required: true, message: '请输入用户名' }]}
            style={{ marginBottom: 20 }}
          >
            <Input
              prefix={<UserOutlined style={{ color: '#999' }} />}
              placeholder="用户名"
              style={{ borderRadius: 10, height: 44 }}
            />
          </Form.Item>
          <Form.Item
            name="password"
            rules={[{ required: true, message: '请输入密码' }]}
            style={{ marginBottom: 16 }}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#999' }} />}
              placeholder="密码"
              style={{ borderRadius: 10, height: 44 }}
            />
          </Form.Item>
          <Form.Item style={{ marginBottom: 8 }}>
            <Form.Item name="remember_me" valuePropName="checked" noStyle>
              <Checkbox style={{ color: '#666' }}>记住登录</Checkbox>
            </Form.Item>
          </Form.Item>
          <Form.Item style={{ marginBottom: 0 }}>
            <Button
              type="primary"
              htmlType="submit"
              loading={loading}
              block
              size="large"
              style={{
                height: 44,
                borderRadius: 10,
                fontSize: 15,
                fontWeight: 600,
                background: 'linear-gradient(135deg, #4F46E5, #7C3AED)',
                border: 'none',
                boxShadow: '0 4px 12px rgba(79,70,229,0.3)',
              }}
            >
              登 录
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
}
