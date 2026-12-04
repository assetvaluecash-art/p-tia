import React, { useState, useEffect, useMemo } from "react";
import {
  Box,
  Typography,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Button,
  Tabs,
  Tab,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  TableContainer,
  TablePagination,
  CircularProgress,
  useMediaQuery,
} from "@mui/material";
import CloseOutlinedIcon from "@mui/icons-material/CloseOutlined";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import TableChartOutlinedIcon from "@mui/icons-material/TableChartOutlined";
import DataObjectOutlinedIcon from "@mui/icons-material/DataObjectOutlined";
import CodeOutlinedIcon from "@mui/icons-material/CodeOutlined";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import SlideshowOutlinedIcon from "@mui/icons-material/SlideshowOutlined";
import TextSnippetOutlinedIcon from "@mui/icons-material/TextSnippetOutlined";
import InsertDriveFileOutlinedIcon from "@mui/icons-material/InsertDriveFileOutlined";
import ExpandMoreOutlinedIcon from "@mui/icons-material/ExpandMoreOutlined";
import ChevronRightOutlinedIcon from "@mui/icons-material/ChevronRightOutlined";
import ContentCopyOutlinedIcon from "@mui/icons-material/ContentCopyOutlined";
import ChevronLeftOutlinedIcon from "@mui/icons-material/ChevronLeftOutlined";
import XLSX from "xlsx-js-style";
import JSZip from "jszip";
import { marked } from "marked";

const PT = {
  border: "#E5E7EB",
  border2: "#D1D5DB",
  text: "#111827",
  muted: "#6B7280",
  subtle: "#9CA3AF",
  accent: "#7C3AED",
  accentBg: "#F5F3FF",
  accentBorder: "#DDD6FE",
  green: "#059669",
  greenBg: "#ECFDF5",
  greenBorder: "#A7F3D0",
  amber: "#D97706",
  amberBg: "#FFFBEB",
  amberBorder: "#FCD34D",
  red: "#DC2626",
  redBg: "#FEF2F2",
  redBorder: "#FCA5A5",
  blue: "#2563EB",
  blueBg: "#EFF6FF",
  blueBorder: "#BFDBFE",
  orange: "#EA580C",
  orangeBg: "#FFF7ED",
  orangeBorder: "#FED7AA",
  teal: "#0D9488",
  tealBg: "#F0FDFA",
  tealBorder: "#99F6E4",
  headerBg: "#F9FAFB",
  zebra: "#FAFAFC",
  rowHover: "#F4F5F7",
  codeBg: "#FCFCFD",
};

const FONT_FAMILY = "'DM Sans', system-ui, sans-serif !important";

const KIND_META = {
  excel: {
    label: "Excel",
    Icon: TableChartOutlinedIcon,
    color: PT.green,
    bg: PT.greenBg,
    border: PT.greenBorder,
  },
  csv: {
    label: "CSV",
    Icon: InsertDriveFileOutlinedIcon,
    color: PT.amber,
    bg: PT.amberBg,
    border: PT.amberBorder,
  },
  json: {
    label: "JSON",
    Icon: DataObjectOutlinedIcon,
    color: PT.blue,
    bg: PT.blueBg,
    border: PT.blueBorder,
  },
  gherkin: {
    label: "Gherkin",
    Icon: CodeOutlinedIcon,
    color: PT.accent,
    bg: PT.accentBg,
    border: PT.accentBorder,
  },
  pdf: {
    label: "PDF",
    Icon: ArticleOutlinedIcon,
    color: PT.red,
    bg: PT.redBg,
    border: PT.redBorder,
  },
  pptx: {
    label: "PowerPoint",
    Icon: SlideshowOutlinedIcon,
    color: PT.orange,
    bg: PT.orangeBg,
    border: PT.orangeBorder,
  },
  markdown: {
    label: "Markdown",
    Icon: TextSnippetOutlinedIcon,
    color: PT.teal,
    bg: PT.tealBg,
    border: PT.tealBorder,
  },
  text: {
    label: "Text",
    Icon: InsertDriveFileOutlinedIcon,
    color: PT.blue,
    bg: PT.blueBg,
    border: PT.blueBorder,
  },
  unknown: {
    label: "File",
    Icon: InsertDriveFileOutlinedIcon,
    color: PT.muted,
    bg: PT.headerBg,
    border: PT.border,
  },
};

// Detects how to preview a file from its name (falls back to MIME type).
const getFileKind = (file) => {
  if (!file) return "unknown";
  const name = (file.name || "").toLowerCase();
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) return "excel";
  if (name.endsWith(".csv")) return "csv";
  if (name.endsWith(".json")) return "json";
  if (name.endsWith(".feature")) return "gherkin";
  if (name.endsWith(".pdf")) return "pdf";
  if (name.endsWith(".pptx")) return "pptx";
  if (name.endsWith(".md") || name.endsWith(".markdown")) return "markdown";
  if (name.endsWith(".txt") || name.endsWith(".log")) return "text";

  const mime = file.type || "";
  if (mime.includes("spreadsheet") || mime.includes("excel")) return "excel";
  if (mime.includes("json")) return "json";
  if (mime === "application/pdf") return "pdf";
  if (mime.includes("presentationml")) return "pptx";
  if (mime === "text/markdown" || mime === "text/x-markdown") return "markdown";
  if (mime.startsWith("text/")) return "text";
  return "unknown";
};

