"""JSON action proposal repository implementation."""

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from masar.application.interfaces.repositories.action_proposal_repository import (
    ActionProposalRepository,
)
from masar.domain.models.action import ActionProposal, ActionResult, ProposedAction
from masar.infrastructure.storage.json_storage import JsonStorage


def _parse_datetime(raw: Any) -> datetime | None:
    if raw is None:
        return None
    if isinstance(raw, datetime):
        return raw
    if isinstance(raw, str):
        try:
            return datetime.fromisoformat(raw)
        except ValueError:
            return None
    return None


class JsonActionProposalRepository(ActionProposalRepository):
    """JSON file persistence adapter for AI Action Proposals."""

    def __init__(self, storage: JsonStorage | str | Path | None = None) -> None:
        if isinstance(storage, JsonStorage):
            self._storage = storage
        elif storage is not None:
            self._storage = JsonStorage(storage)
        else:
            self._storage = JsonStorage("masar_data.json")

    @staticmethod
    def _to_entity(item: dict[str, Any]) -> ActionProposal:
        raw_actions = item.get("actions", [])
        raw_results = item.get("results", [])

        actions = [
            ProposedAction(
                tool=str(a["tool"]),
                parameters=dict(a.get("parameters", {})),
                description=str(a.get("description", "")),
                is_destructive=bool(a.get("is_destructive", False)),
            )
            for a in raw_actions
            if isinstance(a, dict) and "tool" in a
        ]

        results = [
            ActionResult(
                action_index=int(r["action_index"]),
                tool=str(r["tool"]),
                status=str(r["status"]),
                data=r.get("data"),
                error=r.get("error"),
            )
            for r in raw_results
            if isinstance(r, dict)
        ]

        created_at = _parse_datetime(item.get("created_at")) or datetime.now(timezone.utc)
        resolved_at = _parse_datetime(item.get("resolved_at"))

        return ActionProposal(
            id=int(item["id"]),
            conversation_id=int(item["conversation_id"]),
            user_id=int(item["user_id"]),
            title=str(item["title"]),
            status=str(item.get("status", "pending")),
            actions=actions,
            results=results,
            created_at=created_at,
            resolved_at=resolved_at,
        )

    @staticmethod
    def _to_dict(proposal: ActionProposal) -> dict[str, Any]:
        return {
            "id": proposal.id,
            "conversation_id": proposal.conversation_id,
            "user_id": proposal.user_id,
            "title": proposal.title,
            "status": proposal.status,
            "actions": [
                {
                    "tool": a.tool,
                    "parameters": a.parameters,
                    "description": a.description,
                    "is_destructive": a.is_destructive,
                }
                for a in proposal.actions
            ],
            "results": [
                {
                    "action_index": r.action_index,
                    "tool": r.tool,
                    "status": r.status,
                    "data": r.data,
                    "error": r.error,
                }
                for r in proposal.results
            ],
            "created_at": proposal.created_at.isoformat(),
            "resolved_at": proposal.resolved_at.isoformat() if proposal.resolved_at else None,
        }

    def add_proposal(self, proposal: ActionProposal) -> ActionProposal:
        data = self._storage.load()
        proposals = data.get("action_proposals", [])

        if proposal.id is None:
            max_id = max((int(p["id"]) for p in proposals), default=0)
            proposal.id = max_id + 1

        proposals.append(self._to_dict(proposal))
        data["action_proposals"] = proposals
        self._storage.save(data)
        return proposal

    def get_proposal_by_id(self, proposal_id: int) -> ActionProposal | None:
        data = self._storage.load()
        for item in data.get("action_proposals", []):
            if item.get("id") == proposal_id:
                return self._to_entity(item)
        return None

    def get_proposals_by_conversation_id(
        self, conversation_id: int
    ) -> list[ActionProposal]:
        data = self._storage.load()
        items = [
            self._to_entity(item)
            for item in data.get("action_proposals", [])
            if item.get("conversation_id") == conversation_id
        ]
        items.sort(key=lambda p: (p.created_at, p.id or 0))
        return items

    def update_proposal(self, proposal: ActionProposal) -> ActionProposal:
        if proposal.id is None:
            return self.add_proposal(proposal)

        data = self._storage.load()
        proposals = data.get("action_proposals", [])
        for idx, item in enumerate(proposals):
            if item.get("id") == proposal.id:
                proposals[idx] = self._to_dict(proposal)
                data["action_proposals"] = proposals
                self._storage.save(data)
                return proposal
        return self.add_proposal(proposal)
