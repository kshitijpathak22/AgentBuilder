"""Personas API: each user creates, edits and deletes their own private personas."""
from __future__ import annotations

from typing import Any, Dict, List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel

from api.conversation_brief import PersonaProfile
from api.core.auth import User, get_current_user
from api.persona_templates import PERSONA_TEMPLATES
from api.repositories.persona_repository import PersonaRepository
from shared_logger import get_logger

logger = get_logger(__name__)

router = APIRouter(prefix="/personas", tags=["personas"])

_persona_repo = PersonaRepository()


def get_persona_repository() -> PersonaRepository:
    """Dependency provider for the persona repository."""
    return _persona_repo


class PersonaResponse(BaseModel):
    persona_id: str
    profile: PersonaProfile
    created_at: str
    updated_at: str


def _not_found() -> HTTPException:
    # The same answer for a missing persona and someone else's, so ids reveal nothing.
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Persona not found")


@router.get("", response_model=List[PersonaResponse])
def list_personas(
    current_user: User = Depends(get_current_user),
    repo: PersonaRepository = Depends(get_persona_repository),
):
    return repo.list(current_user.email)


@router.get("/templates")
def list_templates(current_user: User = Depends(get_current_user)) -> List[Dict[str, Any]]:
    return PERSONA_TEMPLATES


@router.post("", response_model=PersonaResponse, status_code=status.HTTP_201_CREATED)
def create_persona(
    profile: PersonaProfile,
    current_user: User = Depends(get_current_user),
    repo: PersonaRepository = Depends(get_persona_repository),
):
    persona = repo.create(current_user.email, profile.model_dump())
    logger.info("Persona %s created by: %s", persona["persona_id"], current_user.email)
    return persona


@router.put("/{persona_id}", response_model=PersonaResponse)
def update_persona(
    persona_id: str,
    profile: PersonaProfile,
    current_user: User = Depends(get_current_user),
    repo: PersonaRepository = Depends(get_persona_repository),
):
    persona = repo.update(persona_id, current_user.email, profile.model_dump())
    if persona is None:
        raise _not_found()
    return persona


@router.delete("/{persona_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_persona(
    persona_id: str,
    current_user: User = Depends(get_current_user),
    repo: PersonaRepository = Depends(get_persona_repository),
):
    if not repo.delete(persona_id, current_user.email):
        raise _not_found()
