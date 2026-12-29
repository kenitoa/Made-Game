using System;
using System.Collections.Generic;

namespace MuWorld.Rhythm
{
    public enum NoteState { Pending, Holding, Hit, Miss }

    public sealed class ChartNote
    {
        public readonly double Time;
        public readonly int Lane;
        public readonly double? EndTime;
        public NoteState State { get; internal set; }

        public ChartNote(double time, int lane, double? endTime = null)
        {
            Time = time;
            Lane = lane;
            EndTime = endTime;
        }
    }

    public static class Chart
    {
        public const int Revision = 2;
        public const double Duration = 66.0;
        public const int Bpm = 144;
        public const double BeatOffset = 0.300;
        public const double BeatLength = 60.0 / Bpm;
        public const double CalibrationBeatOffset = 0.392;

        // The audio calibration excerpt follows the prominent synth pulses in the mix.
        private static readonly ushort[] CalibrationPulses =
        {
            392, 806, 1223, 1640, 2057, 2474, 2891, 3308,
            3725, 4139, 4556, 4973, 5390, 5807, 6224, 6641,
            7058, 7475, 7892, 8306, 8723, 9140, 9557, 9974,
            10391
        };

        private struct Cue
        {
            internal readonly int Milliseconds;
            internal readonly byte FourKey;
            internal readonly byte SixKey;
            internal readonly byte SixKeyChord;

            internal Cue(int milliseconds, byte fourKey, byte sixKey, byte sixKeyChord = 0)
            {
                Milliseconds = milliseconds;
                FourKey = fourKey;
                SixKey = sixKey;
                SixKeyChord = sixKeyChord;
            }
        }

