import { useState, useEffect, useCallback, useRef } from 'react';
import { Table, Button, Space, Card, Tag, message, Modal, Form, Input, InputNumber, DatePicker, Popconfirm, Row, Col, Select } from 'antd';
import { PlusOutlined, DeleteOutlined, ExportOutlined } from '@ant-design/icons';
import { problemPieceAPI, optionsAPI } from '../services/api';
import { useMobile } from '../hooks/useMobile';
import InfiniteScroll from '../components/InfiniteScroll';
import BarcodeScanner from '../components/BarcodeScanner';
import dayjs from 'dayjs';

const { RangePicker } = DatePicker;
const { TextArea } = Input;

export default function ProblemPieceList() {
  const { isMobile } = useMobile();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [search, setSearch] = useState('');
  const [immediateSearch, setImmediateSearch] = useState('');
  const [dateRange, setDateRange] = useState(null);
  const [carrierFilter, setCarrierFilter] = useState(undefined);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [batchDeleting, setBatchDeleting] = useState(false);
  const [optionsData, setOptionsData] = useState({});
  const [hasMore, setHasMore] = useState(true);
  const searchDebounceRef = useRef(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form] = Form.useForm();

  const user = (() => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } })();
  const isAdmin = user.role === 'admin';

  useEffect(() => {
    optionsAPI.list('express_carrier').then(setOptionsData).catch(() => setOptionsData([]));
  }, []);

  const loadData = useCallback(async (p = 1, ps = 50, append = false) => {
    if (loading) return;
    setLoading(true);
    try {
      const params = { skip: (p - 1) * ps, limit: ps, search: immediateSearch || undefined, carrier: carrierFilter || undefined };
      if (dateRange?.[0]) params.date_from = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.date_to = dateRange[1].format('YYYY-MM-DD');
      const res = await problemPieceAPI.list(params);
      const items = res.items || res;
      if (append) setRecords(prev => [...prev, ...items]);
      else setRecords(items);
      const totalCount = res.total || 0;
      setTotal(totalCount);
      setHasMore((p * ps) < totalCount);
    } catch { message.error('加载失败'); }
    finally { setLoading(false); }
  }, [immediateSearch, dateRange, carrierFilter, loading]);

  useEffect(() => { loadData(1, pageSize); setPage(1); }, [immediateSearch, dateRange, carrierFilter]);

  const handleSearchChange = (v) => {
    setSearch(v);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => { setImmediateSearch(v); setPage(1); }, 400);
  };

  const handleLoadMore = useCallback(() => {
    if (!hasMore || loading) return;
    const next = page + 1;
    setPage(next);
    loadData(next, pageSize, true);
  }, [hasMore, loading, page, pageSize, loadData]);

  const openAdd = () => {
    setEditing(null);
    form.resetFields();
    form.setFieldsValue({ record_date: dayjs() });
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditing(r);
    form.setFieldsValue({
      record_date: r.record_date ? dayjs(r.record_date) : dayjs(),
      carrier: r.carrier,
      express_no: r.express_no,
      problem_desc: r.problem_desc,
      loss_amount: r.loss_amount,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      const payload = {
        record_date: values.record_date?.format('YYYY-MM-DD'),
        carrier: values.carrier,
        express_no: values.express_no,
        problem_desc: values.problem_desc,
        loss_amount: values.loss_amount,
      };
      if (editing) { await problemPieceAPI.update(editing.id, payload); message.success('更新成功'); }
      else { await problemPieceAPI.create(payload); message.success('创建成功'); }
      setModalOpen(false);
      loadData(1, pageSize);
    } catch (err) {
      if (err.errorFields) return;
      message.error('保存失败');
    } finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    try { await problemPieceAPI.delete(id); message.success('已删除'); loadData(1, pageSize); } catch { message.error('删除失败'); }
  };

  const handleBatchDelete = async () => {
    setBatchDeleting(true);
    try { await problemPieceAPI.batchDelete(selectedKeys); message.success(`已删除 ${selectedKeys.length} 条`); setSelectedKeys([]); loadData(1, pageSize); }
    catch { message.error('删除失败'); }
    finally { setBatchDeleting(false); }
  };

  const handleExport = async () => {
    try {
      const params = {};
      if (dateRange?.[0]) params.date_from = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.date_to = dateRange[1].format('YYYY-MM-DD');
      const data = await problemPieceAPI.export(params);
      const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `问题件登记_${dayjs().format('YYYYMMDD')}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { message.error('导出失败'); }
  };

  const carrierOpts = (Array.isArray(optionsData) ? optionsData : optionsData.express_carrier || []).map(o => ({ label: o.label, value: o.label }));

  const columns = [
    { title: 'ID', dataIndex: 'id', width: 60 },
    { title: '日期', dataIndex: 'record_date', width: 110 },
    { title: '快递公司', dataIndex: 'carrier', width: 90 },
    { title: '快递单号', dataIndex: 'express_no', width: 160 },
    { title: '问题说明', dataIndex: 'problem_desc', ellipsis: true },
    { title: '损失金额', dataIndex: 'loss_amount', width: 110, render: (v) => v != null ? `¥${v.toFixed(2)}` : '-' },
    {
      title: '操作', width: 140,
      render: (_, r) => (
        <Space size={4}>
          <Button size="small" onClick={() => openEdit(r)}>编辑</Button>
          {isAdmin && (
            <Popconfirm title="确定删除?" onConfirm={() => handleDelete(r.id)}>
              <Button size="small" danger>删除</Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  if (isMobile) {
    return (
      <div className="page-container">
        <div style={{ background: '#fff', padding: '12px 16px', borderBottom: '1px solid #f0f0f0' }}>
          <Input.Search placeholder="🔍 搜单号 / 问题说明" value={search} onChange={(e) => handleSearchChange(e.target.value)} size="large" style={{ width: '100%' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 16px', background: '#fff', borderBottom: '1px solid #f0f0f0', fontSize: 13, color: '#666' }}>
          <span>{total > 0 ? `共 ${total} 条` : ''}</span>
          <Space>
            <Button size="small" icon={<ExportOutlined />} onClick={handleExport}>导出</Button>
            {isAdmin && <Button size="small" type="primary" icon={<PlusOutlined />} onClick={openAdd}>新增</Button>}
          </Space>
        </div>
        {selectedKeys.length > 0 && (
          <div style={{ padding: '8px 16px', background: '#f0f0ff' }}>
            <Button size="small" danger icon={<DeleteOutlined />} onClick={handleBatchDelete} loading={batchDeleting}>批量删除 ({selectedKeys.length})</Button>
          </div>
        )}
        {records.length === 0 && !loading ? (
          <div className="empty-state"><div className="empty-state-icon">⚠</div><div className="empty-state-text">暂无问题件记录</div></div>
        ) : (
          <InfiniteScroll onLoadMore={handleLoadMore} hasMore={hasMore} loading={loading}>
            {records.map(r => (
              <div key={r.id} onClick={() => openEdit(r)}
                style={{ background: '#fff', margin: '8px 12px', padding: '12px', borderRadius: 8, boxShadow: '0 1px 3px rgba(0,0,0,0.06)', cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600 }}>
                  <span>{r.express_no || r.carrier || `#${r.id}`}</span>
                  <Tag color="red">{r.loss_amount != null ? `¥${r.loss_amount.toFixed(2)}` : '-'}</Tag>
                </div>
                <div style={{ fontSize: 12, color: '#888', marginTop: 4 }}>{r.record_date || '-'} · {r.carrier || '-'}</div>
                {r.problem_desc && <div style={{ fontSize: 12, color: '#555', marginTop: 4, whiteSpace: 'pre-wrap' }}>{r.problem_desc}</div>}
              </div>
            ))}
          </InfiniteScroll>
        )}
        {isAdmin && (
          <div style={{ position: 'fixed', right: 16, bottom: 20, zIndex: 100 }}>
            <Button type="primary" shape="circle" size="large" icon={<PlusOutlined />} onClick={openAdd} style={{ width: 56, height: 56, boxShadow: '0 4px 12px rgba(79,70,229,0.4)' }} />
          </div>
        )}
        <Modal
          title={editing ? '编辑问题件' : '新增问题件'}
          open={modalOpen}
          onOk={handleSave}
          onCancel={() => setModalOpen(false)}
          okText="保存"
          cancelText="取消"
          width={520}
        >
          <Form form={form} layout="vertical" preserve={false}>
            <Row gutter={[12, 0]}>
              <Col span={12}>
                <Form.Item name="record_date" label="日期" rules={[{ required: true, message: '请选择日期' }]}>
                  <DatePicker style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item name="carrier" label="快递公司">
                  <Select options={carrierOpts} allowClear placeholder="选择快递公司" />
                </Form.Item>
              </Col>
            </Row>
            <Form.Item name="express_no" label="快递单号（可扫码）">
              <BarcodeScanner value={form.getFieldValue('express_no')} onScan={(v) => form.setFieldsValue({ express_no: v })} placeholder="扫码或输入快递单号" />
            </Form.Item>
            <Form.Item name="problem_desc" label="问题说明">
              <TextArea rows={3} placeholder="描述问题情况..." />
            </Form.Item>
            <Form.Item name="loss_amount" label="损失金额（元，精确到两位小数）">
              <InputNumber min={0} precision={2} style={{ width: '100%' }} placeholder="如 128.50" />
            </Form.Item>
          </Form>
        </Modal>
      </div>
    );
  }

  return (
    <div>
      <Card
        title="问题件登记"
        extra={
          <Space wrap>
            <RangePicker value={dateRange} onChange={(v) => setDateRange(v)} style={{ width: 280 }} />
            <Select placeholder="快递公司" allowClear style={{ width: 130 }} options={carrierOpts} value={carrierFilter}
              onChange={(v) => setCarrierFilter(v)} />
            <Button icon={<ExportOutlined />} onClick={handleExport}>导出</Button>
            {isAdmin && <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>新增</Button>}
          </Space>
        }
      >
        <Table
          rowSelection={isAdmin ? { selectedRowKeys: selectedKeys, onChange: setSelectedKeys } : undefined}
          dataSource={records}
          columns={columns}
          rowKey="id"
          loading={loading}
          pagination={{ current: page, pageSize, total, showSizeChanger: true, pageSizeOptions: ['20', '50', '100'], showTotal: (t) => `共 ${t} 条` }}
          size="small"
        />
      </Card>

      {selectedKeys.length > 0 && isAdmin && (
        <div style={{ margin: '8px 0', background: '#f0f0ff', padding: '8px 12px', borderRadius: 8 }}>
          <Button danger icon={<DeleteOutlined />} onClick={handleBatchDelete} loading={batchDeleting}>批量删除 ({selectedKeys.length})</Button>
        </div>
      )}

      <Modal
        title={editing ? '编辑问题件' : '新增问题件'}
        open={modalOpen}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        cancelText="取消"
        width={520}
      >
        <Form form={form} layout="vertical" preserve={false}>
          <Row gutter={[12, 0]}>
            <Col span={12}>
              <Form.Item name="record_date" label="日期" rules={[{ required: true, message: '请选择日期' }]}>
                <DatePicker style={{ width: '100%' }} />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item name="carrier" label="快递公司">
                <Select options={carrierOpts} allowClear placeholder="选择快递公司" />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="express_no" label="快递单号（可扫码）">
            <BarcodeScanner value={form.getFieldValue('express_no')} onScan={(v) => form.setFieldsValue({ express_no: v })} placeholder="扫码或输入快递单号" />
          </Form.Item>
          <Form.Item name="problem_desc" label="问题说明">
            <TextArea rows={3} placeholder="描述问题情况..." />
          </Form.Item>
          <Form.Item name="loss_amount" label="损失金额（元，精确到两位小数）">
            <InputNumber min={0} precision={2} style={{ width: '100%' }} placeholder="如 128.50" />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
