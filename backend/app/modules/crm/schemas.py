from pydantic import BaseModel
from typing import Optional
from datetime import date, datetime


# ─── 选项配置 ─────────────────────
# ─── 通用分页响应 ────────────────
from typing import Generic, TypeVar

T = TypeVar('T')

class PaginatedResponse(BaseModel, Generic[T]):
    items: list[T]
    total: int


class OptionConfigCreate(BaseModel):
    category: str
    label: str
    parent_category: Optional[str] = None
    parent_label: Optional[str] = None
    sort_order: int = 0


class OptionConfigResponse(BaseModel):
    id: int
    category: str
    label: str
    parent_category: Optional[str] = None
    parent_label: Optional[str] = None
    sort_order: int

    model_config = {"from_attributes": True}


# ─── 客户 ─────────────────────────
class CustomerContactCreate(BaseModel):
    name: Optional[str] = None
    wangwang: Optional[str] = None
    wechat: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None


class CustomerContactResponse(BaseModel):
    id: int
    customer_id: int
    name: Optional[str] = None
    wangwang: Optional[str] = None
    wechat: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None

    model_config = {"from_attributes": True}


class CustomerCreate(BaseModel):
    name: str
    category: Optional[str] = None
    source: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None

    # 财务
    tax_id: Optional[str] = None
    invoice_title: Optional[str] = None
    invoice_amount: Optional[float] = None
    finance_notes: Optional[str] = None

    # 版本说明
    cover_type: Optional[str] = None
    cover_name: Optional[str] = None
    font_type: Optional[str] = None
    custom_notes: Optional[str] = None
    attachments: Optional[str] = None

    # 联系人
    contacts: list[CustomerContactCreate] = []


class CustomerUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    source: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    tax_id: Optional[str] = None
    invoice_title: Optional[str] = None
    invoice_amount: Optional[float] = None
    finance_notes: Optional[str] = None
    cover_type: Optional[str] = None
    cover_name: Optional[str] = None
    font_type: Optional[str] = None
    custom_notes: Optional[str] = None
    attachments: Optional[str] = None
    contacts: Optional[list[CustomerContactCreate]] = None


class CustomerResponse(BaseModel):
    id: int
    code: str
    name: str
    category: Optional[str] = None
    source: Optional[str] = None
    phone: Optional[str] = None
    address: Optional[str] = None
    tax_id: Optional[str] = None
    invoice_title: Optional[str] = None
    invoice_amount: Optional[float] = None
    finance_notes: Optional[str] = None
    cover_type: Optional[str] = None
    cover_name: Optional[str] = None
    font_type: Optional[str] = None
    custom_notes: Optional[str] = None
    attachments: Optional[str] = None
    contacts: list[CustomerContactResponse] = []
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class CustomerBrief(BaseModel):
    """客户简要信息（下拉选择用）"""
    id: int
    code: str
    name: str

    model_config = {"from_attributes": True}


# ─── 订单 ─────────────────────────
class OrderItemCreate(BaseModel):
    term_type: Optional[str] = None
    class_name: Optional[str] = None
    cover_color: Optional[str] = None
    quantity: int = 0


class OrderItemResponse(BaseModel):
    id: int
    order_id: int
    term_type: Optional[str] = None
    class_name: Optional[str] = None
    cover_color: Optional[str] = None
    quantity: int = 0

    model_config = {"from_attributes": True}


class OrderCreate(BaseModel):
    order_date: Optional[date] = None
    customer_id: int
    wangwang: Optional[str] = None
    cover_type: Optional[str] = None
    cover_name: Optional[str] = None
    font_type: Optional[str] = None
    font_position_special: str = "正常"
    total_quantity: int = 0
    extra_notes: Optional[str] = None
    cover_design_file: Optional[str] = None
    expected_delivery_date: Optional[date] = None
    delivery_notes: Optional[str] = None
    attachments: Optional[str] = None
    items: list[OrderItemCreate] = []


