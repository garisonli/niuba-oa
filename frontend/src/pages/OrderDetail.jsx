import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Card, Form, Input, Select, Button, Space, message, Descriptions,
  Divider, Table, Row, Col, DatePicker, InputNumber, Popconfirm, Upload,
} from 'antd';
import { PlusOutlined, DeleteOutlined, ArrowLeftOutlined, PrinterOutlined, UploadOutlined, LinkOutlined } from '@ant-design/icons';
import { orderAPI, customerAPI, optionsAPI, uploadAPI } from '../services/api';
import { printOrder } from '../utils/printOrder';
import { useMobile } from '../hooks/useMobile';
import dayjs from 'dayjs';

export default function OrderDetail() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isMobile } = useMobile();
  const isNew = id === 'new';
  const isEdit = isNew || searchParams.get('edit') === '1';

  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [order, setOrder] = useState(null);
  const [items, setItems] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerOptions, setCustomerOptions] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [options, setOptions] = useState({});
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const user = (() => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } })();
  const isAdmin = user.role === 'admin';

  // Responsive col spans
  const colSpan = isMobile ? 24 : 8;
  const colHalf = isMobile ? 12 : 6;

  const loadOptions = useCallback(async () => {
    const cats = ['cover_type', 'cover_name', 'font_type', 'font_position', 'term_type', 'cover_color'];
    const result = {};
    for (const cat of cats) {
      try { result[cat] = await optionsAPI.list(cat); } catch { result[cat] = []; }
    }
    setOptions(result);
  }, []);

  useEffect(() => { loadOptions(); }, [loadOptions]);

  const searchCustomers = async (keyword) => {
    try {
      const data = await customerAPI.brief(keyword);
      setCustomerOptions(data);
    } catch { }
  };

  useEffect(() => {
    if (isNew) searchCustomers('');
  }, [isNew]);

  useEffect(() => {
    if (!isNew && id) {
      setLoading(true);
      orderAPI.get(id)
        .then((data) => {
          setOrder(data);
          setSelectedCustomer({ id: data.customer_id, name: data.customer_name });
          try {
            setAttachments(data.attachments ? JSON.parse(data.attachments) : []);
          } catch { setAttachments(data.attachments ? [data.attachments] : []); }
          const formData = {
            ...data,
            order_date: data.order_date ? dayjs(data.order_date) : null,
            expected_delivery_date: data.expected_delivery_date ? dayjs(data.expected_delivery_date) : null,
          };
          form.setFieldsValue(formData);
          setItems(data.items || []);
        })
        .catch(() => message.error('加载订单失败'))
        .finally(() => setLoading(false));
    }
  }, [id]);

  const loadClassOptions = async (termType) => {
    if (!termType) return [];
    try { return await optionsAPI.list('class_name', termType); } catch { return []; }
  };

  const [classOptions, setClassOptions] = useState({});

  useEffect(() => {
    const loadAll = async () => {
      const result = {};
      for (const item of items) {
        if (item.term_type && !result[item.term_type]) {
          result[item.term_type] = await loadClassOptions(item.term_type);
        }
      }
      setClassOptions(result);
    };
    loadAll();
  }, [items]);

  const handleCustomerSelect = async (customerId) => {
    try {
      const data = await customerAPI.get(customerId);
      setSelectedCustomer({ id: data.id, name: data.name });
      form.setFieldsValue({
        customer_id: data.id,
        wangwang: data.contacts?.[0]?.wangwang || '',
        cover_type: data.cover_type,
        cover_name: data.cover_name,
        font_type: data.font_type,
        extra_notes: data.custom_notes,
      });
      // 把客户资料里的附件自动带出（新建时初始值；已手动加的附件不覆盖）
      if (isNew) {
        try {
          const custFiles = data.attachments ? JSON.parse(data.attachments) : [];
          if (Array.isArray(custFiles) && custFiles.length > 0) {
            setAttachments(custFiles);
            message.info('已带出客户资料附件');
          }
        } catch { /* ignore */ }
      }
    } catch { }
  };

  const addItem = () => {
    setItems([...items, { term_type: undefined, class_name: undefined, cover_color: undefined, quantity: 0 }]);
  };

  const updateItem = (index, field, value) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };
    if (field === 'term_type') {
      newItems[index].class_name = undefined;
      loadClassOptions(value).then((opts) => {
        setClassOptions(prev => ({ ...prev, [value]: opts }));
      });
    }
    setItems(newItems);
  };

  const removeItem = (index) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const totalQuantity = items.reduce((sum, item) => sum + (item.quantity || 0), 0);

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      if (!selectedCustomer && !values.customer_id) {
        message.error('请选择客户');
        return;
      }
      setSaving(true);
      const payload = {
        ...values,
        customer_id: selectedCustomer?.id || values.customer_id,
        order_date: values.order_date?.format('YYYY-MM-DD'),
        expected_delivery_date: values.expected_delivery_date?.format('YYYY-MM-DD'),
        total_quantity: totalQuantity,
        attachments: JSON.stringify(attachments),
        items,
      };
      if (isNew) {
        await orderAPI.create(payload);
        message.success('订单创建成功');
        navigate('/orders');
      } else {
        await orderAPI.update(id, payload);
        message.success('订单更新成功');
        navigate(`/orders/${id}`);
      }
    } catch (err) {
      if (err.errorFields) return;
      message.error('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const opt = (cat) => (options[cat] || []).map(o => ({ label: o.label, value: o.label }));
  const customerOpts = customerOptions.map(c => ({ label: `${c.name} (${c.code})`, value: c.id }));

  const itemColumns = [
    {
      title: '学制规格', dataIndex: 'term_type', width: isMobile ? 100 : 120,
      render: (_, __, index) => (
        <Select
          value={items[index]?.term_type}
          onChange={(v) => updateItem(index, 'term_type', v)}
          options={opt('term_type')}
          placeholder="学制"
          style={{ width: isMobile ? 90 : 120 }}
          size="small"
        />
      ),
    },
    {
      title: '班级', dataIndex: 'class_name', width: isMobile ? 100 : 120,
      render: (_, __, index) => {
        const termType = items[index]?.term_type;
        const classOpts = (classOptions[termType] || [])
          .filter(o => o.parent_label === termType)
          .map(o => ({ label: o.label, value: o.label }));
        return (
          <Select
            value={items[index]?.class_name}
            onChange={(v) => updateItem(index, 'class_name', v)}
            options={classOpts.length > 0 ? classOpts : opt('class_name')}
            placeholder="班级"
            style={{ width: isMobile ? 90 : 120 }}
            size="small"
          />
        );
      },
    },
    {
      title: '颜色', dataIndex: 'cover_color', width: isMobile ? 90 : 120,
      render: (_, __, index) => (
        <Select
          value={items[index]?.cover_color}
          onChange={(v) => updateItem(index, 'cover_color', v)}
          options={opt('cover_color')}
          placeholder="颜色"
          style={{ width: isMobile ? 80 : 110 }}
          size="small"
        />
      ),
    },
    {
      title: '数量', dataIndex: 'quantity', width: isMobile ? 70 : 100,
      render: (_, __, index) => (
        <InputNumber
          value={items[index]?.quantity}
          onChange={(v) => updateItem(index, 'quantity', v || 0)}
          min={0} style={{ width: isMobile ? 60 : 80 }} size="small"
        />
      ),
    },
    {
      title: '', width: 50,
      render: (_, __, index) => (
        <Button type="text" danger icon={<DeleteOutlined />} onClick={() => removeItem(index)} size="small" />
      ),
    },
  ];

  // ─── 查看模式 ───
  if (!isEdit && order) {
    return (
      <div className={isMobile ? 'detail-container' : ''}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/orders')} style={{ marginBottom: 16 }}>返回</Button>
        <Card title={`订单 #${order.id}`} extra={
          isAdmin && (
            <Space>
              <Button type="primary" onClick={() => navigate(`/orders/${id}?edit=1`)}>编辑</Button>
              <Button icon={<PrinterOutlined />} onClick={() => printOrder(order)}>打印</Button>
              <Popconfirm
                title="确定删除此订单？"
                onConfirm={async () => {
                  try {
                    await orderAPI.delete(id);
                    message.success('订单已删除');
                    navigate('/orders');
                  } catch { message.error('删除失败'); }
                }}
              >
                <Button danger icon={<DeleteOutlined />}>删除</Button>
              </Popconfirm>
            </Space>
          )
        } loading={loading}>
          <Descriptions column={isMobile ? 1 : 3} bordered size={isMobile ? 'default' : 'small'}>
            <Descriptions.Item label="下单日期">{order.order_date}</Descriptions.Item>
            <Descriptions.Item label="客户">{order.customer_name}</Descriptions.Item>
            <Descriptions.Item label="旺旺号">{order.wangwang}</Descriptions.Item>
            <Descriptions.Item label="封面类型">{order.cover_type}</Descriptions.Item>
            <Descriptions.Item label="封面名称">{order.cover_name}</Descriptions.Item>
            <Descriptions.Item label="套字类型">{order.font_type}</Descriptions.Item>
            <Descriptions.Item label="套字位置">{order.font_position_special}</Descriptions.Item>
            <Descriptions.Item label="封面张数">{order.total_quantity}</Descriptions.Item>
            <Descriptions.Item label="预计交货">{order.expected_delivery_date}</Descriptions.Item>
            <Descriptions.Item label="状态" span={isMobile ? 1 : 3}>
              {order.status === 'pending' ? '待备货' : order.status === 'production' ? '生产中' : order.status === 'shipped' ? '已发货' : order.status === 'done' ? '已完成' : order.status}
            </Descriptions.Item>
            <Descriptions.Item label="补充说明" span={isMobile ? 1 : 3}>{order.extra_notes}</Descriptions.Item>
            {order.cover_design_file && (
              <Descriptions.Item label="封面效果图" span={isMobile ? 1 : 3}>
                <a href={order.cover_design_file} target="_blank" rel="noreferrer">查看</a>
              </Descriptions.Item>
            )}
            <Descriptions.Item label="到货验收" span={isMobile ? 1 : 3}>{order.delivery_notes}</Descriptions.Item>
            {order.attachments && (
              <Descriptions.Item label="附件" span={isMobile ? 1 : 3}>
                {(() => {
                  try {
                    const files = order.attachments ? JSON.parse(order.attachments) : [];
                    if (Array.isArray(files) && files.length > 0) {
                      return files.map((f, i) => (
                        <a key={i} href={f.url} target="_blank" rel="noreferrer" style={{ marginRight: 12 }}>
                          <LinkOutlined /> {f.name}
                        </a>
                      ));
                    }
                    return '暂无附件';
                  } catch {
                    return String(order.attachments);
                  }
                })()}
              </Descriptions.Item>
            )}
          </Descriptions>
          <Divider>订单明细</Divider>
          <Table dataSource={order.items || []} rowKey="id" pagination={false} size="small"
            columns={[
              { title: '学制规格', dataIndex: 'term_type' },
              { title: '班级', dataIndex: 'class_name' },
              { title: '封面颜色', dataIndex: 'cover_color' },
              { title: '数量', dataIndex: 'quantity' },
            ]}
            scroll={isMobile ? { x: 400 } : undefined}
            summary={() => (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={3}><strong>合计</strong></Table.Summary.Cell>
                <Table.Summary.Cell index={1}><strong>{order.total_quantity}</strong></Table.Summary.Cell>
              </Table.Summary.Row>
            )}
          />
        </Card>
      </div>
    );
  }

  // ─── 编辑/新增模式 ───
  return (
    <div className={isMobile ? 'detail-container' : ''}>
      <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(isNew ? '/orders' : `/orders/${id}`)} style={{ marginBottom: 16 }}>返回</Button>
      <Card title={isNew ? '新增订单' : '编辑订单'} loading={loading}>
        <Form form={form} layout="vertical" initialValues={{ font_position_special: '正常' }}>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colSpan}>
              <Form.Item name="order_date" label="下单日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={colSpan}>
              <Form.Item name="customer_id" label="项目名称(客户)" rules={[{ required: true, message: '请选择客户' }]}>
                <Select
                  showSearch
                  placeholder="搜索并选择客户"
                  filterOption={false}
                  onSearch={searchCustomers}
                  onChange={handleCustomerSelect}
                  options={customerOpts}
                  notFoundContent="无匹配客户"
                />
              </Form.Item>
            </Col>
            <Col span={colSpan}>
              <Form.Item name="wangwang" label="客户旺旺号"><Input /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colHalf}>
              <Form.Item name="cover_type" label="封面类型">
                <Select options={opt('cover_type')} allowClear placeholder="自动带出" />
              </Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="cover_name" label="封面名称">
                <Select options={opt('cover_name')} allowClear placeholder="自动带出" showSearch />
              </Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="font_type" label="套字类型">
                <Select options={opt('font_type')} allowClear placeholder="自动带出" />
              </Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="font_position_special" label="套字位置">
                <Select options={opt('font_position')} />
              </Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colSpan}>
              <Form.Item name="total_quantity" label="封面张数(自动汇总)">
                <InputNumber value={totalQuantity} style={{ width: '100%' }} disabled />
              </Form.Item>
            </Col>
            <Col span={colSpan}>
              <Form.Item name="expected_delivery_date" label="预计交货日期">
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={colSpan}>
              <Form.Item name="status" label="状态">
                <Select options={[
                  { label: '待备货', value: 'pending' },
                  { label: '生产中', value: 'production' },
                  { label: '已发货', value: 'shipped' },
                  { label: '已完成', value: 'done' },
                ]} allowClear />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="extra_notes" label="其他补充说明(联动客户定制说明)">
            <Input.TextArea rows={3} />
          </Form.Item>
          <Form.Item label="附件（图片/PDF，可手动添加或从客户带出）">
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
              onRemove={(file) => {
                setAttachments(prev => prev.filter(a => (a.uid || a.url) !== (file.uid || file.url)));
              }}
              fileList={attachments.map((a, i) => ({
                uid: a.uid || i, name: a.name, url: a.url, status: 'done',
              }))}
              accept=".jpg,.jpeg,.png,.gif,.webp,.pdf"
            >
              {attachments.length < 10 && (
                <div><UploadOutlined /><div style={{ marginTop: 8 }}>上传</div></div>
              )}
            </Upload>
          </Form.Item>
        </Form>

        <Divider>订单明细</Divider>
        <Table
          dataSource={items}
          columns={itemColumns}
          rowKey={(_, i) => i}
          pagination={false}
          size="small"
          scroll={isMobile ? { x: 460 } : undefined}
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0} colSpan={3}><strong>合计 封面张数</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={1}><strong>{totalQuantity}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={2}></Table.Summary.Cell>
            </Table.Summary.Row>
          )}
          footer={() => (
            <Button type="dashed" onClick={addItem} block icon={<PlusOutlined />}>添加明细行</Button>
          )}
        />

        {!isNew && (
          <>
            <Divider>到货验收</Divider>
            <Form.Item name="delivery_notes">
              <Input.TextArea rows={3} placeholder="到货验收记录..." />
            </Form.Item>
          </>
        )}

        <div style={{ textAlign: 'right', marginTop: 16 }}>
          <Space>
            <Button onClick={() => navigate(isNew ? '/orders' : `/orders/${id}`)}>取消</Button>
            <Button type="primary" onClick={handleSave} loading={saving}>保存</Button>
          </Space>
        </div>
      </Card>
    </div>
  );
}