        // Absolute attack times measured from PRISM BREAK. Keys are numbered left to right;
        // zero omits that attack from the mode. Only distinct simultaneous accents form chords.
        private static readonly Cue[] Cues =
        {
            // Opening high synth figure.
            new Cue(806, 2, 4), new Cue(1130, 0, 3), new Cue(1223, 3, 5), new Cue(1547, 0, 1),
            new Cue(1640, 4, 6), new Cue(1859, 0, 5),
            new Cue(1964, 0, 1), new Cue(2057, 1, 3), new Cue(2276, 0, 4), new Cue(2474, 2, 5),
            new Cue(2693, 0, 6), new Cue(2795, 0, 3), new Cue(2891, 4, 6), new Cue(3308, 3, 4),
            new Cue(3524, 0, 3),
            new Cue(3629, 0, 1), new Cue(3725, 1, 3), new Cue(4139, 2, 4), new Cue(4358, 0, 5),
            new Cue(4463, 0, 3), new Cue(4556, 4, 6), new Cue(4880, 0, 1), new Cue(4973, 3, 5),
            new Cue(5192, 0, 4),
            new Cue(5297, 0, 2), new Cue(5390, 1, 3), new Cue(5609, 0, 5), new Cue(5807, 3, 6),
            new Cue(6026, 0, 3), new Cue(6131, 0, 1), new Cue(6224, 2, 5), new Cue(6641, 4, 4),
            new Cue(6860, 3, 6),
            new Cue(6962, 0, 2), new Cue(7058, 4, 4), new Cue(7475, 2, 5), new Cue(7691, 1, 4),
            new Cue(7796, 0, 1, 5), new Cue(7892, 3, 6), new Cue(8213, 0, 2), new Cue(8306, 1, 3),
            new Cue(8525, 0, 5),
            new Cue(8630, 0, 2), new Cue(8723, 4, 5), new Cue(8942, 0, 4), new Cue(9140, 3, 6),
            new Cue(9359, 0, 6), new Cue(9464, 0, 1), new Cue(9557, 2, 4), new Cue(9974, 1, 3),
            new Cue(10193, 0, 3),
            new Cue(10298, 0, 3), new Cue(10391, 4, 6), new Cue(10808, 1, 4), new Cue(11027, 0, 5),
            new Cue(11129, 0, 2), new Cue(11225, 3, 5), new Cue(11546, 0, 3), new Cue(11642, 2, 3),
            new Cue(11858, 1, 4),
            new Cue(11963, 0, 3, 5), new Cue(12056, 2, 3), new Cue(12380, 0, 1), new Cue(12473, 4, 6),
            new Cue(12692, 4, 3), new Cue(12797, 0, 2), new Cue(12890, 1, 4), new Cue(13307, 3, 5),
            new Cue(13526, 3, 6),

            // Synth and drum call and response.
            new Cue(13631, 0, 3), new Cue(13724, 1, 3), new Cue(13943, 4, 3), new Cue(14141, 3, 4),
            new Cue(14360, 0, 4), new Cue(14462, 0, 2), new Cue(14558, 2, 6), new Cue(14879, 0, 3),
            new Cue(14975, 4, 5), new Cue(15191, 0, 5),
            new Cue(15296, 0, 1), new Cue(15392, 1, 3), new Cue(15608, 0, 4), new Cue(15713, 0, 2, 4),
            new Cue(15806, 4, 5), new Cue(16025, 3, 6), new Cue(16130, 0, 3), new Cue(16223, 3, 4),
            new Cue(16547, 0, 1), new Cue(16640, 2, 6), new Cue(16859, 4, 3),
            new Cue(16964, 0, 1, 5), new Cue(17057, 1, 3), new Cue(17474, 2, 6), new Cue(17693, 2, 5),
            new Cue(17795, 0, 3), new Cue(17891, 4, 4), new Cue(18212, 0, 1), new Cue(18308, 3, 5),
            new Cue(18524, 0, 4),
            new Cue(18629, 0, 1), new Cue(18725, 1, 3), new Cue(18941, 0, 5), new Cue(19046, 0, 2),
            new Cue(19142, 3, 4), new Cue(19358, 4, 3), new Cue(19463, 0, 3, 5), new Cue(19556, 2, 5),
            new Cue(19880, 0, 1), new Cue(19973, 4, 6), new Cue(20192, 0, 6),
            new Cue(20297, 0, 2), new Cue(20390, 4, 6), new Cue(20609, 0, 3), new Cue(20807, 1, 4),
            new Cue(21026, 0, 4), new Cue(21131, 0, 1), new Cue(21224, 3, 5), new Cue(21641, 2, 3),
            new Cue(21860, 2, 5),
            new Cue(21965, 0, 2), new Cue(22058, 4, 6), new Cue(22475, 3, 5), new Cue(22691, 0, 6),
            new Cue(22796, 0, 1), new Cue(22892, 1, 4), new Cue(23213, 0, 2), new Cue(23306, 2, 3),
            new Cue(23525, 0, 3),
            new Cue(23630, 0, 2), new Cue(23723, 4, 6), new Cue(23942, 0, 6), new Cue(24140, 2, 5),
            new Cue(24359, 2, 5), new Cue(24464, 0, 1), new Cue(24557, 1, 3), new Cue(24974, 3, 4),
            new Cue(25193, 0, 4),
            new Cue(25298, 0, 3), new Cue(25391, 2, 3), new Cue(25610, 0, 5), new Cue(25808, 4, 5),
            new Cue(26027, 0, 3), new Cue(26129, 0, 2), new Cue(26225, 1, 4), new Cue(26642, 3, 6),
            new Cue(26858, 3, 6),

            // Filtered synth over the bass.
            new Cue(26963, 0, 3, 4), new Cue(27059, 1, 4), new Cue(27473, 3, 6), new Cue(27692, 1, 4),
            new Cue(27797, 0, 2), new Cue(27890, 4, 3), new Cue(28100, 0, 6), new Cue(28214, 0, 3),
            new Cue(28307, 2, 5), new Cue(28526, 0, 5),
            new Cue(28631, 0, 3), new Cue(28724, 1, 4), new Cue(29141, 2, 5), new Cue(29558, 4, 3),
            new Cue(29768, 0, 5), new Cue(29975, 3, 6),
            new Cue(30296, 0, 1), new Cue(30392, 1, 4), new Cue(30806, 4, 3), new Cue(31130, 0, 3),
            new Cue(31226, 2, 6), new Cue(31433, 0, 3), new Cue(31640, 3, 5), new Cue(31859, 0, 4),
            new Cue(31964, 0, 1), new Cue(32057, 1, 4), new Cue(32474, 3, 6), new Cue(32798, 0, 3),
            new Cue(32891, 4, 5), new Cue(33101, 1, 4), new Cue(33308, 2, 3), new Cue(33527, 0, 6),
            new Cue(33629, 0, 1), new Cue(33725, 4, 5), new Cue(34142, 3, 6), new Cue(34358, 0, 4),
            new Cue(34463, 0, 3), new Cue(34559, 1, 3), new Cue(34766, 3, 6), new Cue(34973, 2, 4),
            new Cue(35297, 0, 2), new Cue(35390, 4, 6), new Cue(35609, 0, 4), new Cue(36131, 0, 1),
            new Cue(36224, 3, 3), new Cue(36434, 2, 5), new Cue(36641, 2, 4),
            new Cue(37058, 4, 6), new Cue(37475, 1, 3), new Cue(37799, 0, 1), new Cue(37892, 2, 4),
            new Cue(38102, 4, 3), new Cue(38309, 3, 5),
            new Cue(38723, 1, 4), new Cue(39140, 4, 6), new Cue(39770, 1, 4), new Cue(39974, 3, 5),

            // Bass and pickup accents.
            new Cue(40391, 1, 3), new Cue(40808, 3, 4), new Cue(41129, 0, 2, 5), new Cue(41225, 2, 6),
            new Cue(41435, 3, 6), new Cue(41642, 4, 5),
            new Cue(41957, 0, 3), new Cue(42059, 1, 3), new Cue(42269, 0, 4), new Cue(42473, 2, 5),
            new Cue(42689, 3, 6), new Cue(42893, 4, 6), new Cue(43103, 0, 5), new Cue(43307, 3, 4),
            new Cue(43628, 0, 3), new Cue(43724, 1, 3), new Cue(44141, 4, 6), new Cue(44360, 0, 5),
            new Cue(44465, 0, 2, 5), new Cue(44558, 2, 4), new Cue(44765, 4, 3), new Cue(44975, 3, 5),
            new Cue(45290, 0, 1), new Cue(45392, 4, 5), new Cue(45602, 0, 5), new Cue(45809, 3, 4),
            new Cue(46025, 0, 3), new Cue(46130, 0, 3), new Cue(46226, 1, 3), new Cue(46433, 1, 4),
            new Cue(46640, 2, 6), new Cue(46859, 0, 6),
            new Cue(46964, 0, 1), new Cue(47057, 4, 6), new Cue(47273, 0, 3), new Cue(47474, 2, 4),
            new Cue(47693, 0, 4), new Cue(47798, 0, 3, 4), new Cue(47891, 1, 5), new Cue(48101, 3, 6),
            new Cue(48308, 3, 3),
            new Cue(48626, 0, 1, 5), new Cue(48725, 3, 5), new Cue(48935, 0, 4), new Cue(49142, 4, 4),
            new Cue(49358, 0, 6), new Cue(49463, 0, 3), new Cue(49559, 1, 6), new Cue(49766, 2, 5),
            new Cue(49877, 0, 1), new Cue(49973, 2, 3),
            new Cue(50393, 2, 4), new Cue(50807, 4, 6), new Cue(51026, 2, 5), new Cue(51140, 0, 1),
            new Cue(51224, 3, 3), new Cue(51434, 4, 3), new Cue(51641, 1, 5),
            new Cue(51959, 0, 2), new Cue(52058, 4, 5), new Cue(52271, 0, 5), new Cue(52475, 2, 6),
            new Cue(52790, 0, 1, 5), new Cue(52892, 3, 3), new Cue(53102, 1, 4), new Cue(53309, 1, 4),

            // Closing phrase.
            new Cue(53726, 1, 3), new Cue(54047, 0, 3), new Cue(54143, 3, 4), new Cue(54464, 0, 1),
            new Cue(54560, 4, 5), new Cue(54770, 3, 6), new Cue(54974, 2, 6),
            new Cue(55295, 0, 3), new Cue(55391, 1, 3), new Cue(55508, 0, 4),
            new Cue(55715, 0, 1, 5), new Cue(55808, 2, 4), new Cue(56024, 0, 6), new Cue(56225, 4, 6),
            new Cue(56435, 0, 5), new Cue(56642, 3, 5),
            new Cue(56963, 0, 3), new Cue(57059, 1, 3), new Cue(57476, 3, 6),
            new Cue(57797, 0, 2), new Cue(57890, 2, 5), new Cue(58100, 4, 3), new Cue(58307, 4, 4),
            new Cue(58421, 0, 4), new Cue(58523, 0, 4),
            new Cue(58625, 0, 3), new Cue(58724, 1, 3), new Cue(58937, 0, 5), new Cue(59141, 2, 5),
            new Cue(59462, 0, 2, 4), new Cue(59558, 4, 6), new Cue(59768, 1, 4), new Cue(59975, 3, 4),
            new Cue(60392, 2, 4), new Cue(60605, 0, 3), new Cue(60809, 3, 5), new Cue(61226, 4, 6),
            new Cue(61538, 0, 1),
            new Cue(61955, 0, 1), new Cue(62060, 4, 6), new Cue(62474, 3, 5),
            new Cue(62789, 0, 3), new Cue(62891, 2, 4), new Cue(63308, 1, 3),
            new Cue(63725, 2, 4), new Cue(64040, 0, 2, 4), new Cue(64142, 3, 5), new Cue(64253, 0, 5),
            new Cue(64559, 4, 6), new Cue(64976, 2, 4), new Cue(65081, 0, 4),
            new Cue(65393, 4, 5)
        };

        public static double CalibrationPulseAt(int beat)
        {
            return beat >= 0 && beat < CalibrationPulses.Length
                ? CalibrationPulses[beat] / 1000d
                : CalibrationBeatOffset + beat * BeatLength;
        }

        public static ChartNote[] Create(int lanes)
        {
            if (lanes != 4 && lanes != 6)
                throw new ArgumentOutOfRangeException("lanes", "MuWorld supports four or six lanes.");

            var notes = new List<ChartNote>(lanes == 4 ? 184 : 335);
            foreach (var cue in Cues)
            {
                int key = lanes == 4 ? cue.FourKey : cue.SixKey;
                if (key == 0) continue;
                double time = cue.Milliseconds / 1000d;
                notes.Add(new ChartNote(time, key - 1));
                if (lanes == 6 && cue.SixKeyChord != 0)
                    notes.Add(new ChartNote(time, cue.SixKeyChord - 1));
            }
            return notes.ToArray();
        }
    }
}