class OrderUpdate(BaseModel):
    order_date: Optional[date] = None
    wangwang: Optional[str] = None
    cover_type: Optional[str] = None
    cover_name: Optional[str] = None
    font_type: Optional[str] = None
    font_position_special: Optional[str] = None
    total_quantity: Optional[int] = None
    extra_notes: Optional[str] = None
    cover_design_file: Optional[str] = None
    expected_delivery_date: Optional[date] = None
    delivery_notes: Optional[str] = None
    attachments: Optional[str] = None
    status: Optional[str] = None
    items: Optional[list[OrderItemCreate]] = None


class OrderResponse(BaseModel):
    id: int
    order_date: Optional[date] = None
    customer_id: Optional[int] = None
    customer_name: Optional[str] = None
    wangwang: Optional[str] = None
    cover_type: Optional[str] = None
    cover_name: Optional[str] = None
    font_type: Optional[str] = None
    font_position_special: Optional[str] = None
    total_quantity: int = 0
    extra_notes: Optional[str] = None
    cover_design_file: Optional[str] = None
    expected_delivery_date: Optional[date] = None
    delivery_notes: Optional[str] = None
    attachments: Optional[str] = None
    status: Optional[str] = None
    items: list[OrderItemResponse] = []
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ─── 封面印刷 ─────────────────
class CoverPrintItemCreate(BaseModel):
    term_type: Optional[str] = None
    class_name: Optional[str] = None
    cover_color: Optional[str] = None
    quantity: int = 0


class CoverPrintItemResponse(BaseModel):
    id: int
    print_id: int
    term_type: Optional[str] = None
    class_name: Optional[str] = None
    cover_color: Optional[str] = None
    quantity: int = 0

    model_config = {"from_attributes": True}


class CoverPrintCreate(BaseModel):
    project_name: str
    order_date: Optional[date] = None
    cover_type: Optional[str] = None
    cover_name: Optional[str] = None
    paper: Optional[str] = None
    thickness: Optional[str] = None
    print_side: Optional[str] = None
    color: Optional[str] = None
    finished_size: Optional[str] = None
    expected_delivery_date: Optional[date] = None
    qty_desc: Optional[str] = None
    warehouse: Optional[str] = None
    file_saved: Optional[str] = None
    receive_date: Optional[date] = None
    received_qty: Optional[int] = None
    quality: Optional[str] = None
    notes: Optional[str] = None
    total_quantity: int = 0
    items: list[CoverPrintItemCreate] = []


class CoverPrintUpdate(BaseModel):
    project_name: Optional[str] = None
    order_date: Optional[date] = None
    cover_type: Optional[str] = None
    cover_name: Optional[str] = None
    paper: Optional[str] = None
    thickness: Optional[str] = None
    print_side: Optional[str] = None
    color: Optional[str] = None
    finished_size: Optional[str] = None
    expected_delivery_date: Optional[date] = None
    qty_desc: Optional[str] = None
    warehouse: Optional[str] = None
    file_saved: Optional[str] = None
    receive_date: Optional[date] = None
    received_qty: Optional[int] = None
    quality: Optional[str] = None
    notes: Optional[str] = None
    total_quantity: Optional[int] = None
    status: Optional[str] = None
    items: Optional[list[CoverPrintItemCreate]] = None


class CoverPrintResponse(BaseModel):
    id: int
    project_name: Optional[str] = None
    order_date: Optional[date] = None
    cover_type: Optional[str] = None
    cover_name: Optional[str] = None
    paper: Optional[str] = None
    thickness: Optional[str] = None
    print_side: Optional[str] = None
    color: Optional[str] = None
    finished_size: Optional[str] = None
    expected_delivery_date: Optional[date] = None
    qty_desc: Optional[str] = None
    warehouse: Optional[str] = None
    file_saved: Optional[str] = None
    receive_date: Optional[date] = None
    received_qty: Optional[int] = None
    quality: Optional[str] = None
    notes: Optional[str] = None
    total_quantity: int = 0
    status: Optional[str] = None
    items: list[CoverPrintItemResponse] = []
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ─── 单页奖状/内页 ─────────────────
class InnerCertCreate(BaseModel):
    project_name: Optional[str] = None
    order_date: Optional[date] = None
    wangwang: Optional[str] = None
    cert_type: Optional[str] = None
    paper: Optional[str] = None
    thickness: Optional[str] = None
    print_side: Optional[str] = None
    color: Optional[str] = None
    finished_size: Optional[str] = None
    qty_desc: Optional[str] = None
    file_saved: Optional[str] = None
    expected_delivery_date: Optional[date] = None
    receive_date: Optional[date] = None
    received_qty: Optional[int] = None
    quality: Optional[str] = None
    notes: Optional[str] = None
    delivery_note: Optional[str] = None


