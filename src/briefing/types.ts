export type StagingKind = 'bj' | 'hk' | 'bond' | 'reits';
export type EventPhase = 'apply' | 'listed';

export interface StagingEvent {
  kind: StagingKind;
  code: string;
  name: string;
  /** 上海自然日，格式 YYYY-MM-DD。 */
  date: string;
  phase: EventPhase;
}

export interface OptionExpiry {
  label: string;
  /** 上海自然日，格式 YYYY-MM-DD。 */
  expireDate: string;
  remainderDays: number;
}

export interface SourceFailure {
  source: string;
  message: string;
}

export interface Briefing {
  today: string;
  options: OptionExpiry[];
  events: StagingEvent[];
  failures: SourceFailure[];
}
