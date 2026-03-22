import type { SourceType as PrismaSourceType } from '@prisma/client';

export const LIVE_SOURCE_TYPES = ['BIZINFO', 'GOV24'] as const satisfies readonly PrismaSourceType[];
export type LiveSourceType = (typeof LIVE_SOURCE_TYPES)[number];

export const PARTIAL_SOURCE_TYPES = ['KSTARTUP', 'SME24'] as const satisfies readonly PrismaSourceType[];
export type PartialSourceType = (typeof PARTIAL_SOURCE_TYPES)[number];

export const SCHEMA_ONLY_SOURCE_TYPES = ['MSS_BIZ'] as const satisfies readonly PrismaSourceType[];
export type SchemaOnlySourceType = (typeof SCHEMA_ONLY_SOURCE_TYPES)[number];

export const LIVE_SOURCE_LABELS: Record<LiveSourceType, string> = {
  BIZINFO: '기업마당',
  GOV24: '보조금24',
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
    status: 'live',
    schema: true,
    typeContract: true,
    uiExposed: true,
    apiExposed: true,
    connectorImplemented: true,
    notes: 'Full end-to-end support via Gov24 connector and ingest pipeline.',
  },
  {
    source: 'KSTARTUP',
    status: 'partial',
    schema: true,
    typeContract: false,
    uiExposed: false,
    apiExposed: false,
    connectorImplemented: false,
    notes: 'Mentioned in PRD/README as future source, but not implemented in runtime code.',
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
    status: 'schema-only',
    schema: true,
    typeContract: false,
    uiExposed: false,
    apiExposed: false,
    connectorImplemented: false,
    notes: 'Exists only in Prisma enum; not wired into app, docs, or connectors.',
  },
] as const;

export function isLiveSourceType(value: string): value is LiveSourceType {
  return LIVE_SOURCE_TYPES.includes(value as LiveSourceType);
}
