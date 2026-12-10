# -*- coding: utf-8 -*-
"""
Model Download/Setup Script for KBFabric Hybrid Retriever.

Sets up the local model cache for strict offline operation.
Copies model files from HuggingFace cache to bundled model folders.

Models:
  - Embeddings: Snowflake/snowflake-arctic-embed-l-v2.0  (~2.2 GB)
  - Reranking:  cross-encoder/mmarco-mMiniLMv2-L12-H384-v1 (~449 MB)

When running from Windows, checks BOTH:
  - Windows cache: %USERPROFILE%\\.cache\\huggingface
  - WSL cache: \\\\wsl$\\Ubuntu\\home\\<user>\\.cache\\huggingface

Usage:
    Windows:  python -m custom_ml.download_models
    Linux:    python3 -m custom_ml.download_models

Environment variables:
    HF_CACHE_PATH: Primary HuggingFace cache location
    WSL_HF_CACHE_PATH: WSL HuggingFace cache (Windows only, optional)
    WSL_TORCH_CACHE_PATH: WSL Torch cache for sentence_transformers (Windows only)
"""

import os
import sys
import shutil
import platform
from pathlib import Path
from typing import Optional, List


# ============================================================================
# Configuration — model identifiers
# ============================================================================

EMBEDDING_MODEL_HUB_ID = "Snowflake--snowflake-arctic-embed-l-v2.0"
EMBEDDING_MODEL_DIR_NAME = "snowflake-arctic-embed-l-v2.0"

RERANKER_MODEL_HUB_ID = "cross-encoder--mmarco-mMiniLMv2-L12-H384-v1"
RERANKER_MODEL_DIR_NAME = "mmarco-mMiniLMv2-L12-H384-v1"
RERANKER_ST_CACHE_NAME = "cross-encoder_mmarco-mMiniLMv2-L12-H384-v1"

# ============================================================================
# Helpers
# ============================================================================

def is_windows() -> bool:
    return platform.system() == "Windows"


def get_hf_cache_paths() -> List[Path]:
    """Get list of HuggingFace cache paths to check."""
    paths = []

    if os.environ.get("HF_CACHE_PATH"):
        win_path = Path(os.environ["HF_CACHE_PATH"])
        if win_path.exists():
            paths.append(win_path)
            print(f"  [INFO] Windows HF cache: {win_path}")
        else:
            print(f"  [INFO] Windows HF cache not found: {win_path}")

    if os.environ.get("WSL_HF_CACHE_PATH"):
        wsl_path = Path(os.environ["WSL_HF_CACHE_PATH"])
        try:
            if wsl_path.exists():
                paths.append(wsl_path)
                print(f"  [INFO] WSL HF cache: {wsl_path}")
            else:
                print(f"  [INFO] WSL HF cache not accessible: {wsl_path}")
        except Exception as e:
            print(f"  [WARN] Error checking WSL cache: {e}")

    if not paths:
        default_cache = Path.home() / ".cache" / "huggingface"
        if default_cache.exists():
            paths.append(default_cache)
        print(f"  [INFO] Using default cache: {default_cache}")

    return paths


def get_torch_cache_paths() -> List[Path]:
    """Get list of Torch cache paths to check for sentence_transformers."""
    paths = []

    if os.environ.get("WSL_TORCH_CACHE_PATH"):
        wsl_path = Path(os.environ["WSL_TORCH_CACHE_PATH"]) / "sentence_transformers"
        try:
            if wsl_path.exists():
                paths.append(wsl_path)
                print(f"  [INFO] WSL Torch cache: {wsl_path}")
        except Exception as e:
            print(f"  [WARN] Error checking WSL torch cache: {e}")

    default_cache = Path.home() / ".cache" / "torch" / "sentence_transformers"
    if default_cache.exists():
        paths.append(default_cache)
        print(f"  [INFO] Torch cache: {default_cache}")

    return paths


