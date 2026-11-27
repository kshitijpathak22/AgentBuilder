"""
Standalone test for the Azure Voice Live photo avatar (VASA-2). It does not touch the app.

    venv/bin/python scripts/vasa2_test/vasa2_test.py
    then open http://localhost:8765 in Edge or Chrome

It asks for your Foundry / AI Services endpoint and key, unless VOICELIVE_ENDPOINT and VOICELIVE_API_KEY are set.
The key stays in this process: the browser talks to this relay and the relay adds the key when it connects to
Azure. Video and the avatar's voice come straight from Azure to the browser over WebRTC.
"""
from __future__ import annotations

import asyncio
import getpass
import os
import ssl
import sys
from pathlib import Path
from urllib.parse import urlencode, urlparse

import certifi
import uvicorn
import websockets
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse

PORT = int(os.getenv("VASA_TEST_PORT", "8765"))
PAGE = Path(__file__).with_name("index.html")
SSL_CTX = ssl.create_default_context(cafile=certifi.where())


def ask(name: str, prompt: str, secret: bool = False) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        value = (getpass.getpass(prompt) if secret else input(prompt)).strip()
    if not value:
        sys.exit(f"{name} is required.")
    return value


ENDPOINT = ask("VOICELIVE_ENDPOINT", "Endpoint (e.g. https://<resource>.services.ai.azure.com): ")
API_KEY = ask("VOICELIVE_API_KEY", "API key (hidden): ", secret=True)


def upstream_url(model: str, api_version: str) -> str:
    """Accepts https://host, wss://host or a full URL; always connects to /voice-live/realtime on that host."""
    parsed = urlparse(ENDPOINT if "://" in ENDPOINT else f"https://{ENDPOINT}")
    scheme = "ws" if parsed.scheme in ("ws", "http") else "wss"  # ws/http only for a local fake server
    query = urlencode({"api-version": api_version, "model": model})
    return f"{scheme}://{parsed.netloc}/voice-live/realtime?{query}"


app = FastAPI()


@app.get("/")
async def page() -> FileResponse:
    return FileResponse(PAGE)


@app.websocket("/ws")
async def relay(browser: WebSocket) -> None:
    await browser.accept()
    model = browser.query_params.get("model") or "gpt-realtime"
    api_version = browser.query_params.get("api_version") or "2026-04-10"
    url = upstream_url(model, api_version)
    print(f"Connecting to {url}")
    try:
        azure = await websockets.connect(
            url,
            additional_headers={"api-key": API_KEY},
            ssl=SSL_CTX if url.startswith("wss://") else None,
            max_size=16 * 1024 * 1024,
        )
    except Exception as exc:  # wrong host, 401, 404 for an unsupported api-version, firewall
        detail = getattr(getattr(exc, "response", None), "status_code", None)
        message = f"Could not connect to Azure ({detail or type(exc).__name__}): {exc}"
        print(message)
        await browser.send_json({"type": "relay.error", "message": message})
        await browser.close()
        return

    await browser.send_json({"type": "relay.connected", "url": url})

    async def browser_to_azure() -> None:
        while True:
            await azure.send(await browser.receive_text())

    async def azure_to_browser() -> None:
        async for message in azure:
            await browser.send_text(message if isinstance(message, str) else message.decode())

    tasks = [asyncio.create_task(browser_to_azure()), asyncio.create_task(azure_to_browser())]
    try:
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        for task in done:
            if task.exception() and not isinstance(task.exception(), WebSocketDisconnect):
                print(f"Relay stopped: {task.exception()!r}")
    finally:
        for task in tasks:
            task.cancel()
        closed_by_azure = azure.close_code  # None while open, so read it before we close
        if closed_by_azure not in (None, 1000):
            reason = f"Azure closed the connection: {closed_by_azure} {azure.close_reason}"
            print(reason)
            try:
                await browser.send_json({"type": "relay.error", "message": reason})
            except Exception:
                pass
        await azure.close()
        try:
            await browser.close()
        except Exception:
            pass
        print("Session closed")


if __name__ == "__main__":
    print(f"Open http://localhost:{PORT} in Edge or Chrome")
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")
