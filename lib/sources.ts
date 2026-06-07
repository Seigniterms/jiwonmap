import type { SourceType as PrismaSourceType } from '@prisma/client';

export const LIVE_SOURCE_TYPES = ['BIZINFO', 'KSTARTUP'] as const satisfies readonly PrismaSourceType[];
export type LiveSourceType = (typeof LIVE_SOURCE_TYPES)[number];

export const PARTIAL_SOURCE_TYPES = ['GOV24', 'SME24', 'MSS_BIZ'] as const satisfies readonly PrismaSourceType[];
export type PartialSourceType = (typeof PARTIAL_SOURCE_TYPES)[number];

export const SCHEMA_ONLY_SOURCE_TYPES = [] as const satisfies readonly PrismaSourceType[];
export type SchemaOnlySourceType = (typeof SCHEMA_ONLY_SOURCE_TYPES)[number];

export const LIVE_SOURCE_LABELS: Record<LiveSourceType, string> = {
  BIZINFO: '기업마당',
  KSTARTUP: 'K-Startup',
};

export const SOURCE_SUPPORT_MATRIX = [
  {
    source: 'BIZINFO',
    status: 'live',
    schema: true,
    typeContract: true,
    uiExposed: true,
    apiExposed: true,
    connectorImplemented: true,
    notes: 'Full end-to-end support via Bizinfo connector and ingest pipeline.',
  },
  {
    source: 'GOV24',
    status: 'partial',
    schema: true,
    typeContract: true,
    uiExposed: false,
    apiExposed: false,
    connectorImplemented: true,
    notes: 'Connector exists, but ingest/UI/API exposure is disabled until a valid 보조금24 service key is configured.',
  },
  {
    source: 'KSTARTUP',
    status: 'live',
    schema: true,
    typeContract: true,
    uiExposed: true,
    apiExposed: true,
    connectorImplemented: true,
    notes: 'Full end-to-end support via K-Startup REST connector and ingest pipeline.',
  },
  {
    source: 'SME24',
    status: 'partial',
    schema: true,
    typeContract: false,
    uiExposed: false,
    apiExposed: false,
    connectorImplemented: false,
    notes: 'Documented as optional future source, but not implemented in runtime code.',
  },
  {
    source: 'MSS_BIZ',
    status: 'implemented-gated',
    schema: true,
    typeContract: true,
    uiExposed: false,
    apiExposed: false,
    connectorImplemented: true,
    notes: 'Connector exists for the REST/XML API, but ingest/UI/API exposure is gated until field mapping and quota constraints are validated.',
  },
] as const;

export function isLiveSourceType(value: string): value is LiveSourceType {
  return LIVE_SOURCE_TYPES.includes(value as LiveSourceType);
}
