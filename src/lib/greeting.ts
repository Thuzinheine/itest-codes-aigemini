/**
 * Time-of-day greeting for the Home screen. Uses the device's local clock:
 * morning < 12:00, afternoon 12:00–16:59, evening 17:00 onward.
 */
export function greetingForHour(hour: number, language: "mm" | "en"): string {
  if (language === "en") {
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  }
  if (hour < 12) return "မင်္ဂလာနံနက်ခင်းပါ";
  if (hour < 17) return "မင်္ဂလာနေ့လည်ခင်းပါ";
  return "မင်္ဂလာညနေခင်းပါ";
}
