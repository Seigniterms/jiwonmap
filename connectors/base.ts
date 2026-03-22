/**
 * 커넥터 기본 인터페이스 및 추상 클래스
 */

import type { Connector, RawRecord, NormalizedItem, SourceType } from '../types/index.ts';
import { makeFingerprint } from '../lib/utils/fingerprint.ts';
import { normalizeTitle } from '../lib/utils/normalize.ts';

export abstract class BaseConnector implements Connector {
  abstract source: SourceType;

  /**
   * 모든 데이터를 가져옵니다 (페이지네이션 처리)
   */
  abstract fetchAll(params: { since?: Date }): AsyncGenerator<RawRecord>;

  /**
   * 원본 데이터를 표준 스키마로 정규화합니다
   */
  abstract normalize(raw: RawRecord): NormalizedItem;

  /**
   * 공통 유틸리티: 제목 정규화
   */
  protected normalizeTitle(title: string): string {
    return normalizeTitle(title);
  }

  /**
   * 공통 유틸리티: fingerprint 생성
   */
  protected generateFingerprint(
    title: string,
    agency?: string,
    applyPeriod?: string
  ): string {
    return makeFingerprint([title, agency, applyPeriod]);
  }
}

