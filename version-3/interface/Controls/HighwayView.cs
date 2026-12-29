using System;
using System.Diagnostics;
using System.Globalization;
using System.Windows;
using System.Windows.Media;
using MuWorld.Rhythm;

namespace MuWorld.Controls
{
    internal sealed class HighwayView : FrameworkElement
    {
        private const double KeyDeckHeight = 43;
        private const double FeedbackHeight = 33;
        private const double ReceptorClearance = 13;
        private const double HitPulseSeconds = 0.17;
        private const double HorizonScale = 0.72;
        private static readonly Brush LaneA = Tint(224, 0x111523);
        private static readonly Brush LaneB = Tint(228, 0x141826);
        private static readonly Brush Deck = Tint(215, 0x0D101A);
        private static readonly Brush KeyBase = Theme.Ink(0x1A1E2E);
        private static readonly Brush LitInk = Theme.Ink(0x10131F);
        private static readonly Brush TextInk = Theme.Ink(0xF2F0F8);
        private static readonly Brush QuietText = Theme.Ink(0xB9BED3);
        private static readonly Brush Reflection = Tint(210, 0xEFF2FA);
        private static readonly Brush MissInk = Theme.Ink(0xF194A3);
        private static readonly Brush Blue = Theme.Ink(0x9AC4EE);
        private static readonly Brush BlueDeep = Theme.Ink(0x51729C);
        private static readonly Brush BlueHold = Theme.Ink(0x31465E);
        private static readonly Brush Lavender = Theme.Ink(0xC7BBF6);
        private static readonly Brush LavenderDeep = Theme.Ink(0x706893);
        private static readonly Brush LavenderHold = Theme.Ink(0x453B62);
        private static readonly Pen Divider = LinePen(Theme.Ink(0x373E55), 1);
        private static readonly Pen Rail = LinePen(Theme.Ink(0x505A76), 1);
        private static readonly Pen SideMotion = LinePen(Theme.Ink(0x67769B), 1);
        private static readonly Pen KeyBorder = LinePen(Theme.Ink(0x4A5068), 1);

        private readonly DrawingVisual cabinet = new DrawingVisual();
        private readonly DrawingVisual action = new DrawingVisual();
        private readonly ChartNote[] notes;
        private readonly string[] labels;
        private readonly bool[] held;
        private readonly double travel;
        private readonly HitPulse[] pulses;
        private readonly FormattedText[] keyText;
        private readonly FormattedText[] activeKeyText;
        private int firstNote;
        private double previousTime;
        private string lastJudgment;
        private FormattedText judgmentText, comboText, comboLabel;
        private int lastCombo = -1;
        private double dpi;
        private Size drawnSize;
        private Geometry noteClip;

        private struct LaneSpan
        {
            internal double Left, Width;

            internal double Edge(int lane) { return Left + lane * Width; }
        }

        private struct HitPulse
        {
            internal double Timestamp;
            internal Grade Grade;
        }

        internal HighwayView(ChartNote[] notes, string[] labels, bool[] held, double speed)
        {
            this.notes = notes;
            this.labels = labels;
            this.held = held;
            travel = 1.72 / speed;
            pulses = new HitPulse[labels.Length];
            keyText = new FormattedText[labels.Length];
            activeKeyText = new FormattedText[labels.Length];
            AddVisualChild(cabinet);
            AddVisualChild(action);
            MotionEnabled = true;
            Focusable = false;
            ClipToBounds = true;
        }

        internal bool MotionEnabled { get; set; }

        internal void PulseHit(int lane, Grade grade, double timestamp)
        {
            if (lane >= 0 && lane < pulses.Length)
                pulses[lane] = new HitPulse { Timestamp = timestamp, Grade = grade };
        }

        protected override int VisualChildrenCount { get { return 2; } }

        protected override Visual GetVisualChild(int index)
        {
            if (index == 0) return cabinet;
            if (index == 1) return action;
            throw new ArgumentOutOfRangeException("index");
        }

        internal int LaneAt(Point point)
        {
            double left = BoardInset(ActualWidth);
            double width = ActualWidth - 2 * left;
            if (point.Y < ActualHeight - KeyDeckHeight - 1 || point.Y > ActualHeight
                || point.X < left || point.X >= left + width) return -1;
            return (int)((point.X - left) / width * labels.Length);
        }