def _find_best_snapshot(snapshots_dir: Path) -> Optional[Path]:
    """Find the best snapshot directory (newest with config.json)."""
    try:
        snapshot_dirs = [d for d in snapshots_dir.iterdir() if d.is_dir()]
        snapshot_dirs.sort(key=lambda x: x.stat().st_mtime, reverse=True)
        for snapshot in snapshot_dirs:
            if (snapshot / "config.json").exists():
                print(f"  [DEBUG] Found snapshot with config.json: {snapshot}")
                return snapshot
    except Exception as e:
        print(f"  [WARN] Error scanning snapshots: {e}")
    return None


def find_embedding_model(hf_caches: List[Path]) -> Optional[Path]:
    """Find the Snowflake Arctic embedding model in any cache location."""
    for hf_cache in hf_caches:
        hub_path = hf_cache / "hub" / f"models--{EMBEDDING_MODEL_HUB_ID}"
        if hub_path.exists():
            snapshots = hub_path / "snapshots"
            if snapshots.exists():
                result = _find_best_snapshot(snapshots)
                if result:
                    return result
    return None


def find_reranker_model(hf_caches: List[Path], torch_caches: List[Path]) -> Optional[Path]:
    """Find the mmarco-mMiniLM reranker model in any cache location."""
    for torch_cache in torch_caches:
        st_path = torch_cache / RERANKER_ST_CACHE_NAME
        if st_path.exists() and (st_path / "config.json").exists():
            print(f"  [DEBUG] Found model in torch cache: {st_path}")
            return st_path

    for hf_cache in hf_caches:
        hub_path = hf_cache / "hub" / f"models--{RERANKER_MODEL_HUB_ID}"
        if hub_path.exists():
            snapshots = hub_path / "snapshots"
            if snapshots.exists():
                result = _find_best_snapshot(snapshots)
                if result:
                    return result

    return None


def copy_model_files(src_dir: Path, dest_dir: Path, model_name: str) -> bool:
    """Copy model files from source to destination."""
    if not src_dir.exists():
        print(f"  ERROR: Source directory does not exist: {src_dir}")
        return False

    dest_dir.mkdir(parents=True, exist_ok=True)

    essential_files = [
        "config.json",
        "tokenizer_config.json",
        "tokenizer.json",
        "vocab.txt",
        "special_tokens_map.json",
        "sentencepiece.bpe.model",
        "model.safetensors",
        "pytorch_model.bin",
    ]

    copied_count = 0
    total_size = 0

    for filename in essential_files:
        src_file = src_dir / filename
        if src_file.exists():
            dest_file = dest_dir / filename
            try:
                shutil.copy2(src_file, dest_file)
                file_size = src_file.stat().st_size
                total_size += file_size
                copied_count += 1
                print(f"    Copied: {filename} ({file_size / 1024 / 1024:.2f} MB)")
            except Exception as e:
                print(f"    ERROR copying {filename}: {e}")

    # Copy additional json/txt files and subdirectories (e.g. 1_Pooling/)
    try:
        for src_file in src_dir.glob("*.json"):
            if src_file.name not in essential_files:
                dest_file = dest_dir / src_file.name
                if not dest_file.exists():
                    shutil.copy2(src_file, dest_file)
                    copied_count += 1
                    print(f"    Copied: {src_file.name}")

        for src_file in src_dir.glob("*.txt"):
            if src_file.name not in essential_files:
                dest_file = dest_dir / src_file.name
                if not dest_file.exists():
                    shutil.copy2(src_file, dest_file)
                    copied_count += 1
                    print(f"    Copied: {src_file.name}")

        for sub_dir in src_dir.iterdir():
            if sub_dir.is_dir():
                dest_sub = dest_dir / sub_dir.name
                if not dest_sub.exists():
                    shutil.copytree(sub_dir, dest_sub)
                    copied_count += 1
                    print(f"    Copied dir: {sub_dir.name}/")
    except Exception as e:
        print(f"    WARN: Error copying additional files: {e}")

    print(f"  Total: {copied_count} files, {total_size / 1024 / 1024:.2f} MB")
    return copied_count > 0


