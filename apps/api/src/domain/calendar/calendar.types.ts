export interface ShiftConfig {
  id: string
  name: string
  startTime: string    // "06:00"
  endTime: string      // "14:00" — si endTime < startTime cruza medianoche
  days: number[]       // 0=Dom … 6=Sáb
  lunchStart: string | null
  lunchEnd: string | null
}

export interface WorkCalendar {
  shifts: ShiftConfig[]
  holidays: Date[]
}
