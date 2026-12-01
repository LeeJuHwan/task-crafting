export function CountUp({ value, digits = 0, suffix = '' }: { value: number; digits?: number; suffix?: string }) {
  return (
    <>
      {value.toFixed(digits)}
      {suffix}
    </>
  )
}
