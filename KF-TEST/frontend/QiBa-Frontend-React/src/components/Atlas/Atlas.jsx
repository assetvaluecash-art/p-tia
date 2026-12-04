import React, { useEffect, useRef, useState } from 'react';
import '../../css/Atlas.css';
import { sortByLabelPriority } from './sortLabels';

import AtlasSummary from './AtlasSummary';
import NodeSummary from './NodeSummary';
import Breadcrumb from './Breadcrumbs';
import LoaderOverlay from '../../common/LoaderOverlay';
import { atlasService } from './atlasService';

import { useDispatch, useSelector } from "react-redux";
import { setDomains, setView, selectDomain } from "./atlasSlice";
import { setCollapsed } from "../../common/sidebarSlice";

const DOMAIN_GAP = { regular: 18, dense: 12, compact: 8 };
const DOMAIN_MIN_CARD = { regular: 280, dense: 230, compact: 188 };

function densityForCount(count) {
  if (count >= 13) return "compact";
  if (count >= 7) return "dense";
  return "regular";
}

function pickColumns(count, cap) {
  let bestCols = Math.max(1, cap);
  let bestScore = Infinity;

  for (let cols = 1; cols <= cap; cols += 1) {
    const rows = Math.ceil(count / cols);
    const remainder = count % cols;
    const empty = remainder === 0 ? 0 : cols - remainder;
    const score = empty * 3 + rows * 5;

    if (score < bestScore || (score === bestScore && cols > bestCols)) {
      bestScore = score;
      bestCols = cols;
    }
  }

  return bestCols;
}

function getDomainLayout(count, width) {
  const available = width > 0 ? width : 1200;
  if (count <= 1) return { cols: 1, density: "regular" };

  let density = densityForCount(count);
  const gap = DOMAIN_GAP[density];
  const minCard = DOMAIN_MIN_CARD[density];
  const maxColsByWidth = Math.max(1, Math.floor((available + gap) / (minCard + gap)));
  const cap = Math.min(count, maxColsByWidth, 6);
  const cols = pickColumns(count, cap);
  const cardWidth = (available - gap * Math.max(0, cols - 1)) / cols;

  if (cardWidth < 210) density = "compact";
  else if (cardWidth < 270 && density === "regular") density = "dense";

  return { cols, density };
}

export default function Atlas() {

  const dispatch = useDispatch();

  const { domains, selectedDomain, currentView } = useSelector((state) => state.atlas);

  const [nodePayload, setNodePayload] = useState(null);
  const [loading, setLoading] = useState(false);
  const domainsRef = useRef(null);
  const [domainsWidth, setDomainsWidth] = useState(() =>
    typeof window === "undefined" ? 1200 : Math.max(320, window.innerWidth - 80)
  );

  const colors = ['#ef4444', '#3b82f6', '#22c55e', '#ef4444', '#8b5cf6', '#f59e0b'];
  const Domaincolors = ['#4f86ff', '#22c55e', '#f59e0b', '#ef4444'];

  useEffect(() => {
    dispatch(setCollapsed(currentView === "atlas"));
  }, [currentView]);

  useEffect(() => {
    dispatch(setView("atlas"));
    getDomains();
  }, []);

  const domainEntries = Object.entries(domains || {});
  const { cols: domainCols, density: domainDensity } = getDomainLayout(
    domainEntries.length,
    domainsWidth
  );

  useEffect(() => {
    const node = domainsRef.current;
    if (!node) return undefined;

    const update = () => {
      const next = node.clientWidth;
      if (next > 0) setDomainsWidth(next);
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  }, [currentView, domainEntries.length]);

  const getDomains = async () => {
    try {
      const data = await atlasService.getDomainLabelCounts();

      const grouped = data.reduce((acc, item) => {
        if (!acc[item.domain]) acc[item.domain] = [];
        acc[item.domain].push(item);
        return acc;
      }, {});

      dispatch(setDomains(grouped));
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    if (currentView === "summary" && selectedDomain) {
      setLoading(true);

      const timer = setTimeout(() => {
        setLoading(false);
      }, 400); 

      return () => clearTimeout(timer);
    }
  }, [selectedDomain]);

 const handleNodeSelect = (payload) => {
  setNodePayload({
    ...payload,
    domainData: selectedDomain  
  });

  dispatch(setView("nodeDistribution"));
};

  const goTo = (state) => {
    dispatch(setView(state));
  };

  const Chip = ({ value, color }) => (
    <div className="chip" style={{ '--chip-color': color }}>
      <div className="chip-value" style={{ color }}>
        {value[1].domain_label_count}
      </div>
      <div className="chip-label">{value[1].label}</div>
    </div>
  );

  const DomainCard = ({ value, accent }) => {
    const totalNodes = value.reduce((sum, item) => sum + item.domain_label_count, 0);
      const sortedValue = sortByLabelPriority(value);

    return (
      <section
        className="domain-card"
        style={{ '--card-accent': accent }}
        onClick={() => dispatch(selectDomain(value))}
      >
        <header className="domain-card__head">
          <h3 style={{ color: accent }}>
            {value[0].domain.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase())}
          </h3>
          <div>{totalNodes} Total Nodes</div>
        </header>

        <div className="domain-card__grid">
          {sortedValue.slice(0, 6).map((m, i) => (
            <Chip key={i} value={[i, m]} color={colors[i % colors.length]} />
          ))}
        </div>
      </section>
    );
  };

  const features = [
    {
      key: 'graph',
      title: 'Graph View',
      desc: 'Structured spine hierarchy with knowledge nodes.',
      emoji: '🔗',
    },
    {
      key: 'explorer',
      title: 'Node Explorer',
      desc: 'Self-service navigation across node types.',
      emoji: '💎',
    },
    {
      key: 'console',
      title: 'Query Console',
      desc: 'Run Cypher queries for deep exploration.',
      emoji: '{}',
    },
  ];

  return (
    <>
      <LoaderOverlay loading={loading} />

      <div className="wrapper">
        <Breadcrumb
          currentState={currentView}
          selectedDomain={selectedDomain}
          goTo={goTo}
        />

        {currentView === "summary" && (
          <AtlasSummary
            data={selectedDomain}
            onNodeSelect={handleNodeSelect}
          />
        )}

        {currentView === "atlas" && (
          <div className="kgViewer">
            <section className="hero">
              <div>KNOWLEDGE FABRIC • ATLAS</div>
              <div className="headline">Select a Domain to Explore</div>
              <div className="">
                Navigate the digital twin of your bank&rsquo;s technology estate
              </div>
            </section>

            <section
              ref={domainsRef}
              className={`domains domains--${domainDensity}`}
              style={{ gridTemplateColumns: `repeat(${domainCols}, minmax(0, 1fr))` }}
            >
              {domainEntries.map(([key, value], i) => (
                <DomainCard
                  key={key}
                  value={value}
                  accent={Domaincolors[i % Domaincolors.length]}
                />
              ))}
            </section>

            <section className="features">
              {features.map((f) => (
                <article className="feature" key={f.key}>
                  <div className="feature-icon">{f.emoji}</div>
                  <h4 className="feature-title">{f.title}</h4>
                  <p className="feature-desc">{f.desc}</p>
                </article>
              ))}
            </section>
          </div>
        )}

        {currentView === "nodeDistribution" && (
          <NodeSummary payload={nodePayload} />
        )}
      </div>
    </>
  );
}