const formatBytes = (bytes) => {
  if (bytes == null) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const downloadFile = (file) => {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
//Excel sheets
const SheetTable = ({ workbook }) => {
  const sheetNames = workbook?.SheetNames || [];
  const [activeSheet, setActiveSheet] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);

  const sheet = workbook?.Sheets?.[sheetNames[activeSheet]];

  const aoa = useMemo(() => {
    if (!sheet) return [];
    return XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      defval: "",
      raw: false,
    });
  }, [sheet]);

  const headerRow = aoa[0] || [];
  const bodyRows = aoa.slice(1);
  const columns = headerRow.map((h, i) =>
    h === "" || h == null ? `Column ${i + 1}` : String(h),
  );

  useEffect(() => {
    setPage(0);
  }, [activeSheet]);

  const pagedRows = bodyRows.slice(
    page * rowsPerPage,
    page * rowsPerPage + rowsPerPage,
  );

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
      }}
    >
      {sheetNames.length > 1 && (
        <Tabs
          value={activeSheet}
          onChange={(e, v) => setActiveSheet(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            borderBottom: `1px solid ${PT.border}`,
            minHeight: 40,
            px: 1,
            flexShrink: 0,
            "& .MuiTab-root": {
              minHeight: 40,
              fontSize: "0.975rem",
              fontWeight: 600,
              textTransform: "none",
            },
          }}
        >
          {sheetNames.map((name) => (
            <Tab key={name} label={name} />
          ))}
        </Tabs>
      )}

      <Box
        sx={{
          px: 1.75,
          py: 0.75,
          borderBottom: `1px solid ${PT.border}`,
          flexShrink: 0,
        }}
      >
        <Typography
          sx={{ fontSize: "0.7875rem", color: PT.muted, fontWeight: 500 }}
        >
          {bodyRows.length.toLocaleString()} row
          {bodyRows.length !== 1 ? "s" : ""} · {columns.length} column
          {columns.length !== 1 ? "s" : ""}
        </Typography>
      </Box>

      <TableContainer sx={{ flex: 1, minHeight: 0, overflow: "auto" }}>
        <Table stickyHeader size="small">
          <TableHead>
            <TableRow>
              {columns.map((c, i) => (
                <TableCell
                  key={i}
                  sx={{
                    fontWeight: 700,
                    fontSize: "0.7875rem",
                    background: PT.headerBg,
                    whiteSpace: "nowrap",
                    color: PT.text,
                  }}
                >
                  {c}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {pagedRows.map((row, r) => (
              <TableRow
                key={r}
                hover
                sx={{ "&:nth-of-type(odd)": { background: PT.zebra } }}
              >
                {columns.map((_, c) => (
                  <TableCell
                    key={c}
                    sx={{
                      fontSize: "0.975rem",
                      verticalAlign: "top",
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                      minWidth: 240,
                    }}
                  >
                    {row[c] ?? ""}
                  </TableCell>
                ))}
              </TableRow>
            ))}
            {bodyRows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={columns.length || 1}
                  sx={{
                    textAlign: "center",
                    color: PT.muted,
                    py: 5,
                    border: "none",
                  }}
                >
                  No rows found in this sheet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <TablePagination
        component="div"
        count={bodyRows.length}
        page={page}
        onPageChange={(e, p) => setPage(p)}
        rowsPerPage={rowsPerPage}
        onRowsPerPageChange={(e) => {
          setRowsPerPage(parseInt(e.target.value, 10));
          setPage(0);
        }}
        rowsPerPageOptions={[10, 25, 50, 100]}
        sx={{ borderTop: `1px solid ${PT.border}`, flexShrink: 0 }}
      />
    </Box>
  );
};

//JSON Tree
const JsonPrimitive = ({ value }) => {
  if (value === null)
    return (
      <Box component="span" sx={{ color: PT.subtle }}>
        null
      </Box>
    );
  if (typeof value === "string")
    return (
      <Box component="span" sx={{ color: PT.green }}>
        "{value}"
      </Box>
    );
  if (typeof value === "number")
    return (
      <Box component="span" sx={{ color: PT.blue }}>
        {value}
      </Box>
    );
  if (typeof value === "boolean")
    return (
      <Box component="span" sx={{ color: PT.amber }}>
        {String(value)}
      </Box>
    );
  return <Box component="span">{String(value)}</Box>;
};

const JsonNode = ({ nodeKey, value, depth }) => {
  const isArray = Array.isArray(value);
  const isObject = value !== null && typeof value === "object";
  const [open, setOpen] = useState(depth < 1);

  if (!isObject) {
    return (
      <Box
        sx={{
          pl: depth * 2 + 1.5,
          py: 0.15,
          fontFamily: FONT_FAMILY,
          fontSize: "0.975rem",
        }}
      >
        {nodeKey != null && (
          <Box component="span" sx={{ color: PT.accent, mr: 0.5 }}>
            {nodeKey}:
          </Box>
        )}
        <JsonPrimitive value={value} />
      </Box>
    );
  }

  const entries = isArray ? value.map((v, i) => [i, v]) : Object.entries(value);
  const count = entries.length;
  const [openBracket, closeBracket] = isArray ? ["[", "]"] : ["{", "}"];

  return (
    <Box sx={{ fontFamily: FONT_FAMILY, fontSize: "0.975rem" }}>
      <Box
        onClick={() => setOpen((o) => !o)}
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 0.4,
          py: 0.15,
          pl: depth * 2 + 0.25,
          cursor: "pointer",
          borderRadius: "0.475rem",
          "&:hover": { background: PT.rowHover },
        }}
      >
        {open ? (
          <ExpandMoreOutlinedIcon
            sx={{ fontSize: "1.225rem", color: PT.subtle }}
          />
        ) : (
          <ChevronRightOutlinedIcon
            sx={{ fontSize: "1.225rem", color: PT.subtle }}
          />
        )}
        {nodeKey != null && (
          <Box component="span" sx={{ color: PT.accent }}>
            {nodeKey}:
          </Box>
        )}
        <Box component="span" sx={{ color: PT.subtle }}>
          {openBracket}
          {!open
            ? ` ${count} item${count !== 1 ? "s" : ""} ${closeBracket}`
            : ""}
        </Box>
      </Box>
      {open && (
        <>
          {entries.map(([k, v]) => (
            <JsonNode key={k} nodeKey={k} value={v} depth={depth + 1} />
          ))}
          <Box sx={{ pl: depth * 2 + 1.5, color: PT.subtle }}>
            {closeBracket}
          </Box>
        </>
      )}
    </Box>
  );
};

