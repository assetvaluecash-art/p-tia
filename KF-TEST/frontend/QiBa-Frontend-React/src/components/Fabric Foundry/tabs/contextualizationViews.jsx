import React, { useEffect, useMemo, useState } from "react";
import { Tooltip } from "@mui/material";
import { getTriState, savedDecisionLabel, triStateLabel } from "../fabricFoundryService";

const REVIEW_PAGE_SIZE = 20;

function kindLabel(kind) {
  if (kind === "product_line") return "Product line";
  if (kind === "function") return "Function";
  if (kind === "sub_function") return "Sub-function";
  return "Item";
}

function findCapability(productLines, itemId) {
  for (const pl of productLines || []) {
    if (pl.id === itemId) return { item: pl, kind: "product_line" };
    for (const fn of pl.functions || []) {
      if (fn.id === itemId) return { item: fn, kind: "function" };
      for (const sf of fn.sub_functions || []) {
        if (sf.id === itemId) return { item: sf, kind: "sub_function" };
      }
    }
  }
  return null;
}

function getChildren(item, kind) {
  if (kind === "product_line") return item.functions || [];
  if (kind === "function") return item.sub_functions || [];
  return [];
}

function childKindOf(kind) {
  if (kind === "product_line") return "function";
  if (kind === "function") return "sub_function";
  return null;
}

