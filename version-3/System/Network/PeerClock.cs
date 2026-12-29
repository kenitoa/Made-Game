using System;

namespace MuWorld.Network
{
    internal sealed class PeerClock
    {
        private const int SampleCount = 8;
        private const int MinimumSamples = 6;
        private const double FreshnessSeconds = 12;
        internal const double MaximumUncertaintySeconds = 0.035;

        private struct Sample
        {
            internal double Arrival;
            internal double Delay;
            internal double Offset;
        }

        private readonly Sample[] samples = new Sample[SampleCount];
        private int sampleIndex;
        private int count;

        internal void Add(double sent, double remoteReceived, double remoteSent, double received)
        {
            // Four timestamps separate the transit time from the peer's processing time.
            // https://datatracker.ietf.org/doc/html/rfc5905#section-8
            double delay = (received - sent) - (remoteSent - remoteReceived);
            double offset = ((remoteReceived - sent) + (remoteSent - received)) / 2;
            if (sent > received || remoteReceived > remoteSent || delay < -0.001 || delay > 1
                || !IsFinite(delay) || !IsFinite(offset))
                return;

            samples[sampleIndex] = new Sample
            {
                Arrival = received,
                Delay = Math.Max(0, delay),
                Offset = offset
            };
            sampleIndex = (sampleIndex + 1) % SampleCount;
            count = Math.Min(count + 1, SampleCount);
        }

        internal bool Estimate(double now, out double offset, out double delay, out double uncertainty)
        {
            offset = 0;
            delay = double.PositiveInfinity;
            uncertainty = double.PositiveInfinity;
            int fresh = 0;
            for (int index = 0; index < count; index++)
            {
                Sample sample = samples[index];
                if (now - sample.Arrival > FreshnessSeconds) continue;
                fresh++;
                if (sample.Delay >= delay) continue;
                delay = sample.Delay;
                offset = sample.Offset;
            }
            if (fresh < MinimumSamples) return false;

            double jitter = 0;
            for (int index = 0; index < count; index++)
            {
                Sample sample = samples[index];
                if (now - sample.Arrival > FreshnessSeconds || sample.Delay > delay + 0.015) continue;
                jitter = Math.Max(jitter, Math.Abs(sample.Offset - offset));
            }
            uncertainty = delay / 2 + jitter;
            return uncertainty <= MaximumUncertaintySeconds;
        }

        internal static bool IsFinite(double value)
        {
            return !double.IsNaN(value) && !double.IsInfinity(value);
        }
    }
}
