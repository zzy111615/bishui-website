import { DEMO_END, WATER_BODIES, getObservations, summarize, trend, type DemoState } from "./demo.ts";

export type PublicSummary = ReturnType<typeof summarize>;
export type PublicWaterSnapshot = {
  waterId: string;
  summary: PublicSummary;
  zones: { zoneId: string; summary: PublicSummary }[];
  trend: ReturnType<typeof trend>;
  notice: { text: string; publishedAt: string } | null;
};
export type PublicSnapshot = {
  version: 1;
  publishedAt: string;
  period: { days: 7; start: string; end: string };
  waters: PublicWaterSnapshot[];
};
export type PublicEnvelope = { snapshot: PublicSnapshot | null; revision: number };
export type PublicationEnvelope = PublicEnvelope & { sourceRevision: number; sourceWorkspaceId: string };

export function createPublicSnapshot(state: DemoState, publishedAt: string): PublicSnapshot {
  return {
    version: 1,
    publishedAt,
    period: { days: 7, start: `${trend([], 7)[0].date}T00:00:00+08:00`, end: DEMO_END },
    waters: WATER_BODIES.map(water => {
      const observations = getObservations(state, water.id, 7);
      const notice = state.notices.find(item => item.waterId === water.id);
      return {
        waterId: water.id,
        summary: summarize(observations),
        zones: water.zones.map(zone => ({ zoneId: zone.id, summary: summarize(observations.filter(item => item.zoneId === zone.id)) })),
        trend: trend(observations, 7),
        notice: notice?.published?.trim() && notice.publishedAt ? { text: notice.published, publishedAt: notice.publishedAt } : null,
      };
    }),
  };
}
