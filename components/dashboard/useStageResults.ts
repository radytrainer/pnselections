"use client";

import { useEffect, useState } from "react";
import { useRole } from "@/hooks/useRole";
import type { StageResults } from "@/features/dashboard/stageStats";
import { getStageResults } from "@/services/dashboardService";

/** Same roles as the API (GET /dashboard/stage-results). */
const ROLES = ["super_admin", "program_manager", "selection_team"];

/** Interview + home visit rows for the dashboard cards (one shared request). */
export function useStageResults() {
  const { role } = useRole();
  const allowed = !!role && ROLES.includes(role);
  const [data, setData] = useState<StageResults | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!allowed) return;
    let alive = true;
    getStageResults()
      .then((d) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [allowed]);

  return { allowed, data, failed };
}
