export type EngineId = 'ME-PORT' | 'ME-STBD' | 'AUX-1' | 'AUX-2' | 'AUX-3'

export type EngineClass = 'main' | 'auxiliary'

// Watch-log status of one engine row. Explicit (not derived from the time window) so a typed
// cut-off time never flips the chip: Operated rows keep their status while a stop is entered.
export type EngineStatus = 'operated' | 'no-operation' | 'standby'

export interface EngineLog {
  id: string
  engineId: EngineId
  engineClass: EngineClass
  label: string
  date: string
  status: EngineStatus
  timeStart: string | null
  timeStop: string | null
  rpm: number
  oilPressure: number
  waterTemp: number
  fuelRobStart: number
  fuelRobStop: number
  lubeOilAdded: number
  fwCoolantAdded: number
  meterPrevious: number
  meterCurrent: number
  // PMS epoch base: the lifetime-meter reading at the last 12,000-Hour Drydocking
  // sign-off. The PMS odometer (elapsed) = display meter − this base, and the base
  // only moves when the drydock routine is signed off (odometer resets to 0).
  lastDrydockMeter: number
}

export type WatchLogStatus = 'verified' | 'pending'

export type WatchLogReviewStatus = 'draft' | 'pending' | 'approved' | 'returned'

export interface WatchLogSummary {
  id: string
  date: string
  timeRange: string
  preparedBy: string
  status: WatchLogStatus
}

export interface WatchLogHistoryEntry {
  id: string
  dateISO: string
  timeRange: string
  preparedBy: string
  totalRunningHours: number
  fuelConsumed: number
  status: WatchLogStatus
}
