using System;
using System.Collections.Generic;
using MuWorld.Rhythm;

namespace MuWorld.Tests
{
    public static class RhythmTests
    {
        public static int Main()
        {
            try
            {
                ChartCanBePlayedToCompletion(4, 184);
                ChartCanBePlayedToCompletion(6, 335);
                MusicalAnchorsFollowAudio();
                BoundariesAndFrameDrops();
                ChordsAndRepeatedInputs();
                QueuedPressAndRelease();
                QueuedTimestampEstimates();
                FinishAndReplay();
                CalibratesUniqueTapsAndRejectsOutliers();
                RejectsInconsistentCalibration();
                Console.WriteLine("10 native rhythm and calibration checks passed.");
                return 0;
            }
            catch (Exception error)
            {
                Console.Error.WriteLine(error);
                return 1;
            }
        }

        private static void Require(bool condition, string message)
        {
            if (!condition) throw new InvalidOperationException(message);
        }

        private static bool Near(double actual, double expected)
        {
            return Math.Abs(actual - expected) < 0.000001;
        }

        private struct Input
        {
            public int Lane;
            public double Time;
            public bool Press;
        }

        private static void ChartCanBePlayedToCompletion(int lanes, int total)
        {
            var chart = Chart.Create(lanes);
            Require(chart.Length == total, "Chart note count changed.");
            Require(Near(chart[0].Time, 0.806), "First foreground attack changed.");
            Require(Near(chart[chart.Length - 1].Time, 65.393), "Final attack changed.");
            var inputs = new List<Input>(chart.Length * 2);
            var previousTime = 0d;
            var previousLaneTime = new double[lanes];
            foreach (var note in chart)
            {
                const double maximumInputOffset = 0.200;
                Require(note.Time >= previousTime
                    && note.Time <= Chart.Duration - maximumInputOffset - Engine.GoodWindow - Engine.QueuedInputGrace,
                    "Chart attack is out of order or beyond the playable audio.");
                Require(note.Lane >= 0 && note.Lane < lanes && note.Time - previousLaneTime[note.Lane] >= 0.075,
                    "The same key has overlapping attacks.");
                Require(!note.EndTime.HasValue, "A short measured attack should not have a fabricated hold.");
                previousTime = note.Time;
                previousLaneTime[note.Lane] = note.Time;
                inputs.Add(new Input { Lane = note.Lane, Time = note.Time, Press = true });
                inputs.Add(new Input { Lane = note.Lane, Time = (note.EndTime ?? note.Time) + 0.025, Press = false });
            }
            inputs.Sort((first, second) => first.Time.CompareTo(second.Time));
            var engine = new Engine(chart, lanes);
            foreach (var input in inputs)
            {
                if (input.Press) engine.Press(input.Lane, input.Time);
                else engine.Release(input.Lane, input.Time);
            }
            var stats = engine.Finish(Chart.Duration);
            Require(stats.Judged == total && stats.Perfect == total && stats.Miss == 0, "Full chart has an unplayable note.");
            Require(stats.Score == 1000000 && stats.Accuracy == 100 && stats.MaxCombo == total, "Perfect result changed.");
        }

        private static void MusicalAnchorsFollowAudio()
        {
            var four = Chart.Create(4);
            var six = Chart.Create(6);
            foreach (double attack in new[] { 1.223, 1.640, 7.058, 20.390, 32.057, 41.225, 53.726, 64.142 })
            {
                Require(Array.Exists(four, note => Near(note.Time, attack))
                    && Array.Exists(six, note => Near(note.Time, attack)),
                    "An audible phrase anchor is missing from a chart.");
            }
            Require(Array.Exists(six, note => Near(note.Time, 41.129))
                && Array.Exists(six, note => Near(note.Time, 53.102))
                && !Array.Exists(four, note => Near(note.Time, 41.129)),
                "Hard mode should add measured bass and pickup attacks to the main figure.");
            Require(!Array.Exists(four, note => Near(note.Time, 1.133333333))
                && !Array.Exists(four, note => Near(note.Time, 65.300)),
                "The old generated grid must not supply note heads.");
            Require(Near(Chart.CalibrationPulseAt(0), 0.392)
                && Near(Chart.CalibrationPulseAt(2), 1.223)
                && Near(Chart.CalibrationPulseAt(18), 7.892),
                "Calibration must reference the audible main figure.");
        }

        private static void BoundariesAndFrameDrops()
        {
            var grades = new List<Grade>();
            var notes = new[] { new ChartNote(1, 0), new ChartNote(2, 1),
                new ChartNote(3, 2, 4.7), new ChartNote(4.2, 3), new ChartNote(5, 0) };
            var engine = new Engine(notes, 4, judgement => grades.Add(judgement.Grade));
            engine.Press(0, 1 - Engine.PerfectWindow);
            engine.Release(0, 1);
            engine.Press(1, 2 + Engine.GreatWindow);
            engine.Press(2, 3 + Engine.GoodWindow);
            engine.Advance(6);
            var expected = new[] { Grade.Perfect, Grade.Great, Grade.Miss, Grade.Good, Grade.Miss };
            Require(grades.Count == expected.Length, "A missed frame lost chart events.");
            for (var i = 0; i < grades.Count; i++)
                Require(grades[i] == expected[i], "Judgements settled out of order or outside the correct window.");
            Require(engine.Stats.Score == 430000 && engine.Stats.MaxCombo == 2, "Score and combo are unstable.");
        }