        internal void Render(double time, string lastGrade, int combo)
        {
            double width = ActualWidth, height = ActualHeight;
            if (width < 140 || height < 150) return;
            double left = BoardInset(width), board = width - 2 * left;
            double laneWidth = board / labels.Length;
            double line = height - KeyDeckHeight - FeedbackHeight - ReceptorClearance;
            double rate = line / travel;
            double visibleUntil = time + travel;
            double currentDpi = VisualTreeHelper.GetDpi(this).PixelsPerDip;
            if (dpi != currentDpi)
            {
                dpi = currentDpi;
                Array.Clear(keyText, 0, keyText.Length);
                Array.Clear(activeKeyText, 0, activeKeyText.Length);
                lastJudgment = null;
                lastCombo = -1;
                comboLabel = MakeText("COMBO", 10, QuietText, Theme.MonoFont, true);
            }
            var size = new Size(width, height);
            if (drawnSize != size)
            {
                drawnSize = size;
                DrawCabinet(width, height, left, laneWidth, line);
            }

            // Preview loops can rewind. Retain enough history for resize and late judgment.
            if (time < previousTime) firstNote = 0;
            previousTime = time;
            while (firstNote < notes.Length && (Resolved(notes[firstNote])
                || (notes[firstNote].EndTime ?? notes[firstNote].Time) < time - 0.4)) firstNote++;

            using (var context = action.RenderOpen())
            {
                if (MotionEnabled) DrawSideMotion(context, time, left, laneWidth, line);
                double now = Stopwatch.GetTimestamp() / (double)Stopwatch.Frequency;
                for (int lane = 0; lane < labels.Length; lane++)
                {
                    double x = left + lane * laneWidth;
                    DrawLaneInput(context, lane, x, laneWidth, line, now);
                    DrawKey(context, lane, x, laneWidth, height - KeyDeckHeight);
                }

                context.PushClip(noteClip);
                for (int index = firstNote; index < notes.Length; index++)
                {
                    var note = notes[index];
                    if (note.Time > visibleUntil + 0.025) break;
                    if (!Resolved(note)) DrawNote(context, note, time, left, laneWidth, line, rate);
                }
                context.Pop();

                DrawReceptors(context, left, laneWidth, line);
                DrawFeedback(context, left, board, line + ReceptorClearance, lastGrade, combo);
            }
        }

        private static double BoardInset(double width)
        {
            return Math.Max(10, width * 0.058);
        }

        private void DrawCabinet(double width, double height, double left, double laneWidth, double line)
        {
            double board = width - 2 * left;
            double playHeight = line + ReceptorClearance;
            double keysTop = height - KeyDeckHeight;
            var top = ProjectLanes(left, laneWidth, 0, line);
            noteClip = Polygon(new Point(top.Left, 0), new Point(top.Edge(labels.Length), 0),
                new Point(left + board, line), new Point(left + board, playHeight),
                new Point(left, playHeight), new Point(left, line));

            using (var context = cabinet.RenderOpen())
            {
                // Transparent outside the lanes keeps the scene behind the board visible.
                context.DrawRectangle(Brushes.Transparent, null, new Rect(0, 0, width, height));
                context.PushClip(noteClip);
                for (int lane = 0; lane < labels.Length; lane++)
                {
                    double x = left + lane * laneWidth;
                    var surface = Polygon(new Point(top.Edge(lane), 0), new Point(top.Edge(lane + 1), 0),
                        new Point(x + laneWidth, line), new Point(x + laneWidth, playHeight),
                        new Point(x, playHeight), new Point(x, line));
                    context.DrawGeometry(lane % 2 == 0 ? LaneA : LaneB, null, surface);
                    if (lane > 0) context.DrawLine(Divider, new Point(top.Edge(lane), 0), new Point(x, line));
                }
                context.Pop();
                context.DrawLine(Rail, new Point(top.Left, 0), new Point(left, line));
                context.DrawLine(Rail, new Point(top.Edge(labels.Length), 0), new Point(left + board, line));
                context.DrawRectangle(Deck, null, new Rect(left, playHeight, board, height - playHeight));
                context.DrawLine(Divider, new Point(left, keysTop), new Point(left + board, keysTop));
            }
        }

        private LaneSpan ProjectLanes(double left, double laneWidth, double y, double line)
        {
            double progress = Math.Max(0, Math.Min(1, y / line));
            double projectedWidth = laneWidth * (HorizonScale + (1 - HorizonScale) * progress);
            return new LaneSpan { Left = left + (laneWidth - projectedWidth) * labels.Length / 2,
                Width = projectedWidth };
        }