const JsonTreeView = ({ data }) => {
  const [mode, setMode] = useState("tree"); // "tree" | "raw"
  const [copied, setCopied] = useState(false);
  const formatted = useMemo(() => JSON.stringify(data, null, 2), [data]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formatted);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      console.log(e);
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          px: 1.5,
          py: 0.75,
          borderBottom: `1px solid ${PT.border}`,
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: "flex", gap: 0.5 }}>
          <Button
            size="small"
            onClick={() => setMode("tree")}
            sx={{
              fontSize: "0.7875rem",
              textTransform: "none",
              fontWeight: mode === "tree" ? 700 : 500,
              color: mode === "tree" ? PT.accent : PT.muted,
            }}
          >
            Tree
          </Button>
          <Button
            size="small"
            onClick={() => setMode("raw")}
            sx={{
              fontSize: "0.7875rem",
              textTransform: "none",
              fontWeight: mode === "raw" ? 700 : 500,
              color: mode === "raw" ? PT.accent : PT.muted,
            }}
          >
            Raw
          </Button>
        </Box>
        <Button
          size="small"
          onClick={handleCopy}
          startIcon={<ContentCopyOutlinedIcon sx={{ fontSize: "1.225rem" }} />}
          sx={{ fontSize: "0.7875rem", textTransform: "none", color: PT.muted }}
        >
          {copied ? "Copied!" : "Copy JSON"}
        </Button>
      </Box>
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflow: "auto",
          p: 1.5,
          background: PT.codeBg,
        }}
      >
        {mode === "tree" ? (
          <JsonNode nodeKey={null} value={data} depth={0} />
        ) : (
          <Box
            component="pre"
            sx={{
              m: 0,
              fontFamily: FONT_FAMILY,
              fontSize: "0.975rem",
              whiteSpace: "pre-wrap",
              wordBreak: "break-word",
            }}
          >
            {formatted}
          </Box>
        )}
      </Box>
    </Box>
  );
};

//Feature file
const GHERKIN_KEYWORDS = [
  "Feature:",
  "Background:",
  "Scenario Outline:",
  "Scenario:",
  "Examples:",
  "Given",
  "When",
  "Then",
  "And",
  "But",
];

const renderGherkinLine = (line) => {
  const trimmed = line.trimStart();
  const indent = line.slice(0, line.length - trimmed.length);

  if (trimmed.startsWith("#")) {
    return (
      <>
        {indent}
        <Box component="span" sx={{ color: PT.subtle, fontStyle: "italic" }}>
          {trimmed}
        </Box>
      </>
    );
  }
  if (trimmed.startsWith("@")) {
    return (
      <>
        {indent}
        <Box component="span" sx={{ color: PT.amber }}>
          {trimmed}
        </Box>
      </>
    );
  }
  const keyword = GHERKIN_KEYWORDS.find((kw) => trimmed.startsWith(kw));
  if (keyword) {
    return (
      <>
        {indent}
        <Box component="span" sx={{ color: PT.accent, fontWeight: 700 }}>
          {keyword}
        </Box>
        {trimmed.slice(keyword.length)}
      </>
    );
  }
  return line;
};