class InnerCertUpdate(BaseModel):
    project_name: Optional[str] = None
    order_date: Optional[date] = None
    wangwang: Optional[str] = None
    cert_type: Optional[str] = None
    paper: Optional[str] = None
    thickness: Optional[str] = None
    print_side: Optional[str] = None
    color: Optional[str] = None
    finished_size: Optional[str] = None
    qty_desc: Optional[str] = None
    file_saved: Optional[str] = None
    expected_delivery_date: Optional[date] = None
    receive_date: Optional[date] = None
    received_qty: Optional[int] = None
    quality: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[str] = None


class InnerCertResponse(BaseModel):
    id: int
    project_name: Optional[str] = None
    order_date: Optional[date] = None
    wangwang: Optional[str] = None
    cert_type: Optional[str] = None
    paper: Optional[str] = None
    thickness: Optional[str] = None
    print_side: Optional[str] = None
    color: Optional[str] = None
    finished_size: Optional[str] = None
    qty_desc: Optional[str] = None
    file_saved: Optional[str] = None
    expected_delivery_date: Optional[date] = None
    receive_date: Optional[date] = None
    received_qty: Optional[int] = None
    quality: Optional[str] = None
    notes: Optional[str] = None
    status: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ─── 本子印刷 ─────────────────


class NotebookPrintCreate(BaseModel):
    order_date: Optional[date] = None
    wangwang: Optional[str] = None
    project_name: Optional[str] = None
    book_name: Optional[str] = None
    finished_size: Optional[str] = None
    finished_qty: Optional[int] = None
    cover_paper: Optional[str] = None
    cover_weight: Optional[str] = None
    cover_print_side: Optional[str] = None
    cover_color: Optional[str] = None
    laminated: Optional[str] = None
    binding: Optional[str] = None
    expected_arrival_date: Optional[date] = None
    file_location: Optional[str] = None
    # 内页明细（固定字段）
    page_paper: Optional[str] = None
    page_weight: Optional[str] = None
    page_print_side: Optional[str] = None
    page_color: Optional[str] = None
    page_count: Optional[int] = None
    notes: Optional[str] = None
    arrival_date: Optional[date] = None
    qty_check: Optional[str] = None
    quality_check: Optional[str] = None
    arrival_notes: Optional[str] = None


class NotebookPrintUpdate(BaseModel):
    order_date: Optional[date] = None
    wangwang: Optional[str] = None
    project_name: Optional[str] = None
    book_name: Optional[str] = None
    finished_size: Optional[str] = None
    finished_qty: Optional[int] = None
    cover_paper: Optional[str] = None
    cover_weight: Optional[str] = None
    cover_print_side: Optional[str] = None
    cover_color: Optional[str] = None
    laminated: Optional[str] = None
    binding: Optional[str] = None
    expected_arrival_date: Optional[date] = None
    file_location: Optional[str] = None
    page_paper: Optional[str] = None
    page_weight: Optional[str] = None
    page_print_side: Optional[str] = None
    page_color: Optional[str] = None
    page_count: Optional[int] = None
    notes: Optional[str] = None
    arrival_date: Optional[date] = None
    qty_check: Optional[str] = None
    quality_check: Optional[str] = None
    arrival_notes: Optional[str] = None
    status: Optional[str] = None


