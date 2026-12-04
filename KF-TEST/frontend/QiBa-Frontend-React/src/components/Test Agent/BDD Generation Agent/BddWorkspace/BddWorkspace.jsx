import React from "react";
import BddIngestPanel from "./BddIngestPanel";

export default function BddWorkspace({ backToHome }) {
  return <BddIngestPanel onBack={backToHome} />;
}