const GherkinView = ({ text }) => {
  const [copied, setCopied] = useState(false);
  const lines = useMemo(() => text.split("\n"), [text]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      console.log(e);
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "flex-end",
          px: 1.5,
          py: 0.75,
          borderBottom: `1px solid ${PT.border}`,
          flexShrink: 0,
        }}
      >
        <Button
          size="small"
          onClick={handleCopy}
          startIcon={<ContentCopyOutlinedIcon sx={{ fontSize: "1.225rem" }} />}
          sx={{ fontSize: "0.7875rem", textTransform: "none", color: PT.muted }}
        >
          {copied ? "Copied!" : "Copy"}
        </Button>
      </Box>
      <Box
        sx={{ flex: 1, minHeight: 0, overflow: "auto", background: PT.codeBg }}
      >
        {lines.map((line, i) => (
          <Box
            key={i}
            sx={{
              display: "flex",
              fontFamily: FONT_FAMILY,
              fontSize: "0.975rem",
              lineHeight: "22px",
              "&:hover": { background: PT.rowHover },
            }}
          >
            <Box
              sx={{
                width: 42,
                textAlign: "right",
                pr: 1.5,
                color: PT.subtle,
                userSelect: "none",
                flexShrink: 0,
              }}
            >
              {i + 1}
            </Box>
            <Box
              sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word", pr: 2 }}
            >
              {renderGherkinLine(line || " ")}
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
};

const NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main";
const NS_R =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const NS_REL = "http://schemas.openxmlformats.org/package/2006/relationships";

const isTitlePlaceholder = (paragraphEl) => {
  let node = paragraphEl.parentNode;
  while (node && node.nodeType === 1) {
    if (node.localName === "sp" && node.namespaceURI === NS_P) {
      const ph = node.getElementsByTagNameNS(NS_P, "ph")[0];
      const type = ph?.getAttribute("type");
      return type === "title" || type === "ctrTitle";
    }
    node = node.parentNode;
  }
  return false;
};

const extractSlideContent = (slideDoc) => {
  const paragraphs = Array.from(slideDoc.getElementsByTagNameNS(NS_A, "p"));
  let title = "";
  const bullets = [];

  paragraphs.forEach((p) => {
    const text = Array.from(p.getElementsByTagNameNS(NS_A, "t"))
      .map((t) => t.textContent)
      .join("")
      .trim();
    if (!text) return;

    if (!title && isTitlePlaceholder(p)) {
      title = text;
      return;
    }

    const lvl = p.getElementsByTagNameNS(NS_A, "pPr")[0]?.getAttribute("lvl");
    bullets.push({ text, level: lvl ? parseInt(lvl, 10) : 0 });
  });

  return { title, bullets };
};

const parsePptxSlides = async (file) => {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parser = new DOMParser();

  const presentationXml = await zip.file("ppt/presentation.xml")?.async("text");
  const relsXml = await zip
    .file("ppt/_rels/presentation.xml.rels")
    ?.async("text");

  let slidePaths = [];

  if (presentationXml && relsXml) {
    const presDoc = parser.parseFromString(presentationXml, "application/xml");
    const relsDoc = parser.parseFromString(relsXml, "application/xml");

    const relIdToTarget = {};
    Array.from(relsDoc.getElementsByTagNameNS(NS_REL, "Relationship")).forEach(
      (rel) => {
        relIdToTarget[rel.getAttribute("Id")] = rel.getAttribute("Target");
      },
    );

    slidePaths = Array.from(presDoc.getElementsByTagNameNS(NS_P, "sldId"))
      .map((sldId) => {
        const rId =
          sldId.getAttributeNS(NS_R, "id") || sldId.getAttribute("r:id");
        const target = relIdToTarget[rId];
        return target ? `ppt/${target.replace(/^\.?\//, "")}` : null;
      })
      .filter(Boolean);
  }

  if (slidePaths.length === 0) {
    slidePaths = Object.keys(zip.files)
      .filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p))
      .sort(
        (a, b) =>
          parseInt(a.match(/\d+/)[0], 10) - parseInt(b.match(/\d+/)[0], 10),
      );
  }

  const slides = [];
  for (const path of slidePaths) {
    const xml = await zip.file(path)?.async("text");
    if (!xml) continue;
    const slideDoc = parser.parseFromString(xml, "application/xml");
    slides.push(extractSlideContent(slideDoc));
  }
  return slides;
};

const PptxOutlineView = ({ slides }) => {
  const [activeSlide, setActiveSlide] = useState(0);
  const slide = slides[activeSlide];

  if (!slides.length) {
    return (
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          height: "100%",
          color: PT.muted,
          fontSize: "0.975rem",
        }}
      >
        No slides found in this file.
      </Box>
    );
  }

  const slideHasContent =
    !!slide.title || (slide.bullets && slide.bullets.length > 0);

  const goPrev = () => setActiveSlide((s) => Math.max(0, s - 1));
  const goNext = () =>
    setActiveSlide((s) => Math.min(slides.length - 1, s + 1));

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "ArrowLeft") goPrev();
      if (e.key === "ArrowRight") goNext();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeSlide, slides.length]);

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
      }}
    >
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          borderBottom: `1px solid ${PT.border}`,
          flexShrink: 0,
        }}
      >
        <Tabs
          value={activeSlide}
          onChange={(e, v) => setActiveSlide(v)}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            minHeight: 40,
            px: 1,
            flex: 1,
            "& .MuiTab-root": {
              minHeight: 40,
              fontSize: "0.975rem",
              fontWeight: 600,
              textTransform: "none",
            },
          }}
        >
          {slides.map((_, i) => (
            <Tab key={i} label={`Slide ${i + 1}`} />
          ))}
        </Tabs>

        <Typography
          sx={{
            fontSize: "0.7875rem",
            color: PT.muted,
            fontWeight: 500,
            whiteSpace: "nowrap",
            mr: 1.5,
            ml: 0.5,
          }}
        >
          {activeSlide + 1} / {slides.length}
        </Typography>
      </Box>

      <Box
        sx={{
          position: "relative",
          flex: 1,
          minHeight: 0,
        }}
      >
        <IconButton
          onClick={goPrev}
          disabled={activeSlide === 0}
          aria-label="Previous slide"
          sx={{
            position: "absolute",
            left: 16,
            top: "50%",
            transform: "translateY(-50%)",
            zIndex: 2,
            background: PT.surface || "#fff",
            border: `1px solid ${PT.border}`,
            boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
            "&:hover": { background: PT.rowHover },
            "&.Mui-disabled": { opacity: 0.35 },
          }}
        >
          <ChevronLeftOutlinedIcon />
        </IconButton>

        <IconButton
          onClick={goNext}
          disabled={activeSlide === slides.length - 1}
          aria-label="Next slide"
          sx={{
            position: "absolute",
            right: 16,
            top: "50%",
            transform: "translateY(-50%)",
            zIndex: 2,
            background: "#fff",
            border: `1px solid ${PT.border}`,
            boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
            "&:hover": { background: PT.rowHover },
            "&.Mui-disabled": { opacity: 0.35 },
          }}
        >
          <ChevronRightOutlinedIcon />
        </IconButton>

        <Box
          sx={{
            height: "100%",
            overflow: "auto",
            display: "flex",
            justifyContent: "center",
            alignItems: slideHasContent ? "center" : "flex-start",
            p: 4,
          }}
        >
          <Box
            sx={{
              width: "fit-content",
              minWidth: 400,
              maxWidth: 700,
            }}
          >
            {slide.title && (
              <Typography
                sx={{
                  fontSize: "1.225rem",
                  fontWeight: 700,
                  color: PT.text,
                  mb: 3,
                  textAlign: "left",
                }}
              >
                {slide.title}
              </Typography>
            )}

            {!slide.title && slide.bullets.length === 0 && (
              <Typography
                sx={{
                  fontSize: "0.975rem",
                  color: PT.subtle,
                  fontStyle: "italic",
                  textAlign: "center",
                }}
              >
                No text content on this slide.
              </Typography>
            )}

            {slide.bullets.map((b, i) => (
              <Box
                key={i}
                sx={{
                  display: "flex",
                  alignItems: "flex-start",
                  mb: 1.25,
                  pl: Math.min(b.level, 4) * 3,
                }}
              >
                <Box
                  component="span"
                  sx={{
                    width: 18,
                    flexShrink: 0,
                    color: PT.subtle,
                    mt: "2px",
                  }}
                >
                  •
                </Box>

                <Typography
                  sx={{
                    fontSize: "0.975rem",
                    color: PT.text,
                    lineHeight: 1.6,
                    textAlign: "left",
                  }}
                >
                  {b.text}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    </Box>
  );
};

const SAFE_URL_PROTOCOLS = ["http:", "https:", "mailto:"];

const isSafeUrl = (url, extraProtocols = []) => {
  if (!url) return false;
  // Relative/hash links (e.g. "#section", "./notes.md") have no scheme.
  if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(url)) return true;
  try {
    const { protocol } = new URL(url, "https://placeholder.invalid");
    return [...SAFE_URL_PROTOCOLS, ...extraProtocols].includes(protocol);
  } catch (e) {
    return false;
  }
};

