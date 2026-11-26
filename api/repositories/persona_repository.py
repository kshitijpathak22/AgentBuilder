"""Personas created by users. Every query is scoped to the owner: personas are private."""
from __future__ import annotations

import json
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from api.core.database import db_connection


def _row_to_persona(row: Any) -> Dict[str, Any]:
    return {
        "persona_id": row["persona_id"],
        "profile": json.loads(row["profile_json"]),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


class PersonaRepository:
    def list(self, username: str) -> List[Dict[str, Any]]:
        with db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT * FROM personas WHERE username = ? ORDER BY updated_at DESC, persona_id",
                (username,),
            )
            return [_row_to_persona(row) for row in cursor.fetchall()]

    def get(self, persona_id: str, username: str) -> Optional[Dict[str, Any]]:
        with db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "SELECT * FROM personas WHERE persona_id = ? AND username = ?", (persona_id, username)
            )
            row = cursor.fetchone()
            return _row_to_persona(row) if row else None

    def create(self, username: str, profile: Dict[str, Any]) -> Dict[str, Any]:
        persona_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc).isoformat()
        with db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "INSERT INTO personas (persona_id, username, profile_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
                (persona_id, username, json.dumps(profile, ensure_ascii=False), now, now),
            )
            conn.commit()
        return {"persona_id": persona_id, "profile": profile, "created_at": now, "updated_at": now}

    def update(self, persona_id: str, username: str, profile: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        with db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute(
                "UPDATE personas SET profile_json = ?, updated_at = ? WHERE persona_id = ? AND username = ?",
                (
                    json.dumps(profile, ensure_ascii=False),
                    datetime.now(timezone.utc).isoformat(),
                    persona_id,
                    username,
                ),
            )
            conn.commit()
        return self.get(persona_id, username)

    def delete(self, persona_id: str, username: str) -> bool:
        with db_connection() as conn:
            cursor = conn.cursor()
            cursor.execute("DELETE FROM personas WHERE persona_id = ? AND username = ?", (persona_id, username))
            conn.commit()
            return cursor.rowcount > 0
