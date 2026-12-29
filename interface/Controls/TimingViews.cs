using System;
using System.Windows;
using System.Windows.Media;
using MuWorld.Rhythm;

namespace MuWorld.Controls
{
    internal sealed class WaveformView : FrameworkElement
    {
        // RMS envelope of the bundled original audio, one sample per 1/160 of the track.
        private static readonly byte[] Samples = Convert.FromBase64String(
            "y9TUzNbU1s/b1NfP2NfYztzT2NDc1dbQ29jWz9nW2dTc2tzR3Nrc1t/c3Njd3d7T2t7a2djc3tvS3t7b2N7d39ni4+Xc5ePl3urm5+Pk6Ozj6ujq4ejn6eTo7O3x6/nt8ePl5+Ln4efe5efm5ern6eLo6Obj5uXr5Obo5ubm5O/p6PTt7Oz08vX29fTw8ff+//338vTz+fb08Pf59vPg5A==");
        private readonly RectangleGeometry played = new RectangleGeometry();
        private StreamGeometry bars;
        private Size geometrySize;
        private double time;
        private bool animate;

        internal void SetTime(double seconds, bool active)
        {
            if (Math.Abs(time - seconds) < 0.015 && active == animate) return;
            time = seconds;
            animate = active;
            InvalidateVisual();
        }

        protected override void OnRender(DrawingContext context)
        {
            double width = ActualWidth, height = ActualHeight;
            if (width < 20 || height < 14) return;
            if (bars == null || geometrySize != RenderSize)
            {
                geometrySize = RenderSize;
                bars = new StreamGeometry();
                double step = width / Samples.Length;
                double maxHeight = height - 9;
                using (var path = bars.Open())
                {
                    for (int i = 0; i < Samples.Length; i++)
                    {
                        double amplitude = (Samples[i] - 185d) / 70;
                        double magnitude = maxHeight * Math.Max(0.14, amplitude);
                        double x = i * step, x2 = x + step * 0.69;
                        double y = (maxHeight - magnitude) / 2;
                        path.BeginFigure(new Point(x, y), true, true);
                        path.LineTo(new Point(x2, y), true, false);
                        path.LineTo(new Point(x2, y + magnitude), true, false);
                        path.LineTo(new Point(x, y + magnitude), true, false);
                    }
                }
                bars.Freeze();
            }
            context.DrawGeometry(Theme.Line, null, bars);
            double cursor = Math.Min(width, Math.Max(0, time / Chart.Duration * width));
            if (cursor > 0)
            {
                played.Rect = new Rect(0, 0, cursor, height);
                context.PushClip(played);
                context.DrawGeometry(Theme.Mint, null, bars);
                context.Pop();
                context.DrawRectangle(Theme.Accent, null, new Rect(Math.Min(cursor, width - 2), 0, 2, height - 7));
            }
            int beat = (int)Math.Floor((time - Chart.CalibrationBeatOffset) / Chart.BeatLength + 0.5);
            if (time < Chart.CalibrationPulseAt(beat)) beat--;
            int stepOfBar = beat >= 0 ? beat % 4 : -1;
            double quarter = width / 4;
            for (int i = 0; i < 4; i++)
                context.DrawRectangle(animate && i == stepOfBar ? Theme.Accent : Theme.Line,
                    null, new Rect(i * quarter, height - 4, quarter - 4, 3));
        }
    }

    internal sealed class HitTimingView : FrameworkElement
    {
        internal const int Bins = 25;
        internal const int Middle = Bins / 2;
        private readonly int[] hitCounts;
        private readonly int peak;

        internal HitTimingView(int[] hitCounts)
        {
            this.hitCounts = hitCounts;
            for (int i = 0; i < hitCounts.Length; i++) peak = Math.Max(peak, hitCounts[i]);
        }

        protected override void OnRender(DrawingContext context)
        {
            double width = ActualWidth, height = ActualHeight;
            if (width < 25 || height < 20) return;
            double step = width / hitCounts.Length;
            double center = width * 0.5;
            context.DrawRectangle(Theme.Line, null, new Rect(0, height - 2, width, 1));
            context.DrawRectangle(Theme.Line, null, new Rect(center, 0, 1, height - 2));
            if (peak == 0) return;
            for (int i = 0; i < hitCounts.Length; i++)
            {
                if (hitCounts[i] == 0) continue;
                double size = Math.Max(3, (height - 4) * hitCounts[i] / peak);
                var color = i < Middle ? Theme.Mint : i > Middle ? Theme.Accent : Theme.Text;
                context.DrawRectangle(color, null, new Rect(i * step + 1, height - 3 - size, Math.Max(1, step - 2), size));
            }
        }
    }
}