        private void DrawSideMotion(DrawingContext context, double time, double left, double laneWidth, double line)
        {
            // The side streaks travel with the scene and stay out of the playable lanes.
            // There are no moving grid lines inside the note track.
            double cycle = time * 0.65;
            double pulse = AudiblePulse(time);
            for (int index = 0; index < 3; index++)
            {
                double progress = cycle + index / 3d;
                progress -= Math.Floor(progress);
                double topY = line * (0.08 + progress * progress * 0.8);
                double bottomY = Math.Min(line - 2, topY + 7 + 19 * progress);
                var top = ProjectLanes(left, laneWidth, topY, line);
                var bottom = ProjectLanes(left, laneWidth, bottomY, line);
                double near = 8 + 3 * progress;
                context.PushOpacity(progress * (1 - progress) * (1.7 + 0.6 * pulse));
                context.DrawLine(SideMotion, new Point(top.Left - near, topY), new Point(bottom.Left - near, bottomY));
                context.DrawLine(SideMotion, new Point(top.Edge(labels.Length) + near, topY),
                    new Point(bottom.Edge(labels.Length) + near, bottomY));
                context.Pop();
            }
        }

        private static double AudiblePulse(double time)
        {
            if (time < Chart.CalibrationBeatOffset) return 0;
            int beat = (int)((time - Chart.CalibrationBeatOffset) / Chart.BeatLength);
            double latest = Chart.CalibrationPulseAt(beat);
            double next = Chart.CalibrationPulseAt(beat + 1);
            if (next <= time) latest = next;
            else if (latest > time && beat > 0) latest = Chart.CalibrationPulseAt(beat - 1);
            return time < latest ? 0 : Math.Max(0, 1 - (time - latest) / 0.09);
        }

        private void DrawLaneInput(DrawingContext context, int lane, double x, double laneWidth,
            double line, double now)
        {
            var color = LaneColor(lane);
            if (held[lane])
            {
                context.PushOpacity(0.10);
                context.DrawRectangle(color, null, new Rect(x + 2, line - 13, laneWidth - 4, 22));
                context.Pop();
            }
            var pulse = pulses[lane];
            double age = now - pulse.Timestamp;
            if (!MotionEnabled || pulse.Timestamp <= 0 || age < 0 || age >= HitPulseSeconds) return;

            double fade = 1 - age / HitPulseSeconds;
            bool missed = pulse.Grade == Grade.Miss;
            context.PushOpacity(fade * 0.72);
            double y = missed ? line + 5 : line + 3 + age * 46;
            context.DrawRectangle(missed ? MissInk : color, null, new Rect(x + 7, y, laneWidth - 14, 1));
            context.Pop();
        }

        private void DrawKey(DrawingContext context, int lane, double x, double laneWidth, double top)
        {
            var color = LaneColor(lane);
            double keyLeft = x + 4, width = laneWidth - 8;
            bool lit = held[lane];
            context.DrawRoundedRectangle(lit ? color : KeyBase, KeyBorder, new Rect(keyLeft, top + 6, width, 30), 3, 3);
            var text = lit ? activeKeyText[lane] : keyText[lane];
            if (text == null)
            {
                text = MakeText(KeyLegend(labels[lane]), 14, lit ? LitInk : TextInk, Theme.MonoFont, true);
                if (lit) activeKeyText[lane] = text;
                else keyText[lane] = text;
            }
            DrawCentered(context, text, x + laneWidth / 2, top + 21);
        }

        private void DrawNote(DrawingContext context, ChartNote note, double time, double left,
            double laneWidth, double line, double rate)
        {
            bool holding = note.State == NoteState.Holding;
            double y = holding ? line : line - (note.Time - time) * rate;
            var headSpan = ProjectLanes(left, laneWidth, y, line);
            double width = headSpan.Width * 0.79;
            double x = headSpan.Edge(note.Lane) + (headSpan.Width - width) / 2;
            double halfHeight = 2.5 + Math.Max(0, Math.Min(1, y / line)) * 1.4;
            var color = LaneColor(note.Lane);
            var deep = DeepLaneColor(note.Lane);
            if (note.EndTime.HasValue)
            {
                double tail = line - (note.EndTime.Value - time) * rate;
                double top = Math.Max(0, tail);
                if (y > top)
                {
                    var tailSpan = ProjectLanes(left, laneWidth, top, line);
                    double topLeft = tailSpan.Edge(note.Lane) + tailSpan.Width * 0.3;
                    double topRight = tailSpan.Edge(note.Lane) + tailSpan.Width * 0.7;
                    double headLeft = headSpan.Edge(note.Lane) + headSpan.Width * 0.3;
                    double headRight = headSpan.Edge(note.Lane) + headSpan.Width * 0.7;
                    var stem = Polygon(new Point(topLeft, top), new Point(topRight, top),
                        new Point(headRight, y), new Point(headLeft, y));
                    var fill = holding ? deep : note.Lane % 2 == 0 ? LavenderHold : BlueHold;
                    context.DrawGeometry(fill, null, stem);
                    context.DrawLine(Divider, new Point(topLeft, top), new Point(headLeft, y));
                    context.DrawLine(Divider, new Point(topRight, top), new Point(headRight, y));
                    if (tail >= 0)
                        context.DrawRoundedRectangle(color, null, new Rect(topLeft, tail - 1.5, topRight - topLeft, 3), 1, 1);
                }
            }

            // The midpoint and receptor share this y coordinate when note.Time == time.
            context.DrawRoundedRectangle(deep, null, new Rect(x - 1, y - halfHeight - 1, width + 2, halfHeight * 2 + 2), 2, 2);
            context.DrawRoundedRectangle(color, null, new Rect(x, y - halfHeight, width, halfHeight * 2), 2, 2);
        }

