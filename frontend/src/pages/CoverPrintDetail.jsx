import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Form, Input, Select, Button, Space, message, Descriptions,
  Divider, Table, Row, Col, DatePicker, InputNumber, Popconfirm,
} from 'antd';
import { PlusOutlined, DeleteOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { coverPrintAPI, optionsAPI } from '../services/api';
import { useMobile } from '../hooks/useMobile';
import dayjs from 'dayjs';

const STATUS_OPTIONS = [
  { label: '待下印', value: 'pending' },
  { label: '已下单', value: 'ordered' },
  { label: '已到货', value: 'received' },
  { label: '已完成', value: 'done' },
];

export default function CoverPrintDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isMobile } = useMobile();
  const isNew = id === 'new';
  const isEdit = isNew || location.search.includes('edit=1');

  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [record, setRecord] = useState(null);
  const [items, setItems] = useState([]);
  const [options, setOptions] = useState({});
  const user = (() => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } })();
  const isAdmin = user.role === 'admin';

  const colSpan = isMobile ? 24 : 8;
  const colHalf = isMobile ? 12 : 6;

  const loadOptions = useCallback(async () => {
    const cats = ['cover_type', 'cover_name', 'paper', 'thickness', 'print_side', 'print_color', 'warehouse', 'file_saved', 'quality', 'term_type', 'class_name', 'cover_color'];
    const result = {};
    for (const cat of cats) {
      try { result[cat] = await optionsAPI.list(cat); } catch { result[cat] = []; }
    }
    setOptions(result);
  }, []);

  useEffect(() => { loadOptions(); }, [loadOptions]);

  useEffect(() => {
    if (!isNew && id) {
      setLoading(true);
      coverPrintAPI.get(id)
        .then((data) => {
          setRecord(data);
          setItems(data.items || []);
          const fd = {
            ...data,
            order_date: data.order_date ? dayjs(data.order_date) : null,
            expected_delivery_date: data.expected_delivery_date ? dayjs(data.expected_delivery_date) : null,
            receive_date: data.receive_date ? dayjs(data.receive_date) : null,
          };
          form.setFieldsValue(fd);
        })
        .catch(() => message.error('加载失败'))
        .finally(() => setLoading(false));
    }
  }, [id]);

  const [classOptions, setClassOptions] = useState({});
  const loadClassOptions = async (termType) => {
    if (!termType) return [];
    try { return await optionsAPI.list('class_name', termType); } catch { return []; }
  };
  useEffect(() => {
    const loadAll = async () => {
      const result = {};
      for (const item of items) {
        if (item.term_type && !result[item.term_type]) result[item.term_type] = await loadClassOptions(item.term_type);
      }
      setClassOptions(result);
    };
    loadAll();
  }, [items]);

  const addItem = () => setItems([...items, { term_type: undefined, class_name: undefined, cover_color: undefined, quantity: 0 }]);
  const updateItem = (index, field, value) => {
    const ni = [...items];
    ni[index] = { ...ni[index], [field]: value };
    if (field === 'term_type') { ni[index].class_name = undefined; loadClassOptions(value).then(o => setClassOptions(p => ({ ...p, [value]: o }))); }
    setItems(ni);
  };
  const removeItem = (index) => setItems(items.filter((_, i) => i !== index));

  const totalQuantity = items.reduce((s, i) => s + (i.quantity || 0), 0);

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      const payload = {
        ...values,
        order_date: values.order_date?.format('YYYY-MM-DD'),
        expected_delivery_date: values.expected_delivery_date?.format('YYYY-MM-DD'),
        receive_date: values.receive_date?.format('YYYY-MM-DD'),
        total_quantity: totalQuantity,
        items,
      };
      if (isNew) {
        await coverPrintAPI.create(payload);
        message.success('创建成功');
        navigate('/cover-print');
      } else {
        await coverPrintAPI.update(id, payload);
        message.success('更新成功');
        navigate(`/cover-print/${id}`);
      }
    } catch (err) {
      if (err.errorFields) return;
      message.error('保存失败');
    } finally { setSaving(false); }
  };

  const opt = (cat) => (options[cat] || []).map(o => ({ label: o.label, value: o.label }));

  const itemColumns = [
    {
      title: '学制规格', width: isMobile ? 100 : 130,
      render: (_, __, index) => (
        <Select value={items[index]?.term_type} onChange={(v) => updateItem(index, 'term_type', v)} options={opt('term_type')} placeholder="学制" style={{ width: isMobile ? 90 : 120 }} size="small" />
      ),
    },
    {
      title: '班级', width: isMobile ? 100 : 130,
      render: (_, __, index) => {
        const termType = items[index]?.term_type;
        const classOpts = (classOptions[termType] || []).filter(o => o.parent_label === termType).map(o => ({ label: o.label, value: o.label }));
        return <Select value={items[index]?.class_name} onChange={(v) => updateItem(index, 'class_name', v)} options={classOpts.length ? classOpts : opt('class_name')} placeholder="班级" style={{ width: isMobile ? 90 : 120 }} size="small" />;
      },
    },
    {
      title: '封面颜色', width: isMobile ? 90 : 120,
      render: (_, __, index) => (
        <Select value={items[index]?.cover_color} onChange={(v) => updateItem(index, 'cover_color', v)} options={opt('cover_color')} placeholder="颜色" style={{ width: isMobile ? 80 : 110 }} size="small" />
      ),
    },
    {
      title: '数量', width: isMobile ? 70 : 100,
      render: (_, __, index) => (
        <InputNumber value={items[index]?.quantity} onChange={(v) => updateItem(index, 'quantity', v || 0)} min={0} style={{ width: isMobile ? 60 : 80 }} size="small" />
      ),
    },
    { title: '', width: 50, render: (_, __, index) => <Button type="text" danger icon={<DeleteOutlined />} onClick={() => removeItem(index)} size="small" /> },
  ];

  // ─── 查看模式 ───
  if (!isEdit && record) {
    return (
      <div className={isMobile ? 'detail-container' : ''}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/cover-print')} style={{ marginBottom: 16 }}>返回</Button>
        <Card title={`封面印刷 #${record.id} · ${record.project_name || ''}`} extra={
          isAdmin && (
            <Space>
              <Button type="primary" onClick={() => navigate(`/cover-print/${id}?edit=1`)}>编辑</Button>
              <Popconfirm title="确定删除?" onConfirm={async () => { try { await coverPrintAPI.delete(id); message.success('已删除'); navigate('/cover-print'); } catch { message.error('删除失败'); } }}>
                <Button danger icon={<DeleteOutlined />}>删除</Button>
              </Popconfirm>
            </Space>
          )
        } loading={loading}>
          <Descriptions column={isMobile ? 1 : 3} bordered size="small">
            <Descriptions.Item label="项目名称">{record.project_name}</Descriptions.Item>
            <Descriptions.Item label="下单日期">{record.order_date}</Descriptions.Item>
            <Descriptions.Item label="预计交货">{record.expected_delivery_date || '-'}</Descriptions.Item>
            <Descriptions.Item label="封面类型">{record.cover_type || '-'}</Descriptions.Item>
            <Descriptions.Item label="封面名称">{record.cover_name || '-'}</Descriptions.Item>
            <Descriptions.Item label="仓库位置">{record.warehouse || '-'}</Descriptions.Item>
            <Descriptions.Item label="纸质">{record.paper || '-'}</Descriptions.Item>
            <Descriptions.Item label="纸张厚度">{record.thickness || '-'}</Descriptions.Item>
            <Descriptions.Item label="印刷面">{record.print_side || '-'}</Descriptions.Item>
            <Descriptions.Item label="颜色">{record.color || '-'}</Descriptions.Item>
            <Descriptions.Item label="成品尺寸(mm)">{record.finished_size || '-'}</Descriptions.Item>
            <Descriptions.Item label="状态">
              <Select value={record.status || 'pending'} size="small" style={{ width: 100 }}
                onChange={async (v) => { try { await coverPrintAPI.updateStatus(id, v); message.success('状态已更新'); setRecord(p => ({ ...p, status: v })); } catch { message.error('更新失败'); } }}
                options={STATUS_OPTIONS} />
            </Descriptions.Item>
            <Descriptions.Item label="品种数量说明" span={isMobile ? 1 : 3}>{record.qty_desc || '-'}</Descriptions.Item>
            <Descriptions.Item label="文件已存服务器">{record.file_saved || '-'}</Descriptions.Item>
            <Descriptions.Item label="收货日期">{record.receive_date || '-'}</Descriptions.Item>
            <Descriptions.Item label="到货数量">{record.received_qty ?? '-'}</Descriptions.Item>
            <Descriptions.Item label="货物质量">{record.quality || '-'}</Descriptions.Item>
            <Descriptions.Item label="其他说明" span={isMobile ? 1 : 3}>{record.notes || '-'}</Descriptions.Item>
          </Descriptions>
          <Divider>明细</Divider>
          <Table dataSource={record.items || []} rowKey="id" pagination={false} size="small"
            columns={[
              { title: '学制规格', dataIndex: 'term_type' },
              { title: '班级', dataIndex: 'class_name' },
              { title: '封面颜色', dataIndex: 'cover_color' },
              { title: '数量', dataIndex: 'quantity' },
            ]}
            summary={() => (
              <Table.Summary.Row>
                <Table.Summary.Cell index={0} colSpan={3}><strong>合计</strong></Table.Summary.Cell>
                <Table.Summary.Cell index={1}><strong>{record.total_quantity}</strong></Table.Summary.Cell>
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
      <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(isNew ? '/cover-print' : `/cover-print/${id}`)} style={{ marginBottom: 16 }}>返回</Button>
      <Card title={isNew ? '新增封面印刷' : '编辑封面印刷'} loading={loading}>
        <Form form={form} layout="vertical" initialValues={{ print_side: '双面', file_saved: '否', quality: '未验收' }}>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colSpan}>
              <Form.Item name="project_name" label="项目名称" rules={[{ required: true, message: '请填写' }]}>
                <Input placeholder="如：通用封面 / XX幼儿园" />
              </Form.Item>
            </Col>
            <Col span={colSpan}>
              <Form.Item name="order_date" label="下单日期"><DatePicker style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col span={colSpan}>
              <Form.Item name="expected_delivery_date" label="预计交货日期"><DatePicker style={{ width: '100%' }} /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colHalf}>
              <Form.Item name="cover_type" label="封面类型"><Select options={opt('cover_type')} allowClear showSearch /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="cover_name" label="封面名称"><Select options={opt('cover_name')} allowClear showSearch /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="paper" label="纸质"><Select options={opt('paper')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="thickness" label="纸张厚度"><Select options={opt('thickness')} allowClear /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colHalf}>
              <Form.Item name="print_side" label="印刷面"><Select options={opt('print_side')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="color" label="颜色"><Select options={opt('print_color')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="finished_size" label="成品尺寸(mm)"><Input placeholder="如 210*290" /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="warehouse" label="仓库位置"><Select options={opt('warehouse')} allowClear /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colSpan}>
              <Form.Item name="qty_desc" label="品种数量说明"><Input.TextArea rows={2} placeholder="如：中班600，大班600" /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colHalf}>
              <Form.Item name="file_saved" label="文件是否已存服务器"><Select options={opt('file_saved')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="receive_date" label="收货日期"><DatePicker style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="received_qty" label="到货数量"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="quality" label="货物质量"><Select options={opt('quality')} allowClear /></Form.Item>
            </Col>
          </Row>
          <Form.Item name="notes" label="其他说明"><Input.TextArea rows={2} /></Form.Item>
        </Form>

        <Divider>明细（学制规格 / 班级 / 封面颜色 / 数量）</Divider>
        <Table
          dataSource={items}
          columns={itemColumns}
          rowKey={(_, i) => i}
          pagination={false}
          size="small"
          scroll={isMobile ? { x: 460 } : undefined}
          summary={() => (
            <Table.Summary.Row>
              <Table.Summary.Cell index={0} colSpan={3}><strong>合计</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={1}><strong>{totalQuantity}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={2}></Table.Summary.Cell>
            </Table.Summary.Row>
          )}
          footer={() => <Button type="dashed" onClick={addItem} block icon={<PlusOutlined />}>添加明细行</Button>}
        />

        <div style={{ textAlign: 'right', marginTop: 16 }}>
          <Space>
            <Button onClick={() => navigate(isNew ? '/cover-print' : `/cover-print/${id}`)}>取消</Button>
            <Button type="primary" onClick={handleSave} loading={saving}>保存</Button>
          </Space>
        </div>
      </Card>
    </div>
  );
}