const renderInlineTokens = (tokens = [], keyPrefix) =>
  tokens.map((t, i) => renderInlineToken(t, `${keyPrefix}-${i}`));

const renderInlineToken = (t, key) => {
  switch (t.type) {
    case "text":
    case "escape":
      return <React.Fragment key={key}>{t.text}</React.Fragment>;
    case "strong":
      return (
        <Box component="strong" key={key} sx={{ fontWeight: 700 }}>
          {renderInlineTokens(t.tokens, key)}
        </Box>
      );
    case "em":
      return (
        <Box component="em" key={key} sx={{ fontStyle: "italic" }}>
          {renderInlineTokens(t.tokens, key)}
        </Box>
      );
    case "del":
      return (
        <Box component="del" key={key} sx={{ color: PT.muted }}>
          {renderInlineTokens(t.tokens, key)}
        </Box>
      );
    case "codespan":
      return (
        <Box
          component="code"
          key={key}
          sx={{
            fontFamily: FONT_FAMILY,
            fontSize: "0.7875rem",
            background: PT.codeBg,
            border: `1px solid ${PT.border}`,
            borderRadius: "0.475rem",
            px: 0.6,
            py: 0.1,
          }}
        >
          {t.text}
        </Box>
      );
    case "link":
      return isSafeUrl(t.href) ? (
        <Box
          component="a"
          key={key}
          href={t.href}
          target="_blank"
          rel="noopener noreferrer"
          sx={{ color: PT.accent, textDecoration: "underline" }}
        >
          {renderInlineTokens(t.tokens, key)}
        </Box>
      ) : (
        <React.Fragment key={key}>{t.text}</React.Fragment>
      );
    case "image":
      return isSafeUrl(t.href, ["data:"]) ? (
        <Box
          component="img"
          key={key}
          src={t.href}
          alt={t.text || ""}
          sx={{
            maxWidth: "100%",
            borderRadius: "0.475rem",
            display: "block",
            my: 0.5,
          }}
        />
      ) : (
        <React.Fragment key={key}>{t.text}</React.Fragment>
      );
    case "br":
      return <br key={key} />;
    default:
      return <React.Fragment key={key}>{t.text ?? ""}</React.Fragment>;
  }
};

const renderBlockTokens = (tokens = [], keyPrefix) =>
  tokens.map((t, i) => renderBlockToken(t, `${keyPrefix}-${i}`));

