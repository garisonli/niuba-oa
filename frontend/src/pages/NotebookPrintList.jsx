import { useState, useEffect, useRef, useCallback } from 'react';
import { Table, Button, Input, Space, Card, Tag, message, DatePicker, Select, Modal, Popconfirm, Upload } from 'antd';
import { PlusOutlined, DeleteOutlined, BuildOutlined, ExportOutlined, UploadOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { notebookPrintAPI, optionsAPI } from '../services/api';
import { useMobile } from '../hooks/useMobile';
import InfiniteScroll from '../components/InfiniteScroll';

const { RangePicker } = DatePicker;

const STATUS_LABEL = { pending: '待下印', ordered: '已下单', received: '已到货', done: '已完成' };
const STATUS_COLOR = { pending: 'default', ordered: 'orange', received: 'blue', done: 'green' };

export default function NotebookPrintList() {
  const { isMobile } = useMobile();
  const navigate = useNavigate();

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [dateRange, setDateRange] = useState(null);
  const [bindingFilter, setBindingFilter] = useState(undefined);
  const [statusFilter, setStatusFilter] = useState(undefined);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [batchDeleting, setBatchDeleting] = useState(false);
  const [optionsData, setOptionsData] = useState({});
  const [hasMore, setHasMore] = useState(true);
  const searchDebounceRef = useRef(null);
  const [immediateSearch, setImmediateSearch] = useState('');

  const user = (() => { try { return JSON.parse(localStorage.getItem('user') || '{}'); } catch { return {}; } })();
  const isAdmin = user.role === 'admin';

  useEffect(() => {
    const load = async () => {
      const cats = ['nb_binding', 'nb_laminated', 'cp_status'];
      const result = {};
      for (const cat of cats) {
        try { result[cat] = await optionsAPI.list(cat); } catch { result[cat] = []; }
      }
      setOptionsData(result);
    };
    load();
  }, []);

  const loadData = useCallback(async (p = 1, ps = 50, append = false) => {
    if (loading) return;
    setLoading(true);
    try {
      const params = {
        skip: (p - 1) * ps,
        limit: ps,
        search: immediateSearch || undefined,
        binding: bindingFilter || undefined,
        status: statusFilter || undefined,
      };
      if (dateRange?.[0]) params.date_from = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.date_to = dateRange[1].format('YYYY-MM-DD');
      const res = await notebookPrintAPI.list(params);
      const items = res.items || res;
      if (append) setRecords(prev => [...prev, ...items]);
      else setRecords(items);
      const totalCount = res.total || 0;
      setTotal(totalCount);
      setHasMore((p * ps) < totalCount);
    } catch { message.error('加载失败'); }
    finally { setLoading(false); }
  }, [immediateSearch, bindingFilter, statusFilter, dateRange, loading]);

  useEffect(() => {
    loadData(1, pageSize);
    setPage(1);
  }, [immediateSearch, bindingFilter, statusFilter, dateRange]);

  const handleSearchChange = (value) => {
    setSearch(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => { setImmediateSearch(value); setPage(1); }, 400);
  };

  const handleLoadMore = useCallback(() => {
    if (!hasMore || loading) return;
    const nextPage = page + 1;
    setPage(nextPage);
    loadData(nextPage, pageSize, true);
  }, [hasMore, loading, page, pageSize, loadData]);

  const handleTableChange = (pagination) => {
    const p = pagination.current || 1;
    const ps = pagination.pageSize || 50;
    setPage(p);
    setPageSize(ps);
    loadData(p, ps);
  };

  const handleDelete = async (id) => {
    try {
      await notebookPrintAPI.delete(id);
      message.success('已删除');
      loadData(page, pageSize);
    } catch { message.error('删除失败'); }
  };

  const handleExport = async () => {
    try {
      const params = {};
      if (dateRange?.[0]) params.date_from = dateRange[0].format('YYYY-MM-DD');
      if (dateRange?.[1]) params.date_to = dateRange[1].format('YYYY-MM-DD');
      const blob = await notebookPrintAPI.export(params);
      const url = URL.createObjectURL(new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `本子印刷导出_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      message.success('导出成功');
    } catch { message.error('导出失败'); }
  };

  const handleImport = async (file) => {
    if (!(file.name.endsWith('.xlsx') || file.name.endsWith('.csv'))) { message.error('仅支持 .xlsx / .csv 文件'); return false; }
    try {
      const res = await notebookPrintAPI.importFile(file);
      message.success(`导入成功 ${res.created} 条`);
      loadData(1, pageSize);
    } catch { message.error('导入失败'); }
    return false;
  };

  const handleBatchDelete = () => {
    if (selectedKeys.length === 0) return;
    Modal.confirm({
      title: '批量删除',
      content: `确定删除选中的 ${selectedKeys.length} 条记录吗？`,
      onOk: async () => {
        setBatchDeleting(true);
        try {
          const res = await notebookPrintAPI.batchDelete(selectedKeys);
          message.success(`成功删除 ${res.deleted} 条`);
          setSelectedKeys([]);
          loadData(page, pageSize);
        } catch { message.error('批量删除失败'); }
        finally { setBatchDeleting(false); }
      },
    });
  };

  const allColumns = [
    { title: 'ID', dataIndex: 'id', width: 60 },
    {
      title: '项目名称', dataIndex: 'project_name', width: 180, ellipsis: true,
      render: (t, r) => <a onClick={() => navigate(`/notebook-print/${r.id}`)}>{t}</a>,
    },
    { title: '本册名称', dataIndex: 'book_name', width: 130, render: (v) => v || '-' },
    { title: '下单日期', dataIndex: 'order_date', width: 100, render: (v) => v || '-' },
    { title: '成品尺寸', dataIndex: 'finished_size', width: 90, render: (v) => v || '-' },
    { title: '成品数量', dataIndex: 'finished_qty', width: 80, render: (v) => v ?? '-' },
    { title: '纸张', dataIndex: 'cover_paper', width: 80, render: (v) => v || '-' },
    { title: '装订方式', dataIndex: 'binding', width: 90, render: (v) => v || '-' },
    { title: '是否覆膜', dataIndex: 'laminated', width: 90, render: (v) => v || '-' },
    { title: '预计到货', dataIndex: 'expected_arrival_date', width: 100, render: (v) => v || '-' },
    {
      title: '状态', dataIndex: 'status', width: 90,
      render: (v) => <Tag color={STATUS_COLOR[v] || 'default'}>{STATUS_LABEL[v] || v || '待下印'}</Tag>,
    },
    { title: '数量验收', dataIndex: 'qty_check', width: 90, render: (v) => v || '-' },
    { title: '质量验收', dataIndex: 'quality_check', width: 90, render: (v) => v || '-' },
    ...(isAdmin ? [{
      title: '操作', width: 80,
      render: (_, r) => (
        <Popconfirm title="确定删除?" onConfirm={() => handleDelete(r.id)}>
          <Button size="small" type="link" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    }] : []),
  ];

  if (isMobile) {
    return (
      <div className="page-container">
        <div style={{ background: '#fff', padding: '12px 16px', borderBottom: '1px solid #f0f0f0' }}>
          <Input.Search placeholder="🔍 搜项目/本册名 / ID" value={search} onChange={(e) => handleSearchChange(e.target.value)} size="large" style={{ width: '100%' }} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 16px', background: '#fff', borderBottom: '1px solid #f0f0f0', fontSize: 13, color: '#666' }}>
          <span>{total > 0 ? `共 ${total} 条` : ''}</span>
          <Space size={4}>
            <Upload accept=".xlsx,.csv" showUploadList={false} beforeUpload={handleImport} maxCount={1}>
              <Button size="small" icon={<UploadOutlined />}>导入</Button>
            </Upload>
            <Button size="small" icon={<ExportOutlined />} onClick={handleExport}>导出</Button>
            <Button size="small" icon={<BuildOutlined />} onClick={() => navigate('/notebook-print/new')}>新增</Button>
          </Space>
        </div>
        {selectedKeys.length > 0 && (
          <div style={{ padding: '8px 16px', background: '#f0f0ff' }}>
            <Button size="small" danger icon={<DeleteOutlined />} onClick={handleBatchDelete} loading={batchDeleting}>批量删除 ({selectedKeys.length})</Button>
          </div>
        )}
        {records.length === 0 && !loading ? (
          <div className="empty-state"><div className="empty-state-icon">📓</div><div className="empty-state-text">暂无本子印刷记录</div></div>
        ) : (
          <InfiniteScroll onLoadMore={handleLoadMore} hasMore={hasMore} loading={loading} endMessage={<div />}>
            {records.map(r => (
              <div key={r.id} onClick={() => navigate(`/notebook-print/${r.id}`)}
                style={{ background: '#fff', margin: '8px 12px', padding: '12px', borderRadius: 8, boxShadow: '0 1px 3px rgba(0,0,0,0.06)', cursor: 'pointer' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, fontWeight: 600 }}>
                  <span>{r.project_name}</span><Tag color={STATUS_COLOR[r.status] || 'default'}>{STATUS_LABEL[r.status] || r.status}</Tag>
                </div>
                <div style={{ fontSize: 12, color: '#888', marginTop: 4 }}>
                  {r.book_name} · {r.binding} · {r.order_date || '-'}
                </div>
              </div>
            ))}
          </InfiniteScroll>
        )}
        {isAdmin && (
          <div style={{ position: 'fixed', right: 16, bottom: 20, zIndex: 100 }}>
            <Button type="primary" shape="circle" size="large" icon={<PlusOutlined />} onClick={() => navigate('/notebook-print/new')} style={{ width: 56, height: 56, boxShadow: '0 4px 12px rgba(79,70,229,0.4)' }} />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page-container">
      <Card
        title="本子印刷"
        extra={
          <Space wrap>
            <Input.Search placeholder="搜项目/本册名/ID" value={search} onChange={(e) => setSearch(e.target.value)} onSearch={(v) => { setImmediateSearch(v); setPage(1); }} style={{ width: 180 }} enterButton />
            <RangePicker value={dateRange} onChange={(d) => setDateRange(d)} placeholder={['开始', '结束']} />
            <Select placeholder="装订方式" value={bindingFilter} onChange={(v) => { setBindingFilter(v); setPage(1); }} allowClear style={{ width: 110 }} options={(optionsData.nb_binding || []).map(o => ({ label: o.label, value: o.label }))} />
            <Select placeholder="状态" value={statusFilter} onChange={(v) => { setStatusFilter(v); setPage(1); }} allowClear style={{ width: 100 }} options={Object.entries(STATUS_LABEL).map(([v, l]) => ({ label: l, value: v }))} />
            {selectedKeys.length > 0 && <Button danger icon={<DeleteOutlined />} onClick={handleBatchDelete} loading={batchDeleting}>批量删除 ({selectedKeys.length})</Button>}
            <Upload accept=".xlsx,.csv" showUploadList={false} beforeUpload={handleImport} maxCount={1}>
              <Button icon={<UploadOutlined />}>导入</Button>
            </Upload>
            <Button icon={<ExportOutlined />} onClick={handleExport}>导出</Button>
            {isAdmin && <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/notebook-print/new')}>新增</Button>}
          </Space>
        }
      >
        <Table
          rowSelection={isAdmin ? { selectedRowKeys: selectedKeys, onChange: setSelectedKeys } : undefined}
          dataSource={records}
          columns={allColumns}
          rowKey="id"
          loading={loading}
          onChange={handleTableChange}
          pagination={{ current: page, pageSize, total, showSizeChanger: true, pageSizeOptions: ['20', '50', '100'], showTotal: (t) => `共 ${t} 条` }}
          size="small"
          scroll={{ x: 1500 }}
        />
      </Card>
    </div>
  );
}
