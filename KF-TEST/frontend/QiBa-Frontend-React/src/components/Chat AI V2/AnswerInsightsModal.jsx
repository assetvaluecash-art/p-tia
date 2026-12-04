import React, { useState, useEffect, useRef } from "react";
import { Modal, Box, Tooltip, CircularProgress, Popover } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import "./answerInsightsModal.css";

import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import ShareOutlinedIcon from "@mui/icons-material/ShareOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";

import { getKBFabricInsights } from "../Test Agent/S2D/s2dService";

/** Supports Chat V3 objects and S2D hop strings like "Ctrl 027 : outreach". */
const parseLabeledString = (value = "") => {
  const text = String(value || "").trim();
  if (!text) return { name: "", description: "" };

  const sep = " : ";
  const idx = text.indexOf(sep);
  if (idx === -1) return { name: text, description: "" };

  return {
    name: text.slice(0, idx).trim(),
    description: text.slice(idx + sep.length).trim(),
  };
};

const getEntityParts = (entity, typeFallback = "") => {
  if (entity && typeof entity === "object") {
    return {
      name: entity.name ?? entity.label ?? entity.canonical_name ?? "",
      type: entity.type ?? entity.entity_type ?? typeFallback ?? "",
      description: (entity.description || "").trim(),
    };
  }

  if (typeof entity === "string") {
    const parsed = parseLabeledString(entity);
    return {
      name: parsed.name,
      type: typeFallback ?? "",
      description: parsed.description,
    };
  }

  return { name: "", type: typeFallback ?? "", description: "" };
};

const formatEntityLabel = (entity, typeFallback = "") => {
  const { name, type } = getEntityParts(entity, typeFallback);
  return type ? `${name}(${type})` : name;
};

/** Parse path_text like (Requirement:"Suit-R-014")-[:IMPACTS]->(Control:"...") */
const parsePathTextNodes = (pathText = "") => {
  const matches = [
    ...String(pathText || "").matchAll(/\(([^:"']+)\s*:\s*["']([^"']+)["']\)/g),
  ];

  return matches.map((match) => ({
    type: (match[1] || "").trim(),
    name: (match[2] || "").trim(),
  }));
};

const findPathTextType = (nodes = [], entityName = "") => {
  const target = String(entityName || "").trim().toLowerCase();
  if (!target) return "";

  const exact = nodes.find((node) => node.name.toLowerCase() === target);
  if (exact?.type) return exact.type;

  const partial = nodes.find(
    (node) =>
      node.name.toLowerCase().includes(target) ||
      target.includes(node.name.toLowerCase())
  );
  return partial?.type || "";
};

const getHopParts = (hop = {}, pathTextNodes = []) => {
  const fromEntity = hop.from ?? hop.from_entity;
  const toEntity = hop.to ?? hop.to_entity;
  const fromParts = getEntityParts(
    fromEntity,
    hop.from_type ?? hop.from_entity?.type ?? hop.from_entity?.entity_type
  );
  const toParts = getEntityParts(
    toEntity,
    hop.to_type ?? hop.to_entity?.type ?? hop.to_entity?.entity_type
  );

  return {
    from: {
      ...fromParts,
      type: fromParts.type || findPathTextType(pathTextNodes, fromParts.name),
    },
    to: {
      ...toParts,
      type: toParts.type || findPathTextType(pathTextNodes, toParts.name),
    },
    relationshipType: hop.relationship_type || "",
    description: (hop.description || "").trim(),
  };
};

const pathHasDetails = (path = {}) => {
  const from = getEntityParts(path.from_entity);
  const to = getEntityParts(path.to_entity);
  const hops = path.hops || [];

  return Boolean(
    (path.description || "").trim() ||
    from.description ||
    to.description ||
    (path.source_evidence || "").trim() ||
    (path.source_file || "").trim() ||
    hops.length > 0
  );
};

const chunkHasDetails = (chunk = {}) =>
  Boolean((chunk.description || "").trim() || (chunk.text || "").trim());

const EntityWithType = ({ entity, typeFallback = "" }) => {
  const { name, type } = getEntityParts(entity, typeFallback);

  return (
    <>
      {name}
      {type ? <span className="source">({type})</span> : null}
    </>
  );
};

function OverflowTooltip({ title, className, children }) {
  const ref = useRef(null);
  const [isTruncated, setIsTruncated] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const measure = () => setIsTruncated(el.scrollWidth > el.clientWidth);

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);

    return () => observer.disconnect();
  }, [title]);

  return (
    <Tooltip
      title={isTruncated ? title : ""}
      arrow
      placement="right"
      slotProps={{
        popper: {
          modifiers: [
            { name: "flip", enabled: false },
            {
              name: "preventOverflow",
              options: { altBoundary: true, padding: 8 },
            },
          ],
        },
        tooltip: { sx: { maxWidth: 220, wordBreak: "break-word" } },
      }}
    >
      <div ref={ref} className={className}>
        {children ?? title}
      </div>
    </Tooltip>
  );
}

