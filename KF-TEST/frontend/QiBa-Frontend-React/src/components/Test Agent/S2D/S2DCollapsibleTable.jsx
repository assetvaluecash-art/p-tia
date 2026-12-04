import * as React from "react";
import {
  Box,
  Collapse,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
  Paper,
  TablePagination,
  InputBase,
} from "@mui/material";
import { KeyboardArrowDown, KeyboardArrowUp } from "@mui/icons-material";
import { useMemo } from "react";
import { useSelector } from "react-redux";
import getUserDataFromLocalStorage from "../../LocalStorage/localStorageService";
import { CircularProgress } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";

const formatDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  const day = String(date.getDate()).padStart(2, "0");
  const month = date.toLocaleString("en-GB", { month: "short" });
  const year = date.getFullYear();
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${day}-${month}-${year} ${hours}:${minutes}`;
};

const getTypeChipColor = (type) => {
  switch (type) {
    case "Epic":
      return { bg: "#dbeafe", color: "#1e40af" };
    case "Feature":
      return { bg: "#fef3c7", color: "#d97706" };
    case "Story":
      return { bg: "#d1fae5", color: "#059669" };
    default:
      return { bg: "#f3f4f6", color: "#6b7280" };
  }
};

const capitalizeLabel = (value) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1) : "-";

const getChildren = (item) =>
  Array.isArray(item?.children) ? item.children.filter(Boolean) : [];

const getRowKey = (item, index) =>
  `${item?.level || "item"}-${item?.s2d_work_items_sr_no || ""}-${item?.s2d_story_sr_no || ""}-${item?.itemId || ""}-${index}`;

const formatStatus = (status, itemType = "") => {
  const normalizedType = (itemType || "").toLowerCase();
  if (normalizedType !== "story") return "-";
  if (!status) return "-";
  return status.replace(/(^|\s|_)(\w)/g, (_, separator, char) =>
    separator === "_"
      ? " " + char.toUpperCase()
      : separator + char.toUpperCase(),
  );
};

const TypeChip = ({ type }) => {
  const value = capitalizeLabel(type);
  const chipStyle = getTypeChipColor(value);

  return (
    <Box
      sx={{
        display: "inline-block",
        px: "0.0625rem",
        py: "0.0625rem",
        borderRadius: "62.4375rem",
        fontSize: "0.85rem",
        fontWeight: 600,
        backgroundColor: chipStyle.bg,
        color: chipStyle.color,
        minWidth: "4.375rem",
        border: `0.0625rem solid ${chipStyle.color}`,
      }}
    >
      {value}
    </Box>
  );
};

const ClickableId = ({ value, onClick }) => (
  <Box
    onClick={onClick}
    sx={{
      cursor: "pointer",
      color: "#1976d2",
      fontWeight: 600,
      "&:hover": { textDecoration: "underline" },
    }}
  >
    {value ? capitalizeLabel(value) : "-"}
  </Box>
);

const nestedTableSx = {
  ml: "auto",
  mr: "auto",
  width: "80%",
  borderCollapse: "collapse",
  border: "none",
  fontSize: "0.975rem",
  "& .MuiTableCell-head": {
    backgroundColor: "none",
    fontWeight: 600,
    fontSize: "0.975rem",
  },
  "& th, & td": {
    border: "0.0625rem solid #e0e0e0",
    fontSize: "0.975rem",
  },
  "& .nested-expand-row > .MuiTableCell-root": {
    border: "none !important",
    backgroundColor: "#fff !important",
  },
};

function NestedChildRow({ child, index, goToTreeView, depth = 1 }) {
  const [open, setOpen] = React.useState(false);
  const nestedChildren = getChildren(child);
  const hasChildren = nestedChildren.length > 0;
  const itemType = child?.level || "story";
  const platformName = child?.platform_name || "";

  return (
    <>
      <TableRow>
        <TableCell align="center" sx={{ width: 48 }}>
          {hasChildren ? (
            <IconButton size="small" onClick={() => setOpen(!open)}>
              {open ? <KeyboardArrowUp /> : <KeyboardArrowDown />}
            </IconButton>
          ) : null}
        </TableCell>
        <TableCell align="center">{index + 1}</TableCell>
        <TableCell align="center">
          <TypeChip type={itemType} />
        </TableCell>
        <TableCell align="center">
          <ClickableId
            value={child.itemId}
            onClick={() =>
              goToTreeView({
                s2d_work_items_sr_no: child?.s2d_work_items_sr_no || "",
                itemType,
                s2d_story_sr_no: child?.s2d_story_sr_no || "",
                platform_name: platformName,
              })
            }
          />
        </TableCell>
        <TableCell align="center">{child.createdBy || "-"}</TableCell>
        <TableCell align="center">
          {formatDate(child.sourceCreatedOn || child.createdAt)}
        </TableCell>
        <TableCell align="center">
          {formatStatus(child?.status, itemType)}
        </TableCell>
      </TableRow>

      {hasChildren ? (
        <TableRow
          className="nested-expand-row"
          sx={{
            backgroundColor: "#fff !important",
          }}
        >
          <TableCell
            colSpan={7}
            sx={{
              p: 0,
              border: "none !important",
              backgroundColor: "#fff !important",
            }}
          >
            <Collapse in={open} timeout="auto" unmountOnExit>
              <Box
                sx={{
                  my: 2,
                  mx: "auto",
                  width: "100%",
                  backgroundColor: "#fff",
                }}
              >
                <Table size="small" sx={nestedTableSx}>
                  <TableHead>
                    <TableRow>
                      <TableCell />
                      <TableCell align="center">S.No</TableCell>
                      <TableCell align="center">Item Type</TableCell>
                      <TableCell align="center">ID</TableCell>
                      <TableCell align="center">Created By</TableCell>
                      <TableCell align="center">Initiated On</TableCell>
                      <TableCell align="center">Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody
                    sx={{
                      "& .MuiTableRow-root:nth-of-type(odd)": {
                        backgroundColor: "#fafafa",
                      },
                      "& .MuiTableRow-root:nth-of-type(even)": {
                        backgroundColor: "#fafafa",
                      },
                      "& .nested-expand-row": {
                        backgroundColor: "#fff !important",
                      },
                    }}
                  >
                    {nestedChildren.map((nestedChild, nestedIndex) => (
                      <NestedChildRow
                        key={getRowKey(nestedChild, nestedIndex)}
                        child={nestedChild}
                        index={nestedIndex}
                        goToTreeView={goToTreeView}
                        depth={depth + 1}
                      />
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </Collapse>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}

function Row({ row, emailId, goToTreeView }) {
  const [open, setOpen] = React.useState(false);
  const children = getChildren(row);
  const hasChildren = children.length > 0;

  return (
    <>
      <TableRow
        sx={{
          height: 40,
          "& td": {
            py: 0.4,
          },
        }}
      >
        <TableCell>
          {hasChildren && (
            <IconButton size="small" onClick={() => setOpen(!open)}>
              {open ? <KeyboardArrowUp /> : <KeyboardArrowDown />}
            </IconButton>
          )}
        </TableCell>

        <TableCell align="center">{row.id}</TableCell>

        <TableCell align="center">
          <TypeChip type={row.level} />
        </TableCell>

        <TableCell align="center">{row.platform_name || "-"}</TableCell>

        <TableCell align="center">
          <ClickableId
            value={row.itemId}
            onClick={() =>
              goToTreeView({
                s2d_work_items_sr_no: row?.s2d_work_items_sr_no || "",
                itemType: row.level,
                s2d_story_sr_no: row?.s2d_story_sr_no || "",
                platform_name: row?.platform_name || "",
              })
            }
          />
        </TableCell>

        <TableCell align="center">{row.noOfStories}</TableCell>
        <TableCell align="center">{row.createdBy || "-"}</TableCell>
        <TableCell align="center">{formatDate(row.createdAt)}</TableCell>
        <TableCell align="center">
          {formatStatus(row?.status, row?.level)}
        </TableCell>
      </TableRow>

      <TableRow>
        <TableCell colSpan={9} sx={{ p: 0 }}>
          <Collapse in={open} timeout="auto" unmountOnExit>
            <Box sx={{ margin: 2 }}>
              <Table size="small" sx={nestedTableSx}>
                <TableHead>
                  <TableRow>
                    <TableCell />
                    <TableCell align="center">S.No</TableCell>
                    <TableCell align="center">Item Type</TableCell>
                    <TableCell align="center">ID</TableCell>
                    <TableCell align="center">Created By</TableCell>
                    <TableCell align="center">Initiated On</TableCell>
                    <TableCell align="center">Status</TableCell>
                  </TableRow>
                </TableHead>

                <TableBody
                  sx={{
                    "& .MuiTableRow-root:nth-of-type(odd)": {
                      backgroundColor: "#fafafa",
                    },
                    "& .MuiTableRow-root:nth-of-type(even)": {
                      backgroundColor: "#fafafa",
                    },
                    "& .nested-expand-row": {
                      backgroundColor: "#fff !important",
                    },
                  }}
                >
                  {children.map((child, index) => (
                    <NestedChildRow
                      key={getRowKey(child, index)}
                      child={child}
                      index={index}
                      goToTreeView={goToTreeView}
                      depth={1}
                    />
                  ))}

                  {children.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} align="center">
                        No Data
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </Box>
          </Collapse>
        </TableCell>
      </TableRow>
    </>
  );
}

export default function S2DCollapsibleTable({ goToTreeView }) {
  const rows = useSelector((state) => state.s2d.rows);
  const [searchText, setSearchText] = React.useState("");
  const filteredRows = React.useMemo(() => {
    if (!searchText) return rows || [];

    return (rows || []).filter((row) =>
      row.itemId?.toLowerCase().includes(searchText.toLowerCase()),
    );
  }, [rows, searchText]);

  const emailId = useMemo(() => {
    return getUserDataFromLocalStorage()?.emailId;
  }, []);
  const [page, setPage] = React.useState(0);
  const rowsPerPage = 7;

  const paginatedRows = filteredRows.slice(
    page * rowsPerPage,
    page * rowsPerPage + rowsPerPage,
  );
  React.useEffect(() => {
    setPage(0);
  }, [rows, searchText]);

  return (
    <Paper
      elevation={0}
      sx={{
        backgroundColor: "background.paper",
      }}
    >
      <Box
        sx={{
          px: 2,
          py: 1.5,
          borderBottom: "0.0625rem solid #f1f3f9",
          paddingBottom: "0",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Typography
          variant="h5"
          sx={{
            mb: 1,
            fontWeight: 600,
            fontSize: "1rem",
            color: "text.primary",
            lineHeight: "auto",
          }}
        >
          Recent Runs
        </Typography>

        <Paper
          component="div"
          sx={{
            display: "flex",
            alignItems: "center",
            px: 1.5,
            py: 0.5,
            boxShadow: "none",
            width: "15.625rem",
            borderRadius: "0.5rem",
          }}
        >
          <SearchIcon sx={{ color: "#9e9e9e", mr: 1, fontSize: "1.35rem" }} />
          <InputBase
            placeholder="Search..."
            onChange={(e) => setSearchText(e.target.value)}
            sx={{
              flex: 1,
              fontSize: "0.975rem",
            }}
          />
        </Paper>
      </Box>

      <TableContainer
        component={Paper}
        sx={{
          maxHeight: "85vh",
          boxShadow: "none",
          border: "none",
          "&::-webkit-scrollbar": {
            display: "none",
          },
          scrollbarWidth: "none",
          msOverflowStyle: "none",
        }}
      >
        <Table
          sx={{
            fontSize: "0.975rem",
            "& .MuiTableCell-head": {
              backgroundColor: "#f5f7fb",
              fontWeight: 600,
              fontSize: "0.975rem",
              py: 0.6,
            },
            "& .MuiTableCell-body": {
              fontSize: "0.975rem",
            },
          }}
          stickyHeader
        >
          <TableHead>
            <TableRow>
              <TableCell />
              <TableCell align="center">S.No</TableCell>
              <TableCell align="center">Item Type</TableCell>
              <TableCell align="center">Source</TableCell>
              <TableCell align="center">ID</TableCell>
              <TableCell align="center">Total Stories</TableCell>
              <TableCell align="center">Created By</TableCell>
              <TableCell align="center">Initiated On</TableCell>
              <TableCell align="center">Status</TableCell>
            </TableRow>
          </TableHead>

          <TableBody
            sx={{
              "& .MuiTableRow-root:nth-of-type(odd)": {
                backgroundColor: "#fafafa",
                py: 0.6,
              },
              "& .MuiTableRow-root:nth-of-type(even)": {
                backgroundColor: "#ffffff",
                py: 0.6,
              },
            }}
          >
            {!rows ? (
              <TableRow>
                <TableCell colSpan={9} align="center">
                  <CircularProgress
                    size="1.5rem"
                    sx={{ width: "1.5rem", height: "1.5rem" }}
                  />
                </TableCell>
              </TableRow>
            ) : paginatedRows.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} align="center">
                  No Data Found
                </TableCell>
              </TableRow>
            ) : (
              paginatedRows.map((row) => (
                <Row
                  key={getRowKey(row, row.id)}
                  row={row}
                  emailId={emailId}
                  goToTreeView={goToTreeView}
                />
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>
      <TablePagination
        component={Paper}
        count={filteredRows?.length || 0}
        page={page}
        rowsPerPage={rowsPerPage}
        onPageChange={(e, newPage) => setPage(newPage)}
        rowsPerPageOptions={[7]}
        sx={{
          height: "3rem",
          minHeight: "3rem",
          fontSize: "0.975rem",
          "& .MuiToolbar-root": {
            minHeight: "3rem !important",
            height: "3rem",
          },
          "& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows":
            {
              fontSize: "0.975rem",
            },
        }}
      />
    </Paper>
  );
}
