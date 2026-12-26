import { toServerClock } from "t3-sdk/client-runtime/clock";
import type { EnvironmentId } from "t3-sdk/contracts/baseSchemas";
import { formatWholeSecondsDuration } from "t3-sdk/shared/orchestrationTimingCopy";
import type { M } from "gt-react";

export function formatWorkingTimerNow(
  startIso: string,
  environmentId: EnvironmentId,
  m: M,
): string {
  const startedAtMs = Date.parse(startIso);
  return formatWholeSecondsDuration(toServerClock(environmentId, Date.now()) - startedAtMs, m);
}