function DetailField({ label, value }) {
  if (!value) return null;

  return (
    <div className="insight-detail-field">
      <div className="insight-detail-field__label">{label}</div>
      <div className="insight-detail-field__value">{value}</div>
    </div>
  );
}

const formatRelationLabel = (value = "") =>
  String(value || "")
    .trim()
    .replace(/_/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());

const collectUniqueDescriptions = (...values) => {
  const seen = new Set();
  return values
    .map((value) => (value || "").trim())
    .filter(Boolean)
    .filter((value) => {
      const key = value.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
};

function RelationArrow({ relationshipType, evidence }) {
  const label = formatRelationLabel(relationshipType) || "Related";
  const tip = (evidence || "").trim();

  const arrow = (
    <div className="insight-rel-arrow" aria-label={label}>
      <span className="insight-rel-arrow__line" />
      <span className="insight-rel-arrow__badge">{label}</span>
      <span className="insight-rel-arrow__chevron" />
    </div>
  );

  if (!tip) return arrow;

  return (
    <Tooltip
      title={tip}
      arrow
      placement="top"
      slotProps={{
        tooltip: {
          sx: {
            maxWidth: 280,
            fontSize: 12,
            lineHeight: 1.4,
            whiteSpace: "pre-wrap",
          },
        },
      }}
    >
      <div className="insight-rel-arrow-wrap">{arrow}</div>
    </Tooltip>
  );
}

function PathNode({ name, type }) {
  return (
    <div className="insight-path-node-wrap">
      {type ? <div className="insight-path-node__type">{type}</div> : null}
      <div className="insight-path-node">{name || "—"}</div>
    </div>
  );
}

function PathFlow({
  fromName,
  toName,
  fromType = "",
  toType = "",
  relationshipType,
  evidence,
}) {
  return (
    <div className="insight-path-flow">
      <PathNode name={fromName} type={fromType} />
      <RelationArrow
        relationshipType={relationshipType}
        evidence={evidence}
      />
      <PathNode name={toName} type={toType} />
    </div>
  );
}

function PathDetailsPanel({ path }) {
  const from = getEntityParts(path.from_entity);
  const to = getEntityParts(path.to_entity);
  const hops = path.hops || [];
  const pathTextNodes = parsePathTextNodes(path.path_text);
  const sourceEvidence = (path.source_evidence || "").trim();
  const sourceFile = (path.source_file || "").trim();

  const fromType =
    from.type || findPathTextType(pathTextNodes, from.name);
  const toType = to.type || findPathTextType(pathTextNodes, to.name);

  const pathDescriptions = collectUniqueDescriptions(
    path.description,
    from.description,
    to.description
  );
  const shownDescriptions = new Set(
    pathDescriptions.map((value) => value.toLowerCase())
  );

  return (
    <div className="insight-detail-panel">
      <div className="insight-detail-header">
        <div className="insight-detail-title">Relationship details</div>
      </div>

      <div className="insight-path-card">
        <PathFlow
          fromName={from.name}
          toName={to.name}
          fromType={fromType}
          toType={toType}
          relationshipType={path.relationship_type}
          evidence={sourceEvidence}
        />
      </div>

      {pathDescriptions.map((desc) => (
        <div className="insight-detail-note" key={desc}>
          {desc}
        </div>
      ))}

      {sourceFile ? (
        <div className="insight-detail-meta">
          <span className="insight-detail-meta__label">Source</span>
          <span className="insight-detail-meta__value">{sourceFile}</span>
        </div>
      ) : null}

      {hops.length > 0 && (
        <div className="insight-detail-section">
          <div className="insight-detail-section__title">Hop breakdown</div>
          {hops.map((hop, idx) => {
            const parts = getHopParts(hop, pathTextNodes);
            const hopEvidenceParts = sourceEvidence
              ? sourceEvidence.split(/\s*->\s*/)
              : [];
            const hopEvidence =
              hopEvidenceParts[idx]?.trim() || sourceEvidence;
            const hopDescriptions = collectUniqueDescriptions(
              parts.description,
              parts.from.description,
              parts.to.description
            ).filter((desc) => !shownDescriptions.has(desc.toLowerCase()));

            hopDescriptions.forEach((desc) =>
              shownDescriptions.add(desc.toLowerCase())
            );

            // Prefer sequential path_text nodes for this hop edge.
            const hopFromType =
              parts.from.type || pathTextNodes[idx]?.type || "";
            const hopToType =
              parts.to.type || pathTextNodes[idx + 1]?.type || "";

            return (
              <div className="insight-hop-card" key={idx}>
                <div className="insight-hop-card__head">
                  <span className="insight-hop-card__index">Hop {idx + 1}</span>
                </div>

                <PathFlow
                  fromName={parts.from.name}
                  toName={parts.to.name}
                  fromType={hopFromType}
                  toType={hopToType}
                  relationshipType={parts.relationshipType}
                  evidence={hopEvidence}
                />

                {hopDescriptions.map((desc) => (
                  <div className="insight-hop-card__desc" key={desc}>
                    {desc}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ChunkDetailsPanel({ chunk }) {
  return (
    <div className="insight-detail-panel">
      <div className="insight-detail-header">
        <div className="insight-detail-title">Chunk details</div>
      </div>
      <DetailField label="Source file" value={(chunk.source_file || "").trim()} />
      <DetailField label="Description" value={(chunk.description || "").trim()} />
      <DetailField label="Text" value={(chunk.text || "").trim()} />
    </div>
  );
}

export default function AnswerInsightsModal({
  apiCallSwitch = false,
  open,
  onClose,
  data,
}) {
  const hopIds = apiCallSwitch && Array.isArray(data) ? data : [];

  const [activeHop, setActiveHop] = useState(0);
  const [hopData, setHopData] = useState(null);
  const [isHopLoading, setIsHopLoading] = useState(false);
  const [expandedPaths, setExpandedPaths] = useState({});
  const [detailAnchor, setDetailAnchor] = useState(null);
  const [detailPayload, setDetailPayload] = useState(null);

  const closeDetails = () => {
    setDetailAnchor(null);
    setDetailPayload(null);
  };

  const openDetails = (event, payload) => {
    event.stopPropagation();
    setDetailAnchor(event.currentTarget);
    setDetailPayload(payload);
  };

  const fetchHopData = async (hopIndex) => {
    try {
      setIsHopLoading(true);
      closeDetails();

      const insightData = await getKBFabricInsights(hopIds[hopIndex]);

      if (insightData?.insight_json) {
        setHopData({
          reranked_paths: insightData.insight_json.reranked_paths,
          reranked_chunks: insightData.insight_json.reranked_chunks,
          stm_facts: insightData.insight_json.stm_facts,
        });
      } else {
        setHopData(null);
      }
    } catch (error) {
      console.error("Failed to fetch KB Fabric insights:", error);
      setHopData(null);
    } finally {
      setIsHopLoading(false);
    }
  };

  useEffect(() => {
    closeDetails();
    setExpandedPaths({});

    if (!apiCallSwitch) {
      setActiveHop(0);
      setHopData({
        reranked_paths: data?.reranked_paths || [],
        reranked_chunks: data?.reranked_chunks || [],
        stm_facts: data?.stm_facts || [],
      });
    } else if (open && hopIds.length > 0) {
      setActiveHop(0);
      fetchHopData(0);
    } else if (!open) {
      setHopData(null);
      setActiveHop(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, data]);

  const handleHopClick = (index) => {
    if (index === activeHop || isHopLoading) return;
    setActiveHop(index);
    fetchHopData(index);
  };

  const togglePathExpand = (index) => {
    setExpandedPaths((prev) => ({
      ...prev,
      [index]: !prev[index],
    }));
  };

  if (apiCallSwitch && !hopIds.length) return null;

  const chunks = hopData?.reranked_chunks || [];
  const paths = hopData?.reranked_paths || [];
  const stmFacts = hopData?.stm_facts || [];

  const noKbResults =
    chunks.length === 0 && paths.length === 0 && stmFacts.length === 0;

  const chunkConfidence =
    chunks.length > 0
      ? chunks.reduce((sum, item) => sum + (item.score || 0), 0) / chunks.length
      : 0;

  const pathConfidence =
    paths.length > 0
      ? paths.reduce((sum, item) => sum + (item.score || 0), 0) / paths.length
      : 0;

  const finalConfidence = (chunkConfidence + pathConfidence) / 2;

  const getConfidenceLabel = (val) => {
    if (val >= 0.75) return "High";
    if (val >= 0.5) return "Medium";
    return "Low";
  };

  const getColorClass = (value) => {
    if (value >= 0.99) return "green";
    if (value > 0.5) return "blue";
    return "yellow";
  };

  const finalColor = getColorClass(finalConfidence);
  const chunkColor = getColorClass(chunkConfidence);
  const pathColor = getColorClass(pathConfidence);

  return (
    <Modal open={open} onClose={onClose}>
      <Box className="insight-modal">
        {hopIds.length > 1 && (
          <div
            className="d-flex"
            style={{
              display: "flex",
              flexDirection: "row",
              alignItems: "flex-end",
              justifyContent: "space-between",
              width: "100%",
              background: "#e2e8f0",
              borderTopLeftRadius: "16px",
              borderTopRightRadius: "16px",
              padding: "5px 5px 0",
            }}
          >
            <div
              className="hop-tabs"
              style={{
                display: "flex",
                flexDirection: "row",
                alignItems: "flex-end",
                gap: "2px",
                maxWidth: "92%",
                overflowX: "auto",
                flexWrap: "nowrap",
              }}
            >
              {(hopIds || []).map((_, index) => {
                const isActive = activeHop === index;
                return (
                  <div
                    key={index}
                    className={`hop-tab ${isActive ? "active" : ""}`}
                    onClick={() => handleHopClick(index)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: "5px 20px",
                      fontSize: "14px",
                      fontWeight: 600,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                      borderTopLeftRadius: "10px",
                      borderTopRightRadius: "10px",
                      position: "relative",
                      top: "0px",
                      color: isActive ? "#7c3aed" : "#64748b",
                      backgroundColor: isActive ? "#ffffff" : "#e2e8f0",
                      boxShadow: isActive
                        ? "0 -3px 8px rgba(0,0,0,0.08)"
                        : "none",
                      zIndex: isActive ? 2 : 1,
                      transition: "all 0.15s ease",
                      flexShrink: 0,
                    }}
                  >
                    Iteration {index + 1}
                  </div>
                );
              })}
            </div>

            <div style={{ flexShrink: 0, paddingBottom: "10px" }}>
              <CloseIcon className="close-icon" onClick={onClose} />
            </div>
          </div>
        )}

        <div className="insight-header">
          <div>
            <div className="popup-title">Answer Insights</div>
            <div className="subtitle">
              Understand how this answer was generated
            </div>
          </div>
          {hopIds.length <= 1 && (
            <CloseIcon className="close-icon" onClick={onClose} />
          )}
        </div>

        {isHopLoading ? (
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              minHeight: "300px",
            }}
          >
            <CircularProgress size={32} />
          </div>
        ) : noKbResults ? (
          <div
            style={{
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              minHeight: "300px",
              textAlign: "center",
              padding: "32px",
            }}
          >
            <div>
              <InfoOutlinedIcon
                sx={{
                  fontSize: 50,
                  color: "#64748b",
                  mb: 1,
                }}
              />

              <div
                style={{
                  fontSize: "18px",
                  fontWeight: 600,
                  color: "#334155",
                  marginBottom: "8px",
                }}
              >
                No KB Results Retrieved
              </div>

              <div
                style={{
                  fontSize: "14px",
                  color: "#64748b",
                }}
              >
                Generating response from general AI knowledge.
              </div>
            </div>
          </div>
        ) : (
          <>
            <div className="insight-cards">
              <div className="card">
                <div className="card-header">
                  <ShieldOutlinedIcon className={`card-icon ${finalColor}`} />
                  <span className="card-title">
                    Final Answer Confidence
                    <InfoOutlinedIcon className="info-icon" />
                  </span>
                </div>

                <div className={`card-value ${finalColor}`}>
                  {getConfidenceLabel(finalConfidence)}
                </div>

                <div className="progress-dots">
                  {[1, 2, 3, 4].map((i) => (
                    <span
                      key={i}
                      className={`dot ${finalConfidence * 4 >= i ? "active" : ""}`}
                    />
                  ))}
                </div>

                <div className="card-sub">Derived from multiple signals</div>
              </div>

              <div className="card">
                <div className="card-header">
                  <DescriptionOutlinedIcon
                    className={`card-icon ${chunkColor}`}
                  />
                  <span className="card-title">
                    Chunk Confidence
                    <InfoOutlinedIcon className="info-icon" />
                  </span>
                </div>

                <div className={`card-value ${chunkColor}`}>
                  {chunkConfidence.toFixed(2)}
                </div>

                <div className={`progress-bar ${chunkColor}`}>
                  <div style={{ width: `${Math.min(chunkConfidence, 1) * 100}%` }} />
                </div>

                <div className="card-sub">Average of semantic similarity</div>
              </div>

              <div className="card">
                <div className="card-header">
                  <ShareOutlinedIcon className={`card-icon ${pathColor}`} />
                  <span className="card-title">
                    Path Confidence
                    <InfoOutlinedIcon className="info-icon" />
                  </span>
                </div>

                <div className={`card-value ${pathColor}`}>
                  {pathConfidence.toFixed(2)}
                </div>

                <div className={`progress-bar ${pathColor}`}>
                  <div style={{ width: `${Math.min(pathConfidence, 1) * 100}%` }} />
                </div>

                <div className="card-sub">
                  Average of top relationship paths
                </div>
              </div>
            </div>

            <div className="insight-body">
              <div className="panel">
                <div className="panel-title">Top Semantic Chunks</div>

                <div className="panel-content">
                  {chunks.map((c, i) => {
                    const color = getColorClass(c.score);
                    const showInfo = chunkHasDetails(c);

                    return (
                      <div className="list-item" key={i}>
                        <div className={`rank ${color}`}>{i + 1}</div>

                        <div className="content">
                          <OverflowTooltip
                            className="text ellipsis"
                            title={c.text}
                          >
                            {c.text}
                          </OverflowTooltip>

                          <div className="source">{c.source_file}</div>

                          <div className={`bar ${color}`}>
                            <div
                              style={{
                                width: `${Math.min(c.score || 0, 1) * 100}%`,
                              }}
                            />
                          </div>
                        </div>

                        <div className={`score ${color}`}>
                          {(c.score || 0).toFixed(2)}
                        </div>

                        {showInfo && (
                          <Tooltip title="View chunk details" arrow>
                            <button
                              type="button"
                              className="insight-info-btn"
                              onClick={(e) =>
                                openDetails(e, { type: "chunk", data: c })
                              }
                            >
                              <InfoOutlinedIcon fontSize="inherit" />
                            </button>
                          </Tooltip>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="panel">
                <div className="panel-title">Top Relationship Graphs</div>

                <div className="panel-content">
                  {paths.map((p, i) => {
                    const color = getColorClass(p.score);
                    const isMultiHop = (p.hop_count || 1) > 1;
                    const isExpanded = !!expandedPaths[i];
                    const pathLabel = `${formatEntityLabel(p.from_entity)} → ${formatEntityLabel(p.to_entity)}`;
                    const showInfo = pathHasDetails(p);

                    return (
                      <div className="list-item" key={i}>
                        <div className={`rank ${color}`}>{i + 1}</div>

                        <div className="content">
                          <OverflowTooltip
                            className="text ellipsis"
                            title={pathLabel}
                          >
                            <EntityWithType entity={p.from_entity} />
                            {" → "}
                            <EntityWithType entity={p.to_entity} />
                          </OverflowTooltip>

                          <div className="source">({p.relationship_type})</div>

                          <div className={`bar ${color}`}>
                            <div
                              style={{
                                width: `${Math.min(p.score || 0, 1) * 100}%`,
                              }}
                            />
                          </div>

                          {isMultiHop && isExpanded && (
                            <div className="insight-hop-preview">
                              {(p.hops || []).map((hop, hopIdx) => {
                                const parts = getHopParts(hop);

                                return (
                                  <div
                                    key={hopIdx}
                                    className="insight-hop-preview__row"
                                  >
                                    <div className={`rank ${color}`}>
                                      {hopIdx + 1}
                                    </div>
                                    <OverflowTooltip
                                      className="text ellipsis"
                                      title={`${parts.from.name} → ${parts.to.name} (${parts.relationshipType})`}
                                    >
                                      {parts.from.name}
                                      {" → "}
                                      {parts.to.name}{" "}
                                      <span className="source">
                                        ({parts.relationshipType})
                                      </span>
                                    </OverflowTooltip>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className={`score ${color}`}>
                          {(p.score || 0).toFixed(2)}
                        </div>

                        {showInfo && (
                          <Tooltip title="View relationship details" arrow>
                            <button
                              type="button"
                              className="insight-info-btn"
                              onClick={(e) =>
                                openDetails(e, { type: "path", data: p })
                              }
                            >
                              <InfoOutlinedIcon fontSize="inherit" />
                            </button>
                          </Tooltip>
                        )}

                        {isMultiHop && (
                          <div
                            onClick={() => togglePathExpand(i)}
                            className="insight-hop-toggle"
                          >
                            <span>{p.hop_count}</span>
                            <ExpandMoreIcon
                              style={{
                                fontSize: "18px",
                                color: "#64748b",
                                transition: "transform 0.15s ease",
                                transform: isExpanded
                                  ? "rotate(180deg)"
                                  : "rotate(0deg)",
                              }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        )}

        <Popover
          open={Boolean(detailAnchor)}
          anchorEl={detailAnchor}
          onClose={closeDetails}
          anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          slotProps={{
            paper: {
              className: "insight-detail-popover",
            },
          }}
        >
          {detailPayload?.type === "path" ? (
            <PathDetailsPanel path={detailPayload.data} />
          ) : detailPayload?.type === "chunk" ? (
            <ChunkDetailsPanel chunk={detailPayload.data} />
          ) : null}
        </Popover>
      </Box>
    </Modal>
  );
}
