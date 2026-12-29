using System;

namespace MuWorld.Rhythm
{
    internal static class InputClock
    {
        private const int HalfTickMilliseconds = 8;
        private const int MaximumQueueMilliseconds = 1000;

        internal static long EstimateTimestamp(long handledAt, long qpcFrequency, int currentTick, int eventTick)
        {
            // WPF input timestamps and TickCount share a coarse wrapping uptime clock.
            // Only backdate by the delay beyond half a typical Windows timer tick.
            uint age = unchecked((uint)(currentTick - eventTick));
            if (age <= HalfTickMilliseconds || age > MaximumQueueMilliseconds) return handledAt;
            return handledAt - (long)Math.Round((age - HalfTickMilliseconds) * (qpcFrequency / 1000d));
        }
    }
}