/** Edit mode — master–detail hierarchy (mockup 2) */
export function ContextualizationMasterDetail({
  draftTree,
  expandedIds,
  selectedItemId,
  onSelect,
  onToggle,
  onState,
  onAlias,
  onDescription,
  onAdd,
  canAddProductLine,
  canAddFunction,
  canAddSubFunction,
  addingUnder,
  addName,
  setAddName,
  addDescription,
  setAddDescription,
  onConfirmAdd,
  onCancelAdd,
  StateTextChips,
  AddCapabilityInline,
}) {
  const selected = findCapability(draftTree.product_lines, selectedItemId);
  const selectedItem = selected?.item;
  const selectedKind = selected?.kind;
  const state = selectedItem ? getTriState(selectedItem) : "skip";
  const isAddingPl = addingUnder?.kind === "product_line";

  return (
    <div className="ff-md-split ff-ctx-md-split">
      <div className="ff-md-master">
        <div className="ff-md-master-head ff-md-master-head-row">
          <span>Hierarchy</span>
          {canAddProductLine ? (
            <Tooltip title="Add product line" arrow>
              <button
                type="button"
                className="ff-cap-add"
                aria-label="Add product line"
                onClick={() => onAdd("product_line")}
              >
                +
              </button>
            </Tooltip>
          ) : null}
        </div>
        {isAddingPl ? (
          <div className="ff-md-add-slot">
            <AddCapabilityInline
              nameLabel="Name"
              name={addName}
              onName={setAddName}
              description={addDescription}
              onDescription={setAddDescription}
              onConfirm={onConfirmAdd}
              onCancel={onCancelAdd}
            />
          </div>
        ) : null}
        <div className="ff-md-tree" role="tree">
          {(draftTree.product_lines || []).map((pl, idx, arr) => (
            <MasterTreeNode
              key={pl.id}
              item={pl}
              kind="product_line"
              depth={0}
              isLast={idx === arr.length - 1}
              expandedIds={expandedIds}
              selectedItemId={selectedItemId}
              onSelect={onSelect}
              onToggle={onToggle}
              onAdd={onAdd}
              canAddFunction={canAddFunction}
              canAddSubFunction={canAddSubFunction}
              addingUnder={addingUnder}
              addName={addName}
              setAddName={setAddName}
              addDescription={addDescription}
              setAddDescription={setAddDescription}
              onConfirmAdd={onConfirmAdd}
              onCancelAdd={onCancelAdd}
              AddCapabilityInline={AddCapabilityInline}
            />
          ))}
        </div>
      </div>

      <div className="ff-md-detail">
        {!selectedItem ? (
          <div className="ff-md-empty">
            Select a product line, function, or sub-function to edit its
            decision.
          </div>
        ) : (
          <div className={`ff-md-detail-inner state-${state}`}>
            <div className="ff-md-detail-top">
              <div>
                <div className="ff-md-kind">{kindLabel(selectedKind)}</div>
                <h3 className="ff-md-detail-title">{selectedItem.name}</h3>
                {selectedItem.locked && selectedItem.description ? (
                  <p className="ff-md-detail-desc">{selectedItem.description}</p>
                ) : null}
              </div>
            </div>

            <div className="ff-md-detail-meta">
              <StateTextChips
                state={state}
                locked={!!selectedItem.locked}
                itemName={selectedItem.name}
                onSelect={(next) => onState(selectedItem.id, next)}
              />
            </div>

            {!selectedItem.locked ? (
              <div className="ff-md-fields">
                <label className="ff-field">
                  <span>Alias</span>
                  <input
                    className="ff-input"
                    value={selectedItem.alias || ""}
                    onChange={(e) => onAlias(selectedItem.id, e.target.value)}
                    placeholder="Alias (optional)"
                  />
                </label>
                <label className="ff-field">
                  <span>Additional description</span>
                  <input
                    className="ff-input"
                    value={selectedItem.description || ""}
                    onChange={(e) =>
                      onDescription(selectedItem.id, e.target.value)
                    }
                    placeholder="Optional"
                  />
                </label>
              </div>
            ) : selectedItem.alias ? (
              <p className="ff-md-detail-meta">Alias: {selectedItem.alias}</p>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

function MasterTreeNode({
  item,
  kind,
  depth,
  isLast,
  expandedIds,
  selectedItemId,
  onSelect,
  onToggle,
  onAdd,
  canAddFunction,
  canAddSubFunction,
  addingUnder,
  addName,
  setAddName,
  addDescription,
  setAddDescription,
  onConfirmAdd,
  onCancelAdd,
  AddCapabilityInline,
}) {
  const children = getChildren(item, kind);
  const childKind = childKindOf(kind);
  const hasChildren = children.length > 0;
  const open = expandedIds.has(item.id);
  const state = getTriState(item);
  const selected = selectedItemId === item.id;
  // Locked only freezes applicability/alias — still allow adding functions under a PL
  const showAddFn = kind === "product_line" && canAddFunction;
  const showAddSf = kind === "function" && canAddSubFunction;
  const isAddingFn =
    addingUnder?.kind === "function" &&
    kind === "product_line" &&
    addingUnder.parentId === item.id;
  const isAddingSf =
    addingUnder?.kind === "sub_function" &&
    kind === "function" &&
    addingUnder.parentId === item.id;

  return (
    <div
      className={`ff-md-node ${isLast ? "is-last" : ""} depth-${depth}`}
      role="treeitem"
      aria-expanded={hasChildren ? open : undefined}
    >
      <div className={`ff-md-row ${selected ? "is-selected" : ""}`}>
        {depth > 0 ? <span className="ff-md-tree-guides" aria-hidden /> : null}
        {hasChildren ? (
          <button
            type="button"
            className={`ff-md-chevron ${open ? "is-open" : ""}`}
            aria-label={open ? `Collapse ${item.name}` : `Expand ${item.name}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggle(item.id);
            }}
          >
            ▸
          </button>
        ) : (
          <span className="ff-md-leaf-dot" aria-hidden />
        )}
        <button
          type="button"
          className="ff-md-row-main"
          onClick={() => onSelect(item.id)}
        >
          <span className={`ff-md-dot is-${state}`} aria-hidden />
          <span className="ff-md-row-text">
            <span className="ff-md-row-name">
              {item.name}{" "}
              <span className="ff-md-row-kind">({kindLabel(kind)})</span>
            </span>
            {item.alias ? (
              <span className="ff-md-row-alias">{item.alias}</span>
            ) : null}
          </span>
        </button>
        {showAddFn ? (
          <Tooltip title="Add function under this product line" arrow>
            <button
              type="button"
              className="ff-cap-add ff-cap-add-sm"
              aria-label={`Add function under ${item.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(item.id);
                onAdd("function", item.id);
              }}
            >
              +
            </button>
          </Tooltip>
        ) : null}
        {showAddSf ? (
          <Tooltip title="Add sub-function under this function" arrow>
            <button
              type="button"
              className="ff-cap-add ff-cap-add-sm"
              aria-label={`Add sub-function under ${item.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onSelect(item.id);
                onAdd("sub_function", item.id);
              }}
            >
              +
            </button>
          </Tooltip>
        ) : null}
      </div>

      {isAddingFn || isAddingSf ? (
        <div className="ff-md-add-slot nested">
          <AddCapabilityInline
            nameLabel="Name"
            name={addName}
            onName={setAddName}
            description={addDescription}
            onDescription={setAddDescription}
            onConfirm={onConfirmAdd}
            onCancel={onCancelAdd}
          />
        </div>
      ) : null}

      {open && hasChildren ? (
        <div className="ff-md-children" role="group">
          {children.map((child, idx) => (
            <MasterTreeNode
              key={child.id}
              item={child}
              kind={childKind}
              depth={depth + 1}
              isLast={idx === children.length - 1}
              expandedIds={expandedIds}
              selectedItemId={selectedItemId}
              onSelect={onSelect}
              onToggle={onToggle}
              onAdd={onAdd}
              canAddFunction={canAddFunction}
              canAddSubFunction={canAddSubFunction}
              addingUnder={addingUnder}
              addName={addName}
              setAddName={setAddName}
              addDescription={addDescription}
              setAddDescription={setAddDescription}
              onConfirmAdd={onConfirmAdd}
              onCancelAdd={onCancelAdd}
              AddCapabilityInline={AddCapabilityInline}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function collectVisibleHierarchyRows(productLines, expandedIds) {
  const rows = [];

  const walk = (
    item,
    kind,
    depth,
    isLast,
    ancestorLast,
    groupState,
    groupId,
    ancestors
  ) => {
    const children = getChildren(item, kind);
    const open = expandedIds.has(item.id);
    rows.push({
      item,
      kind,
      depth,
      isLast,
      ancestorLast,
      groupState,
      groupId,
      ancestors,
      hasChildren: children.length > 0,
      open,
    });
    if (open && children.length) {
      const ck = childKindOf(kind);
      const nextAncestors = [
        ...ancestors,
        { id: item.id, name: item.name, kind, alias: item.alias || null },
      ];
      children.forEach((child, idx) => {
        walk(
          child,
          ck,
          depth + 1,
          idx === children.length - 1,
          [...ancestorLast, isLast],
          groupState,
          groupId,
          nextAncestors
        );
      });
    }
  };

  (productLines || []).forEach((pl, idx) => {
    walk(
      pl,
      "product_line",
      0,
      idx === productLines.length - 1,
      [],
      getTriState(pl),
      pl.id,
      []
    );
  });
  return rows;
}

/**
 * Prefer keeping each product-line group on one page.
 * Oversized groups may split; callers show a continuation header on later pages.
 */
function paginateHierarchyByGroup(rows, pageSize) {
  const groups = [];
  for (const row of rows) {
    const last = groups[groups.length - 1];
    if (last && last.groupId === row.groupId) last.rows.push(row);
    else groups.push({ groupId: row.groupId, rows: [row] });
  }

  const pages = [];
  let current = [];

  const flush = () => {
    if (current.length) {
      pages.push(current);
      current = [];
    }
  };

  for (const group of groups) {
    if (group.rows.length > pageSize) {
      flush();
      for (let i = 0; i < group.rows.length; i += pageSize) {
        pages.push(group.rows.slice(i, i + pageSize));
      }
      continue;
    }
    if (current.length + group.rows.length > pageSize) flush();
    current.push(...group.rows);
  }
  flush();
  return pages.length ? pages : [[]];
}

function HierarchyContinuationRow({ row }) {
  if (!row?.ancestors?.length) return null;
  return (
    <tr className={`ff-hrow ff-hrow-continue group-${row.groupState}`}>
      <td colSpan={4}>
        <div className="ff-hcontinue">
          <span className="ff-hcontinue-label">Continued from previous page</span>
          <div className="ff-hcontinue-path">
            {row.ancestors.map((anc, idx) => (
              <React.Fragment key={anc.id}>
                {idx > 0 ? (
                  <span className="ff-hcontinue-sep" aria-hidden>
                    ›
                  </span>
                ) : null}
                <span className="ff-hcontinue-crumb is-readonly">
                  <span className={`ff-cap-kind kind-${anc.kind}`}>
                    {kindLabel(anc.kind)}
                  </span>
                  <Tooltip title={anc.name || ""} arrow placement="top" enterDelay={400}>
                    <strong>{anc.name}</strong>
                  </Tooltip>
                  {anc.alias ? (
                    <em className="ff-hcontinue-alias">{anc.alias}</em>
                  ) : null}
                </span>
              </React.Fragment>
            ))}
          </div>
        </div>
      </td>
    </tr>
  );
}

/** Review grid — locked decisions stay read-only; Decide Later can be changed here. */
export function ContextualizationReviewTable({
  draftTree,
  expandedIds,
  onToggle,
  onState,
  StateTextChips,
}) {
  const productLines = draftTree?.product_lines || [];
  const [page, setPage] = useState(0);

  const visibleRows = useMemo(
    () => collectVisibleHierarchyRows(productLines, expandedIds),
    [productLines, expandedIds]
  );

  const pages = useMemo(
    () => paginateHierarchyByGroup(visibleRows, REVIEW_PAGE_SIZE),
    [visibleRows]
  );

  const totalPages = Math.max(1, pages.length);

  useEffect(() => {
    setPage((p) => Math.min(p, totalPages - 1));
  }, [totalPages, visibleRows.length]);

  const pageRows = pages[page] || [];
  const firstRow = pageRows[0];
  const needsContinuation =
    firstRow && firstRow.kind !== "product_line" && firstRow.ancestors?.length;
  const endsMidGroup =
    pageRows.length > 0 &&
    page < totalPages - 1 &&
    pages[page + 1]?.[0]?.groupId === pageRows[pageRows.length - 1]?.groupId;

  const rowsBeforePage = pages
    .slice(0, page)
    .reduce((sum, p) => sum + p.length, 0);
  const rangeStart = pageRows.length ? rowsBeforePage + 1 : 0;
  const rangeEnd = rowsBeforePage + pageRows.length;

  if (!productLines.length) {
    return <p className="ff-muted-note">No capabilities in this domain.</p>;
  }

  return (
    <div className="ff-hierarchy-grid">
      <div className="ff-hierarchy-grid-head">
        <span className="ff-hierarchy-grid-label">Review · Hierarchy</span>
        <span className="ff-muted-note" style={{ margin: 0 }}>
          Showing {rangeStart}–{rangeEnd} of {visibleRows.length} rows
          {" · "}
          up to {REVIEW_PAGE_SIZE} per page (product lines kept together)
        </span>
      </div>
      <div className="ff-hierarchy-table-wrap">
        <table className="ff-hierarchy-table" role="treegrid">
          <thead>
            <tr>
              <th scope="col">Capability</th>
              <th scope="col">Description</th>
              <th scope="col">Alias</th>
              <th scope="col">State</th>
            </tr>
          </thead>
          <tbody>
            {needsContinuation ? (
              <HierarchyContinuationRow row={firstRow} />
            ) : null}
            {pageRows.map((row) => {
              const state = getTriState(row.item);

              return (
                <React.Fragment key={row.item.id}>
                  <tr
                    className={`ff-hrow kind-${row.kind} state-${state} group-${row.groupState} depth-${row.depth} ${
                      row.item.locked ? "is-locked" : ""
                    } ${row.isLast ? "is-last" : ""}`}
                    role="row"
                    aria-level={row.depth + 1}
                    aria-expanded={
                      row.hasChildren ? row.open : undefined
                    }
                  >
                    <td className="ff-hcell-cap">
                      <div className="ff-hcap">
                        <div className="ff-hindent" aria-hidden>
                          {Array.from({ length: row.depth }).map((_, level) => (
                            <span
                              key={level}
                              className={`ff-hrail ${
                                row.ancestorLast[level] ? "is-blank" : ""
                              }`}
                            />
                          ))}
                          {row.depth > 0 ? (
                            <span
                              className={`ff-helbow ${
                                row.isLast ? "is-last" : ""
                              }`}
                            />
                          ) : null}
                        </div>
                        {row.hasChildren ? (
                          <button
                            type="button"
                            className={`ff-md-chevron ${
                              row.open ? "is-open" : ""
                            }`}
                            aria-label={
                              row.open
                                ? `Collapse ${row.item.name}`
                                : `Expand ${row.item.name}`
                            }
                            onClick={() => onToggle(row.item.id)}
                          >
                            ▸
                          </button>
                        ) : (
                          <span className="ff-md-leaf-dot" aria-hidden />
                        )}
                        <span className={`ff-cap-kind kind-${row.kind}`}>
                          {kindLabel(row.kind)}
                        </span>
                        <Tooltip
                          title={row.item.name || ""}
                          arrow
                          placement="top"
                          enterDelay={400}
                        >
                          <span className="ff-hcap-name is-readonly">
                            {row.item.name}
                          </span>
                        </Tooltip>
                      </div>
                    </td>
                    <td className="ff-hcell-desc">
                      <span title={row.item.description || ""}>
                        {row.item.description || "—"}
                      </span>
                    </td>
                    <td className="ff-hcell-alias">
                      <div className="ff-halias-row">
                        <span className="ff-halias-text">
                          {row.item.alias || "—"}
                        </span>
                      </div>
                    </td>
                    <td className="ff-hcell-state">
                      {row.item.locked || !StateTextChips ? (
                        <span
                          className={`ff-state-toggle-locked is-${state}`}
                          title={
                            state === "inconsistent"
                              ? "Unexpected state. Refresh the domain or report an API error."
                              : row.item.locked
                                ? savedDecisionLabel(state)
                                : triStateLabel(state)
                          }
                        >
                          {state === "inconsistent"
                            ? "Inconsistent"
                            : row.item.locked
                              ? savedDecisionLabel(state)
                              : triStateLabel(state)}
                        </span>
                      ) : (
                        <StateTextChips
                          state={state}
                          locked={false}
                          itemName={row.item.name}
                          onSelect={(next) => onState?.(row.item.id, next)}
                        />
                      )}
                    </td>
                  </tr>
                </React.Fragment>
              );
            })}
            {endsMidGroup ? (
              <tr
                className={`ff-hrow ff-hrow-more group-${
                  pageRows[pageRows.length - 1].groupState
                }`}
              >
                <td colSpan={4}>
                  <div className="ff-hmore">
                    Continues on next page under{" "}
                    <strong>
                      {pageRows[pageRows.length - 1].ancestors[0]?.name ||
                        pageRows[pageRows.length - 1].item.name}
                    </strong>
                  </div>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {totalPages > 1 ? (
        <div className="ff-hierarchy-pager">
          <button
            type="button"
            className="ff-btn ff-btn-ghost"
            disabled={page <= 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
          >
            Previous
          </button>
          <span className="ff-hierarchy-pager-meta">
            Page {page + 1} of {totalPages}
          </span>
          <button
            type="button"
            className="ff-btn ff-btn-ghost"
            disabled={page >= totalPages - 1}
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}
