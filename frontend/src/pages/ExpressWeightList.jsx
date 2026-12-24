import { useState, useEffect, useCallback, useRef } from 'react';
import { Table, Button, Space, Card, Tag, message, Modal, Form, InputNumber, Input, DatePicker, Popconfirm, Row, Col } from 'antd';
import { PlusOutlined, DeleteOutlined, ExportOutlined, ScanOutlined } from '@ant-design/icons';
import { expressWeightAPI, optionsAPI } from '../services/api';
import { useMobile } from '../hooks/useMobile';
import InfiniteScroll from '../components/InfiniteScroll';
import BarcodeScanner from '../components/BarcodeScanner';
import dayjs from 'dayjs';


const { RangePicker } = DatePicker;

export default function ExpressWeightList() {
  const { isMobile } = useMobile();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [search, setSearch] = useState('');
  const [immediateSearch, setImmediateSearch] = useState('');
  const [dateRange, setDateRange] = useState(null);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [batchDeleting, setBatchDeleting] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [expressNo, setExpressNo] = useState('');
  const [weight, setWeight] = useState(null);
  const [recordDate, setRecordDate] = useState(dayjs());
  const [hasMore, setHasMore] = useState(true);
  const searchDebounceRef = useRef(null);

  const user = (() => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } })();
  const isAdmin = user.role === 'admin';

  const loadData = useCallback(async (p = 1, ps = 50, append = false) => {
    if (loading) return;
    setLoading(true);
    try {
      const params = { skip: (p - 1) * ps, limit: ps, search: immediateSearch || undefined };
      if (dateRange?.[0]) params.date_from = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.date_to = dateRange[1].format('YYYY-MM-DD');
      const res = await expressWeightAPI.list(params);
      const items = res.items || res;
      if (append) setRecords(prev => [...prev, ...items]);
      else setRecords(items);
      const totalCount = res.total || 0;
      setTotal(totalCount);
      setHasMore((p * ps) < totalCount);
    } catch { message.error('加载失败'); }
    finally { setLoading(false); }
  }, [immediateSearch, dateRange, loading]);

  useEffect(() => { loadData(1, pageSize); setPage(1); }, [immediateSearch, dateRange]);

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
    setExpressNo('');
    setWeight(null);
    setRecordDate(dayjs());
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditing(r);
    setExpressNo(r.express_no || '');
    setWeight(r.weight);
    setRecordDate(r.record_date ? dayjs(r.record_date) : dayjs());
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!expressNo?.trim()) { message.warning('请填写快递单号'); return; }
    setSaving(true);
    try {
      const payload = { express_no: expressNo.trim(), weight, record_date: recordDate?.format('YYYY-MM-DD') };
      if (editing) { await expressWeightAPI.update(editing.id, payload); message.success('更新成功'); }
      else { await expressWeightAPI.create(payload); message.success('创建成功'); }
      setModalOpen(false);
      loadData(1, pageSize);
    } catch { message.error('保存失败'); }
    finally { setSaving(false); }
  };

  const handleDelete = async (id) => {
    try { await expressWeightAPI.delete(id); message.success('已删除'); loadData(1, pageSize); } catch { message.error('删除失败'); }
  };

  const handleBatchDelete = async () => {
    setBatchDeleting(true);
    try { await expressWeightAPI.batchDelete(selectedKeys); message.success(`已删除 ${selectedKeys.length} 条`); setSelectedKeys([]); loadData(1, pageSize); }
    catch { message.error('删除失败'); }
    finally { setBatchDeleting(false); }
  };

  const handleExport = async () => {
    try {
      const params = {};
      if (dateRange?.[0]) params.date_from = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.date_to = dateRange[1].format('YYYY-MM-DD');
      const data = await expressWeightAPI.export(params);
      const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `快递重量记录_${dayjs().format('YYYYMMDD')}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch { message.error('导出失败'); }
  };

  const columns = [
    { title: 'ID', dataIndex: 'id', width: 60 },
    { title: '日期', dataIndex: 'record_date', width: 120 },
    { title: '快递单号', dataIndex: 'express_no' },
    { title: '重量(kg)', dataIndex: 'weight', width: 100 },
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
          <Input.Search placeholder="🔍 搜快递单号" value={search} onChange={(e) => handleSearchChange(e.target.value)} size="large" style={{ width: '100%' }} />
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
          <div className="empty-state"><div className="empty-state-icon">📦</div><div className="empty-state-text">暂无快递重量记录</div></div>
        ) : (
          <InfiniteScroll onLoadMore={handleLoadMore} hasMore={hasMore} loading={loading}>
            {records.map(r => (
              <div key={r.id} onClick={() => openEdit(r)}
                style={{ background: '#fff', margin: '8px 12px', padding: '12px', borderRadius: 8, boxShadow: '0 1px 3px rgba(0,0,0,0.06)', cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600 }}>
                  <span>{r.express_no}</span>
                  <Tag>{r.weight != null ? `${r.weight} kg` : '-'}</Tag>
                </div>
                <div style={{ fontSize: 12, color: '#888', marginTop: 4 }}>{r.record_date || '-'}</div>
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
          title={editing ? '编辑记录' : '新增记录'}
          open={modalOpen}
          onOk={handleSave}
          onCancel={() => setModalOpen(false)}
          okText="保存"
          cancelText="取消"
          width={460}
        >
          <Row gutter={[0, 12]}>
            <Col span={24}>
              <div style={{ marginBottom: 4, color: '#666', fontSize: 13 }}>日期</div>
              <DatePicker value={recordDate} onChange={(v) => setRecordDate(v)} style={{ width: '100%' }} />
            </Col>
            <Col span={24}>
              <div style={{ marginBottom: 4, color: '#666', fontSize: 13 }}>快递单号（可扫码）</div>
              <BarcodeScanner onScan={setExpressNo} value={expressNo} placeholder="扫码或输入快递单号" />
            </Col>
            <Col span={24}>
              <div style={{ marginBottom: 4, color: '#666', fontSize: 13 }}>重量 (kg，保留一位小数)</div>
              <InputNumber
                value={weight}
                onChange={setWeight}
                min={0}
                precision={1}
                step={0.1}
                style={{ width: '100%' }}
                placeholder="如 1.5"
              />
            </Col>
          </Row>
        </Modal>
      </div>
    );
  }

  return (
    <div>
      <Card
        title="快递重量记录"
        extra={
          <Space wrap>
            <RangePicker value={dateRange} onChange={(v) => setDateRange(v)} style={{ width: 280 }} />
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
        title={editing ? '编辑记录' : '新增记录'}
        open={modalOpen}
        onOk={handleSave}
        onCancel={() => setModalOpen(false)}
        okText="保存"
        cancelText="取消"
        width={460}
      >
        <Row gutter={[0, 12]}>
          <Col span={24}>
            <div style={{ marginBottom: 4, color: '#666', fontSize: 13 }}>日期</div>
            <DatePicker value={recordDate} onChange={(v) => setRecordDate(v)} style={{ width: '100%' }} />
          </Col>
          <Col span={24}>
            <div style={{ marginBottom: 4, color: '#666', fontSize: 13 }}>快递单号（可扫码）</div>
            <BarcodeScanner onScan={setExpressNo} value={expressNo} placeholder="扫码或输入快递单号" />
          </Col>
          <Col span={24}>
            <div style={{ marginBottom: 4, color: '#666', fontSize: 13 }}>重量 (kg，保留一位小数)</div>
            <InputNumber
              value={weight}
              onChange={setWeight}
              min={0}
              precision={1}
              step={0.1}
              style={{ width: '100%' }}
              placeholder="如 1.5"
            />
          </Col>
        </Row>
      </Modal>
    </div>
  );
}