        private static void ChordsAndRepeatedInputs()
        {
            var notes = new[] { new ChartNote(1, 0), new ChartNote(1, 5),
                new ChartNote(1.25, 0), new ChartNote(1.35, 0), new ChartNote(1.45, 0) };
            var engine = new Engine(notes, 6);
            engine.Press(0, 1);
            engine.Press(5, 1);
            Require(engine.Press(0, 1.25) == null, "A key repeat judged a new note.");
            engine.Release(0, 1.26);
            Require(Near(engine.Press(0, 1.35).Time, 1.35), "Dense presses must select the closest head.");
            engine.Release(0, 1.36);
            engine.Press(0, 1.45);
            Require(engine.Stats.MaxCombo == 2 && engine.Stats.Score == 800000, "Chord scoring changed.");
        }

        private static void QueuedPressAndRelease()
        {
            var notes = new[] { new ChartNote(1, 0), new ChartNote(2, 1, 3), new ChartNote(4, 1, 5) };
            var engine = new Engine(notes, 4);
            engine.Advance(1 + Engine.GoodWindow + Engine.QueuedInputGrace / 2);
            Require(engine.Notes[0].State == NoteState.Pending, "A render prematurely expired an input in the queue.");
            Require(engine.Press(0, 1 + Engine.GoodWindow) != null, "Valid queued press was ignored.");
            engine.Press(1, 2);
            engine.Advance(3 + Engine.QueuedInputGrace / 2);
            Require(engine.Notes[1].State == NoteState.Holding, "A render prematurely completed a hold.");
            engine.Release(1, 3 - Engine.HoldReleaseWindow - 0.001);
            engine.Press(1, 4);
            engine.Release(1, 5 - Engine.HoldReleaseWindow);
            Require(engine.Stats.Perfect == 1 && engine.Stats.Good == 1 && engine.Stats.Miss == 1,
                "The queued release or tail grace was incorrectly resolved.");
        }

        private static void FinishAndReplay()
        {
            var notes = new[] { new ChartNote(1, 0, 3), new ChartNote(4, 1) };
            var engine = new Engine(notes, 4);
            engine.Press(0, 1);
            var stats = engine.Finish(2);
            engine.Finish(5);
            Require(stats.Miss == 2 && stats.Score == 0 && stats.Accuracy == 0, "Finish must count remaining notes once.");
            Require(notes[0].State == NoteState.Pending && new Engine(notes, 4).Notes[0].State == NoteState.Pending,
                "A stopped run changed the source chart used for replay.");
        }

        private static void QueuedTimestampEstimates()
        {
            const long now = 4000000;
            const long frequency = 1000000;
            Require(InputClock.EstimateTimestamp(now, frequency, 500, 500) == now,
                "An immediate input must keep its QPC sample.");
            Require(InputClock.EstimateTimestamp(now, frequency, 500, 484) == now - 8000
                && InputClock.EstimateTimestamp(now, frequency, 500, 483) == now - 9000,
                "Adjacent Windows tick values must not jump across a judgment boundary.");
            Require(InputClock.EstimateTimestamp(now, frequency, int.MinValue + 7, int.MaxValue - 8) == now - 8000,
                "Wrapping Windows uptime must preserve queue delay.");
            Require(InputClock.EstimateTimestamp(now, frequency, 500, 501) == now
                && InputClock.EstimateTimestamp(now, frequency, 2000, 500) == now,
                "Future or stale input must fall back to the QPC sample.");
        }

        private static double Beat(int index)
        {
            return Chart.CalibrationPulseAt(index);
        }

        private static void CalibratesUniqueTapsAndRejectsOutliers()
        {
            var calibration = new TapCalibration();
            Require(!calibration.RegisterTap(Beat(3)), "Warm-up beat counted toward calibration.");
            Require(!calibration.RegisterTap(TapCalibration.EndTime), "End-of-run input counted toward calibration.");
            Require(calibration.RegisterTap(Beat(4) + 0.030), "First calibration beat was ignored.");
            Require(!calibration.RegisterTap(Beat(4) + 0.052), "Repeated tap on a beat counted twice.");
            var offsets = new[] { 28, 31, 29, 30, 33, 32, 30, 28, 120, -100, 135 };
            for (var index = 0; index < offsets.Length; index++)
                Require(calibration.RegisterTap(Beat(6 + index) + offsets[index] / 1000.0), "Calibration did not accept an available beat.");
            Require(calibration.Complete && calibration.TapCount == 12, "Calibration collected an incorrect sample count.");
            CalibrationResult result;
            Require(calibration.TryGetResult(out result), "Stable taps with outliers should still produce an offset.");
            Require(Near(result.OffsetMilliseconds, 30) && result.AcceptedTaps == 9 && Near(result.JitterMilliseconds, 1),
                "Calibration offset, jitter, or rejected count was incorrect.");
        }

        private static void RejectsInconsistentCalibration()
        {
            var calibration = new TapCalibration();
            CalibrationResult result;
            Require(!calibration.TryGetResult(out result), "Incomplete calibration produced an offset.");
            for (var index = 0; index < TapCalibration.TargetTaps; index++)
                calibration.RegisterTap(Beat(4 + index) + (index % 2 == 0 ? -0.070 : 0.100));
            Require(!calibration.TryGetResult(out result), "Inconsistent calibration produced an offset.");
        }
    }
}
