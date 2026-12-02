"""Confirm the prototype stays out of the production package and Docker image recipes."""
from pathlib import Path

# package dir = local/chat-retriever; TIA product root = ptia/
HERE = Path(__file__).resolve().parents[1]
ROOT = HERE.parents[1]


def test_root_pyproject_packages_only_tia():
    text = (ROOT / "pyproject.toml").read_text()
    assert 'packages = ["tia", "tia.lang"]' in text
    assert "chat_retriever" not in text
    assert "chat-retriever" not in text


def test_dockerfiles_copy_only_tia():
    deploy = ROOT / "deploy"
    for path in deploy.glob("Dockerfile*"):
        text = path.read_text()
        assert "chat-retriever" not in text
        assert "chat_retriever" not in text
        assert "COPY tia" in text or "COPY --from=" in text


def test_chat_retriever_deps_are_httpx_and_pyyaml():
    text = (HERE / "pyproject.toml").read_text()
    assert "httpx" in text and "pyyaml" in text.lower()
    # no llm SDK, no web framework
    for banned in ("openai", "litellm", "fastapi", "flask", "starlette", "uvicorn"):
        assert banned not in text.lower()


def test_web_page_shipped():
    assert (HERE / "chat_retriever" / "web" / "index.html").is_file()
    assert (HERE / "README.md").is_file()