class NotebookPrintResponse(BaseModel):
    id: int
    order_date: Optional[date] = None
    wangwang: Optional[str] = None
    project_name: Optional[str] = None
    book_name: Optional[str] = None
    finished_size: Optional[str] = None
    finished_qty: Optional[int] = None
    cover_paper: Optional[str] = None
    cover_weight: Optional[str] = None
    cover_print_side: Optional[str] = None
    cover_color: Optional[str] = None
    laminated: Optional[str] = None
    binding: Optional[str] = None
    expected_arrival_date: Optional[date] = None
    file_location: Optional[str] = None
    page_paper: Optional[str] = None
    page_weight: Optional[str] = None
    page_print_side: Optional[str] = None
    page_color: Optional[str] = None
    page_count: Optional[int] = None
    notes: Optional[str] = None
    arrival_date: Optional[date] = None
    qty_check: Optional[str] = None
    quality_check: Optional[str] = None
    arrival_notes: Optional[str] = None
    status: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ─── 快递重量记录 ───────────────
class ExpressWeightCreate(BaseModel):
    record_date: Optional[date] = None
    express_no: Optional[str] = None
    weight: Optional[float] = None


class ExpressWeightUpdate(BaseModel):
    record_date: Optional[date] = None
    express_no: Optional[str] = None
    weight: Optional[float] = None


class ExpressWeightResponse(BaseModel):
    id: int
    record_date: Optional[date] = None
    express_no: Optional[str] = None
    weight: Optional[float] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ─── 问题件登记 ───────────────
class ProblemPieceCreate(BaseModel):
    record_date: Optional[date] = None
    carrier: Optional[str] = None
    express_no: Optional[str] = None
    problem_desc: Optional[str] = None
    loss_amount: Optional[float] = None


class ProblemPieceUpdate(BaseModel):
    record_date: Optional[date] = None
    carrier: Optional[str] = None
    express_no: Optional[str] = None
    problem_desc: Optional[str] = None
    loss_amount: Optional[float] = None


class ProblemPieceResponse(BaseModel):
    id: int
    record_date: Optional[date] = None
    carrier: Optional[str] = None
    express_no: Optional[str] = None
    problem_desc: Optional[str] = None
    loss_amount: Optional[float] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


# ─── 通知 ─────────────────────────────
class NotificationResponse(BaseModel):
    id: int
    type: str
    title: str
    message: Optional[str] = None
    order_id: Optional[int] = None
    sender_id: int
    receiver_id: int
    sender_name: Optional[str] = None
    is_read: bool = False
    created_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class NotificationListResponse(BaseModel):
    items: list[NotificationResponse]
    total: int
    unread_count: int


# ─── 财务记账 ─────────────────────────
class LedgerRecordCreate(BaseModel):
    ledger_type: str  # company / personal
    record_date: date
    category: str
    item: Optional[str] = None
    record_type: str  # income / expense
    amount: float = 0
    payer: Optional[str] = None
    notes: Optional[str] = None


class LedgerRecordUpdate(BaseModel):
    record_date: Optional[date] = None
    category: Optional[str] = None
    item: Optional[str] = None
    record_type: Optional[str] = None
    amount: Optional[float] = None
    payer: Optional[str] = None
    notes: Optional[str] = None


class LedgerRecordResponse(BaseModel):
    id: int
    ledger_type: str
    record_date: date
    category: str
    item: Optional[str] = None
    record_type: str
    amount: float
    payer: Optional[str] = None
    notes: Optional[str] = None
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class LedgerCategoryNode(BaseModel):
    """分类树节点"""
    category: str
    items: list[str]


class LedgerOptionsResponse(BaseModel):
    income_categories: list[LedgerCategoryNode]
    expense_categories: list[LedgerCategoryNode]


class YearlyStatsItem(BaseModel):
    month: int
    income_total: float = 0
    expense_total: float = 0


class YearlyStatsResponse(BaseModel):
    year: int
    income_total: float = 0
    expense_total: float = 0
    net: float = 0
    monthly: list[YearlyStatsItem]


class CategoryStatsItem(BaseModel):
    category: str
    total: float = 0
    percentage: float = 0


class CategoryStatsResponse(BaseModel):
    record_type: str
    items: list[CategoryStatsItem]
