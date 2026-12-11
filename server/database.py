import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def initialize(db_path: Path) -> None:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    with connect(db_path) as db:
        db.executescript((ROOT / "schema.sql").read_text(encoding="utf-8"))
        count = db.execute("SELECT COUNT(*) FROM cars").fetchone()[0]
        if count == 0:
            cars = json.loads((ROOT / "cars.json").read_text(encoding="utf-8"))
            db.executemany(
                """INSERT INTO cars
                   (id, name, year, mileage, price, body, image, description)
                   VALUES (:id, :name, :year, :mileage, :price, :body, :image, :description)""",
                cars,
            )


@contextmanager
def connect(db_path: Path):
    db = sqlite3.connect(db_path, timeout=10)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    try:
        yield db
        db.commit()
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()
