using System;
using System.Diagnostics;
using System.Windows;
using System.Windows.Media;
using System.Windows.Threading;
using MuWorld.Rhythm;

namespace MuWorld.Controls
{
    internal sealed class StageBackdrop : FrameworkElement
    {
        private static readonly Brush LeftWash = Wash(Color.FromArgb(62, 73, 78, 161));
        private static readonly Brush RightWash = Wash(Color.FromArgb(54, 116, 83, 164));
        private static readonly Brush PulseWash = Wash(Color.FromArgb(66, 138, 118, 213));
        private static readonly Pen GroundLine = Stroke(0x514B70);
        private static readonly Pen EdgeLine = Stroke(0x615878);
        private readonly Stopwatch clock = new Stopwatch();
        private readonly DispatcherTimer timer;
        private readonly Func<double> playbackPosition;

        internal StageBackdrop(Func<double> playbackPosition)
        {
            this.playbackPosition = playbackPosition;
            IsHitTestVisible = false;
            Focusable = false;
            ClipToBounds = true;
            timer = new DispatcherTimer(DispatcherPriority.Background) { Interval = TimeSpan.FromMilliseconds(42) };
            timer.Tick += OnTick;
        }

        internal void SetMotion(bool active)
        {
            if (active == timer.IsEnabled) return;
            if (active) { clock.Start(); timer.Start(); }
            else { timer.Stop(); clock.Stop(); }
            InvalidateVisual();
        }

        private void OnTick(object sender, EventArgs args) { InvalidateVisual(); }

        protected override void OnRender(DrawingContext context)
        {
            double width = ActualWidth, height = ActualHeight;
            if (width < 10 || height < 10) return;
            double seconds = timer.IsEnabled ? clock.Elapsed.TotalSeconds : 0;
            double center = width / 2;
            double horizon = height * 0.64;
            double travel = height - horizon;

            context.DrawRectangle(Theme.Background, null, new Rect(0, 0, width, height));
            context.DrawEllipse(LeftWash, null, new Point(width * (0.14 + Math.Sin(seconds * 0.31) * 0.13), height * 0.77),
                width * 0.49, height * 0.49);
            context.DrawEllipse(RightWash, null, new Point(width * (0.86 + Math.Cos(seconds * 0.26) * 0.12), height * 0.71),
                width * 0.46, height * 0.47);

            const int lines = 8;
            // Perspective lines travel toward the bottom edge at a constant phase.
            double shift = (seconds * 0.31) % 1;
            for (int index = 0; index < lines; index++)
            {
                double depth = (index + shift) / lines;
                double y = horizon + depth * depth * travel;
                double outside = width * (0.34 - depth * 0.19);
                context.PushOpacity(0.26 * Math.Sin(Math.PI * depth));
                context.DrawLine(GroundLine, new Point(0, y + width * 0.014), new Point(outside, y));
                context.DrawLine(GroundLine, new Point(width - outside, y), new Point(width, y + width * 0.014));
                context.Pop();
            }

            double drift = Math.Sin(seconds * 0.48) * width * 0.038;
            context.PushOpacity(0.24);
            context.DrawLine(EdgeLine, new Point(width * 0.36 + drift, horizon), new Point(width * 0.07 + drift, height));
            context.DrawLine(EdgeLine, new Point(width * 0.65 + drift, horizon), new Point(width * 0.95 + drift, height));
            context.Pop();

            if (!timer.IsEnabled) return;
            double time = playbackPosition();
            if (double.IsNaN(time) || time < Chart.CalibrationBeatOffset) return;
            int beat = (int)Math.Floor((time - Chart.CalibrationBeatOffset) / Chart.BeatLength + 0.5);
            double beatAge = time - Chart.CalibrationPulseAt(beat);
            double pulse = beatAge >= 0 ? Math.Max(0, 1 - beatAge / 0.125) : 0;
            if (pulse <= 0) return;
            context.PushOpacity(pulse * 0.6);
            context.DrawEllipse(PulseWash, null, new Point(center, height * 0.88), width * 0.39, height * 0.13);
            context.Pop();
        }

        private static Brush Wash(Color color)
        {
            var brush = new RadialGradientBrush(color, Color.FromArgb(0, color.R, color.G, color.B));
            brush.Freeze();
            return brush;
        }

        private static Pen Stroke(uint color)
        {
            var pen = new Pen(Theme.Ink(color), 1);
            pen.Freeze();
            return pen;
        }
    }
}
