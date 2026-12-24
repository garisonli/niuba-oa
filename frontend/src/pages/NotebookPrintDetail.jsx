import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Card, Form, Input, Select, Button, Space, message, Descriptions,
  Divider, Row, Col, DatePicker, InputNumber, Popconfirm,
} from 'antd';
import { DeleteOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { notebookPrintAPI, optionsAPI } from '../services/api';
import { useMobile } from '../hooks/useMobile';
import dayjs from 'dayjs';

const STATUS_OPTIONS = [
  { label: '待下印', value: 'pending' },
  { label: '已下单', value: 'ordered' },
  { label: '已到货', value: 'received' },
  { label: '已完成', value: 'done' },
];

export default function NotebookPrintDetail() {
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
    const cats = ['nb_binding', 'nb_laminated', 'nb_paper', 'nb_weight', 'nb_print_side', 'nb_color'];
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
      notebookPrintAPI.get(id)
        .then((data) => {
          setRecord(data);
          const fd = {
            ...data,
            order_date: data.order_date ? dayjs(data.order_date) : null,
            expected_arrival_date: data.expected_arrival_date ? dayjs(data.expected_arrival_date) : null,
            arrival_date: data.arrival_date ? dayjs(data.arrival_date) : null,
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
        expected_arrival_date: values.expected_arrival_date?.format('YYYY-MM-DD'),
        arrival_date: values.arrival_date?.format('YYYY-MM-DD'),
      };
      if (isNew) {
        await notebookPrintAPI.create(payload);
        message.success('创建成功');
        navigate('/notebook-print');
      } else {
        await notebookPrintAPI.update(id, payload);
        message.success('更新成功');
        navigate(`/notebook-print/${id}`);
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
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/notebook-print')} style={{ marginBottom: 16 }}>返回</Button>
        <Card title={`本子印刷 #${record.id} · ${record.project_name || ''}`} extra={
          isAdmin && (
            <Space>
              <Button type="primary" onClick={() => navigate(`/notebook-print/${id}?edit=1`)}>编辑</Button>
              <Popconfirm title="确定删除?" onConfirm={async () => { try { await notebookPrintAPI.delete(id); message.success('已删除'); navigate('/notebook-print'); } catch { message.error('删除失败'); } }}>
                <Button danger icon={<DeleteOutlined />}>删除</Button>
              </Popconfirm>
            </Space>
          )
        } loading={loading}>
          <Descriptions column={isMobile ? 1 : 3} bordered size="small">
            <Descriptions.Item label="下单日期">{record.order_date || '-'}</Descriptions.Item>
            <Descriptions.Item label="客户旺旺名">{record.wangwang || '-'}</Descriptions.Item>
            <Descriptions.Item label="本册名称">{record.book_name || '-'}</Descriptions.Item>
            <Descriptions.Item label="成品尺寸(mm)">{record.finished_size || '-'}</Descriptions.Item>
            <Descriptions.Item label="成品数量">{record.finished_qty ?? '-'}</Descriptions.Item>
            <Descriptions.Item label="封面纸张">{record.cover_paper || '-'}</Descriptions.Item>
            <Descriptions.Item label="封面克重">{record.cover_weight || '-'}</Descriptions.Item>
            <Descriptions.Item label="封面印刷面">{record.cover_print_side || '-'}</Descriptions.Item>
            <Descriptions.Item label="封面颜色">{record.cover_color || '-'}</Descriptions.Item>
            <Descriptions.Item label="是否覆膜">{record.laminated || '-'}</Descriptions.Item>
            <Descriptions.Item label="装订方式">{record.binding || '-'}</Descriptions.Item>
            <Descriptions.Item label="预计到货">{record.expected_arrival_date || '-'}</Descriptions.Item>
            <Descriptions.Item label="文件位置">{record.file_location || '-'}</Descriptions.Item>
            <Descriptions.Item label="状态">
              <Select value={record.status || 'pending'} size="small" style={{ width: 100 }}
                onChange={async (v) => { try { await notebookPrintAPI.updateStatus(id, v); message.success('状态已更新'); setRecord(p => ({ ...p, status: v })); } catch { message.error('更新失败'); } }}
                options={STATUS_OPTIONS} />
            </Descriptions.Item>
            <Descriptions.Item label="其他补充说明" span={isMobile ? 1 : 3}>{record.notes || '-'}</Descriptions.Item>
            <Descriptions.Item label="到货日期">{record.arrival_date || '-'}</Descriptions.Item>
            <Descriptions.Item label="数量验收">{record.qty_check || '-'}</Descriptions.Item>
            <Descriptions.Item label="质量验收">{record.quality_check || '-'}</Descriptions.Item>
            <Descriptions.Item label="其他补充说明(到货)" span={isMobile ? 1 : 3}>{record.arrival_notes || '-'}</Descriptions.Item>
          </Descriptions>
          <Divider>内页明细</Divider>
          <Descriptions column={isMobile ? 1 : 3} bordered size="small">
            <Descriptions.Item label="内页纸张材质">{record.page_paper || '-'}</Descriptions.Item>
            <Descriptions.Item label="内页克重">{record.page_weight || '-'}</Descriptions.Item>
            <Descriptions.Item label="内页印刷面">{record.page_print_side || '-'}</Descriptions.Item>
            <Descriptions.Item label="内页颜色">{record.page_color || '-'}</Descriptions.Item>
            <Descriptions.Item label="内页张数">{record.page_count ?? '-'}</Descriptions.Item>
          </Descriptions>
        </Card>
      </div>
    );
  }

  // ─── 编辑/新增模式 ───
  return (
    <div className={isMobile ? 'detail-container' : ''}>
      <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(isNew ? '/notebook-print' : `/notebook-print/${id}`)} style={{ marginBottom: 16 }}>返回</Button>
      <Card title={isNew ? '新增本子印刷' : '编辑本子印刷'} loading={loading}>
        <Form form={form} layout="vertical" initialValues={{ cover_print_side: '单面', laminated: '不覆膜' }}>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colSpan}>
              <Form.Item name="project_name" label="项目名称" rules={[{ required: true, message: '请填写' }]}>
                <Input placeholder="如：崇仁县宝水幼儿园 / 现货备课本" />
              </Form.Item>
            </Col>
            <Col span={colSpan}>
              <Form.Item name="order_date" label="下单日期"><DatePicker style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col span={colSpan}>
              <Form.Item name="wangwang" label="客户旺旺名"><Input /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colHalf}>
              <Form.Item name="book_name" label="本册名称"><Input placeholder="如：备课本 / 观察记录本" /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="finished_size" label="成品尺寸(mm)"><Input placeholder="如 185*260" /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="finished_qty" label="成品数量"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colHalf}>
              <Form.Item name="cover_paper" label="封面纸张材质"><Select options={opt('nb_paper')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="cover_weight" label="封面纸张克重"><Select options={opt('nb_weight')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="cover_print_side" label="封面印刷面"><Select options={opt('nb_print_side')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="cover_color" label="封面印刷颜色"><Select options={opt('nb_color')} allowClear /></Form.Item>
            </Col>
          </Row>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colHalf}>
              <Form.Item name="laminated" label="是否覆膜"><Select options={opt('nb_laminated')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="binding" label="装订方式"><Select options={opt('nb_binding')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="expected_arrival_date" label="预计到货日期"><DatePicker style={{ width: '100%' }} /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="file_location" label="文件位置"><Input placeholder="如：服务器/设计/xxx/" /></Form.Item>
            </Col>
          </Row>
          <Form.Item name="notes" label="其他补充说明"><Input.TextArea rows={2} /></Form.Item>

          <Divider>内页明细</Divider>
          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colHalf}>
              <Form.Item name="page_paper" label="内页纸张材质"><Select options={opt('nb_paper')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="page_weight" label="内页克重"><Select options={opt('nb_weight')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="page_print_side" label="内页印刷面"><Select options={opt('nb_print_side')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="page_color" label="内页印刷颜色"><Select options={opt('nb_color')} allowClear /></Form.Item>
            </Col>
            <Col span={colHalf}>
              <Form.Item name="page_count" label="内页张数"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
            </Col>
          </Row>

          {!isNew && (
            <>
              <Divider>到货验收</Divider>
              <Row gutter={[isMobile ? 0 : 16, 0]}>
                <Col span={colHalf}>
                  <Form.Item name="arrival_date" label="到货日期"><DatePicker style={{ width: '100%' }} /></Form.Item>
                </Col>
                <Col span={colHalf}>
                  <Form.Item name="qty_check" label="数量验收"><Input placeholder="如：没问题 / 1600+3490" /></Form.Item>
                </Col>
                <Col span={colHalf}>
                  <Form.Item name="quality_check" label="质量验收"><Input placeholder="没问题 / 有问题" /></Form.Item>
                </Col>
              </Row>
              <Form.Item name="arrival_notes" label="其他补充说明(到货)"><Input.TextArea rows={2} /></Form.Item>
            </>
          )}

          <Row gutter={[isMobile ? 0 : 16, 0]}>
            <Col span={colSpan}>
              <Form.Item name="status" label="状态"><Select options={STATUS_OPTIONS} allowClear /></Form.Item>
            </Col>
          </Row>
        </Form>

        <div style={{ textAlign: 'right', marginTop: 16 }}>
          <Space>
            <Button onClick={() => navigate(isNew ? '/notebook-print' : `/notebook-print/${id}`)}>取消</Button>
            <Button type="primary" onClick={handleSave} loading={saving}>保存</Button>
          </Space>
        </div>
      </Card>
    </div>
  );
}
