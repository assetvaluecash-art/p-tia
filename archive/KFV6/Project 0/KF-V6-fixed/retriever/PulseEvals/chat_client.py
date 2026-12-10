"""
Chat API client with KV cache optimization.
Provides /api/chat with fallback to /api/generate for backward compatibility.
"""

import json
import time
from typing import Dict, Any, List, Optional, Tuple
from datetime import datetime, timezone

import requests

# Simple logger for evaluation service
import logging
logger = logging.getLogger(__name__)


class ChatLLMClient:
    """
    LLM client optimized for KV cache using /api/chat endpoint.

    Features:
    - System/user message separation for KV cache optimization
    - Automatic fallback to /api/generate for compatibility
    - Performance monitoring and metrics
    - Comprehensive error handling
    """

    def __init__(self, base_url: str, model_name: str, timeout_sec: int = 300):
        """
        Initialize chat client.

        Args:
            base_url: Ollama server URL (e.g., "http://192.168.68.17:11434")
            model_name: Model name (e.g., "deepseek-v3.1:671b-cloud")
            timeout_sec: Request timeout in seconds
        """
        self.base_url = base_url.rstrip('/')
        self.model_name = model_name
        self.timeout_sec = timeout_sec
        self.logger = logging.getLogger(f"{__name__}.{model_name}")

    def call_with_system_user(
        self,
        system_prompt: str,
        user_content: str,
        temperature: float = 0.0,
        num_ctx: int = 8192,
        **kwargs
    ) -> Tuple[str, Dict[str, Any]]:
        """
        Call LLM with system/user message separation for KV cache optimization.

        Args:
            system_prompt: Static system prompt (gets cached)
            user_content: Dynamic user content (varies per request)
            temperature: Sampling temperature
            num_ctx: Context window size
            **kwargs: Additional parameters

        Returns:
            Tuple of (response_text, metadata_dict)
        """
        start_time = time.time()
        request_timestamp = datetime.now(timezone.utc).isoformat()

        # Try /api/chat first (optimized)
        try:
            response_text, metadata = self._call_chat_api(
                messages=[
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_content}
                ],
                temperature=temperature,
                num_ctx=num_ctx,
                **kwargs
            )

            metadata.update({
                'api_used': 'chat',
                'kv_cache_optimized': True,
                'system_prompt_length': len(system_prompt),
                'user_content_length': len(user_content),
                'total_tokens_estimate': (len(system_prompt) + len(user_content)) // 4  # Rough estimate
            })

            return response_text, metadata

        except Exception as chat_error:
            self.logger.warning(
                f"Chat API failed, falling back to generate API: {chat_error}",
                extra={
                    'error_type': type(chat_error).__name__,
                    'model': self.model_name
                }
            )

            # Fallback to /api/generate
            combined_prompt = f"{system_prompt}\n\n{user_content}"
            response_text, metadata = self._call_generate_api(
                prompt=combined_prompt,
                temperature=temperature,
                num_ctx=num_ctx,
                **kwargs
            )

            metadata.update({
                'api_used': 'generate',
                'kv_cache_optimized': False,
                'fallback_reason': str(chat_error),
                'combined_prompt_length': len(combined_prompt),
                'total_tokens_estimate': len(combined_prompt) // 4
            })

            return response_text, metadata

    def _call_chat_api(
        self,
        messages: List[Dict[str, str]],
        temperature: float = 0.0,
        num_ctx: int = 8192,
        **kwargs
    ) -> Tuple[str, Dict[str, Any]]:
        """
        Call /api/chat endpoint with message format.

        Args:
            messages: List of message dicts with 'role' and 'content'
            temperature: Sampling temperature
            num_ctx: Context window size

        Returns:
            Tuple of (response_text, metadata_dict)
        """
        payload = {
            "model": self.model_name,
            "messages": messages,
            "stream": False,
            "options": {
                "temperature": temperature,
                "num_ctx": num_ctx
            }
        }

        # Add any additional options from kwargs
        if kwargs:
            payload["options"].update(kwargs)

        start_time = time.time()
        request_timestamp = datetime.now(timezone.utc).isoformat()

        try:
            response = requests.post(
                f"{self.base_url}/api/chat",
                json=payload,
                timeout=self.timeout_sec
            )
            response.raise_for_status()

            duration_ms = (time.time() - start_time) * 1000

            # Parse response
            result = response.json()
            response_text = result.get("message", {}).get("content", "")

            metadata = {
                'endpoint': '/api/chat',
                'status_code': response.status_code,
                'duration_ms': round(duration_ms, 1),
                'request_timestamp': request_timestamp,
                'response_timestamp': datetime.now(timezone.utc).isoformat(),
                'model': self.model_name,
                'temperature': temperature,
                'num_ctx': num_ctx,
                'message_count': len(messages),
                'success': True
            }

            self.logger.info(
                "Chat API call successful",
                extra={
                    'duration_ms': round(duration_ms, 1),
                    'response_length': len(response_text),
                    'model': self.model_name
                }
            )

            return response_text, metadata

        except requests.exceptions.Timeout:
            raise RuntimeError(f"Chat API timeout after {self.timeout_sec}s")
        except requests.exceptions.HTTPError as e:
            if e.response.status_code == 404:
                raise RuntimeError("Chat API not supported by this Ollama version")
            raise RuntimeError(f"Chat API error: {e.response.status_code} - {e.response.text}")
        except Exception as e:
            raise RuntimeError(f"Chat API failed: {str(e)}")

    def _call_generate_api(
        self,
        prompt: str,
        temperature: float = 0.0,
        num_ctx: int = 8192,
        **kwargs
    ) -> Tuple[str, Dict[str, Any]]:
        """
        Call /api/generate endpoint (fallback).

        Args:
            prompt: Full prompt text
            temperature: Sampling temperature
            num_ctx: Context window size

        Returns:
            Tuple of (response_text, metadata_dict)
        """
        payload = {
            "model": self.model_name,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": temperature,
                "num_ctx": num_ctx
            }
        }

        # Add any additional options from kwargs
        if kwargs:
            payload["options"].update(kwargs)

        start_time = time.time()
        request_timestamp = datetime.now(timezone.utc).isoformat()

        try:
            response = requests.post(
                f"{self.base_url}/api/generate",
                json=payload,
                timeout=self.timeout_sec
            )
            response.raise_for_status()

            duration_ms = (time.time() - start_time) * 1000

            # Parse response
            result = response.json()
            response_text = result.get("response", "")

            metadata = {
                'endpoint': '/api/generate',
                'status_code': response.status_code,
                'duration_ms': round(duration_ms, 1),
                'request_timestamp': request_timestamp,
                'response_timestamp': datetime.now(timezone.utc).isoformat(),
                'model': self.model_name,
                'temperature': temperature,
                'num_ctx': num_ctx,
                'prompt_length': len(prompt),
                'success': True
            }

            self.logger.info(
                "Generate API call successful (fallback)",
                extra={
                    'duration_ms': round(duration_ms, 1),
                    'response_length': len(response_text),
                    'model': self.model_name
                }
            )

            return response_text, metadata

        except requests.exceptions.Timeout:
            raise RuntimeError(f"Generate API timeout after {self.timeout_sec}s")
        except requests.exceptions.HTTPError as e:
            raise RuntimeError(f"Generate API error: {e.response.status_code} - {e.response.text}")
        except Exception as e:
            raise RuntimeError(f"Generate API failed: {str(e)}")

    def health_check(self) -> Dict[str, Any]:
        """
        Check if the model is available and responding.

        Returns:
            Health check results
        """
        try:
            # Quick test with minimal prompt
            _, metadata = self.call_with_system_user(
                system_prompt="You are a helpful assistant.",
                user_content="Hello",
                temperature=0.0
            )

            return {
                'healthy': True,
                'model': self.model_name,
                'api_used': metadata.get('api_used', 'unknown'),
                'response_time_ms': metadata.get('duration_ms', 0),
                'kv_cache_supported': metadata.get('kv_cache_optimized', False)
            }

        except Exception as e:
            return {
                'healthy': False,
                'model': self.model_name,
                'error': str(e),
                'error_type': type(e).__name__
            }
