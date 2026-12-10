# -*- coding: utf-8 -*-
"""
Embeddings module - offline-only model loading for enterprise environments.
"""

from .embeddings_client import EmbeddingsClient, FinBERTEmbeddingsClient

__all__ = ["EmbeddingsClient", "FinBERTEmbeddingsClient"]
