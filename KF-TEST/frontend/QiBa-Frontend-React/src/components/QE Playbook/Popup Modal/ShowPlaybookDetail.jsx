import React, { useState, useRef, useEffect, useMemo } from "react";
import { Modal, Box, Typography, IconButton } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import CustomPagination from "../PaginationModal/CustomPagination";

const MODAL_WIDTH = 600;
const MODAL_HEIGHT = 600;

const style = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  width: "50rem",
  height: "40rem",
  bgcolor: "background.paper",
  boxShadow: 24,
  p: 3,
  borderRadius: "0.725rem",
  outline: "none",
  border: "none",
  display: "flex",
  flexDirection: "column",
  justifyContent: "space-between",
  fontSize: "0.975rem",
  fontFamily: "'DM Sans', system-ui, sans-serif !important",
  "& *": { fontFamily: "'DM Sans', system-ui, sans-serif !important" },
};

export default function ShowPlaybookDetail({ open, onClose, data }) {
  const [pages, setPages] = useState([]);
  const [currentPage, setCurrentPage] = useState(1);
  const [refsReady, setRefsReady] = useState(false);

  const chunkRefs = useRef([]);

  useEffect(() => {
    if (!open) {
      chunkRefs.current = [];
      setPages([]);
      setCurrentPage(1);
      setRefsReady(false);
    }
  }, [open]);

  const chunks = useMemo(() => {
    if (!data) return [];

    const {
      Objective,
      Applicable_Use_Cases,
      Preconditions_Required_Inputs,
      Execution_Steps,
      Expected_Outcomes,
      Change_Log,
      Notes,
    } = data;

    function contentToChunks(content) {
      if (!content) return [];

      if (Array.isArray(content)) {
        return content.map((item) => ({
          type: "list-item",
          text: item.toString(),
        }));
      }

      return content
        .toString()
        .split(/\n{1,2}/)
        .filter(Boolean)
        .map((text) => ({ type: "text", text }));
    }

    const sections = [
      { title: "Objective", content: Objective },
      { title: "Applicable Use Cases", content: Applicable_Use_Cases },
      {
        title: "Preconditions / Required Inputs",
        content: Preconditions_Required_Inputs,
      },
      { title: "Execution Steps", content: Execution_Steps },
      { title: "Expected Outcomes", content: Expected_Outcomes },
      { title: "Change Log", content: Change_Log },
      { title: "Notes", content: Notes },
    ].filter((s) => s.content);

    let allChunks = [];
    sections.forEach(({ title, content }) => {
      const contentChunks = contentToChunks(content);

      allChunks.push({
        sectionTitle: title,
        type: "label",
        isLabel: true,
        sectionId: title,
      });

      contentChunks.forEach((chunk, idx) => {
        allChunks.push({
          sectionTitle: title,
          ...chunk,
          isLabel: false,
          sectionId: title,
          chunkIndex: idx,
        });
      });
    });

    return allChunks;
  }, [data]);

  const addChunkRef = (el) => {
    if (el && !chunkRefs.current.includes(el)) {
      chunkRefs.current.push(el);
    }
  };

  useEffect(() => {
    if (!open) return;

    const timeout = setTimeout(() => {
      if (chunkRefs.current.length === chunks.length && chunks.length > 0) {
        setRefsReady(true);
      }
    }, 50);

    return () => clearTimeout(timeout);
  }, [open, chunks.length]);

  useEffect(() => {
    if (!refsReady) return;

    const newPages = [];
    let currentPageChunks = [];
    let currentHeight = 0;
    const maxHeight = MODAL_HEIGHT - 280;

    for (let i = 0; i < chunkRefs.current.length; i++) {
      const el = chunkRefs.current[i];
      const elHeight = el.offsetHeight;

      if (currentHeight + elHeight > maxHeight) {
        if (currentPageChunks.length === 0) {
          currentPageChunks.push(chunks[i]);
          newPages.push(currentPageChunks);
          currentPageChunks = [];
          currentHeight = 0;
          continue;
        }

        newPages.push(currentPageChunks);
        currentPageChunks = [chunks[i]];
        currentHeight = elHeight;
      } else {
        currentPageChunks.push(chunks[i]);
        currentHeight += elHeight;
      }
    }

    if (currentPageChunks.length > 0) {
      newPages.push(currentPageChunks);
    }

    setPages(newPages);
    setCurrentPage(1);
  }, [refsReady, chunks]);

  const renderVisibleContent = () => {
    if (!pages.length) return null;

    const chunksToRender = pages[currentPage - 1];

    return chunksToRender.map(({ sectionTitle, type, text }, idx) => {
      if (type === "label") {
        return (
          <Box
            key={idx}
            mb={1}
            style={{ paddingLeft: "5%", paddingRight: "5%" }}
          >
            <Typography sx={{ fontSize: "1rem", fontWeight: 700, mb: 1 }}>
              {sectionTitle}
            </Typography>
          </Box>
        );
      }

      if (type === "list-item") {
        return (
          <Box key={idx} component="ul" sx={{ pl: 6, m: 0, pb: 1, pr: 6 }}>
            <li>
              <Typography
                variant="body1"
                component="span"
                whiteSpace="normal"
                sx={{ fontSize: "0.9125rem" }}
              >
                {text}
              </Typography>
            </li>
          </Box>
        );
      }

      return (
        <Box key={idx} sx={{ pl: 4, m: 0, pb: 1, pr: 4 }}>
          <Typography
            variant="body1"
            whiteSpace="pre-wrap"
            sx={{ fontSize: "0.9125rem" }}
          >
            {text}
          </Typography>
        </Box>
      );
    });
  };

  return (
    <Modal open={open} onClose={onClose} aria-labelledby="modal-title">
      <Box sx={style}>
        <Box
          sx={{
            overflow: "hidden",
            flexGrow: 1,
            overflowY: "auto",
            "&::-webkit-scrollbar": {
              display: "none",
            },
            scrollbarWidth: "none",
            msOverflowStyle: "none",
          }}
        >
          <Box
            position="sticky"
            top={0}
            bgcolor="background.paper"
            zIndex={10}
            mb={2}
            pt={1}
            pb={1}
          >
            <Typography
              id="modal-title"
              component="h2"
              textAlign="left"
              sx={{
                fontSize: "1rem",
                fontWeight: 700,
                maxWidth: "60vw",
              }}
            >
              {data?.Title}
            </Typography>
            <IconButton
              onClick={onClose}
              size="small"
              aria-label="close"
              sx={{ position: "absolute", top: 0, right: 0 }}
            >
              <CloseIcon />
            </IconButton>
          </Box>

          {renderVisibleContent()}
        </Box>

        {pages.length > 1 && (
          <Box mt={2} display="flex" justifyContent="center">
            <CustomPagination
              totalPages={pages.length}
              page={currentPage}
              setPage={setCurrentPage}
            />
          </Box>
        )}

        <Box
          sx={{
            visibility: "hidden",
            position: "absolute",
            top: 0,
            left: 0,
            zIndex: -1,
            width: "37.5rem",
            padding: 3,
            overflowWrap: "break-word",
          }}
        >
          {chunks.map(({ sectionTitle, isLabel, type, text, items }, idx) => (
            <Box key={idx} ref={addChunkRef} mb={2}>
              {isLabel && (
                <Typography sx={{ fontSize: "1rem", fontWeight: 700, mb: 1 }}>
                  {sectionTitle}
                </Typography>
              )}
              {type === "list" ? (
                <Box component="ul" sx={{ pl: 2, m: 0 }}>
                  {items.map((item, i) => (
                    <li key={i}>
                      <Typography
                        variant="body1"
                        component="span"
                        whiteSpace="normal"
                        sx={{ fontSize: "0.9125rem" }}
                      >
                        {item}
                      </Typography>
                    </li>
                  ))}
                </Box>
              ) : (
                <Typography
                  variant="body1"
                  whiteSpace="pre-wrap"
                  sx={{ fontSize: "0.9125rem" }}
                >
                  {text}
                </Typography>
              )}
            </Box>
          ))}
        </Box>
      </Box>
    </Modal>
  );
}
