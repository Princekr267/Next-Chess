"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import type { BugReportContext } from "@/lib/schemas/bug-report";
import { ReportProblemModal } from "./ReportProblemModal";

interface ReportProblemContextValue {
  openReport: (context?: BugReportContext) => void;
}

const ReportContext = createContext<ReportProblemContextValue>({
  openReport: () => {},
});

export function useReportProblem(): ReportProblemContextValue {
  return useContext(ReportContext);
}

export function ReportProblemProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [initialContext, setInitialContext] = useState<BugReportContext | undefined>(undefined);

  const openReport = useCallback((ctx?: BugReportContext) => {
    setInitialContext(ctx);
    setIsOpen(true);
  }, []);

  const handleClose = useCallback(() => {
    setIsOpen(false);
  }, []);

  return (
    <ReportContext.Provider value={{ openReport }}>
      {children}
      <ReportProblemModal
        isOpen={isOpen}
        initialContext={initialContext}
        onClose={handleClose}
      />
    </ReportContext.Provider>
  );
}
