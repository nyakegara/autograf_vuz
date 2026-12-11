import asyncio
from pathlib import Path

from httpx import ASGITransport, AsyncClient

from server.app import create_app


async def main():
    app = create_app(Path("test-smoke.db"))
    print("before lifespan", flush=True)
    async with app.router.lifespan_context(app):
        print("in lifespan", flush=True)
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            print("before get", flush=True)
            response = await client.get("/api/cars")
            print(response.status_code, len(response.json()))


asyncio.run(main())

