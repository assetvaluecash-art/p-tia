"""Append-only, hash-chained evidence store on PostgreSQL.

Every run writes its manifest, metrics, gate verdicts and artifact hashes as rows. Triggers
refuse UPDATE, DELETE and TRUNCATE, and each row carries the hash of the previous row, so
any later edit (even by a superuser who drops the triggers) breaks ``verify_chain``.
"""

from __future__ import annotations

import hashlib
import json
from dataclasses import dataclass
from typing import Any

import psycopg

DDL = """
CREATE TABLE IF NOT EXISTS kfevals_evidence (
    seq            BIGSERIAL PRIMARY KEY,
    run_id         TEXT        NOT NULL,
    kind           TEXT        NOT NULL,
    payload        JSONB       NOT NULL,
    payload_sha256 TEXT        NOT NULL,
    prev_hash      TEXT        NOT NULL,
    row_hash       TEXT        NOT NULL UNIQUE,
    recorded_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE OR REPLACE FUNCTION kfevals_evidence_immutable() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'kfevals_evidence is append-only (% refused)', TG_OP;
END $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS kfevals_evidence_no_change ON kfevals_evidence;
CREATE TRIGGER kfevals_evidence_no_change BEFORE UPDATE OR DELETE ON kfevals_evidence
    FOR EACH ROW EXECUTE FUNCTION kfevals_evidence_immutable();
DROP TRIGGER IF EXISTS kfevals_evidence_no_truncate ON kfevals_evidence;
CREATE TRIGGER kfevals_evidence_no_truncate BEFORE TRUNCATE ON kfevals_evidence
    FOR EACH STATEMENT EXECUTE FUNCTION kfevals_evidence_immutable();
"""

GENESIS = "0" * 64


@dataclass
class EvidenceConfig:
    host: str = "localhost"
    port: int = 25432
    dbname: str = "kfevals_evidence"
    user: str = "kf"
    password: str = "kfeval_local"
    admin_db: str = "kf_eval"


def _canon(payload: Any) -> str:
    from .manifest import clean_nan
    return json.dumps(clean_nan(payload), sort_keys=True, separators=(",", ":"), default=str, allow_nan=False)


def _row_hash(prev: str, run_id: str, kind: str, payload_sha: str) -> str:
    return hashlib.sha256(f"{prev}|{run_id}|{kind}|{payload_sha}".encode()).hexdigest()


class EvidenceStore:
    def __init__(self, cfg: EvidenceConfig) -> None:
        self.cfg = cfg
        self._ensure_database()
        with self._conn() as c:
            c.execute(DDL)

    def _conn(self, db: str | None = None) -> psycopg.Connection:
        return psycopg.connect(host=self.cfg.host, port=self.cfg.port, dbname=db or self.cfg.dbname,
                               user=self.cfg.user, password=self.cfg.password, autocommit=True)

    def _ensure_database(self) -> None:
        with self._conn(self.cfg.admin_db) as c:
            exists = c.execute("SELECT 1 FROM pg_database WHERE datname = %s", (self.cfg.dbname,)).fetchone()
            if not exists:
                c.execute(f'CREATE DATABASE "{self.cfg.dbname}"')

    def append(self, run_id: str, kind: str, payload: Any) -> dict[str, Any]:
        canon = _canon(payload)
        psha = hashlib.sha256(canon.encode()).hexdigest()
        with self._conn() as c:
            with c.transaction():
                c.execute("LOCK TABLE kfevals_evidence IN EXCLUSIVE MODE")
                row = c.execute("SELECT row_hash FROM kfevals_evidence ORDER BY seq DESC LIMIT 1").fetchone()
                prev = row[0] if row else GENESIS
                rh = _row_hash(prev, run_id, kind, psha)
                seq = c.execute(
                    "INSERT INTO kfevals_evidence (run_id, kind, payload, payload_sha256, prev_hash, row_hash) "
                    "VALUES (%s, %s, %s::jsonb, %s, %s, %s) RETURNING seq",
                    (run_id, kind, canon, psha, prev, rh)).fetchone()[0]
        return {"seq": seq, "kind": kind, "payload_sha256": psha, "row_hash": rh}

    def verify_chain(self) -> dict[str, Any]:
        with self._conn() as c:
            rows = c.execute("SELECT seq, run_id, kind, payload::text, payload_sha256, prev_hash, row_hash "
                             "FROM kfevals_evidence ORDER BY seq").fetchall()
        prev = GENESIS
        for seq, run_id, kind, payload_text, psha, prev_hash, rh in rows:
            recomputed = hashlib.sha256(_canon(json.loads(payload_text)).encode()).hexdigest()
            if recomputed != psha or prev_hash != prev or _row_hash(prev, run_id, kind, psha) != rh:
                return {"ok": False, "rows": len(rows), "broken_at_seq": seq}
            prev = rh
        return {"ok": True, "rows": len(rows), "head": prev}

    def immutability_probe(self) -> dict[str, Any]:
        """Prove the triggers work: attempt an UPDATE and a DELETE, expect both refused."""
        out = {}
        for op, sql in (("UPDATE", "UPDATE kfevals_evidence SET kind = kind WHERE seq = (SELECT min(seq) FROM kfevals_evidence)"),
                        ("DELETE", "DELETE FROM kfevals_evidence WHERE seq = (SELECT min(seq) FROM kfevals_evidence)")):
            try:
                with self._conn() as c:
                    c.execute(sql)
                out[op] = "ALLOWED (store is not append-only)"
            except psycopg.Error as exc:
                out[op] = f"refused: {str(exc).splitlines()[0]}"
        return out
