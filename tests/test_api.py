import sqlite3

from fastapi.testclient import TestClient

from server.app import create_app


def client_for(tmp_path):
    database = tmp_path / "site.db"
    client = TestClient(create_app(database))
    return client, database


def test_seed_and_car_endpoints(tmp_path):
    client, _ = client_for(tmp_path)
    with client:
        cars = client.get("/api/cars").json()
        assert len(cars) >= 15
        assert client.get("/api/cars/1").json()["name"] == cars[0]["name"]
        assert client.get("/api/cars/999").status_code == 404
        assert client.get("/api/cars", params={"max_price": 2500000}).status_code == 200
        assert client.get("/api/cars", params={"q": "' OR 1=1 --"}).json() == []
        assert client.get("/server/app.py").status_code == 404
        assert client.get("/assets/logo.svg").status_code == 200
        assert client.get("/auth.html").status_code == 200
        assert client.get("/register.html").status_code == 200
        assert client.get("/forgot-password.html").status_code == 200
        assert client.get("/car.html?id=15").status_code == 200
        assert client.get("/car.js").status_code == 200
        legacy = client.get("/car-01.html", follow_redirects=False)
        assert legacy.status_code == 307
        assert legacy.headers["location"] == "/car.html?id=1"


def test_register_login_and_private_inquiries(tmp_path):
    client, database = client_for(tmp_path)
    with client:
        assert client.get("/api/inquiries").status_code == 401
        account = {"name": "Тест", "email": "test@example.com", "password": "long-password-123"}
        assert client.post("/api/register", json=account).status_code == 201
        assert client.post("/api/register", json=account).status_code == 409
        with sqlite3.connect(database) as db:
            stored = db.execute("SELECT password_hash FROM users WHERE email = ?", (account["email"],)).fetchone()[0]
        assert account["password"] not in stored
        assert stored.startswith("$argon2")
        assert client.post("/api/login", json={"email": account["email"], "password": "wrong"}).status_code == 401
        assert client.post("/api/login", json={"email": account["email"], "password": account["password"]}).status_code == 200
        assert client.get("/api/me").json()["email"] == account["email"]
        assert client.post("/api/inquiries", json={"car_id": 1, "message": "Хочу узнать подробности об автомобиле"}).status_code == 201
        assert len(client.get("/api/inquiries").json()) == 1
        assert client.post("/api/logout").status_code == 200
        assert client.get("/api/inquiries").status_code == 401


def test_validation_and_missing_car(tmp_path):
    client, _ = client_for(tmp_path)
    with client:
        assert client.post("/api/register", json={"name": "А", "email": "bad", "password": "123"}).status_code == 422
        client.post("/api/register", json={"name": "Тест", "email": "test@example.com", "password": "long-password-123"})
        client.post("/api/login", json={"email": "test@example.com", "password": "long-password-123"})
        assert client.post("/api/inquiries", json={"car_id": 999, "message": "Хочу узнать подробности об автомобиле"}).status_code == 404
        assert client.post("/api/inquiries", json={"car_id": 1, "message": "коротко"}).status_code == 422