const renderBlockToken = (t, key) => {
  switch (t.type) {
    case "heading": {
      const sizes = {
        1: "1.6rem",
        2: "1.225rem",
        3: "1rem",
        4: "1rem",
        5: "0.975rem",
        6: "0.975rem",
      };
      return (
        <Typography
          key={key}
          sx={{
            fontSize: sizes[t.depth] || "0.975rem",
            fontWeight: 700,
            color: PT.text,
            mt: t.depth === 1 ? 0 : 2.5,
            mb: 1.25,
            pb: t.depth <= 2 ? 0.75 : 0,
            borderBottom: t.depth <= 2 ? `1px solid ${PT.border}` : "none",
          }}
        >
          {renderInlineTokens(t.tokens, key)}
        </Typography>
      );
    }
    case "paragraph":
      return (
        <Typography
          key={key}
          sx={{
            fontSize: "0.975rem",
            color: PT.text,
            lineHeight: 1.7,
            mb: 1.5,
          }}
        >
          {renderInlineTokens(t.tokens, key)}
        </Typography>
      );
    case "blockquote":
      return (
        <Box
          key={key}
          sx={{
            borderLeft: `3px solid ${PT.accentBorder}`,
            pl: 1.5,
            py: 0.25,
            mb: 1.5,
            color: PT.muted,
          }}
        >
          {renderBlockTokens(t.tokens, key)}
        </Box>
      );
    case "code":
      return (
        <Box
          key={key}
          component="pre"
          sx={{
            m: 0,
            mb: 1.5,
            p: 1.5,
            background: PT.codeBg,
            border: `1px solid ${PT.border}`,
            borderRadius: "0.6rem",
            overflow: "auto",
          }}
        >
          <Box
            component="code"
            sx={{ fontFamily: FONT_FAMILY, fontSize: "0.975rem" }}
          >
            {t.text}
          </Box>
        </Box>
      );
    case "list":
      return (
        <Box
          key={key}
          component={t.ordered ? "ol" : "ul"}
          sx={{ m: 0, mb: 1.5, pl: 3 }}
        >
          {t.items.map((item, i) => (
            <Box
              component="li"
              key={i}
              sx={{
                fontSize: "0.975rem",
                color: PT.text,
                lineHeight: 1.7,
                listStyleType: item.task ? "none" : undefined,
                ml: item.task ? -3 : 0,
              }}
            >
              {item.task && (
                <Box
                  component="input"
                  type="checkbox"
                  checked={item.checked}
                  disabled
                  sx={{ mr: 0.75, verticalAlign: "middle" }}
                />
              )}
              {item.tokens
                .filter((tk) => tk.type !== "checkbox")
                .map((tk, ti) => (
                  <React.Fragment key={ti}>
                    {tk.type === "text"
                      ? renderInlineTokens(tk.tokens || [], `${key}-${i}-${ti}`)
                      : renderBlockToken(tk, `${key}-${i}-${ti}`)}
                  </React.Fragment>
                ))}
            </Box>
          ))}
        </Box>
      );
    case "table":
      return (
        <TableContainer
          key={key}
          sx={{
            mb: 1.5,
            border: `1px solid ${PT.border}`,
            borderRadius: "0.6rem",
          }}
        >
          <Table size="small">
            <TableHead>
              <TableRow>
                {t.header.map((cell, i) => (
                  <TableCell
                    key={i}
                    sx={{
                      fontWeight: 700,
                      fontSize: "0.975rem",
                      background: PT.headerBg,
                      textAlign: cell.align || "left",
                    }}
                  >
                    {renderInlineTokens(cell.tokens, `${key}-h-${i}`)}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {t.rows.map((row, r) => (
                <TableRow
                  key={r}
                  sx={{ "&:nth-of-type(odd)": { background: PT.zebra } }}
                >
                  {row.map((cell, c) => (
                    <TableCell
                      key={c}
                      sx={{
                        fontSize: "0.975rem",
                        textAlign: cell.align || "left",
                      }}
                    >
                      {renderInlineTokens(cell.tokens, `${key}-${r}-${c}`)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      );
    case "hr":
      return (
        <Box
          key={key}
          component="hr"
          sx={{ border: "none", borderTop: `1px solid ${PT.border}`, my: 2 }}
        />
      );
    case "space":
      return null;
    default:
      return t.text || t.raw ? (
        <Typography
          key={key}
          sx={{
            fontSize: "0.975rem",
            color: PT.text,
            whiteSpace: "pre-wrap",
            mb: 1.5,
          }}
        >
          {t.text ?? t.raw}
        </Typography>
      ) : null;
  }
};

const MarkdownView = ({ text }) => {
  const [mode, setMode] = useState("rendered"); // "rendered" | "raw"
  const [copied, setCopied] = useState(false);
  const tokens = useMemo(() => marked.lexer(text), [text]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      console.log(e);
    }
  };

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
      }}
    >
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          px: 1.5,
          py: 0.75,
          borderBottom: `1px solid ${PT.border}`,
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: "flex", gap: 0.5 }}>
          <Button
            size="small"
            onClick={() => setMode("rendered")}
            sx={{
              fontSize: "0.7875rem",
              textTransform: "none",
              fontWeight: mode === "rendered" ? 700 : 500,
              color: mode === "rendered" ? PT.accent : PT.muted,
            }}
          >
            Rendered
          </Button>
          <Button
            size="small"
            onClick={() => setMode("raw")}
            sx={{
              fontSize: "0.7875rem",
              textTransform: "none",
              fontWeight: mode === "raw" ? 700 : 500,
              color: mode === "raw" ? PT.accent : PT.muted,
            }}
          >
            Raw
          </Button>
        </Box>
        <Button
          size="small"
          onClick={handleCopy}
          startIcon={<ContentCopyOutlinedIcon sx={{ fontSize: "1.225rem" }} />}
          sx={{ fontSize: "0.7875rem", textTransform: "none", color: PT.muted }}
        >
          {copied ? "Copied!" : "Copy"}
        </Button>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflow: "auto" }}>
        {mode === "rendered" ? (
          <Box sx={{ p: 3 }}>{renderBlockTokens(tokens, "md")}</Box>
        ) : (
          <Box sx={{ p: 2, background: PT.codeBg }}>
            <Box
              component="pre"
              sx={{
                m: 0,
                fontFamily: FONT_FAMILY,
                fontSize: "0.975rem",
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
              }}
            >
              {text}
            </Box>
          </Box>
        )}
      </Box>
    </Box>
  );
};

//Plain text or pdf etc
const PlainTextView = ({ text }) => (
  <Box
    sx={{
      height: "100%",
      minHeight: 0,
      overflow: "auto",
      p: 2,
      background: PT.codeBg,
    }}
  >
    <Box
      component="pre"
      sx={{
        m: 0,
        fontFamily: FONT_FAMILY,
        fontSize: "0.975rem",
        whiteSpace: "pre-wrap",
        wordBreak: "break-word",
      }}
    >
      {text}
    </Box>
  </Box>
);

const PdfView = ({ file }) => {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    if (!file) return undefined;
    const objectUrl = URL.createObjectURL(file);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [file]);

  if (!url) return null;

  return (
    <Box sx={{ height: "100%", minHeight: 0 }}>
      <iframe
        src={url}
        title={file?.name || "PDF preview"}
        style={{
          width: "100%",
          height: "100%",
          border: "none",
          display: "block",
        }}
      />
    </Box>
  );
};

const UnsupportedView = ({ file, onDownload }) => (
  <Box
    sx={{
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      height: "100%",
      gap: 1.5,
      color: PT.muted,
      px: 3,
      textAlign: "center",
    }}
  >
    <InsertDriveFileOutlinedIcon
      sx={{ fontSize: "1.6rem", color: PT.subtle }}
    />
    <Typography sx={{ fontSize: "0.975rem", fontWeight: 600, color: PT.text }}>
      Preview isn't available for this file type
    </Typography>
    <Typography sx={{ fontSize: "0.7875rem" }}>
      You can still download {file?.name} to view it locally.
    </Typography>
    <Button
      size="small"
      variant="outlined"
      onClick={onDownload}
      startIcon={<DownloadOutlinedIcon sx={{ fontSize: "1.225rem" }} />}
      sx={{ textTransform: "none", borderColor: PT.accent, color: PT.accent }}
    >
      Download
    </Button>
  </Box>
);

/**
 * IMPORTANT - for use
 
 * Common, reusable dialog that previews a browser File/Blob inline, without
 * requiring it to be downloaded first.
 *
 * Supported kinds (auto-detected from filename, falling back to MIME type):
 *  - .xlsx / .xls  -> paginated table, tabbed per sheet
 *  - .csv          -> paginated table
 *  - .json         -> collapsible tree, with a raw-text toggle
 *  - .feature      -> Gherkin syntax highlighting with line numbers
 *  - .pdf          -> native inline viewer (iframe + blob URL)
 *  - .pptx         -> text outline per slide (title + bullets), tabbed per
 *                     slide (legacy binary .ppt is not a zip package and
 *                     falls through to the "download to view" fallback)
 *  - .md/.markdown -> rendered Markdown (headings, lists, tables, code,
 *                     links/images, etc.) with a raw-text toggle
 *  - .txt/.log     -> plain text
 *  - anything else -> "download to view" fallback
 *
 * How to use:
 *  1) Pass local content:
 *     <FilePreviewModal open={open} file={someFile} onClose={...} />
 *  2) Pass a URL (absolute or path relative to baseUrl) — downloads then previews:
 *     <FilePreviewModal open={open} url="/path/to/file.pdf" baseUrl={BASE} onClose={...} />
 *     <FilePreviewModal open={open} remoteFile={{ path, name, mime_type }} baseUrl={BASE} onClose={...} />
 *
 * `file` must be a real File (or Blob with a `.name`) - e.g. the result of
 * `new File([...], "s2d.xlsx", { type: "..." })`, or a File picked from an
 * <input type="file">. Nothing else needs to change to reuse this elsewhere.
 */
const isAbsoluteUrl = (value = "") => /^https?:\/\//i.test(value);

const resolveFetchUrl = (url, remoteFile, baseUrl) => {
  const path = url || remoteFile?.path || "";
  if (!path) return "";
  if (isAbsoluteUrl(path)) return path;
  const base = String(baseUrl || "").replace(/\/$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${base}${suffix}`;
};

const resolveRemoteName = (url, remoteFile) => {
  if (remoteFile?.name) return remoteFile.name;
  const path = url || remoteFile?.path || "";
  try {
    const pathname = isAbsoluteUrl(path)
      ? new URL(path).pathname
      : path.split("?")[0];
    const leaf = pathname.split("/").filter(Boolean).pop();
    return leaf || "file";
  } catch {
    return "file";
  }
};

const FilePreviewModal = ({
  open,
  file,
  url,
  remoteFile,
  fileName,
  baseUrl = "http://192.168.68.17:8082",
  fetchOptions,
  onClose,
}) => {
  const fullScreen = useMediaQuery("(max-width:600px)");
  const [status, setStatus] = useState("idle"); // idle | fetching | loading | ready | error
  const [resolvedFile, setResolvedFile] = useState(null);
  const [parsed, setParsed] = useState(null);
  const [error, setError] = useState("");

  const activeFile = file || resolvedFile;
  const remoteName = fileName || resolveRemoteName(url, remoteFile);

  const displayMeta = file
    ? { name: file.name, size: file.size, type: file.type }
    : remoteFile || url
      ? {
          name: remoteName,
          size: remoteFile?.size,
          type: remoteFile?.mime_type || remoteFile?.mimeType || "",
        }
      : {};

  const kind = getFileKind(displayMeta);
  const meta = KIND_META[kind] || KIND_META.unknown;
  const hasRemoteSource = Boolean(url || remoteFile?.path);

  useEffect(() => {
    if (!open || (!file && !hasRemoteSource)) {
      setStatus("idle");
      setParsed(null);
      setResolvedFile(null);
      return undefined;
    }

    let cancelled = false;
    setError("");

    (async () => {
      try {
        let target = file;

        if (!target) {
          const fetchUrl = resolveFetchUrl(url, remoteFile, baseUrl);
          if (!fetchUrl) {
            throw new Error("A file URL is required to download this file.");
          }
          setStatus("fetching");
          const res = await fetch(fetchUrl, fetchOptions);
          if (!res.ok) {
            throw new Error(
              `Couldn't download this file (HTTP ${res.status}).`,
            );
          }
          const blob = await res.blob();
          target = new File([blob], remoteName || "file", {
            type:
              remoteFile?.mime_type ||
              remoteFile?.mimeType ||
              blob.type ||
              "",
          });
          if (cancelled) return;
          setResolvedFile(target);
        }

        const activeKind = getFileKind({
          name: target.name,
          type: target.type,
        });

        setStatus("loading");

        if (activeKind === "excel" || activeKind === "csv") {
          const workbook =
            activeKind === "csv"
              ? XLSX.read(await target.text(), { type: "string" })
              : XLSX.read(await target.arrayBuffer(), { type: "array" });
          if (!cancelled) setParsed({ workbook, kind: activeKind });
        } else if (activeKind === "json") {
          const json = JSON.parse(await target.text());
          if (!cancelled) setParsed({ json, kind: activeKind });
        } else if (
          activeKind === "gherkin" ||
          activeKind === "text" ||
          activeKind === "markdown"
        ) {
          const text = await target.text();
          if (!cancelled) setParsed({ text, kind: activeKind });
        } else if (activeKind === "pdf") {
          if (!cancelled) setParsed({ pdfFile: target, kind: activeKind });
        } else if (activeKind === "pptx") {
          const slides = await parsePptxSlides(target);
          if (!cancelled) setParsed({ slides, kind: activeKind });
        } else {
          if (!cancelled) setParsed({ kind: activeKind });
        }
        if (!cancelled) setStatus("ready");
      } catch (e) {
        if (!cancelled) {
          setError(e?.message || "Failed to read this file.");
          setStatus("error");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    file,
    url,
    remoteFile,
    remoteName,
    open,
    baseUrl,
    fetchOptions,
    hasRemoteSource,
  ]);

  const readyKind = parsed?.kind || kind;

  const handleDownload = () => {
    if (activeFile) downloadFile(activeFile);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      fullScreen={fullScreen}
      maxWidth="lg"
      PaperProps={{
        sx: {
          height: "100vh",
          width: "100vw",
          borderRadius: "0.725rem",
          fontFamily: FONT_FAMILY,
          "&, & *": { fontFamily: FONT_FAMILY },
        },
      }}
    >
      <DialogTitle
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.25,
          py: 1.5,
          px: 2,
          borderBottom: `1px solid ${PT.border}`,
        }}
      >
        <Box
          sx={{
            width: 32,
            height: 32,
            borderRadius: "0.6rem",
            background: meta.bg,
            border: `1px solid ${meta.border}`,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexShrink: 0,
          }}
        >
          <meta.Icon sx={{ fontSize: "1.225rem", color: meta.color }} />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography
            sx={{
              fontSize: "1rem",
              fontWeight: 700,
              color: PT.text,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {displayMeta.name || "Preview"}
          </Typography>
          <Typography sx={{ fontSize: "0.7875rem", color: PT.muted }}>
            {meta.label}
            {displayMeta.size != null
              ? ` · ${formatBytes(displayMeta.size)}`
              : ""}
          </Typography>
        </Box>
        <IconButton
          onClick={onClose}
          size="small"
          aria-label="Close preview"
          sx={{ color: PT.muted }}
        >
          <CloseOutlinedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>

      <DialogContent
        sx={{
          p: 0,
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
        }}
      >
        {status === "fetching" && (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              gap: 1.5,
            }}
          >
            <CircularProgress size={26} sx={{ color: PT.accent }} />
            <Typography sx={{ fontSize: "0.975rem", color: PT.muted }}>
              Downloading file…
            </Typography>
          </Box>
        )}

        {status === "loading" && (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              gap: 1.5,
            }}
          >
            <CircularProgress size={26} sx={{ color: PT.accent }} />
            <Typography sx={{ fontSize: "0.975rem", color: PT.muted }}>
              Loading preview…
            </Typography>
          </Box>
        )}

        {status === "error" && (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              height: "100%",
              gap: 0.75,
              textAlign: "center",
              px: 3,
            }}
          >
            <Typography
              sx={{ fontSize: "0.975rem", fontWeight: 700, color: PT.red }}
            >
              Couldn't preview this file
            </Typography>
            <Typography sx={{ fontSize: "0.7875rem", color: PT.muted }}>
              {error}
            </Typography>
          </Box>
        )}

        {status === "ready" && (readyKind === "excel" || readyKind === "csv") && (
          <SheetTable workbook={parsed.workbook} />
        )}
        {status === "ready" && readyKind === "json" && (
          <JsonTreeView data={parsed.json} />
        )}
        {status === "ready" && readyKind === "gherkin" && (
          <GherkinView text={parsed.text} />
        )}
        {status === "ready" && readyKind === "text" && (
          <PlainTextView text={parsed.text} />
        )}
        {status === "ready" && readyKind === "markdown" && (
          <MarkdownView text={parsed.text} />
        )}
        {status === "ready" && readyKind === "pdf" && (
          <PdfView file={parsed.pdfFile} />
        )}
        {status === "ready" && readyKind === "pptx" && (
          <PptxOutlineView slides={parsed.slides || []} />
        )}
        {status === "ready" && readyKind === "unknown" && (
          <UnsupportedView file={activeFile} onDownload={handleDownload} />
        )}
      </DialogContent>
      <DialogActions
        sx={{ borderTop: `1px solid ${PT.border}`, px: 2, py: 1.25 }}
      >
        <Button
          onClick={handleDownload}
          startIcon={<DownloadOutlinedIcon sx={{ fontSize: "1.225rem" }} />}
          variant="outlined"
          size="small"
          sx={{
            textTransform: "none",
            borderColor: PT.accent,
            color: PT.accent,
            "&:hover": { borderColor: PT.accent, background: PT.accentBg },
          }}
        >
          Download
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default FilePreviewModal;
