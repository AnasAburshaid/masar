"""JSON conversation and message repository implementation."""

from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from masar.application.interfaces.repositories.conversation_repository import (
    ConversationRepository,
)
from masar.domain.models.conversation import Conversation, ConversationMessage
from masar.infrastructure.storage.json_storage import JsonStorage


def _parse_datetime(raw: Any) -> datetime:
    if isinstance(raw, datetime):
        return raw
    if isinstance(raw, str):
        try:
            return datetime.fromisoformat(raw)
        except ValueError:
            pass
    return datetime.now(timezone.utc)


class JsonConversationRepository(ConversationRepository):
    """JSON file persistence adapter for Conversations and Messages."""

    def __init__(self, storage: JsonStorage | str | Path | None = None) -> None:
        if isinstance(storage, JsonStorage):
            self._storage = storage
        elif storage is not None:
            self._storage = JsonStorage(storage)
        else:
            self._storage = JsonStorage("masar_data.json")

    @staticmethod
    def _to_conversation_entity(item: dict[str, Any]) -> Conversation:
        return Conversation(
            id=int(item["id"]),
            user_id=int(item["user_id"]),
            title=str(item["title"]),
            created_at=_parse_datetime(item.get("created_at")),
            updated_at=_parse_datetime(item.get("updated_at")),
        )

    @staticmethod
    def _to_conversation_dict(conv: Conversation) -> dict[str, Any]:
        return {
            "id": conv.id,
            "user_id": conv.user_id,
            "title": conv.title,
            "created_at": conv.created_at.isoformat(),
            "updated_at": conv.updated_at.isoformat(),
        }

    @staticmethod
    def _to_message_entity(item: dict[str, Any]) -> ConversationMessage:
        return ConversationMessage(
            id=int(item["id"]),
            conversation_id=int(item["conversation_id"]),
            role=str(item["role"]),
            content=str(item["content"]),
            created_at=_parse_datetime(item.get("created_at")),
        )

    @staticmethod
    def _to_message_dict(msg: ConversationMessage) -> dict[str, Any]:
        return {
            "id": msg.id,
            "conversation_id": msg.conversation_id,
            "role": msg.role,
            "content": msg.content,
            "created_at": msg.created_at.isoformat(),
        }

    def add_conversation(self, conversation: Conversation) -> Conversation:
        data = self._storage.load()
        conversations = data.get("conversations", [])

        if conversation.id is None:
            max_id = max((int(c["id"]) for c in conversations), default=0)
            conversation.id = max_id + 1

        conversations.append(self._to_conversation_dict(conversation))
        data["conversations"] = conversations
        self._storage.save(data)
        return conversation

    def get_conversation_by_id(self, conversation_id: int) -> Conversation | None:
        data = self._storage.load()
        for item in data.get("conversations", []):
            if item.get("id") == conversation_id:
                return self._to_conversation_entity(item)
        return None

    def get_conversations_by_user_id(self, user_id: int) -> list[Conversation]:
        data = self._storage.load()
        convs = [
            self._to_conversation_entity(item)
            for item in data.get("conversations", [])
            if item.get("user_id") == user_id
        ]
        convs.sort(key=lambda c: (c.updated_at, c.id or 0), reverse=True)
        return convs

    def update_conversation(self, conversation: Conversation) -> Conversation:
        if conversation.id is None:
            raise ValueError("Cannot update conversation without an ID.")

        data = self._storage.load()
        conversations = data.get("conversations", [])
        for idx, item in enumerate(conversations):
            if item.get("id") == conversation.id:
                conversations[idx] = self._to_conversation_dict(conversation)
                data["conversations"] = conversations
                self._storage.save(data)
                return conversation
        raise ValueError(f"Conversation {conversation.id} not found.")

    def delete_conversation(self, conversation_id: int) -> bool:
        data = self._storage.load()
        conversations = data.get("conversations", [])
        remaining_convs = [c for c in conversations if c.get("id") != conversation_id]
        if len(remaining_convs) == len(conversations):
            return False

        data["conversations"] = remaining_convs
        data["conversation_messages"] = [
            m
            for m in data.get("conversation_messages", [])
            if m.get("conversation_id") != conversation_id
        ]
        data["action_proposals"] = [
            p
            for p in data.get("action_proposals", [])
            if p.get("conversation_id") != conversation_id
        ]
        self._storage.save(data)
        return True

    def add_message(self, message: ConversationMessage) -> ConversationMessage:
        data = self._storage.load()
        messages = data.get("conversation_messages", [])

        if message.id is None:
            max_id = max((int(m["id"]) for m in messages), default=0)
            message.id = max_id + 1

        messages.append(self._to_message_dict(message))
        data["conversation_messages"] = messages
        self._storage.save(data)
        return message

    def get_messages_by_conversation_id(
        self, conversation_id: int
    ) -> list[ConversationMessage]:
        data = self._storage.load()
        msgs = [
            self._to_message_entity(item)
            for item in data.get("conversation_messages", [])
            if item.get("conversation_id") == conversation_id
        ]
        msgs.sort(key=lambda m: (m.created_at, m.id or 0))
        return msgs
