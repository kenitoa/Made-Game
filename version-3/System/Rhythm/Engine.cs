using System;

namespace MuWorld.Rhythm
{
    public enum Grade { Perfect, Great, Good, Miss }

    public struct Judgment
    {
        public readonly Grade Grade;
        public readonly int Lane;
        public readonly double Time;
        public readonly double Delta;

        public Judgment(Grade grade, int lane, double time, double delta)
        {
            Grade = grade;
            Lane = lane;
            Time = time;
            Delta = delta;
        }
    }

    public sealed class Stats
    {
        public int Score { get; internal set; }
        public int Combo { get; internal set; }
        public int MaxCombo { get; internal set; }
        public double Accuracy { get; internal set; }
        public int Judged { get; internal set; }
        public int Total { get; private set; }
        public int Perfect { get; internal set; }
        public int Great { get; internal set; }
        public int Good { get; internal set; }
        public int Miss { get; internal set; }

        internal Stats(int total)
        {
            Accuracy = 100;
            Total = total;
        }
    }

    public sealed class Engine
    {
        public const double PerfectWindow = 0.045;
        public const double GreatWindow = 0.090;
        public const double GoodWindow = 0.145;
        public const double HoldReleaseWindow = 0.110;
        public const double QueuedInputGrace = 0.040;
        private const double Epsilon = 0.0000001;
        private const int MaxScore = 1000000;

        private sealed class Lane
        {
            public readonly ChartNote[] Notes;
            public int Cursor;
            public bool Down;
            public ChartNote Hold;
            public double HoldDelta;

            public Lane(int capacity) { Notes = new ChartNote[capacity]; }
        }

        private readonly Lane[] lanes;
        private readonly Action<Judgment> onJudgment;
        private int headCursor;
        private double latestSettledTime = double.NegativeInfinity;
        private int earnedValue;
        private bool finished;
        public ChartNote[] Notes { get; private set; }
        public Stats Stats { get; private set; }

        public Engine(ChartNote[] chart, int laneCount, Action<Judgment> judged = null)
        {
            if (chart == null) throw new ArgumentNullException("chart");
            if (laneCount != 4 && laneCount != 6) throw new ArgumentOutOfRangeException("laneCount");
            var laneCounts = new int[laneCount];
            var lastLaneEnd = new double[laneCount];
            for (var lane = 0; lane < laneCount; lane++)
                lastLaneEnd[lane] = double.NegativeInfinity;
            Notes = new ChartNote[chart.Length];
            var previousTime = double.NegativeInfinity;
            foreach (var note in chart)
            {
                if (note == null || !Finite(note.Time) || note.Time < previousTime
                    || note.Lane < 0 || note.Lane >= laneCount
                    || note.Time <= lastLaneEnd[note.Lane]
                    || (note.EndTime.HasValue && (!Finite(note.EndTime.Value) || note.EndTime.Value <= note.Time)))
                    throw new ArgumentException("Chart must contain ordered, non-overlapping notes in each lane.", "chart");
                previousTime = note.Time;
                lastLaneEnd[note.Lane] = note.EndTime ?? note.Time;
                laneCounts[note.Lane]++;
            }

            lanes = new Lane[laneCount];
            for (var lane = 0; lane < laneCount; lane++)
                lanes[lane] = new Lane(laneCounts[lane]);
            Array.Clear(laneCounts, 0, laneCounts.Length);
            for (var index = 0; index < chart.Length; index++)
            {
                var original = chart[index];
                var copy = new ChartNote(original.Time, original.Lane, original.EndTime);
                Notes[index] = copy;
                lanes[copy.Lane].Notes[laneCounts[copy.Lane]++] = copy;
            }
            Stats = new Stats(Notes.Length);
            onJudgment = judged;
        }

        public ChartNote Press(int laneIndex, double time)
        {
            if (finished || !UsableInput(laneIndex, time)) return null;
            SettleThrough(time);

            var lane = lanes[laneIndex];
            if (lane.Down) return null;
            lane.Down = true;
            while (lane.Cursor < lane.Notes.Length && lane.Notes[lane.Cursor].State != NoteState.Pending)
                lane.Cursor++;
            if (lane.Cursor == lane.Notes.Length) return null;

            var chosen = lane.Cursor;
            var note = lane.Notes[chosen];
            if (Math.Abs(time - note.Time) > GoodWindow + Epsilon) return null;

            // Overlapping windows should select the head closest to this physical press.
            for (var index = chosen + 1; index < lane.Notes.Length; index++)
            {
                var candidate = lane.Notes[index];
                if (Math.Abs(time - candidate.Time) + Epsilon >= Math.Abs(time - note.Time)) break;
                if (candidate.State != NoteState.Pending) continue;
                note = candidate;
                chosen = index;
            }
            for (var index = lane.Cursor; index < chosen; index++)
            {
                var skipped = lane.Notes[index];
                if (skipped.State == NoteState.Pending)
                    Judge(skipped, Grade.Miss, time, time - skipped.Time);
            }
            lane.Cursor = chosen + 1;

            var delta = time - note.Time;
            if (note.EndTime.HasValue)
            {
                lane.Hold = note;
                lane.HoldDelta = delta;
                note.State = NoteState.Holding;
            }
            else Judge(note, GradeFor(delta), time, delta);
            return note;
        }

