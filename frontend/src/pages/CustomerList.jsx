import { useState, useEffect, useRef, useCallback } from 'react';
import { Table, Button, Input, Space, Card, Tag, Modal, message, Popconfirm } from 'antd';
import {
  PlusOutlined, DeleteOutlined, ExportOutlined,
  SearchOutlined, ReloadOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { customerAPI } from '../services/api';
import { useMobile } from '../hooks/useMobile';
import InfiniteScroll from '../components/InfiniteScroll';
import MobileCustomerCard from '../components/MobileCustomerCard';

export default function CustomerList() {
  const { isMobile } = useMobile();
  const navigate = useNavigate();

  // ─── 共用状态 ───
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [selectedRowKeys, setSelectedRowKeys] = useState([]);
  const [batchDeleting, setBatchDeleting] = useState(false);

  // ─── 无限滚动特有 ───
  const [hasMore, setHasMore] = useState(true);
  const searchDebounceRef = useRef(null);
  const [immediateSearch, setImmediateSearch] = useState('');

  const loadData = useCallback(async (p = 1, ps = 50, append = false) => {
    if (loading) return;
    setLoading(true);
    try {
      const params = {
        search: immediateSearch || undefined,
        skip: (p - 1) * ps,
        limit: ps,
      };
      const res = await customerAPI.list(params);
      const items = res.items || res;
      if (append) {
        setCustomers(prev => [...prev, ...items]);
      } else {
        setCustomers(items);
      }
      const totalCount = res.total || 0;
      setTotal(totalCount);
      setHasMore((p * ps) < totalCount);
    } catch {
      message.error('加载客户列表失败');
    } finally {
      setLoading(false);
    }
  }, [immediateSearch, loading]);

  // ─── 初始加载 ───
  useEffect(() => { loadData(1, pageSize); setPage(1); }, [immediateSearch]);

  // ─── 搜索防抖 ───
  const handleSearchChange = (value) => {
    setSearch(value);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setImmediateSearch(value);
      setPage(1);
      setSelectedRowKeys([]);
    }, 400);
  };

  // ─── 无限滚动加载更多 ───
  const handleLoadMore = useCallback(() => {
    if (!hasMore || loading) return;
    const nextPage = page + 1;
    setPage(nextPage);
    loadData(nextPage, pageSize, true);
  }, [hasMore, loading, page, pageSize, loadData]);

  // ─── 桌面端翻页 ───
  const handleTableChange = (pagination) => {
    const p = pagination.current || 1;
    const ps = pagination.pageSize || 50;
    setPage(p);
    setPageSize(ps);
    setSelectedRowKeys([]);
    loadData(p, ps);
  };

  // ─── 操作 ───
  const handleDelete = async (id) => {
    try {
      await customerAPI.delete(id);
      message.success('删除成功');
      loadData(page, pageSize);
    } catch { message.error('删除失败'); }
  };

  const handleBatchDelete = () => {
    if (selectedRowKeys.length === 0) return;
    Modal.confirm({
      title: '批量删除',
      content: `确定删除选中的 ${selectedRowKeys.length} 个客户吗？`,
      onOk: async () => {
        setBatchDeleting(true);
        try {
          const res = await customerAPI.batchDelete(selectedRowKeys);
          message.success(`成功删除 ${res.deleted} 个客户`);
          setSelectedRowKeys([]);
          loadData(page, pageSize);
        } catch { message.error('批量删除失败'); }
        finally { setBatchDeleting(false); }
      },
    });
  };

  const handleExport = async () => {
    try {
      const data = await customerAPI.export();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `客户导出_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      message.success('导出成功');
    } catch { message.error('导出失败'); }
  };

  // ─── 桌面端列定义 ───
  const columns = [
    { title: '编号', dataIndex: 'code', width: 160 },
    {
      title: '客户名称', dataIndex: 'name', ellipsis: true,
      render: (text, record) => (
        <a onClick={() => navigate(`/customers/${record.id}`)}>{text}</a>
      ),
    },
    { title: '类别', dataIndex: 'category', width: 100, render: (v) => v && <Tag>{v}</Tag> },
    { title: '来源', dataIndex: 'source', width: 80, render: (v) => v && <Tag color="blue">{v}</Tag> },
    { title: '封面类型', dataIndex: 'cover_type', width: 120 },
    { title: '封面名称', dataIndex: 'cover_name', width: 120, ellipsis: true },
    { title: '套字类型', dataIndex: 'font_type', width: 120 },
    {
      title: '定制说明', dataIndex: 'custom_notes', width: 200, ellipsis: true,
      render: (v) => v || <span style={{ color: '#ccc' }}>无</span>,
    },
    { title: '附件', dataIndex: 'attachments', width: 60, render: (v) => v ? <Tag color="green">有</Tag> : null },
    { title: '电话', dataIndex: 'phone', width: 120 },
    {
      title: '操作', width: 80,
      render: (_, record) => (
        <Popconfirm title="确定删除?" onConfirm={() => handleDelete(record.id)}>
          <Button size="small" type="link" danger icon={<DeleteOutlined />}>删除</Button>
        </Popconfirm>
      ),
    },
  ];

  const rowSelection = { selectedRowKeys, onChange: setSelectedRowKeys };

  // ─── 移动端渲染 ───
  if (isMobile) {
    return (
      <div className="page-container">
        {/* 搜索栏 */}
        <div style={{ background: '#fff', padding: '12px 16px', borderBottom: '1px solid #f0f0f0' }}>
          <Input.Search
            placeholder="🔍 搜客户名称 / 编号 / 电话"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            onSearch={(v) => { handleSearchChange(v); }}
            enterButton={false}
            size="large"
            style={{ width: '100%' }}
          />
        </div>

        {/* 操作栏 */}
        {selectedRowKeys.length > 0 && (
          <div style={{ padding: '8px 16px', background: '#f0f0ff', borderBottom: '1px solid #e0e0ff' }}>
            <Button
              size="small"
              danger
              icon={<DeleteOutlined />}
              onClick={handleBatchDelete}
              loading={batchDeleting}
            >
              批量删除 ({selectedRowKeys.length})
            </Button>
          </div>
        )}

        {/* 卡片列表 */}
        {customers.length === 0 && !loading ? (
          <div className="empty-state">
            <div className="empty-state-icon">🔍</div>
            <div className="empty-state-text">
              {immediateSearch ? '未找到匹配客户' : '暂无客户数据'}
            </div>
            {!immediateSearch && (
              <Button
                type="primary"
                icon={<PlusOutlined />}
                onClick={() => navigate('/customers/new')}
                style={{ marginTop: 16 }}
              >
                新增客户
              </Button>
            )}
          </div>
        ) : (
          <InfiniteScroll
            onLoadMore={handleLoadMore}
            hasMore={hasMore}
            loading={loading}
            endMessage={<div />}
          >
            {customers.map(c => (
              <MobileCustomerCard
                key={c.id}
                customer={c}
                onClick={(id) => navigate(`/customers/${id}`)}

              />
            ))}
          </InfiniteScroll>
        )}

        {/* 浮动新增按钮 */}
        <div style={{
          position: 'fixed',
          right: 16,
          bottom: 20,
          zIndex: 100,
        }}>
          <Button
            type="primary"
            shape="circle"
            size="large"
            icon={<PlusOutlined />}
            onClick={() => navigate('/customers/new')}
            style={{
              width: 56,
              height: 56,
              boxShadow: '0 4px 12px rgba(79,70,229,0.4)',
              fontSize: 22,
            }}
          />
        </div>
      </div>
    );
  }

  // ─── 桌面端渲染 ───
  return (
    <div className="page-container">
      <Card
        title="客户管理"
        extra={
          <Space wrap>
            <Input.Search
              placeholder="搜索客户名称/编号"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onSearch={(v) => { setImmediateSearch(v); setPage(1); setSelectedRowKeys([]); }}
              style={{ width: 250 }}
              enterButton
            />
            {selectedRowKeys.length > 0 && (
              <Button danger icon={<DeleteOutlined />} onClick={handleBatchDelete} loading={batchDeleting}>
                批量删除 ({selectedRowKeys.length})
              </Button>
            )}
            <Button icon={<ExportOutlined />} onClick={handleExport}>导出</Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/customers/new')}>
              新增客户
            </Button>
          </Space>
        }
      >
        <Table
          rowSelection={rowSelection}
          dataSource={customers}
          columns={columns}
          rowKey="id"
          loading={loading}
          onChange={handleTableChange}
          pagination={{
            current: page,
            pageSize,
            total,
            showSizeChanger: true,
            pageSizeOptions: ['20', '50', '100', '200'],
            showTotal: (t) => `共 ${t} 条`,
          }}
          size="small"
          scroll={{ x: 1500 }}
        />
      </Card>
    </div>
  );
}