        private void DrawReceptors(DrawingContext context, double left, double laneWidth, double line)
        {
            for (int lane = 0; lane < labels.Length; lane++)
            {
                double x = left + lane * laneWidth + 3;
                double width = laneWidth - 6;
                var color = LaneColor(lane);
                context.DrawRectangle(held[lane] ? color : Reflection, null, new Rect(x, line - 0.7, width, 1.4));
                context.DrawRectangle(color, null, new Rect(x, line - 3, 1, 5));
                context.DrawRectangle(color, null, new Rect(x + width - 1, line - 3, 1, 5));
            }
        }

        private void DrawFeedback(DrawingContext context, double left, double board, double top, string grade, int combo)
        {
            bool hasCombo = combo >= 2;
            if (grade != null)
            {
                if (grade != lastJudgment)
                {
                    lastJudgment = grade;
                    var color = grade == "MISS" ? MissInk : grade == "PERFECT" ? Lavender : Blue;
                    judgmentText = MakeText(grade, 15, color, Theme.MonoFont, true);
                }
            }
            if (hasCombo && lastCombo != combo)
            {
                lastCombo = combo;
                comboText = MakeText(combo.ToString(CultureInfo.InvariantCulture), 21, TextInk, Theme.MonoFont, true);
            }
            double centerY = top + FeedbackHeight / 2;
            if (grade != null)
                DrawCentered(context, judgmentText, left + board * 0.32, centerY);
            if (!hasCombo) return;
            double groupWidth = comboText.Width + comboLabel.Width + 7;
            double x = left + board * 0.68 - groupWidth / 2;
            context.DrawText(comboText, new Point(x, centerY - comboText.Height / 2));
            context.DrawText(comboLabel, new Point(x + comboText.Width + 7, centerY - comboLabel.Height / 2 + 1));
        }

        private Brush LaneColor(int lane)
        {
            return lane % 2 == 0 ? Lavender : Blue;
        }

        private static string KeyLegend(string key)
        {
            if (key.Length == 2 && key[0] == 'D' && char.IsDigit(key[1])) return key.Substring(1);
            if (key.StartsWith("NumPad", StringComparison.Ordinal)) return "N" + key.Substring(6);
            if (key == "OemComma") return ",";
            if (key == "OemPeriod") return ".";
            if (key == "OemSemicolon" || key == "Oem1") return ";";
            return key;
        }

        private Brush DeepLaneColor(int lane)
        {
            return lane % 2 == 0 ? LavenderDeep : BlueDeep;
        }

        private static void DrawCentered(DrawingContext context, FormattedText text, double x, double y)
        {
            context.DrawText(text, new Point(x - text.Width / 2, y - text.Height / 2));
        }

        private static bool Resolved(ChartNote note)
        {
            return note.State == NoteState.Hit || note.State == NoteState.Miss;
        }

        private FormattedText MakeText(string text, double size, Brush color, FontFamily font, bool bold)
        {
            return new FormattedText(text, CultureInfo.InvariantCulture, FlowDirection.LeftToRight,
                new Typeface(font, FontStyles.Normal, bold ? FontWeights.Bold : FontWeights.Normal, FontStretches.Normal),
                size, color, dpi);
        }

        private static StreamGeometry Polygon(params Point[] points)
        {
            var geometry = new StreamGeometry();
            using (var path = geometry.Open())
            {
                path.BeginFigure(points[0], true, true);
                for (int i = 1; i < points.Length; i++) path.LineTo(points[i], true, false);
            }
            geometry.Freeze();
            return geometry;
        }

        private static Brush Tint(byte alpha, uint color)
        {
            var brush = new SolidColorBrush(Color.FromArgb(alpha, (byte)(color >> 16), (byte)(color >> 8), (byte)color));
            brush.Freeze();
            return brush;
        }

        private static Pen LinePen(Brush brush, double thickness)
        {
            var pen = new Pen(brush, thickness);
            pen.Freeze();
            return pen;
        }

    }
}
