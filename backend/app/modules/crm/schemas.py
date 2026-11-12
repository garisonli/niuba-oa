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
    status: Optional[str] = None
    items: list[OrderItemResponse] = []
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
