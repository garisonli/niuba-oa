import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Form, Input, Select, Button, Space, message, Descriptions,
  Divider, DatePicker, InputNumber, Popconfirm, Row, Col,
} from 'antd';
import { DeleteOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { innerCertAPI, optionsAPI } from '../services/api';
import { useMobile } from '../hooks/useMobile';
import dayjs from 'dayjs';

const STATUS_OPTIONS = [
  { label: '待下印', value: 'pending' },
  { label: '已下单', value: 'ordered' },
  { label: '已到货', value: 'received' },
  { label: '已完成', value: 'done' },
];

export default function InnerCertDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { isMobile } = useMobile();
  const isNew = id === 'new';
  const isEdit = isNew || window.location.search.includes('edit=1');

  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [record, setRecord] = useState(null);
  const [options, setOptions] = useState({});
  const user = (() => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } })();
  const isAdmin = user.role === 'admin';

  const colSpan = isMobile ? 24 : 8;
  const colHalf = isMobile ? 12 : 6;

  const loadOptions = useCallback(async () => {
    const cats = ['cert_type', 'paper', 'cert_thickness', 'cert_print_side', 'cert_color', 'cert_file_saved', 'cert_quality'];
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
      innerCertAPI.get(id)
        .then((data) => {
          setRecord(data);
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

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      const payload = {
        ...values,
        order_date: values.order_date?.format('YYYY-MM-DD'),
        expected_delivery_date: values.expected_delivery_date?.format('YYYY-MM-DD'),
        receive_date: values.receive_date?.format('YYYY-MM-DD'),
      };
      if (isNew) {
        await innerCertAPI.create(payload);
        message.success('创建成功');
        navigate('/inner-cert');
      } else {
        await innerCertAPI.update(id, payload);
        message.success('更新成功');
        navigate(`/inner-cert/${id}`);
      }
    } catch (err) {
      if (err.errorFields) return;
      message.error('保存失败');
    } finally { setSaving(false); }
  };

  const opt = (cat) => (options[cat] || []).map(o => ({ label: o.label, value: o.label }));

  // ─── 查看模式 ───
  if (!isEdit && record) {
    return (
      <div className={isMobile ? 'detail-container' : ''}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/inner-cert')} style={{ marginBottom: 16 }}>返回</Button>
        <Card title={`单页奖状 #${record.id} · ${record.project_name || ''}`} extra={
          isAdmin && (
            <Space>
              <Button type="primary" onClick={() => navigate(`/inner-cert/${id}?edit=1`)}>编辑</Button>
              <Popconfirm title="确定删除?" onConfirm={async () => { try { await innerCertAPI.delete(id); message.success('已删除'); navigate('/inner-cert'); } catch { message.error('删除失败'); } }}>
                <Button danger icon={<DeleteOutlined />}>删除</Button>
              </Popconfirm>
            </Space>
          )
        } loading={loading}>
          <Descriptions column={isMobile ? 1 : 3} bordered size="small">
            <Descriptions.Item label="项目名称">{record.project_name || '-'}</Descriptions.Item>
            <Descriptions.Item label="下单日期">{record.order_date || '-'}</Descriptions.Item>
            <Descriptions.Item label="客户旺旺号">{record.wangwang || '-'}</Descriptions.Item>
            <Descriptions.Item label="类型">{record.cert_type || '-'}</Descriptions.Item>
            <Descriptions.Item label="纸质">{record.paper || '-'}</Descriptions.Item>
            <Descriptions.Item label="纸张厚度">{record.thickness || '-'}</Descriptions.Item>
            <Descriptions.Item label="印刷面">{record.print_side || '-'}</Descriptions.Item>
            <Descriptions.Item label="颜色">{record.color || '-'}</Descriptions.Item>
            <Descriptions.Item label="成品尺寸(mm)">{record.finished_size || '-'}</Descriptions.Item>
            <Descriptions.Item label="预计交货">{record.expected_delivery_date || '-'}</Descriptions.Item>
            <Descriptions.Item label="品种数量说明" span={isMobile ? 1 : 3}>{record.qty_desc || '-'}</Descriptions.Item>
            <Descriptions.Item label="文件已存服务器">{record.file_saved || '-'}</Descriptions.Item>
            <Descriptions.Item label="收货日期">{record.receive_date || '-'}</Descriptions.Item>
            <Descriptions.Item label="到货数量">{record.received_qty ?? '-'}</Descriptions.Item>
            <Descriptions.Item label="货物质量">{record.quality || '-'}</Descriptions.Item>
            <Descriptions.Item label="状态">
              <Select value={record.status || 'pending'} size="small" style={{ width: 100 }}
                onChange={async (v) => { try { await innerCertAPI.updateStatus(id, v); message.success('状态已更新'); setRecord(p => ({ ...p, status: v })); } catch { message.error('更新失败'); } }}
                options={STATUS_OPTIONS} />
            </Descriptions.Item>
            <Descriptions.Item label="其他说明" span={isMobile ? 1 : 2}>{record.notes || '-'}</Descriptions.Item>
          </Descriptions>
        </Card>
      </div>
    );
  }

  // ─── 编辑/新增模式 ───
  return (
    <div className={isMobile ? 'detail-container' : ''}>
      <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(isNew ? '/inner-cert' : `/inner-cert/${id}`)} style={{ marginBottom: 16 }}>返回</Button>
      <Card title={isNew ? '新增单页奖状' : '编辑单页奖状'} loading={loading}>
        <Form form={form} layout="vertical" initialValues={{ print_side: '双面' }}>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colSpan}>
              <Form.Item name="project_name" label="项目名称" rules={[{ required: true, message: '请填写' }]}>
                <Input placeholder="如：通用彩页 / XX幼儿园" />
              </Form.Item>
            </Col>
            <Col span={colSpan}>
              <Form.Item name="order_date" label="下单日期"><DatePicker style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col span={colSpan}>
              <Form.Item name="wangwang" label="客户旺旺号"><Input /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colHalf}>
              <Form.Item name="cert_type" label="类型"><Select options={opt('cert_type')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="paper" label="纸质"><Select options={opt('paper')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="thickness" label="纸张厚度"><Select options={opt('cert_thickness')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="print_side" label="印刷面"><Select options={opt('cert_print_side')} allowClear /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colHalf}>
              <Form.Item name="color" label="颜色"><Select options={opt('cert_color')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="finished_size" label="成品尺寸(mm)"><Input placeholder="如 210*285" /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="expected_delivery_date" label="预计交货日期"><DatePicker style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="file_saved" label="文件是否已存服务器"><Select options={opt('cert_file_saved')} allowClear /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colSpan}>
              <Form.Item name="qty_desc" label="品种数量说明"><Input.TextArea rows={2} placeholder="如：中班600，大班600" /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colHalf}>
              <Form.Item name="receive_date" label="收货日期"><DatePicker style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="received_qty" label="到货数量"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="quality" label="货物质量"><Select options={opt('cert_quality')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="status" label="状态"><Select options={STATUS_OPTIONS} allowClear /></Form.Item>
            </Col>
          </Row>
          <Form.Item name="notes" label="其他说明"><Input.TextArea rows={2} /></Form.Item>
        </Form>

        <div style={{ textAlign: 'right', marginTop: 16 }}>
          <Space>
            <Button onClick={() => navigate(isNew ? '/inner-cert' : `/inner-cert/${id}`)}>取消</Button>
            <Button type="primary" onClick={handleSave} loading={saving}>保存</Button>
          </Space>
        </div>
      </Card>
    </div>
  );
}