        public void Release(int laneIndex, double time)
        {
            if (finished || !UsableInput(laneIndex, time)) return;
            SettleThrough(time);
            var lane = lanes[laneIndex];
            lane.Down = false;
            var holding = lane.Hold;
            if (holding == null) return;

            var delta = time - holding.EndTime.Value;
            if (delta < -HoldReleaseWindow - Epsilon)
            {
                lane.Hold = null;
                Judge(holding, Grade.Miss, time, delta);
            }
            else CompleteHold(lane, time);
        }

        public void Advance(double time)
        {
            // The WPF render callback may run before keyboard events already queued by Windows.
            // Input handlers can settle through their own timestamps without this display-only delay.
            if (!finished && Finite(time)) SettleThrough(time - QueuedInputGrace);
        }

        public Stats Finish(double time)
        {
            if (finished) return Stats;
            if (!Finite(time)) throw new ArgumentOutOfRangeException("time");
            SettleThrough(time);
            finished = true;
            foreach (var note in Notes)
            {
                if (note.State == NoteState.Pending || note.State == NoteState.Holding)
                    Judge(note, Grade.Miss, time, time - (note.EndTime ?? note.Time));
            }
            foreach (var lane in lanes)
            {
                lane.Down = false;
                lane.Hold = null;
            }
            return Stats;
        }

        private bool UsableInput(int lane, double time)
        {
            return lane >= 0 && lane < lanes.Length && Finite(time);
        }

        private static bool Finite(double time)
        {
            return !double.IsNaN(time) && !double.IsInfinity(time);
        }

        private static Grade GradeFor(double delta)
        {
            var distance = Math.Abs(delta) - Epsilon;
            if (distance <= PerfectWindow) return Grade.Perfect;
            if (distance <= GreatWindow) return Grade.Great;
            return Grade.Good;
        }

        private void CompleteHold(Lane lane, double time)
        {
            var note = lane.Hold;
            lane.Hold = null;
            Judge(note, GradeFor(lane.HoldDelta), time, lane.HoldDelta);
        }

        private void SettleThrough(double time)
        {
            if (time < latestSettledTime) return;
            latestSettledTime = time;
            while (Stats.Judged < Stats.Total)
            {
                while (headCursor < Notes.Length && Notes[headCursor].State != NoteState.Pending)
                    headCursor++;
                var pending = headCursor < Notes.Length ? Notes[headCursor] : null;
                var expiry = pending == null ? double.PositiveInfinity : pending.Time + GoodWindow;
                Lane completed = null;
                var completedTime = double.PositiveInfinity;
                foreach (var lane in lanes)
                {
                    if (lane.Hold == null) continue;
                    var tailTime = lane.Hold.EndTime.Value;
                    if (tailTime <= time && tailTime < completedTime)
                    {
                        completed = lane;
                        completedTime = tailTime;
                    }
                }

                if (completed != null && (completedTime <= expiry || time <= expiry + Epsilon))
                    CompleteHold(completed, completedTime);
                else if (time > expiry + Epsilon)
                    Judge(pending, Grade.Miss, expiry, GoodWindow);
                else
                    return;
            }
        }

        private void Judge(ChartNote note, Grade grade, double time, double delta)
        {
            switch (grade)
            {
                case Grade.Perfect: Stats.Perfect++; earnedValue += 100; break;
                case Grade.Great: Stats.Great++; earnedValue += 75; break;
                case Grade.Good: Stats.Good++; earnedValue += 40; break;
                case Grade.Miss: Stats.Miss++; break;
            }
            var hit = grade != Grade.Miss;
            note.State = hit ? NoteState.Hit : NoteState.Miss;
            Stats.Judged++;
            Stats.Combo = hit ? Stats.Combo + 1 : 0;
            Stats.MaxCombo = Math.Max(Stats.MaxCombo, Stats.Combo);
            Stats.Score = (int)Math.Round(earnedValue * (double)MaxScore / (Stats.Total * 100.0), MidpointRounding.AwayFromZero);
            Stats.Accuracy = earnedValue / (double)Stats.Judged;
            if (onJudgment != null) onJudgment(new Judgment(grade, note.Lane, time, delta));
        }
    }
}
