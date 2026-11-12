"""种子数据：初始化下拉选项和默认管理员账号"""
from app.database import SessionLocal
from app.auth.models import User
from app.core.security import get_password_hash
from app.modules.crm.models import OptionConfig


OPTIONS = [
    # 客户类别
    ("customer_category", "幼儿园", None, None, 1),
    ("customer_category", "家长", None, None, 2),
    ("customer_category", "合作伙伴", None, None, 3),

    # 客户来源
    ("customer_source", "线上", None, None, 1),
    ("customer_source", "线下", None, None, 2),

    # 封面类型
    ("cover_type", "铁圈封面", None, None, 1),
    ("cover_type", "精装A4封面", None, None, 2),
    ("cover_type", "精装大本封面", None, None, 3),
    ("cover_type", "精装大A4封面", None, None, 4),
    ("cover_type", "文件夹封面", None, None, 5),

    # 封面名称
    ("cover_name", "慢慢长大", None, None, 1),
    ("cover_name", "我这样长大", None, None, 2),
    ("cover_name", "成长足迹", None, None, 3),
    ("cover_name", "快乐成长", None, None, 4),
    ("cover_name", "定制款封面", None, None, 5),
    ("cover_name", "我在长大", None, None, 6),
    ("cover_name", "幼儿成长档案", None, None, 7),
    ("cover_name", "成长记录册", None, None, 8),
    ("cover_name", "太阳花封面", None, None, 9),
    ("cover_name", "毕业纪念册", None, None, 10),
    ("cover_name", "亲子班", None, None, 11),
    ("cover_name", "教师成长档案", None, None, 12),

    # 套字类型
    ("font_type", "黑色文字", None, None, 1),
    ("font_type", "库存封面", None, None, 2),
    ("font_type", "印刷定制库存", None, None, 3),
    ("font_type", "印刷定制", None, None, 4),
    ("font_type", "彩色LOGO加文字", None, None, 5),

    # 套字位置是否特殊
    ("font_position", "正常", None, None, 1),
    ("font_position", "特殊", None, None, 2),
    ("font_position", "不套字", None, None, 3),

    # 学制规格
    ("term_type", "一学期", None, None, 1),
    ("term_type", "一年", None, None, 2),
    ("term_type", "三年一本", None, None, 3),
    ("term_type", "两年一本", None, None, 4),
    ("term_type", "定制设计", None, None, 5),
    ("term_type", "毕业纪念册", None, None, 6),
    ("term_type", "自选内页", None, None, 7),
    ("term_type", "通用无班级", None, None, 8),

    # 班级 - 一学期
    ("class_name", "小班上", "term_type", "一学期", 1),
    ("class_name", "小班下", "term_type", "一学期", 2),
    ("class_name", "中班上", "term_type", "一学期", 3),
    ("class_name", "中班下", "term_type", "一学期", 4),
    ("class_name", "大班上", "term_type", "一学期", 5),
    ("class_name", "大班下", "term_type", "一学期", 6),
    ("class_name", "托班上", "term_type", "一学期", 7),
    ("class_name", "托班下", "term_type", "一学期", 8),
    ("class_name", "学前班上", "term_type", "一学期", 9),
    ("class_name", "学前班下", "term_type", "一学期", 10),

    # 班级 - 一年
    ("class_name", "小班", "term_type", "一年", 1),
    ("class_name", "中班", "term_type", "一年", 2),
    ("class_name", "大班", "term_type", "一年", 3),
    ("class_name", "托班", "term_type", "一年", 4),
    ("class_name", "学前班", "term_type", "一年", 5),

    # 班级 - 三年一本
    ("class_name", "小中大班", "term_type", "三年一本", 1),

    # 班级 - 两年一本
    ("class_name", "中大班", "term_type", "两年一本", 1),

    # 班级 - 定制设计
    ("class_name", "不分年龄", "term_type", "定制设计", 1),

    # 班级 - 毕业纪念册
    ("class_name", "11张纸", "term_type", "毕业纪念册", 1),
    ("class_name", "铁圈8张纸", "term_type", "毕业纪念册", 2),

    # 班级 - 自选内页
    ("class_name", "按备注", "term_type", "自选内页", 1),

    # 班级 - 通用无班级
    ("class_name", "无班级", "term_type", "通用无班级", 1),
    ("class_name", "20张无主题", "term_type", "通用无班级", 2),
    ("class_name", "20张有主题", "term_type", "通用无班级", 3),
    ("class_name", "亲子班", "term_type", "通用无班级", 4),
    ("class_name", "教师成长档案", "term_type", "通用无班级", 5),

    # 封面颜色
    ("cover_color", "绿色", None, None, 1),
    ("cover_color", "蓝色", None, None, 2),
    ("cover_color", "粉色/红色", None, None, 3),
    ("cover_color", "黄色/橘色", None, None, 4),
    ("cover_color", "按设计", None, None, 5),
    ("cover_color", "紫色", None, None, 6),
    ("cover_color", "太阳花", None, None, 7),
    ("cover_color", "通用无班级", None, None, 8),

    # 订单状态
    ("order_status", "待备货", None, None, 1),
    ("order_status", "生产中", None, None, 2),
    ("order_status", "已发货", None, None, 3),
    ("order_status", "已完成", None, None, 4),

    # ═══ 公司财务记账 ═══
    # 收入
    ("company_income_category", "营业收入", None, None, 1),
    ("company_income_category", "转让闲置", None, None, 2),
    ("company_income_item", "线下收入", "company_income_category", "营业收入", 1),
    ("company_income_item", "拼多多收入", "company_income_category", "营业收入", 2),
    ("company_income_item", "淘宝收入", "company_income_category", "营业收入", 3),
    ("company_income_item", "微信收入", "company_income_category", "营业收入", 4),
    ("company_income_item", "转让收入", "company_income_category", "转让闲置", 1),
    ("company_income_item", "垃圾收入", "company_income_category", "转让闲置", 2),

    # 支出
    ("company_expense_category", "主材采购", None, None, 1),
    ("company_expense_category", "业务费用", None, None, 2),
    ("company_expense_category", "快递物流", None, None, 3),
    ("company_expense_category", "设备工具", None, None, 4),
    ("company_expense_category", "人力成本", None, None, 5),
    ("company_expense_category", "办公费", None, None, 6),
    ("company_expense_item", "图文打印", "company_expense_category", "主材采购", 1),
    ("company_expense_item", "其它", "company_expense_category", "主材采购", 2),
    ("company_expense_item", "铁夹子", "company_expense_category", "主材采购", 3),
    ("company_expense_item", "OPP袋", "company_expense_category", "主材采购", 4),
    ("company_expense_item", "铁圈", "company_expense_category", "主材采购", 5),
    ("company_expense_item", "磨砂皮", "company_expense_category", "主材采购", 6),
    ("company_expense_item", "文件夹", "company_expense_category", "主材采购", 7),
    ("company_expense_item", "印刷厂", "company_expense_category", "主材采购", 8),
    ("company_expense_item", "退款差价", "company_expense_category", "业务费用", 1),
    ("company_expense_item", "淘宝客", "company_expense_category", "业务费用", 2),
    ("company_expense_item", "直通车", "company_expense_category", "业务费用", 3),
    ("company_expense_item", "店铺租金", "company_expense_category", "业务费用", 4),
    ("company_expense_item", "气泡膜垫", "company_expense_category", "快递物流", 1),
    ("company_expense_item", "快递袋", "company_expense_category", "快递物流", 2),
    ("company_expense_item", "胶带", "company_expense_category", "快递物流", 3),
    ("company_expense_item", "纸箱", "company_expense_category", "快递物流", 4),
    ("company_expense_item", "物流费", "company_expense_category", "快递物流", 5),
    ("company_expense_item", "快递费", "company_expense_category", "快递物流", 6),
    ("company_expense_item", "机器维修", "company_expense_category", "设备工具", 1),
    ("company_expense_item", "打印耗材", "company_expense_category", "设备工具", 2),
    ("company_expense_item", "打印机", "company_expense_category", "设备工具", 3),
    ("company_expense_item", "工具", "company_expense_category", "设备工具", 4),
    ("company_expense_item", "生产设备", "company_expense_category", "设备工具", 5),
    ("company_expense_item", "招聘", "company_expense_category", "人力成本", 1),
    ("company_expense_item", "商标著作专利", "company_expense_category", "人力成本", 2),
    ("company_expense_item", "保险", "company_expense_category", "人力成本", 3),
    ("company_expense_item", "福利", "company_expense_category", "人力成本", 4),
    ("company_expense_item", "奖金", "company_expense_category", "人力成本", 5),
    ("company_expense_item", "工资", "company_expense_category", "人力成本", 6),
    ("company_expense_item", "会计费", "company_expense_category", "人力成本", 7),
    ("company_expense_item", "桌椅柜", "company_expense_category", "办公费", 1),
    ("company_expense_item", "办公耗材", "company_expense_category", "办公费", 2),
    ("company_expense_item", "电脑配件", "company_expense_category", "办公费", 3),
    ("company_expense_item", "搬家费", "company_expense_category", "办公费", 4),
    ("company_expense_item", "装修费", "company_expense_category", "办公费", 5),
    ("company_expense_item", "水电费", "company_expense_category", "办公费", 6),
    ("company_expense_item", "物业费", "company_expense_category", "办公费", 7),
    ("company_expense_item", "房租", "company_expense_category", "办公费", 8),

    # ═══ 个人生活记账（只记支出）═══
    ("personal_expense_category", "人情往来", None, None, 1),
    ("personal_expense_category", "健康医疗", None, None, 2),
    ("personal_expense_category", "衣食住行", None, None, 3),
    ("personal_expense_category", "孩子教育", None, None, 4),
    ("personal_expense_category", "娱乐休闲", None, None, 5),
    ("personal_expense_category", "其它", None, None, 6),
    # 支出项目
    ("personal_expense_item", "孝敬长辈", "personal_expense_category", "人情往来", 1),
    ("personal_expense_item", "随礼礼金", "personal_expense_category", "人情往来", 2),
    ("personal_expense_item", "请客吃饭", "personal_expense_category", "人情往来", 3),
    ("personal_expense_item", "过节送礼", "personal_expense_category", "人情往来", 4),
    ("personal_expense_item", "医药费", "personal_expense_category", "健康医疗", 1),
    ("personal_expense_item", "日常用品", "personal_expense_category", "衣食住行", 1),
    ("personal_expense_item", "装修费", "personal_expense_category", "衣食住行", 2),
    ("personal_expense_item", "加油费", "personal_expense_category", "衣食住行", 3),
    ("personal_expense_item", "停车费", "personal_expense_category", "衣食住行", 4),
    ("personal_expense_item", "网络电话费", "personal_expense_category", "衣食住行", 5),
    ("personal_expense_item", "水电燃气费", "personal_expense_category", "衣食住行", 6),
    ("personal_expense_item", "物业费", "personal_expense_category", "衣食住行", 7),
    ("personal_expense_item", "外卖就餐", "personal_expense_category", "衣食住行", 8),
    ("personal_expense_item", "饮料酒水", "personal_expense_category", "衣食住行", 9),
    ("personal_expense_item", "买零食", "personal_expense_category", "衣食住行", 10),
    ("personal_expense_item", "买水果", "personal_expense_category", "衣食住行", 11),
    ("personal_expense_item", "日常食物", "personal_expense_category", "衣食住行", 12),
    ("personal_expense_item", "买衣服", "personal_expense_category", "衣食住行", 13),
    ("personal_expense_item", "伙食费", "personal_expense_category", "孩子教育", 1),
    ("personal_expense_item", "学习资料", "personal_expense_category", "孩子教育", 2),
    ("personal_expense_item", "课外培训费", "personal_expense_category", "孩子教育", 3),
    ("personal_expense_item", "杂费", "personal_expense_category", "孩子教育", 4),
    ("personal_expense_item", "学费", "personal_expense_category", "孩子教育", 5),
    ("personal_expense_item", "玩乐", "personal_expense_category", "娱乐休闲", 1),
    ("personal_expense_item", "兴趣爱好", "personal_expense_category", "娱乐休闲", 2),
    ("personal_expense_item", "旅游费", "personal_expense_category", "娱乐休闲", 3),
    ("personal_expense_item", "VIP会员费", "personal_expense_category", "娱乐休闲", 4),
    ("personal_expense_item", "其它", "personal_expense_category", "其它", 1),
]


def seed_demo_data():
    db = SessionLocal()
    try:
        # 创建初始管理员
        for uname, pwd, display, role in [
            ("admin", "admin123", "管理员", "admin"),
            ("admin2", "admin123", "管理员2", "admin"),
        ]:
            existing = db.query(User).filter(User.username == uname).first()
            if not existing:
                db.add(User(
                    username=uname,
                    hashed_password=get_password_hash(pwd),
                    display_name=display,
                    role=role,
                ))

        # 创建下拉选项
        for opt in OPTIONS:
            category, label, parent_cat, parent_label, sort_order = opt
            existing = db.query(OptionConfig).filter(
                OptionConfig.category == category,
                OptionConfig.label == label,
            ).first()
            if not existing:
                db.add(OptionConfig(
                    category=category,
                    label=label,
                    parent_category=parent_cat,
                    parent_label=parent_label,
                    sort_order=sort_order,
                ))

        db.commit()
        print("✅ 种子数据初始化完成")
    except Exception as e:
        db.rollback()
        print(f"⚠️ 种子数据初始化失败（可能已存在）: {e}")
    finally:
        db.close()