def verify_model(model_dir: Path, model_name: str) -> bool:
    """Verify that a model has all required files."""
    if not model_dir.exists():
        print(f"  MISSING: {model_dir} does not exist")
        return False

    if not (model_dir / "config.json").exists():
        print(f"  MISSING: config.json")
        return False

    has_model = any((model_dir / f).exists() for f in ["model.safetensors", "pytorch_model.bin"])
    if not has_model:
        print(f"  MISSING: No model weights file found (need model.safetensors or pytorch_model.bin)")
        return False

    size_mb = sum(f.stat().st_size for f in model_dir.rglob("*") if f.is_file()) / 1024 / 1024
    print(f"  OK: {model_name} is properly set up ({size_mb:.0f} MB)")
    return True


# ============================================================================
# Main
# ============================================================================

def main():
    print("=" * 70)
    print("KBFabric Hybrid Retriever - Model Setup")
    print("=" * 70)
    print()
    print(f"Platform: {platform.system()}")
    print()

    script_dir = Path(__file__).parent
    embeddings_dir = script_dir / "embeddings" / "models" / EMBEDDING_MODEL_DIR_NAME
    reranking_dir = script_dir / "reranking" / "models" / RERANKER_MODEL_DIR_NAME

    print(f"Embeddings target: {embeddings_dir}")
    print(f"Reranker target:   {reranking_dir}")
    print()

    print("Discovering cache locations...")
    hf_caches = get_hf_cache_paths()
    torch_caches = get_torch_cache_paths()
    print()

    embeddings_ok = False
    reranker_ok = False

    # ===== Embeddings =====
    print("-" * 70)
    print(f"1. Embeddings (Snowflake/snowflake-arctic-embed-l-v2.0)")
    print("-" * 70)

    if verify_model(embeddings_dir, "Embeddings"):
        embeddings_ok = True
    else:
        embed_src = find_embedding_model(hf_caches)
        if embed_src:
            print(f"  Found in cache: {embed_src}")
            print("  Copying to bundled location...")
            if copy_model_files(embed_src, embeddings_dir, "Embeddings"):
                embeddings_ok = verify_model(embeddings_dir, "Embeddings")
        else:
            print("  NOT FOUND in any cache.")
            print("  Run: ./custom_ml/download_and_setup.sh")
    print()

    # ===== Reranker =====
    print("-" * 70)
    print(f"2. Reranker (cross-encoder/mmarco-mMiniLMv2-L12-H384-v1)")
    print("-" * 70)

    if verify_model(reranking_dir, "Reranker"):
        reranker_ok = True
    else:
        reranker_src = find_reranker_model(hf_caches, torch_caches)
        if reranker_src:
            print(f"  Found in cache: {reranker_src}")
            print("  Copying to bundled location...")
            if copy_model_files(reranker_src, reranking_dir, "Reranker"):
                reranker_ok = verify_model(reranking_dir, "Reranker")
        else:
            print("  NOT FOUND in any cache.")
            print("  Run: ./custom_ml/download_and_setup.sh")
    print()

    # ===== Summary =====
    print("=" * 70)
    print("Summary")
    print("=" * 70)
    print(f"  Embeddings: {'OK' if embeddings_ok else 'NEEDS SETUP'}")
    print(f"  Reranker:   {'OK' if reranker_ok else 'NEEDS SETUP'}")
    print()

    if embeddings_ok and reranker_ok:
        print("All models are set up and ready for offline use!")
        print()
        print("Test with:")
        print("  PYTHONPATH=. python -m custom_ml.embeddings.test_embeddings")
        print("  PYTHONPATH=. python -m custom_ml.reranking.test_reranking")
        return 0
    else:
        print("Some models need to be downloaded or copied.")
        print()
        print("Option A — Download from HuggingFace (requires internet):")
        print("  ./custom_ml/download_and_setup.sh")
        print()
        print("Option B — Copy from kbfabric-ingest (same machine):")
        print("  cp -r ../kbfabric-ingest/custom_ml/embeddings/models/ custom_ml/embeddings/")
        print("  cp -r ../kbfabric-ingest/custom_ml/reranking/models/ custom_ml/reranking/")
        return 1


if __name__ == "__main__":
    sys.exit(main())
