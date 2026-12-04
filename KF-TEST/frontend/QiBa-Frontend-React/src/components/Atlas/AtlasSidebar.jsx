import React from 'react';
import Sidebar from '../../common/Sidebar';

import { useDispatch, useSelector } from "react-redux";
import { selectDomain, setView } from "./atlasSlice";

export default function AtlasSidebar() {

  const dispatch = useDispatch();
  const domains = useSelector((state) => state.atlas.domains);

const spaceDetails = Object.entries(domains || {}).map(([key, value]) => {
  const totalCount = value.reduce(
    (sum, item) => sum + item.domain_label_count,
    0
  );

  return {
    space_name: key.replace(/_/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
    key,
    count: totalCount,  
    sessions: []
  };
});

  const recentChats = {
  title: "Views",
  data: [
    {
      items: [
        { id: "graph", chat_name: "Graph", emoji: "🔗" },
        { id: "explorer", chat_name: "Explorer", emoji: "💎" },
        { id: "query", chat_name: "Query", emoji: "{}" }
      ]
    }
  ]
};

  return (
    <Sidebar
      recentChats={recentChats}
      domainChats={spaceDetails}
      showDomainChats={true}

      handleSpaceClickAction={(space) => {
        if (!space?.key) return;

        const mapped = domains[space.key];

        if (!mapped) return;

        dispatch(selectDomain(mapped));
      }}
      showChatHistory={(item) => {
        if (!item?.id) return;

        if (item.id === "graph") dispatch(setView("summary"));
        if (item.id === "explorer") dispatch(setView("nodeDistribution"));
        if (item.id === "query") console.log("Query mode");
      }}

      recentChatActions={true}

      actionDetails={[]}
      actionDetailsIconMap={{
        Default: 'kgviewer',
        SecIcon: 'kgviewer'
      }}
    />
  );
}