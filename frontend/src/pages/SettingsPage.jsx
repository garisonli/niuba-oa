import { useState, useEffect } from 'react';
import { Card, Tabs, Table, Button, Modal, Input, Select, Space, message, Popconfirm, Upload, Alert } from 'antd';
import { PlusOutlined, DeleteOutlined, KeyOutlined, UploadOutlined, ExportOutlined } from '@ant-design/icons';
import { optionsAPI, authAPI, backupAPI } from '../services/api';

const CATEGORIES = [
  { key: 'customer_category', label: '客户类别' },
  { key: 'customer_source', label: '客户来源' },
  { key: 'cover_type', label: '封面类型' },
  { key: 'cover_name', label: '封面名称' },
  { key: 'font_type', label: '套字类型' },
  { key: 'font_position', label: '套字位置' },
  { key: 'term_type', label: '学制规格' },
  { key: 'class_name', label: '班级' },
  { key: 'cover_color', label: '封面颜色' },
  { key: 'order_status', label: '订单状态' },
];

export default function SettingsPage() {
  const [optionsData, setOptionsData] = useState({});
  const [loading, setLoading] = useState({});
  const [modalOpen, setModalOpen] = useState(false);
  const [currentCat, setCurrentCat] = useState(null);
  const [newLabel, setNewLabel] = useState('');
  const [users, setUsers] = useState([]);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', password: '', display_name: '', role: 'employee' });
  const [resetPwdModalOpen, setResetPwdModalOpen] = useState(false);
  const [resetTargetUser, setResetTargetUser] = useState(null);
  const [resetNewPwd, setResetNewPwd] = useState('');
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [restoreConfirmOpen, setRestoreConfirmOpen] = useState(false);
  const [pendingFile, setPendingFile] = useState(null);

  const doRestore = async () => {
    if (!pendingFile) return;
    setImporting(true);
    try {
      await backupAPI.import(pendingFile);
      message.success('恢复成功，请刷新页面重新登录');
      setRestoreConfirmOpen(false);
      setPendingFile(null);
      CATEGORIES.forEach(c => loadOptions(c.key));
      loadUsers();
    } catch (e) {
      message.error('恢复失败：' + (e?.response?.data?.detail || e.message));
    } finally {
      setImporting(false);
    }
  };


  const handleExportBackup = async () => {
    setExporting(true);
    try {
      const blob = await backupAPI.export();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'niuba_oa_backup_' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      message.success('导出成功');
    } catch (e) {
      message.error('导出失败：' + (e?.response?.data?.detail || e.message));
    } finally {
      setExporting(false);
    }
  };

  const handleImportBackup = (file) => {
    setPendingFile(file);
    setRestoreConfirmOpen(true);
  };


  const loadOptions = async (cat) => {
    setLoading(prev => ({ ...prev, [cat]: true }));
    try {
      const data = await optionsAPI.list(cat);
      setOptionsData(prev => ({ ...prev, [cat]: data }));
    } catch {
      message.error(`加载 ${cat} 失败`);
    } finally {
      setLoading(prev => ({ ...prev, [cat]: false }));
    }
  };

  const loadUsers = async () => {
    try {
      const data = await authAPI.listUsers();
      setUsers(data);
    } catch { }
  };

  useEffect(() => {
    CATEGORIES.forEach(c => loadOptions(c.key));
    loadUsers();
  }, []);

  const handleAddOption = async () => {
    if (!newLabel.trim()) return;
    try {
      await optionsAPI.create({ category: currentCat, label: newLabel.trim() });
      message.success('添加成功');
      setNewLabel('');
      setModalOpen(false);
      loadOptions(currentCat);
    } catch (err) {
      message.error(err.response?.data?.detail || '添加失败');
    }
  };

  const handleDeleteOption = async (id, cat) => {
    try {
      await optionsAPI.delete(id);
      message.success('删除成功');
      loadOptions(cat);
    } catch {
      message.error('删除失败');
    }
  };

  const handleAddUser = async () => {
    if (!newUser.username || !newUser.password) {
      message.error('请填写用户名和密码');
      return;
    }
    try {
      await authAPI.createUser(newUser);
      message.success('用户创建成功');
      setUserModalOpen(false);
      setNewUser({ username: '', password: '', display_name: '', role: 'employee' });
      loadUsers();
    } catch (err) {
      message.error(err.response?.data?.detail || '创建失败');
    }
  };

  return (
    <Card title="系统设置">
      <Tabs items={[
        {
          key: 'options',
          label: '下拉选项管理',
          children: (
            <Tabs
              tabPosition="left"
              items={CATEGORIES.map(cat => ({
                key: cat.key,
                label: cat.label,
                children: (
                  <div>
                    <Button
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={() => { setCurrentCat(cat.key); setModalOpen(true); }}
                      style={{ marginBottom: 16 }}
                    >
                      添加选项
                    </Button>
                    <Table
                      dataSource={optionsData[cat.key] || []}
                      rowKey="id"
                      loading={loading[cat.key]}
                      size="small"
                      pagination={false}
                      columns={[
                        { title: '选项名称', dataIndex: 'label' },
                        {
                          title: '所属父级', dataIndex: 'parent_label',
                          render: (v) => v || '-',
                        },
                        {
                          title: '排序', dataIndex: 'sort_order', width: 60,
                        },
                        {
                          title: '操作', width: 80,
                          render: (_, record) => (
                            <Popconfirm title="确定删除?" onConfirm={() => handleDeleteOption(record.id, cat.key)}>
                              <Button size="small" danger icon={<DeleteOutlined />} />
                            </Popconfirm>
                          ),
                        },
                      ]}
                    />
                  </div>
                ),
              }))}
            />
          ),
        },
        {
          key: 'users',
          label: '用户管理',
          children: (
            <div>
              <Button type="primary" icon={<PlusOutlined />} onClick={() => setUserModalOpen(true)} style={{ marginBottom: 16 }}>
                新增用户
              </Button>
              <Table
                dataSource={users}
                rowKey="id"
                size="small"
                columns={[
                  { title: '用户名', dataIndex: 'username' },
                  { title: '显示名', dataIndex: 'display_name' },
                  { title: '角色', dataIndex: 'role', render: (v) => v === 'admin' ? '管理员' : '普通员工' },
                  { title: '状态', dataIndex: 'is_active', render: (v) => v ? '启用' : '禁用' },
                  {
                    title: '操作', width: 180,
                    render: (_, record) => (
                      <Space>
                        <Button size="small" icon={<KeyOutlined />} onClick={() => {
                          setResetTargetUser(record);
                          setResetNewPwd('');
                          setResetPwdModalOpen(true);
                        }}>改密</Button>
                        <Popconfirm title={`确定删除用户 ${record.username}？`}
                          onConfirm={async () => {
                            try {
                              await authAPI.deleteUser(record.id);
                              message.success('用户已删除');
                              loadUsers();
                            } catch (err) {
                              message.error(err.response?.data?.detail || '删除失败');
                            }
                          }}
                        >
                          <Button size="small" danger icon={<DeleteOutlined />} />
                        </Popconfirm>
                      </Space>
                    ),
                  },
                ]}
              />
            </div>
          ),
        },
        {
          key: 'backup',
          label: '数据备份',
          children: (
            <div>
              <Card title="全量数据导出 / 导入" size="small" style={{ maxWidth: 560 }}>
                <p style={{ color: '#666', fontSize: 13, marginBottom: 16 }}>
                  导出当前所有业务数据（客户、订单、财务记账、封面印刷、单页奖状、本子印刷、快递记录、下拉选项、用户）为 JSON 文件；
                  导入时可从备份文件恢复全量数据。<br />
                  <b style={{ color: '#EF4444' }}>⚠ 导入会清空并替换当前所有数据，操作前请先导出备份。</b>
                </p>
                <Space wrap>
                  <Button
                    icon={<ExportOutlined />}
                    onClick={handleExportBackup}
                    loading={exporting}
                  >
                    导出数据
                  </Button>
                  <Upload
                    accept=".json"
                    showUploadList={false}
                    beforeUpload={(file) => { handleImportBackup(file); return false; }}
                  >
                    <Button icon={<UploadOutlined />} loading={importing}>
                      导入数据
                    </Button>
                  </Upload>
                </Space>
              </Card>
            </div>
          ),
        },
      ]} />

      <Modal
        title="添加选项"
        open={modalOpen}
        onOk={handleAddOption}
        onCancel={() => { setModalOpen(false); setNewLabel(''); }}
      >
        <Input
          placeholder="输入选项名称"
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          onPressEnter={handleAddOption}
          autoFocus
        />
      </Modal>

      <Modal
        title="新增用户"
        open={userModalOpen}
        onOk={handleAddUser}
        onCancel={() => { setUserModalOpen(false); }}
      >
        <Space direction="vertical" style={{ width: '100%' }}>
          <Input placeholder="用户名" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} />
          <Input placeholder="密码" type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} />
          <Input placeholder="显示名称" value={newUser.display_name} onChange={(e) => setNewUser({ ...newUser, display_name: e.target.value })} />
          <Select
            placeholder="角色"
            value={newUser.role}
            onChange={(v) => setNewUser({ ...newUser, role: v })}
            options={[
              { label: '管理员', value: 'admin' },
              { label: '普通员工', value: 'employee' },
            ]}
            style={{ width: '100%' }}
          />
        </Space>
      </Modal>

      <Modal
        title={`重置密码 - ${resetTargetUser?.username || ''}`}
        open={resetPwdModalOpen}
        onCancel={() => { setResetPwdModalOpen(false); }}
        onOk={async () => {
          if (!resetNewPwd || resetNewPwd.length < 4) {
            message.warning('密码至少4位');
            return;
          }
          try {
            await authAPI.resetPassword(resetTargetUser.id, resetNewPwd);
            message.success('密码已重置');
            setResetPwdModalOpen(false);
          } catch (err) {
            message.error(err.response?.data?.detail || '重置失败');
          }
        }}
      >
        <Input.Password
          placeholder="输入新密码（至少4位）"
          value={resetNewPwd}
          onChange={(e) => setResetNewPwd(e.target.value)}
        />
      </Modal>

      <Modal
        title="⚠ 确认数据恢复"
        open={restoreConfirmOpen}
        onCancel={() => { setRestoreConfirmOpen(false); setPendingFile(null); }}
        onOk={doRestore}
        okText="确认恢复"
        cancelText="取消"
        okButtonProps={{ danger: true, loading: importing }}
      >
        <Alert
          type="warning"
          showIcon
          message="此操作将清空并替换当前所有业务数据（客户、订单、财务记账、封面印刷、单页奖状、本子印刷、快递记录、下拉选项、用户）。"
          description="恢复前请先导出当前数据作为备份。恢复完成后请刷新页面重新登录。"
          style={{ marginBottom: 16 }}
        />
        <p>文件：{pendingFile?.name || '-'}</p>
      </Modal>
    </Card>
  );
}
