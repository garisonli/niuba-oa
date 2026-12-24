import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Card, Form, Input, Select, Button, Space, Tabs, message, Descriptions,
  Divider, Table, Row, Col, Upload, Popconfirm,
} from 'antd';
import { PlusOutlined, DeleteOutlined, ArrowLeftOutlined, UploadOutlined, LinkOutlined } from '@ant-design/icons';
import { customerAPI, optionsAPI, uploadAPI } from '../services/api';
import { useMobile } from '../hooks/useMobile';

export default function CustomerDetail() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isMobile } = useMobile();
  const isNew = id === 'new';
  const isEdit = isNew || searchParams.get('edit') === '1';

  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [customer, setCustomer] = useState(null);
  const [contacts, setContacts] = useState([]);
  const [options, setOptions] = useState({});
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);

  // Responsive col spans
  const colSpan = isMobile ? 24 : 12;
  const colSpan3 = isMobile ? 24 : 8;
  const colSpanHalf = isMobile ? 12 : 6;

  const loadOptions = async () => {
    const cats = ['customer_category', 'customer_source', 'cover_type', 'cover_name', 'font_type'];
    const result = {};
    for (const cat of cats) {
      try { result[cat] = await optionsAPI.list(cat); } catch { result[cat] = []; }
    }
    setOptions(result);
  };

  useEffect(() => { loadOptions(); }, []);

  useEffect(() => {
    if (!isNew && id) {
      setLoading(true);
      customerAPI.get(id)
        .then((data) => {
          setCustomer(data);
          form.setFieldsValue(data);
          setContacts(data.contacts || []);
          try {
            const parsed = data.attachments ? JSON.parse(data.attachments) : [];
            setAttachments(parsed);
          } catch { setAttachments(data.attachments ? [data.attachments] : []); }
        })
        .catch(() => message.error('加载客户信息失败'))
        .finally(() => setLoading(false));
    }
  }, [id]);

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      const payload = { ...values, contacts, attachments: JSON.stringify(attachments) };

      if (isNew) {
        await customerAPI.create(payload);
        message.success('客户创建成功');
        navigate('/customers');
      } else {
        await customerAPI.update(id, payload);
        message.success('客户更新成功');
        navigate(`/customers/${id}`);
      }
    } catch (err) {
      if (err.errorFields) return;
      message.error('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const addContact = () => {
    setContacts([...contacts, { name: '', wangwang: '', wechat: '', phone: '', address: '' }]);
  };

  const updateContact = (index, field, value) => {
    const newContacts = [...contacts];
    newContacts[index] = { ...newContacts[index], [field]: value };
    setContacts(newContacts);
  };

  const removeContact = (index) => {
    setContacts(contacts.filter((_, i) => i !== index));
  };

  const renderContactForm = () => (
    <div>
      {contacts.map((c, i) => (
        <Card key={i} size="small" style={{ marginBottom: 8 }} extra={
          <Button type="text" danger icon={<DeleteOutlined />} onClick={() => removeContact(i)} />
        }>
          <Row gutter={[isMobile ? 0 : 16, 8]}>
            <Col span={isMobile ? 12 : 6}>
              <Input placeholder="姓名" value={c.name} onChange={(e) => updateContact(i, 'name', e.target.value)} />
            </Col>
            <Col span={isMobile ? 12 : 6}>
              <Input placeholder="旺旺号" value={c.wangwang} onChange={(e) => updateContact(i, 'wangwang', e.target.value)} />
            </Col>
            <Col span={isMobile ? 12 : 6}>
              <Input placeholder="微信号" value={c.wechat} onChange={(e) => updateContact(i, 'wechat', e.target.value)} />
            </Col>
            <Col span={isMobile ? 12 : 6}>
              <Input placeholder="手机" value={c.phone} onChange={(e) => updateContact(i, 'phone', e.target.value)} />
            </Col>
            <Col span={24}>
              <Input placeholder="收件地址" value={c.address} onChange={(e) => updateContact(i, 'address', e.target.value)} />
            </Col>
          </Row>
        </Card>
      ))}
      <Button type="dashed" onClick={addContact} block icon={<PlusOutlined />}>添加联系人</Button>
    </div>
  );

  const opt = (cat) => (options[cat] || []).map(o => ({ label: o.label, value: o.label }));

  // ─── 查看模式 ───
  if (!isEdit && customer) {
    return (
      <div className={isMobile ? 'detail-container' : ''}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/customers')} style={{ marginBottom: 16 }}>返回</Button>
        <Card title={`${customer.name}`} extra={
          <Space>
            <Button type="primary" onClick={() => navigate(`/customers/${id}?edit=1`)}>编辑</Button>
            <Popconfirm
              title="确定删除此客户？"
              onConfirm={async () => {
                try {
                  await customerAPI.delete(id);
                  message.success('客户已删除');
                  navigate('/customers');
                } catch { message.error('删除失败'); }
              }}
            >
              <Button danger icon={<DeleteOutlined />}>删除</Button>
            </Popconfirm>
          </Space>
        } loading={loading}>
          <Descriptions column={isMobile ? 1 : 2} bordered size={isMobile ? 'default' : 'small'}>
            <Descriptions.Item label="编号">{customer.code}</Descriptions.Item>
            <Descriptions.Item label="客户名称">{customer.name}</Descriptions.Item>
            <Descriptions.Item label="类别">{customer.category}</Descriptions.Item>
            <Descriptions.Item label="来源">{customer.source}</Descriptions.Item>
            <Descriptions.Item label="电话">{customer.phone}</Descriptions.Item>
            <Descriptions.Item label="地址">{customer.address}</Descriptions.Item>
          </Descriptions>
          <Divider>财务信息</Divider>
          <Descriptions column={isMobile ? 1 : 2} bordered size={isMobile ? 'default' : 'small'}>
            <Descriptions.Item label="纳税人识别号">{customer.tax_id}</Descriptions.Item>
            <Descriptions.Item label="开票抬头">{customer.invoice_title}</Descriptions.Item>
            <Descriptions.Item label="实际开票金额">{customer.invoice_amount}</Descriptions.Item>
            <Descriptions.Item label="其他说明">{customer.finance_notes}</Descriptions.Item>
          </Descriptions>
          <Divider>版本说明</Divider>
          <Descriptions column={isMobile ? 1 : 3} bordered size={isMobile ? 'default' : 'small'}>
            <Descriptions.Item label="封面类型">{customer.cover_type}</Descriptions.Item>
            <Descriptions.Item label="封面名称">{customer.cover_name}</Descriptions.Item>
            <Descriptions.Item label="套字类型">{customer.font_type}</Descriptions.Item>
            <Descriptions.Item label="定制说明" span={isMobile ? 1 : 3}>{customer.custom_notes}</Descriptions.Item>
            <Descriptions.Item label="附件" span={isMobile ? 1 : 3}>
              {(() => {
                try {
                  const files = customer.attachments ? JSON.parse(customer.attachments) : [];
                  return files.length > 0 ? files.map((f, i) => (
                    <a key={i} href={f.url} target="_blank" rel="noreferrer" style={{ marginRight: 12 }}>
                      <LinkOutlined /> {f.name}
                    </a>
                  )) : '暂无附件';
                } catch { return customer.attachments || '暂无附件'; }
              })()}
            </Descriptions.Item>
          </Descriptions>
          <Divider>联系人</Divider>
          {(customer.contacts || []).length > 0 ? (
            <Table dataSource={customer.contacts} rowKey="id" pagination={false} size="small"
              columns={[
                { title: '姓名', dataIndex: 'name' },
                { title: '旺旺号', dataIndex: 'wangwang' },
                { title: '微信号', dataIndex: 'wechat' },
                { title: '手机', dataIndex: 'phone' },
                { title: '收件地址', dataIndex: 'address', ellipsis: true },
              ]}
              scroll={isMobile ? { x: 500 } : undefined}
            />
          ) : <div style={{ color: '#999' }}>暂无联系人</div>}
        </Card>
      </div>
    );
  }

  // ─── 编辑/新增模式 ───
  return (
    <div className={isMobile ? 'detail-container' : ''}>
      <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(isNew ? '/customers' : `/customers/${id}`)} style={{ marginBottom: 16 }}>返回</Button>
      <Card title={isNew ? '新增客户' : '编辑客户'} loading={loading}>
        <Form form={form} layout="vertical">
          <Tabs
            size={isMobile ? 'small' : 'middle'}
            tabBarStyle={isMobile ? { fontSize: 13 } : {}}
            items={[
              {
                key: 'basic',
                label: '基础信息',
                children: (
                  <Row gutter={[isMobile ? 0 : 16, 0]}>
                    <Col span={24}>
                      <Form.Item name="name" label="客户名称" rules={[{ required: true, message: '请输入客户名称' }]}>
                        <Input />
                      </Form.Item>
                    </Col>
                    <Col span={colSpan}>
                      <Form.Item name="category" label="客户类别">
                        <Select options={opt('customer_category')} allowClear placeholder="请选择" />
                      </Form.Item>
                    </Col>
                    <Col span={colSpan}>
                      <Form.Item name="source" label="客户来源">
                        <Select options={opt('customer_source')} allowClear placeholder="请选择" />
                      </Form.Item>
                    </Col>
                    <Col span={colSpan}>
                      <Form.Item name="phone" label="办公电话"><Input /></Form.Item>
                    </Col>
                    <Col span={colSpan}>
                      <Form.Item name="address" label="地址"><Input /></Form.Item>
                    </Col>
                  </Row>
                ),
              },
              {
                key: 'finance',
                label: '财务信息',
                children: (
                  <Row gutter={[isMobile ? 0 : 16, 0]}>
                    <Col span={colSpan}><Form.Item name="tax_id" label="纳税人识别号"><Input /></Form.Item></Col>
                    <Col span={colSpan}><Form.Item name="invoice_title" label="开票抬头"><Input /></Form.Item></Col>
                    <Col span={colSpan}><Form.Item name="invoice_amount" label="实际开票金额"><Input type="number" /></Form.Item></Col>
                    <Col span={24}><Form.Item name="finance_notes" label="其他说明"><Input.TextArea rows={3} /></Form.Item></Col>
                  </Row>
                ),
              },
              {
                key: 'version',
                label: '版本说明',
                children: (
                  <Row gutter={[isMobile ? 0 : 16, 0]}>
                    <Col span={colSpan}>
                      <Form.Item name="cover_type" label="封面类型">
                        <Select options={opt('cover_type')} allowClear placeholder="请选择" />
                      </Form.Item>
                    </Col>
                    <Col span={colSpan}>
                      <Form.Item name="cover_name" label="封面名称">
                        <Select options={opt('cover_name')} allowClear placeholder="请选择" showSearch />
                      </Form.Item>
                    </Col>
                    <Col span={colSpan}>
                      <Form.Item name="font_type" label="套字类型">
                        <Select options={opt('font_type')} allowClear placeholder="请选择" />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item name="custom_notes" label="定制说明">
                        <Input.TextArea rows={4} />
                      </Form.Item>
                    </Col>
                    <Col span={24}>
                      <Form.Item label="上传附件（图片/PDF）">
                        <Upload
                          listType={isMobile ? 'text' : 'picture-card'}
                          showUploadList={true}
                          beforeUpload={async (file) => {
                            const isAllowed = ["image/jpeg", "image/png", "image/gif", "image/webp", "application/pdf"].includes(file.type);
                            if (!isAllowed) {
                              message.error("仅支持 JPG/PNG/GIF/WebP/PDF 格式");
                              return Upload.LIST_IGNORE;
                            }
                            setUploading(true);
                            try {
                              const result = await uploadAPI.upload(file);
                              const url = `/uploads/${result.filename}`;
                              setAttachments(prev => [...prev, { name: file.name, url, uid: result.filename }]);
                              message.success(`上传成功: ${file.name}`);
                            } catch { message.error('上传失败'); }
                            finally { setUploading(false); }
                            return false;
                          }}
                          fileList={attachments.map((a, i) => ({
                            uid: a.uid || i, name: a.name, url: a.url, status: 'done',
                          }))}
                          onRemove={(file) => {
                            setAttachments(prev => prev.filter(a => a.uid !== file.uid));
                          }}
                          accept=".jpg,.jpeg,.png,.gif,.webp,.pdf"
                        >
                          {attachments.length < 10 && (
                            <div><UploadOutlined /><div style={{ marginTop: 8 }}>上传</div></div>
                          )}
                        </Upload>
                      </Form.Item>
                    </Col>
                  </Row>
                ),
              },
              {
                key: 'contacts',
                label: '联系人',
                children: renderContactForm(),
              },
            ]}
          />
        </Form>
        <div style={{ textAlign: 'right', marginTop: 16 }}>
          <Space>
            <Button onClick={() => navigate(isNew ? '/customers' : `/customers/${id}`)}>取消</Button>
            <Button type="primary" onClick={handleSave} loading={saving}>保存</Button>
          </Space>
        </div>
      </Card>
    </div>
  );
}
