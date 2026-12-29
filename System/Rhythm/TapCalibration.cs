using System;

namespace MuWorld.Rhythm
{
    public struct CalibrationResult
    {
        public readonly double OffsetMilliseconds;
        public readonly double JitterMilliseconds;
        public readonly int AcceptedTaps;

        internal CalibrationResult(double offset, double jitter, int accepted)
        {
            OffsetMilliseconds = offset;
            JitterMilliseconds = jitter;
            AcceptedTaps = accepted;
        }
    }

    public sealed class TapCalibration
    {
        public const int WarmupBeats = 4;
        public const int TargetTaps = 12;
        public const int MeasurementBeats = 20;
        public const double EndTime = Chart.CalibrationBeatOffset + (WarmupBeats + MeasurementBeats - 0.5) * Chart.BeatLength;
        private const double MaxTapOffset = 0.200;
        private const double MaxMedianDeviationMs = 24;
        private const int MinimumAcceptedTaps = 9;
        private const double MinimumOutlierDistanceMs = 12;
        private const double NormalMadScale = 1.4826;
        private const double OutlierSigma = 3;
        private readonly bool[] beatTapped = new bool[MeasurementBeats];
        private readonly double[] taps = new double[TargetTaps];

        public int TapCount { get; private set; }
        public bool Complete { get { return TapCount == TargetTaps; } }

        public bool RegisterTap(double songSeconds)
        {
            if (Complete || double.IsNaN(songSeconds) || double.IsInfinity(songSeconds))
                return false;
            var beatPosition = (songSeconds - Chart.CalibrationBeatOffset) / Chart.BeatLength;
            if (beatPosition < WarmupBeats - 0.5 || songSeconds >= EndTime)
                return false;
            var beat = (int)Math.Floor(beatPosition + 0.5);
            var index = beat - WarmupBeats;
            if (index < 0 || index >= beatTapped.Length || beatTapped[index])
                return false;

            var delta = songSeconds - Chart.CalibrationPulseAt(beat);
            if (Math.Abs(delta) > MaxTapOffset)
                return false;
            beatTapped[index] = true;
            taps[TapCount++] = delta * 1000;
            return true;
        }

        public bool TryGetResult(out CalibrationResult result)
        {
            result = default(CalibrationResult);
            if (!Complete) return false;

            var clean = (double[])taps.Clone();
            Array.Sort(clean);
            var median = MedianOfSorted(clean, clean.Length);
            var deviations = new double[TargetTaps];
            var deviation = MedianDeviation(clean, clean.Length, median, deviations);
            if (deviation > MaxMedianDeviationMs) return false;

            // The median and median absolute deviation remain useful with a few off-beat taps.
            var limit = Math.Max(MinimumOutlierDistanceMs, OutlierSigma * NormalMadScale * deviation);
            var count = 0;
            foreach (var tap in clean)
            {
                if (Math.Abs(tap - median) <= limit)
                    clean[count++] = tap;
            }
            if (count < MinimumAcceptedTaps) return false;

            median = MedianOfSorted(clean, count);
            deviation = MedianDeviation(clean, count, median, deviations);
            result = new CalibrationResult(median, deviation, count);
            return true;
        }

        private static double MedianDeviation(double[] values, int count, double median, double[] deviations)
        {
            for (var index = 0; index < count; index++)
                deviations[index] = Math.Abs(values[index] - median);
            Array.Sort(deviations, 0, count);
            return MedianOfSorted(deviations, count);
        }

        private static double MedianOfSorted(double[] values, int count)
        {
            var middle = count / 2;
            return count % 2 == 0 ? (values[middle - 1] + values[middle]) / 2 : values[middle];
        }
    }
}
