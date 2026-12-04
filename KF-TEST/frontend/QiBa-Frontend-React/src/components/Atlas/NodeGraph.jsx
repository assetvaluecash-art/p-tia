// src/NodeGraph.jsx
import React, { useMemo } from "react";
import ReactFlow, {
  Controls,
  MarkerType,
} from "reactflow";
import "reactflow/dist/style.css";
import dagre from "dagre";
import { CircularProgress, Box, Tooltip } from "@mui/material";

const palette = {
  SubFunction: { bg: "#8b5cf6", border: "#6d28d9" },
  Function: { bg: "#22c55e", border: "#15803d" },
  Rule: { bg: "#f59e0b", border: "#b45309" },
  FormCapture: { bg: "#3b82f6", border: "#1d4ed8" },
  DomainRoot: { bg: "#ef4444", border: "#b91c1c" },
  default: { bg: "#9ca3af", border: "#6b7280" },
};

function nodeStyle(type = "default") {
  const c = palette[type] || palette.default;

  return {
    height: "60px",
    width: "60px",
    color: "#fff",
    borderRadius: "50%",
    border: `2px solid ${c.border}`,
    background: c.bg,
    fontSize: "0.725rem",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    textAlign: "center",
    padding: "4px",
    boxShadow: "0 2px 6px rgba(0,0,0,0.2)",
  };
}

const NODE_WIDTH = 140;
const NODE_HEIGHT = 50;

function layoutWithDagre(nodes, edges, direction = "TB") {
  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: direction,
    ranksep: 100,
    nodesep: 80,
  });
  g.setDefaultEdgeLabel(() => ({}));

  nodes.forEach((n) => {
    g.setNode(n.id, { width: NODE_WIDTH, height: NODE_HEIGHT });
  });

  edges.forEach((e) => {
    g.setEdge(e.source, e.target);
  });

  dagre.layout(g);

  return nodes.map((n) => {
    const { x, y } = g.node(n.id);
    return {
      ...n,
      position: {
        x: x - NODE_WIDTH / 2,
        y: y - NODE_HEIGHT / 2,
      },
    };
  });
}

export default function NodeGraph({
  graphData,
  loading,
  direction = "TB",
}) {
  const rfNodesBase = useMemo(() => {
    if (!graphData?.nodes) return [];

    return graphData.nodes.map((node) => {
      const fullName =
        node.name_display || node.name || node.kg_node_type;

      const shortLabel =
        fullName.length > 20
          ? fullName.slice(0, 20) + "..."
          : fullName;

      return {
        id: String(node.id),
        data: {
          label: (
            <Tooltip
              arrow
              placement="top"
              title={
                <div>
                  <div><b>{fullName}</b></div>
                  <div style={{ fontSize: "0.85rem" }}>
                    Type: {node.kg_node_type}
                  </div>
                </div>
              }
            >
              <div>{shortLabel}</div>
            </Tooltip>
          ),
        },
        style: nodeStyle(node.kg_node_type),
        position: { x: 0, y: 0 },
      };
    });
  }, [graphData]);

  const rfEdges = useMemo(() => {
    if (!graphData?.relationships) return [];

    return graphData.relationships.map((rel, i) => ({
      id: `e-${rel.start}-${rel.end}-${i}`,
      source: String(rel.start),
      target: String(rel.end),
      label: rel.type,
      type: "straight",
      // animated: true,
      // style: {
      //   stroke: "#6b7280",
      //   strokeWidth: 1.6,
      //   strokeDasharray: "6 4",
      // },
      style: { stroke: "#9aa0a6", strokeWidth: 1.4 },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: "#9aa0a6",
      },
      labelBgPadding: [6, 3],
      labelBgStyle: {
        fill: "#fff",
        stroke: "#e5e7eb",
      },
    }));
  }, [graphData]);

  const rfNodes = useMemo(() => {
    return layoutWithDagre(rfNodesBase, rfEdges, direction);
  }, [rfNodesBase, rfEdges, direction]);

  return (
    <div
      className="graph-wrapper"
      style={{
        // position: "absolute",

        width: "100%",
        height: "100%",
      }}
    >
      {loading ? (
        <Box
          sx={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            height: "100%",
          }}
        >
          <CircularProgress />
        </Box>
      ) : !graphData?.nodes?.length ? (
        <div
          style={{
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            height: "100%",
            color: "#999",
          }}
        >
          Click a sub-function to view graph
        </div>
      ) : (
        <ReactFlow
          nodes={rfNodes}
          edges={rfEdges}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          panOnScroll
          zoomOnScroll
          zoomOnPinch
          selectionOnDrag
          proOptions={{ hideAttribution: true }}
        >
          <Controls position="bottom-right" />
        </ReactFlow>
      )}
    </div>
  );
}