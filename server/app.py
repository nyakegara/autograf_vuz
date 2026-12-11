import hashlib
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import Cookie, Depends, FastAPI, HTTPException, Query, Response
from fastapi.responses import FileResponse, RedirectResponse
from pydantic import BaseModel, Field
from pwdlib import PasswordHash

from server.database import connect, initialize

SITE_ROOT = Path(__file__).resolve().parent.parent
PASSWORD_HASH = PasswordHash.recommended()
SESSION_DAYS = 7


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=5, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(min_length=5, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: str


class InquiryRequest(BaseModel):
    car_id: int | None = None
    message: str = Field(min_length=10, max_length=2000)


def create_app(db_path: Path | None = None) -> FastAPI:
    database_path = db_path or Path(os.getenv("DATABASE_PATH", SITE_ROOT / "data" / "autograph.db"))

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        initialize(database_path)
        yield

    app = FastAPI(title="Автограф API", lifespan=lifespan)

    async def current_user(auth_session: str | None = Cookie(default=None)):
        if not auth_session:
            raise HTTPException(status_code=401, detail="Сначала войдите в аккаунт")
        token_hash = hashlib.sha256(auth_session.encode()).hexdigest()
        now = datetime.now(timezone.utc).isoformat()
        with connect(database_path) as db:
            user = db.execute(
                """SELECT u.id, u.name, u.email FROM users u
                   JOIN sessions s ON s.user_id = u.id
                   WHERE s.token_hash = ? AND s.expires_at > ?""",
                (token_hash, now),
            ).fetchone()
        if user is None:
            raise HTTPException(status_code=401, detail="Сессия закончилась. Войдите снова")
        return dict(user)

    @app.get("/api/health")
    async def health():
        return {"status": "ok"}

    @app.get("/api/cars")
    async def list_cars(
        q: str = Query(default="", max_length=100),
        max_price: int | None = Query(default=None, gt=0),
        year: int | None = Query(default=None, ge=1900, le=2100),
        max_mileage: int | None = Query(default=None, ge=0),
        sort: str = Query(default="default", pattern="^(default|price|year)$"),
    ):
        sql = "SELECT * FROM cars WHERE name LIKE ?"
        params: list = [f"%{q.strip()}%"]
        if max_price is not None:
            sql += " AND price <= ?"
            params.append(max_price)
        if year is not None:
            sql += " AND year = ?"
            params.append(year)
        if max_mileage is not None:
            sql += " AND mileage <= ?"
            params.append(max_mileage)
        sql += {"default": " ORDER BY id", "price": " ORDER BY price, id", "year": " ORDER BY year DESC, id"}[sort]
        with connect(database_path) as db:
            return [dict(row) for row in db.execute(sql, params).fetchall()]

    @app.get("/api/cars/{car_id}")
    async def get_car(car_id: int):
        with connect(database_path) as db:
            car = db.execute("SELECT * FROM cars WHERE id = ?", (car_id,)).fetchone()
        if car is None:
            raise HTTPException(status_code=404, detail="Автомобиль не найден")
        return dict(car)

    @app.post("/api/register", status_code=201)
    async def register(data: RegisterRequest):
        email = data.email.lower()
        password_hash = PASSWORD_HASH.hash(data.password)
        try:
            with connect(database_path) as db:
                cursor = db.execute(
                    "INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)",
                    (data.name.strip(), email, password_hash),
                )
                user_id = cursor.lastrowid
        except sqlite3.IntegrityError:
            raise HTTPException(status_code=409, detail="Эта почта уже зарегистрирована")
        return {"id": user_id, "name": data.name.strip(), "email": email}

    @app.post("/api/login")
    async def login(data: LoginRequest, response: Response):
        with connect(database_path) as db:
            user = db.execute("SELECT * FROM users WHERE email = ?", (data.email.lower(),)).fetchone()
            if user is None or not PASSWORD_HASH.verify(data.password, user["password_hash"]):
                raise HTTPException(status_code=401, detail="Неверная почта или пароль")
            token = secrets.token_urlsafe(32)
            expires = datetime.now(timezone.utc) + timedelta(days=SESSION_DAYS)
            db.execute(
                "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                (hashlib.sha256(token.encode()).hexdigest(), user["id"], expires.isoformat()),
            )
        response.set_cookie(
            "auth_session", token, max_age=SESSION_DAYS * 86400,
            httponly=True, secure=os.getenv("COOKIE_SECURE", "false").lower() == "true",
            samesite="lax",
        )
        return {"id": user["id"], "name": user["name"], "email": user["email"]}

    @app.post("/api/logout")
    async def logout(response: Response, auth_session: str | None = Cookie(default=None)):
        if auth_session:
            with connect(database_path) as db:
                db.execute("DELETE FROM sessions WHERE token_hash = ?", (hashlib.sha256(auth_session.encode()).hexdigest(),))
        response.delete_cookie("auth_session")
        return {"status": "ok"}

    @app.get("/api/me")
    async def me(user=Depends(current_user)):
        return user

    @app.get("/api/inquiries")
    async def list_inquiries(user=Depends(current_user)):
        with connect(database_path) as db:
            rows = db.execute(
                """SELECT i.id, i.message, i.created_at, i.car_id, c.name AS car_name
                   FROM inquiries i LEFT JOIN cars c ON c.id = i.car_id
                   WHERE i.user_id = ? ORDER BY i.id DESC""",
                (user["id"],),
            ).fetchall()
        return [dict(row) for row in rows]

    @app.post("/api/inquiries", status_code=201)
    async def create_inquiry(data: InquiryRequest, user=Depends(current_user)):
        with connect(database_path) as db:
            if data.car_id is not None and db.execute("SELECT id FROM cars WHERE id = ?", (data.car_id,)).fetchone() is None:
                raise HTTPException(status_code=404, detail="Автомобиль не найден")
            cursor = db.execute(
                "INSERT INTO inquiries (user_id, car_id, message) VALUES (?, ?, ?)",
                (user["id"], data.car_id, data.message.strip()),
            )
            inquiry_id = cursor.lastrowid
        return {"id": inquiry_id, "status": "saved"}

    @app.get("/{page_name}", include_in_schema=False)
    async def public_page(page_name: str):
        allowed = {"index.html", "catalog.html", "compare.html", "contacts.html",
                   "car.html", "car.js", "auth.html", "register.html", "forgot-password.html", "account.html", "style.css", "script.js", "server-ui.js", "auth.js"}
        import re
        legacy = re.fullmatch(r"car-(\d+)\.html", page_name)
        if legacy:
            return RedirectResponse(f"/car.html?id={int(legacy[1])}", status_code=307)
        if page_name not in allowed or not (SITE_ROOT / page_name).is_file():
            raise HTTPException(status_code=404)
        return FileResponse(SITE_ROOT / page_name, headers={"Cache-Control": "no-cache"})

    @app.get("/", include_in_schema=False)
    async def homepage():
        return FileResponse(SITE_ROOT / "index.html", headers={"Cache-Control": "no-cache"})

    @app.get("/assets/{filename}", include_in_schema=False)
    async def asset(filename: str):
        path = SITE_ROOT / "assets" / filename
        if filename != Path(filename).name or not path.is_file():
            raise HTTPException(status_code=404)
        return FileResponse(path)
    return app


app = create_app()




