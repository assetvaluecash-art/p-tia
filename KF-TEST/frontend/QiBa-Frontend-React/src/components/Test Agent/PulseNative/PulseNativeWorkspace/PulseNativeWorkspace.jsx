import React, { useEffect, useMemo, useState } from "react";
import { getPulseNativeProjects } from "../pulseNativeService";
import { MAX_CARDS_PER_PAGE } from "../constants";
import { showAlert } from "../../../../common/AlertMessage";
import PulseNativeProjectHome from "../PulseNativeProjectHome";

function matchesSearch(project, query) {
  if (!query) return true;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const fields = [
    project.name,
    project.description,
    project.adoProject,
    project.repository,
    project.repoUrl,
    project.skillKey,
    project.branch,
    project.status,
    project.provider,
  ];
  return fields.some((field) => String(field || "").toLowerCase().includes(q));
}

export default function PulseNativeWorkspace({
  backToHome = {},
  HomeComponent,
}) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedProject, setSelectedProject] = useState(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const data = await getPulseNativeProjects();
        if (!cancelled) {
          setProjects(Array.isArray(data) ? data : []);
          setError(null);
        }
      } catch (err) {
        showAlert(err?.message || "Failed to load projects");
        if (!cancelled) {
          setProjects([]);
          setError(err?.message || "Failed to load projects");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const filteredProjects = useMemo(
    () => projects.filter((p) => matchesSearch(p, searchQuery)),
    [projects, searchQuery]
  );

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProjects.length / MAX_CARDS_PER_PAGE)
  );

  const page = Math.min(currentPage, totalPages);

  const pageProjects = useMemo(() => {
    const start = (page - 1) * MAX_CARDS_PER_PAGE;
    return filteredProjects.slice(start, start + MAX_CARDS_PER_PAGE);
  }, [filteredProjects, page]);

  const handleSearchChange = (value) => {
    setSearchQuery(value);
    setCurrentPage(1);
  };

  const handlePageChange = (nextPage) => {
    if (nextPage < 1 || nextPage > totalPages) return;
    setCurrentPage(nextPage);
  };

  const handleProjectSelect = (project) => {
    setSelectedProject(project ?? null);
  };

  const handleBackToProjects = () => {
    setSelectedProject(null);
  };

  const Shell = HomeComponent;

  if (selectedProject) {
    return (
      <PulseNativeProjectHome
        project={selectedProject}
        onBackToProjects={handleBackToProjects}
      />
    );
  }

  return (
    <Shell
      backToHome={backToHome}
      projects={pageProjects}
      searchQuery={searchQuery}
      onSearchChange={handleSearchChange}
      currentPage={page}
      totalPages={
        filteredProjects.length > MAX_CARDS_PER_PAGE ? totalPages : 1
      }
      onPageChange={handlePageChange}
      selectedProjectId={selectedProject?.id ?? null}
      onProjectSelect={handleProjectSelect}
      loading={loading}
      error={error}
    />
  );
}
