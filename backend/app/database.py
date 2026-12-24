from sqlalchemy import create_engine, text, inspect
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from app.config import settings

engine = create_engine(
    settings.DATABASE_URL,
    connect_args={"check_same_thread": False} if "sqlite" in settings.DATABASE_URL else {},
    echo=False,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    """Create all tables"""
    Base.metadata.create_all(bind=engine)


def migrate_db():
    """轻量迁移：给已有 SQLite 库补缺失的列。"""
    db_url = str(engine.url)
    if "sqlite" not in db_url:
        return
    cols = [c["name"] for c in inspect(engine).get_columns("orders")]
    if "attachments" not in cols:
        with engine.connect() as conn:
            conn.execute(text("ALTER TABLE orders ADD COLUMN attachments TEXT"))
            conn.commit()
    # 本子印刷：主档新增内页明细 5 列
    nb_cols = [c["name"] for c in inspect(engine).get_columns("notebook_prints")]
    nb_adds = {
        "page_paper": "VARCHAR(50)",
        "page_weight": "VARCHAR(50)",
        "page_print_side": "VARCHAR(20)",
        "page_color": "VARCHAR(50)",
        "page_count": "INTEGER",
    }
    for name, dtype in nb_adds.items():
        if name not in nb_cols:
            with engine.connect() as conn:
                conn.execute(text(f"ALTER TABLE notebook_prints ADD COLUMN {name} {dtype}"))
                conn.commit()

